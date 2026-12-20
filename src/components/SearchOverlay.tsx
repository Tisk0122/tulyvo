import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchTools } from '../lib/search';
import type { ToolMeta } from '../types/tool';
import { Kbd } from './Kbd';
import { SearchResults } from './SearchResults';

const LISTBOX_ID = 'palette-search-results';

export function SearchOverlay({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => searchTools(query).slice(0, 8), [query]);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    inputRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  const selectTool = (tool: ToolMeta) => {
    onClose();
    navigate(`/tools/${tool.slug}`);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (results.length > 0) setActiveIndex((index) => (index + 1) % results.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length > 0) setActiveIndex((index) => (index - 1 + results.length) % results.length);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const target = results[activeIndex];
      if (target) selectTool(target);
      return;
    }
    if (event.key === 'Tab') {
      const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
        'input, button:not([disabled]):not([tabindex="-1"])',
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div
      className="palette-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="ツールを検索"
        ref={panelRef}
        onKeyDown={handleKeyDown}
      >
        <div className="palette-input-row">
          <Search size={19} className="palette-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="palette-input"
            placeholder="ツール名やキーワードで検索…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            role="combobox"
            aria-label="ツールを検索"
            aria-expanded="true"
            aria-controls={LISTBOX_ID}
            aria-autocomplete="list"
            aria-activedescendant={results.length > 0 ? `${LISTBOX_ID}-option-${activeIndex}` : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="palette-close" onClick={onClose} aria-label="検索を閉じる">
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        <div className="palette-body">
          <SearchResults
            listboxId={LISTBOX_ID}
            results={results}
            query={query}
            activeIndex={Math.min(activeIndex, Math.max(0, results.length - 1))}
            onActiveIndexChange={setActiveIndex}
            onSelect={selectTool}
          />
        </div>

        <div className="palette-foot" aria-hidden="true">
          <span className="palette-foot-item">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            移動
          </span>
          <span className="palette-foot-item">
            <Kbd>Enter</Kbd>
            開く
          </span>
          <span className="palette-foot-item">
            <Kbd>Esc</Kbd>
            閉じる
          </span>
        </div>
      </div>
    </div>
  );
}
