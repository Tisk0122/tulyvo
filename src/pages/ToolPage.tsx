import { ArrowUpRight, ChevronRight, ShieldCheck, Star } from 'lucide-react';
import { Suspense, useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Spinner } from '../components/ui';
import { ToolIcon } from '../components/ToolIcon';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../context/ToastContext';
import { getCategory } from '../data/categories';
import { getRelatedTools, getTool } from '../data/tools';
import { useJsonLd, usePageMeta } from '../hooks/usePageMeta';
import { TOOL_COMPONENTS } from '../tools/registry';
import NotFoundPage from './NotFoundPage';

function ToolLoading() {
  return (
    <div className="workspace tool-loading" role="status">
      <Spinner label="ツールを読み込んでいます…" />
    </div>
  );
}

export default function ToolPage() {
  const { slug } = useParams();
  const tool = slug ? getTool(slug) : undefined;
  const ToolComponent = tool ? TOOL_COMPONENTS[tool.slug] : undefined;
  const { addRecent, isFavorite, toggleFavorite } = useLibrary();
  const { notify } = useToast();

  useEffect(() => {
    if (tool) addRecent(tool.slug);
  }, [tool, addRecent]);

  usePageMeta({
    title: tool ? `${tool.name} | Tulyvo` : 'ページが見つかりません | Tulyvo',
    description: tool?.description ?? 'お探しのページは見つかりませんでした。',
  });

  const jsonLd = useMemo(() => {
    if (!tool) return null;
    return {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: tool.name,
      description: tool.description,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any (Web browser)',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' },
      isPartOf: { '@type': 'WebSite', name: 'Tulyvo', alternateName: 'トゥリーヴォ' },
      inLanguage: 'ja',
    };
  }, [tool]);

  useJsonLd('tool-structured-data', jsonLd);

  if (!tool || !ToolComponent) {
    return <NotFoundPage />;
  }

  const primaryCategory = getCategory(tool.categories[0]);
  const relatedTools = getRelatedTools(tool.slug, 3);
  const favorite = isFavorite(tool.slug);

  const handleFavorite = () => {
    toggleFavorite(tool.slug);
    notify(
      favorite ? `「${tool.name}」をお気に入りから外しました` : `「${tool.name}」をお気に入りに追加しました`,
      favorite ? 'info' : 'success',
    );
  };

  return (
    <div className="tool-page">
      <div className="container">
        <nav className="breadcrumb" aria-label="パンくずリスト">
          <Link to="/">ホーム</Link>
          <ChevronRight size={13} aria-hidden="true" />
          <Link to={`/category/${primaryCategory.id}`}>{primaryCategory.name}</Link>
          <ChevronRight size={13} aria-hidden="true" />
          <span aria-current="page">{tool.name}</span>
        </nav>

        <header className="tool-hero">
          <div className="tool-hero-main">
            <span className="tool-icon tool-icon--xl" data-cat={primaryCategory.id}>
              <ToolIcon name={tool.icon} size={30} />
            </span>
            <div className="tool-hero-copy">
              <div className="tool-hero-meta">
                <span className="page-kicker">{primaryCategory.name}</span>
                <span className={`tier-pill tier-pill--${tool.tier}`}>{tool.tier === 'free' ? '無料' : 'Pro'}</span>
                <span className="browser-pill">
                  <ShieldCheck size={13} aria-hidden="true" />
                  ブラウザ内で処理
                </span>
              </div>
              <h1 className="tool-title">{tool.name}</h1>
              <p className="tool-lead">{tool.description}</p>
            </div>
          </div>

          <button
            type="button"
            className={`fav-button ${favorite ? 'is-active' : ''}`.trim()}
            aria-pressed={favorite}
            onClick={handleFavorite}
          >
            <Star size={17} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
            {favorite ? 'お気に入り済み' : 'お気に入りに追加'}
          </button>
        </header>

        <div className="tool-layout">
          <div className="tool-main">
            <Suspense fallback={<ToolLoading />}>
              <ToolComponent />
            </Suspense>
          </div>

          <aside className="tool-aside" aria-label="ツールの補足情報">
            <section className="side-card">
              <h2 className="side-title">使い方</h2>
              <ol className="usage-list">
                {tool.usage.map((step, index) => (
                  <li key={step} className="usage-item">
                    <span className="usage-number" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="side-card">
              <h2 className="side-title">関連ツール</h2>
              <ul className="related-list">
                {relatedTools.map((related) => {
                  const category = getCategory(related.categories[0]);
                  return (
                    <li key={related.slug}>
                      <Link to={`/tools/${related.slug}`} className="related-item">
                        <span className="tool-icon tool-icon--sm" data-cat={category.id}>
                          <ToolIcon name={related.icon} size={16} />
                        </span>
                        <span className="related-copy">
                          <span className="related-name">{related.name}</span>
                          <span className="related-desc">{related.shortDescription}</span>
                        </span>
                        <ArrowUpRight size={15} className="related-arrow" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>

            <div className="privacy-card">
              <span className="privacy-icon" aria-hidden="true">
                <ShieldCheck size={18} />
              </span>
              <div>
                <p className="privacy-title">データはこの端末の中で処理</p>
                <p className="privacy-desc">入力したテキストや画像は、サーバーに送信されません。</p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
