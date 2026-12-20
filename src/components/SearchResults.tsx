import { ArrowUpRight, SearchX } from 'lucide-react';
import { getCategory } from '../data/categories';
import type { ToolMeta } from '../types/tool';
import { ToolIcon } from './ToolIcon';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function HighlightText({ text, query }: { text: string; query: string }) {
  const tokens = query
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(escapeRegExp)
    .sort((a, b) => b.length - a.length);

  if (tokens.length === 0) return <>{text}</>;

  const regex = new RegExp(`(${tokens.join('|')})`, 'gi');
  const tokenSet = new Set(query.trim().split(/\s+/).filter(Boolean).map((token) => token.toLowerCase()));
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, index) =>
        part && tokenSet.has(part.toLowerCase()) ? (
          <mark key={index} className="search-mark">
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

interface SearchResultsProps {
  listboxId: string;
  results: ToolMeta[];
  query: string;
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onSelect: (tool: ToolMeta) => void;
}

export function SearchResults({
  listboxId,
  results,
  query,
  activeIndex,
  onActiveIndexChange,
  onSelect,
}: SearchResultsProps) {
  const trimmedQuery = query.trim();

  return (
    <div className="search-results">
      <div className="search-results-head">
        <span>{trimmedQuery ? '検索結果' : '人気のツール'}</span>
        <span>{results.length}件</span>
      </div>

      {results.length === 0 ? (
        <div className="search-empty">
          <span className="search-empty-icon" aria-hidden="true">
            <SearchX size={22} />
          </span>
          <p className="search-empty-title">「{trimmedQuery}」に一致するツールはありません</p>
          <p className="search-empty-desc">
            ツール名や説明のほか、「JSON」「画像 圧縮」「QR」などのキーワードでも検索できます。
          </p>
        </div>
      ) : (
        <ul className="search-list" id={listboxId} role="listbox" aria-label="ツールの検索結果">
          {results.map((tool, index) => {
            const category = getCategory(tool.categories[0]);
            return (
              <li key={tool.slug} role="presentation">
                <button
                  type="button"
                  id={`${listboxId}-option-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  tabIndex={-1}
                  className={`search-option ${index === activeIndex ? 'is-active' : ''}`.trim()}
                  onMouseEnter={() => onActiveIndexChange(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onSelect(tool)}
                >
                  <span className="tool-icon tool-icon--sm" data-cat={category.id}>
                    <ToolIcon name={tool.icon} size={18} />
                  </span>
                  <span className="search-option-copy">
                    <span className="search-option-name">
                      <HighlightText text={tool.name} query={query} />
                    </span>
                    <span className="search-option-desc">{tool.shortDescription}</span>
                  </span>
                  <span className="search-option-meta">{category.name}</span>
                  <ArrowUpRight size={16} className="search-option-arrow" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
