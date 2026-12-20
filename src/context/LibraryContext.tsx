import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { TOOL_MAP } from '../data/tools';
import { readStorage, writeStorage } from '../lib/storage';
import type { ToolMeta } from '../types/tool';

const FAVORITES_KEY = 'tulyvo:favorites';
const RECENT_KEY = 'tulyvo:recent';
const MAX_RECENT = 8;

interface RecentEntry {
  slug: string;
  usedAt: number;
}

interface LibraryContextValue {
  /** 新しくお気に入りにした順 */
  favoriteTools: ToolMeta[];
  /** 最近使った順（最大8件） */
  recentTools: ToolMeta[];
  isFavorite: (slug: string) => boolean;
  toggleFavorite: (slug: string) => void;
  addRecent: (slug: string) => void;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

function loadFavorites(): string[] {
  const raw = readStorage<unknown>(FAVORITES_KEY, []);
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.filter((slug): slug is string => {
    if (typeof slug !== 'string' || !TOOL_MAP[slug] || seen.has(slug)) return false;
    seen.add(slug);
    return true;
  });
}

function loadRecent(): RecentEntry[] {
  const raw = readStorage<unknown>(RECENT_KEY, []);
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const entries: RecentEntry[] = [];
  raw.forEach((item) => {
    if (typeof item !== 'object' || item === null) return;
    const candidate = item as Partial<RecentEntry>;
    if (
      typeof candidate.slug !== 'string' ||
      !TOOL_MAP[candidate.slug] ||
      typeof candidate.usedAt !== 'number' ||
      seen.has(candidate.slug)
    ) {
      return;
    }
    seen.add(candidate.slug);
    entries.push({ slug: candidate.slug, usedAt: candidate.usedAt });
  });
  return entries.slice(0, MAX_RECENT);
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [recent, setRecent] = useState<RecentEntry[]>(loadRecent);

  useEffect(() => {
    writeStorage(FAVORITES_KEY, favorites);
  }, [favorites]);

  useEffect(() => {
    writeStorage(RECENT_KEY, recent);
  }, [recent]);

  const isFavorite = useCallback((slug: string) => favorites.includes(slug), [favorites]);

  const toggleFavorite = useCallback((slug: string) => {
    if (!TOOL_MAP[slug]) return;
    setFavorites((current) =>
      current.includes(slug) ? current.filter((item) => item !== slug) : [slug, ...current],
    );
  }, []);

  const addRecent = useCallback((slug: string) => {
    if (!TOOL_MAP[slug]) return;
    setRecent((current) => {
      const withoutCurrent = current.filter((item) => item.slug !== slug);
      return [{ slug, usedAt: Date.now() }, ...withoutCurrent].slice(0, MAX_RECENT);
    });
  }, []);

  const favoriteTools = useMemo(
    () => favorites.map((slug) => TOOL_MAP[slug]).filter((tool): tool is ToolMeta => Boolean(tool)),
    [favorites],
  );

  const recentTools = useMemo(
    () => recent.map((entry) => TOOL_MAP[entry.slug]).filter((tool): tool is ToolMeta => Boolean(tool)),
    [recent],
  );

  const value = useMemo(
    () => ({ favoriteTools, recentTools, isFavorite, toggleFavorite, addRecent }),
    [favoriteTools, recentTools, isFavorite, toggleFavorite, addRecent],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const context = useContext(LibraryContext);
  if (!context) throw new Error('useLibrary must be used within LibraryProvider');
  return context;
}
