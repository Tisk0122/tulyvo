import {
  ArrowRight,
  ArrowUpRight,
  Clock3,
  FolderOpen,
  ShieldCheck,
  Star,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeroSearch } from '../components/HeroSearch';
import { ToolCard } from '../components/ToolCard';
import { ToolIcon } from '../components/ToolIcon';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../context/ToastContext';
import { CATEGORIES, getCategory } from '../data/categories';
import { TOOLS, TOOL_MAP, getPopularTools, getRecentTools, getToolsByCategory } from '../data/tools';
import { usePageMeta } from '../hooks/usePageMeta';
import type { CategoryId, ToolMeta } from '../types/tool';

interface LibraryPanelProps {
  title: string;
  description: string;
  icon: LucideIcon;
  tools: ToolMeta[];
  emptyTitle: string;
  emptyDescription: string;
  emptyLinkLabel: string;
  showFavoriteToggle?: boolean;
  expanded: boolean;
  onToggle: () => void;
}

function LibraryPanel({
  title,
  description,
  icon: Icon,
  tools,
  emptyTitle,
  emptyDescription,
  emptyLinkLabel,
  showFavoriteToggle = false,
  expanded,
  onToggle,
}: LibraryPanelProps) {
  const { toggleFavorite } = useLibrary();
  const { notify } = useToast();

  const visibleTools = expanded ? tools : tools.slice(0, 4);
  const hiddenCount = tools.length - visibleTools.length;
  const canExpand = tools.length > 4;

  return (
    <section className="library-panel" aria-label={title}>
      <div className="library-panel-head">
        <span className="library-panel-icon" aria-hidden="true">
          <Icon size={18} />
        </span>
        <div className="library-panel-copy">
          <h3 className="library-panel-title">{title}</h3>
          <p className="library-panel-desc">{description}</p>
        </div>
        <span className="library-count">{tools.length}件</span>
      </div>

      {tools.length === 0 ? (
        <div className="library-empty">
          <span className="library-empty-icon" aria-hidden="true">
            <Icon size={20} />
          </span>
          <p className="library-empty-title">{emptyTitle}</p>
          <p className="library-empty-desc">{emptyDescription}</p>
          <Link to="/#tools" className="text-link">
            {emptyLinkLabel}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <ul className="library-list">
            {visibleTools.map((tool) => {
              const category = getCategory(tool.categories[0]);
              return (
                <li key={tool.slug} className="library-item">
                  <span className="tool-icon tool-icon--sm" data-cat={category.id}>
                    <ToolIcon name={tool.icon} size={16} />
                  </span>
                  <div className="library-item-copy">
                    <Link to={`/tools/${tool.slug}`} className="library-item-name">
                      {tool.name}
                    </Link>
                    <span className="library-item-desc">{tool.shortDescription}</span>
                  </div>
                  {showFavoriteToggle ? (
                    <button
                      type="button"
                      className="fav-toggle fav-toggle--small is-active"
                      aria-label={`${tool.name}をお気に入りから外す`}
                      title="お気に入りから外す"
                      onClick={() => {
                        toggleFavorite(tool.slug);
                        notify(`「${tool.name}」をお気に入りから外しました`, 'info');
                      }}
                    >
                      <Star size={15} fill="currentColor" aria-hidden="true" />
                    </button>
                  ) : (
                    <ArrowUpRight size={15} className="library-item-arrow" aria-hidden="true" />
                  )}
                </li>
              );
            })}
          </ul>
          {canExpand ? (
            <button type="button" className="text-btn library-toggle" onClick={onToggle}>
              {expanded ? '折りたたむ' : `すべて表示（残り${hiddenCount}件）`}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}

export default function HomePage() {
  usePageMeta({
    title: 'Tulyvo — Every task, effortlessly.',
    description:
      'Tulyvo（トゥリーヴォ）は、テキスト処理、画像編集、ファイル変換、開発者向けツールをブラウザ内で完結できるオンラインツール集です。Every task, effortlessly. 登録不要ですぐに使えます。',
  });

  const { favoriteTools, recentTools } = useLibrary();
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>('all');
  const [favoritesExpanded, setFavoritesExpanded] = useState(false);
  const [recentExpanded, setRecentExpanded] = useState(false);

  const popularTools = useMemo(() => getPopularTools(4), []);
  const recentAddedTools = useMemo(() => getRecentTools(4), []);
  const filteredTools = useMemo(
    () => (activeCategory === 'all' ? TOOLS : getToolsByCategory(activeCategory)),
    [activeCategory],
  );
  const filteredCategoryName = activeCategory === 'all' ? 'すべてのツール' : getCategory(activeCategory).name;

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="hero-badge">
              <ShieldCheck size={14} aria-hidden="true" />
              登録不要・ブラウザ内で完結
            </span>
            <h1 id="hero-title" className="hero-title">
              面倒な作業を、
              <br />
              <span className="hero-title-accent">もっと簡単に。</span>
            </h1>
            <p className="hero-lead">
              テキスト、画像、データ変換、開発者向けユーティリティまで。必要なツールを、必要なときにすぐ使えるオンラインツール集です。
            </p>
            <HeroSearch />
          </div>

          <div className="hero-stage" aria-label="人気ツールのショートカット">
            <div className="stage-grid" aria-hidden="true" />
            <div className="stage-card">
              <div className="stage-head">
                <span className="stage-kicker">
                  <Zap size={14} aria-hidden="true" />
                  すぐに使えるツール
                </span>
                <span className="stage-count">全18ツール</span>
              </div>
              <ul className="stage-list">
                {popularTools.map((tool, index) => {
                  const category = getCategory(tool.categories[0]);
                  return (
                    <li key={tool.slug}>
                      <Link to={`/tools/${tool.slug}`} className="stage-row">
                        <span className="stage-rank">{String(index + 1).padStart(2, '0')}</span>
                        <span className="tool-icon tool-icon--sm" data-cat={category.id}>
                          <ToolIcon name={tool.icon} size={17} />
                        </span>
                        <span className="stage-row-copy">
                          <span className="stage-row-name">{tool.name}</span>
                          <span className="stage-row-desc">{tool.shortDescription}</span>
                        </span>
                        <ArrowUpRight size={16} className="stage-row-arrow" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <div className="stage-foot">
                <ShieldCheck size={15} aria-hidden="true" />
                <span>入力内容はこの端末の外へ送信されません</span>
              </div>
            </div>

            <div className="stage-chip stage-chip--top" aria-hidden="true">
              <span className="stage-chip-dot" />
              ファイルアップロード不要
            </div>
            <div className="stage-chip stage-chip--bottom" aria-hidden="true">
              <span className="stage-chip-num">18</span>
              <span>種類のツールを収録</span>
            </div>
          </div>
        </div>
      </section>

      <section id="categories" className="section" aria-labelledby="categories-title">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="section-kicker">カテゴリー</p>
              <h2 id="categories-title" className="section-title">
                やりたいことから探す
              </h2>
            </div>
            <p className="section-lead">
              7つのカテゴリーに、18種類のツールを収録しています。目的に近いものから選んでください。
            </p>
          </div>

          <div className="category-grid">
            {CATEGORIES.map((category, index) => {
              const count = getToolsByCategory(category.id).length;
              const highlightTools = category.highlights
                .map((slug) => TOOL_MAP[slug])
                .filter((tool): tool is ToolMeta => Boolean(tool));

              return (
                <Link
                  key={category.id}
                  to={`/category/${category.id}`}
                  className={`category-card ${index === 0 ? 'category-card--featured' : ''}`.trim()}
                >
                  <div className="category-top">
                    <span className="tool-icon tool-icon--lg" data-cat={category.id}>
                      <ToolIcon name={category.icon} size={22} />
                    </span>
                    <span className="category-go">
                      <span className="category-count">{count}ツール</span>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="category-name">{category.name}</h3>
                  <p className="category-desc">{category.description}</p>
                  {index === 0 ? (
                    <div className="category-highlights">
                      {highlightTools.map((tool) => (
                        <span key={tool.slug} className="category-highlight">
                          <ToolIcon name={tool.icon} size={13} />
                          {tool.name}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section section--popular" aria-labelledby="popular-title">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="section-kicker">人気のツール</p>
              <h2 id="popular-title" className="section-title">
                まずはここから
              </h2>
            </div>
            <p className="section-lead">
              よく使われるツールをピックアップしました。カードの星マークから、お気に入りに追加できます。
            </p>
          </div>
          <div className="tool-grid">
            {popularTools.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        </div>
      </section>

      <section className="section section--recent" aria-labelledby="recent-title">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="section-kicker">新着ツール</p>
              <h2 id="recent-title" className="section-title">
                最近追加されたツール
              </h2>
            </div>
            <p className="section-lead">新しく仲間入りしたツールです。画像リサイズやパスワード生成など、日常使いに便利なものを追加しています。</p>
          </div>
          <div className="tool-grid">
            {recentAddedTools.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        </div>
      </section>

      <section className="library-band" aria-labelledby="library-title">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="section-kicker">マイライブラリ</p>
              <h2 id="library-title" className="section-title">
                あなたの作業スペース
              </h2>
            </div>
            <p className="section-lead">
              お気に入りと最近使ったツールは、この端末のブラウザに保存されます。会員登録は不要です。
            </p>
          </div>
          <div className="library-grid">
            <LibraryPanel
              title="お気に入り"
              description="よく使うツールを登録しておけます。"
              icon={Star}
              tools={favoriteTools}
              emptyTitle="お気に入りはまだありません"
              emptyDescription="ツールカードの星マークを押すと、ここに表示されます。"
              emptyLinkLabel="ツールを探す"
              showFavoriteToggle
              expanded={favoritesExpanded}
              onToggle={() => setFavoritesExpanded((current) => !current)}
            />
            <LibraryPanel
              title="最近使用したツール"
              description="開いたツールを新しい順に最大8件まで表示します。"
              icon={Clock3}
              tools={recentTools}
              emptyTitle="まだ使ったツールはありません"
              emptyDescription="ツールを開くと、ここに履歴が表示されます。"
              emptyLinkLabel="ツールを探す"
              expanded={recentExpanded}
              onToggle={() => setRecentExpanded((current) => !current)}
            />
          </div>
        </div>
      </section>

      <section id="tools" className="section" aria-labelledby="tools-title">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="section-kicker">すべてのツール</p>
              <h2 id="tools-title" className="section-title">
                18のツール一覧
              </h2>
            </div>
            <p className="section-lead">カテゴリーで絞り込んで探せます。すべてのツールを、登録なし・無料で利用できます。</p>
          </div>

          <div className="filter-bar" role="group" aria-label="カテゴリーで絞り込む">
            <button
              type="button"
              className={`filter-chip ${activeCategory === 'all' ? 'is-active' : ''}`.trim()}
              aria-pressed={activeCategory === 'all'}
              onClick={() => setActiveCategory('all')}
            >
              すべて
              <span className="filter-chip-count">{TOOLS.length}</span>
            </button>
            {CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                className={`filter-chip ${activeCategory === category.id ? 'is-active' : ''}`.trim()}
                aria-pressed={activeCategory === category.id}
                onClick={() => setActiveCategory(category.id)}
              >
                {category.shortName}
                <span className="filter-chip-count">{getToolsByCategory(category.id).length}</span>
              </button>
            ))}
          </div>

          <p className="filter-summary" aria-live="polite">
            {filteredCategoryName}：{filteredTools.length}件
          </p>

          <div className="tool-grid">
            {filteredTools.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        </div>
      </section>

      <section className="home-closing" aria-label="Tulyvoについて">
        <div className="container">
          <div className="closing-card">
            <span className="closing-icon" aria-hidden="true">
              <FolderOpen size={22} />
            </span>
            <div className="closing-copy">
              <h2 className="closing-title">Every task, effortlessly.</h2>
              <p className="closing-desc">
                必要なツールを、必要なときに。Tulyvo（トゥリーヴォ）は、日常のちょっとした作業をブラウザだけで終わらせるためのツール集です。アカウントを作らずに、今すぐ使えます。
              </p>
            </div>
            <Link to="/#tools" className="btn btn--primary btn--md closing-btn">
              ツール一覧へ
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
