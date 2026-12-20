import { ChevronRight, RotateCcw, Search, SearchX, Star, X } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ToolCard } from '../components/ToolCard';
import { ToolIcon } from '../components/ToolIcon';
import { Button, SegmentedControl, SelectField } from '../components/ui';
import { useLibrary } from '../context/LibraryContext';
import { CATEGORIES, getCategory, isCategoryId } from '../data/categories';
import { getToolsByCategory } from '../data/tools';
import { usePageMeta } from '../hooks/usePageMeta';
import { searchTools } from '../lib/search';
import type { CategoryId, ToolMeta } from '../types/tool';
import NotFoundPage from './NotFoundPage';

type SortKey = 'recommended' | 'name' | 'new';
type FilterKey = 'all' | 'favorites';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'recommended', label: 'おすすめ順' },
  { value: 'name', label: '名前順' },
  { value: 'new', label: '新着順' },
];

const FILTER_OPTIONS: { value: FilterKey; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'favorites', label: 'お気に入り' },
];

function sortTools(tools: ToolMeta[], sort: SortKey): ToolMeta[] {
  const sorted = [...tools];
  if (sort === 'name') {
    return sorted.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  }
  if (sort === 'new') {
    return sorted.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  }
  return sorted.sort((a, b) => {
    const rankA = a.popularRank ?? Number.MAX_SAFE_INTEGER;
    const rankB = b.popularRank ?? Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) return rankA - rankB;
    return a.name.localeCompare(b.name, 'ja');
  });
}

function CategoryView({ categoryId }: { categoryId: CategoryId }) {
  const category = getCategory(categoryId);
  const [searchParams, setSearchParams] = useSearchParams();
  const { isFavorite, favoriteTools } = useLibrary();
  const categoryTools = useMemo(() => getToolsByCategory(categoryId), [categoryId]);

  const rawQuery = searchParams.get('q') ?? '';
  const query = rawQuery.trim();
  const rawSort = searchParams.get('sort');
  const sort: SortKey = rawSort === 'name' || rawSort === 'new' ? rawSort : 'recommended';
  const filter: FilterKey = searchParams.get('filter') === 'favorites' ? 'favorites' : 'all';

  usePageMeta({
    title: `${category.name}のツール | Tulyvo`,
    description: category.description,
  });

  const updateParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (
        value === null ||
        value === '' ||
        (key === 'sort' && value === 'recommended') ||
        (key === 'filter' && value === 'all')
      ) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    });
    setSearchParams(next, { replace: true });
  };

  const visibleTools = useMemo(() => {
    let list = categoryTools;
    if (filter === 'favorites') {
      list = list.filter((tool) => isFavorite(tool.slug));
    }
    if (query) {
      const matchedSlugs = new Set(searchTools(query).map((tool) => tool.slug));
      list = list.filter((tool) => matchedSlugs.has(tool.slug));
    }
    return sortTools(list, sort);
  }, [categoryTools, filter, isFavorite, query, sort]);

  const favoriteCountInCategory = categoryTools.filter((tool) => isFavorite(tool.slug)).length;
  const hasConditions = query !== '' || sort !== 'recommended' || filter !== 'all';
  const hasFavoritesGlobally = favoriteTools.length > 0;

  const clearConditions = () => setSearchParams(new URLSearchParams(), { replace: true });

  const emptyTitle = query
    ? filter === 'favorites'
      ? 'お気に入りの中に一致するツールがありません'
      : `「${query}」に一致するツールがありません`
    : 'このカテゴリーのお気に入りはまだありません';
  const emptyDescription = query
    ? '検索語を変えるか、絞り込みを解除して探してみてください。'
    : hasFavoritesGlobally
      ? 'お気に入りに追加したツールのうち、このカテゴリーに属するものはまだありません。ツールカードの星マークから追加できます。'
      : 'ツールカードの星マークを押すと、お気に入りに追加したツールがここに表示されます。';

  return (
    <>
      <header className="page-hero">
        <div className="container">
          <nav className="breadcrumb" aria-label="パンくずリスト">
            <Link to="/">ホーム</Link>
            <ChevronRight size={13} aria-hidden="true" />
            <span>カテゴリー</span>
            <ChevronRight size={13} aria-hidden="true" />
            <span aria-current="page">{category.name}</span>
          </nav>

          <div className="category-hero">
            <span className="tool-icon tool-icon--xl" data-cat={category.id}>
              <ToolIcon name={category.icon} size={30} />
            </span>
            <div className="category-hero-copy">
              <p className="page-kicker">カテゴリー</p>
              <h1 className="page-title">{category.name}</h1>
              <p className="page-lead">{category.description}</p>
              <p className="category-hero-count">{categoryTools.length}種類のツール</p>
            </div>
          </div>
        </div>
      </header>

      <section className="page-body" aria-label={`${category.name}のツール一覧`}>
        <div className="container">
          <h2 className="sr-only">{category.name}のツール一覧</h2>
          <div className="category-controls">
            <div className="search-input-wrap category-search">
              <Search size={17} className="search-input-icon" aria-hidden="true" />
              <label htmlFor="category-search" className="sr-only">
                このカテゴリーのツールを検索
              </label>
              <input
                id="category-search"
                type="search"
                className="input search-input"
                placeholder="このカテゴリーのツールを検索"
                value={rawQuery}
                onChange={(event) => updateParams({ q: event.target.value })}
                autoComplete="off"
                spellCheck={false}
              />
              {rawQuery ? (
                <button
                  type="button"
                  className="search-input-clear"
                  aria-label="検索語を消去"
                  onClick={() => updateParams({ q: null })}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="category-controls-right">
              <SegmentedControl
                options={FILTER_OPTIONS}
                value={filter}
                onChange={(next) => updateParams({ filter: next })}
                ariaLabel="お気に入りで絞り込む"
              />
              <SelectField
                label="並び替え"
                hideLabel
                value={sort}
                onChange={(event) => updateParams({ sort: event.target.value })}
                className="select-field--sort"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectField>
            </div>
          </div>

          <div className="category-result-bar">
            <p className="category-result-count" aria-live="polite">
              {visibleTools.length}件のツール
              {visibleTools.length !== categoryTools.length ? <span>（全{categoryTools.length}件）</span> : null}
            </p>
            {filter === 'favorites' ? (
              <span className="category-result-note">
                <Star size={13} fill="currentColor" aria-hidden="true" />
                お気に入り {favoriteCountInCategory}件
              </span>
            ) : null}
            {hasConditions ? (
              <button type="button" className="text-btn category-reset" onClick={clearConditions}>
                <RotateCcw size={14} aria-hidden="true" />
                条件をクリア
              </button>
            ) : null}
          </div>

          {visibleTools.length > 0 ? (
            <div className="tool-grid category-tool-grid">
              {visibleTools.map((tool) => (
                <ToolCard key={tool.slug} tool={tool} />
              ))}
            </div>
          ) : (
            <div className="empty-panel">
              <span className="empty-panel-icon" aria-hidden="true">
                <SearchX size={24} />
              </span>
              <h2 className="empty-panel-title">{emptyTitle}</h2>
              <p className="empty-panel-desc">{emptyDescription}</p>
              <div className="empty-panel-actions">
                <Button variant="primary" onClick={clearConditions}>
                  条件をクリア
                </Button>
                <Link to="/#tools" className="btn btn--secondary btn--md">
                  すべてのツールを見る
                </Link>
              </div>
            </div>
          )}

          <section className="related-categories" aria-labelledby="other-categories-title">
            <h2 id="other-categories-title" className="related-categories-title">
              ほかのカテゴリー
            </h2>
            <div className="related-category-list">
              {CATEGORIES.filter((item) => item.id !== categoryId).map((item) => (
                <Link key={item.id} to={`/category/${item.id}`} className="category-pill">
                  <span className="tool-icon tool-icon--xs" data-cat={item.id}>
                    <ToolIcon name={item.icon} size={14} />
                  </span>
                  {item.name}
                </Link>
              ))}
            </div>
          </section>
        </div>
      </section>
    </>
  );
}

export default function CategoryPage() {
  const { categoryId } = useParams();

  if (!categoryId || !isCategoryId(categoryId)) {
    return <NotFoundPage />;
  }

  return <CategoryView categoryId={categoryId} />;
}
