import { ArrowUpRight, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getPopularTools } from '../data/tools';
import { searchTools } from '../lib/search';
import type { ToolMeta } from '../types/tool';
import { IS_MAC } from '../hooks/useHotkeys';
import { Kbd } from './Kbd';
import { SearchResults } from './SearchResults';

const LISTBOX_ID = 'hero-search-results';
const QUICK_TOOLS = getPopularTools(5);

export function HeroSearch() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => searchTools(query).slice(0, 6), [query]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const selectTool = (tool: ToolMeta) => {
    setOpen(false);
    setQuery('');
    navigate(`/tools/${tool.slug}`);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (event.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      if (results.length > 0) setActiveIndex((index) => (index + 1) % results.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      if (results.length > 0) setActiveIndex((index) => (index - 1 + results.length) % results.length);
      return;
    }
    if (event.key === 'Enter') {
      const target = results[activeIndex];
      if (target) {
        event.preventDefault();
        selectTool(target);
      }
    }
  };

  return (
    <div className="hero-search" ref={containerRef}>
      <div className={`hero-search-box ${open ? 'is-open' : ''}`.trim()}>
        <Search size={20} className="hero-search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          id="hero-search-input"
          type="text"
          className="hero-search-input"
          placeholder="ツールを検索（例: JSON、画像圧縮、QRコード）"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          role="combobox"
          aria-label="ツールを検索"
          aria-expanded={open}
          aria-controls={LISTBOX_ID}
          aria-autocomplete="list"
          aria-activedescendant={open && results.length > 0 ? `${LISTBOX_ID}-option-${activeIndex}` : undefined}
          autoComplete="off"
          spellCheck={false}
        />
        {query ? (
          <button
            type="button"
            className="hero-search-clear"
            aria-label="検索語を消去"
            onClick={() => {
              setQuery('');
              setActiveIndex(0);
              inputRef.current?.focus();
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        ) : (
          <span className="hero-search-kbd" aria-hidden="true">
            <Kbd>{IS_MAC ? '⌘' : 'Ctrl'}</Kbd>
            <Kbd>K</Kbd>
          </span>
        )}
      </div>

      {open ? (
        <div className="hero-search-panel" id="hero-search-panel">
          <SearchResults
            listboxId={LISTBOX_ID}
            results={results}
            query={query}
            activeIndex={Math.min(activeIndex, Math.max(0, results.length - 1))}
            onActiveIndexChange={setActiveIndex}
            onSelect={selectTool}
          />
        </div>
      ) : null}

      <div className="quick-links" aria-label="人気ツールへのショートカット">
        <span className="quick-links-label">人気:</span>
        {QUICK_TOOLS.map((tool) => (
          <Link key={tool.slug} to={`/tools/${tool.slug}`} className="quick-link">
            {tool.name}
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        ))}
      </div>
    </div>
  );
}
