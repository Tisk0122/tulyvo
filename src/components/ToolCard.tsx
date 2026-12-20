import { ArrowUpRight, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLibrary } from '../context/LibraryContext';
import { useToast } from '../context/ToastContext';
import { getCategory } from '../data/categories';
import type { ToolMeta } from '../types/tool';
import { ToolIcon } from './ToolIcon';

export function ToolCard({ tool }: { tool: ToolMeta }) {
  const { isFavorite, toggleFavorite } = useLibrary();
  const { notify } = useToast();
  const favorite = isFavorite(tool.slug);
  const primaryCategory = getCategory(tool.categories[0]);

  const handleFavorite = () => {
    toggleFavorite(tool.slug);
    notify(
      favorite ? `「${tool.name}」をお気に入りから外しました` : `「${tool.name}」をお気に入りに追加しました`,
      favorite ? 'info' : 'success',
    );
  };

  return (
    <article className="tool-card">
      <div className="card-head">
        <span className="tool-icon" data-cat={primaryCategory.id}>
          <ToolIcon name={tool.icon} size={21} />
        </span>
        <button
          type="button"
          className={`fav-toggle ${favorite ? 'is-active' : ''}`.trim()}
          aria-pressed={favorite}
          aria-label={favorite ? `${tool.name}をお気に入りから外す` : `${tool.name}をお気に入りに追加`}
          title={favorite ? 'お気に入りから外す' : 'お気に入りに追加'}
          onClick={handleFavorite}
        >
          <Star size={17} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>

      <div className="card-content">
        <div className="card-meta">
          <span className="card-category">{primaryCategory.name}</span>
          {tool.tier === 'pro' ? <span className="badge badge--pro">Pro</span> : null}
        </div>
        <h3 className="card-title">
          <Link to={`/tools/${tool.slug}`}>{tool.name}</Link>
        </h3>
        <p className="card-desc">{tool.shortDescription}</p>
      </div>

      <div className="card-foot">
        <span className="card-open">
          開く
          <ArrowUpRight size={15} aria-hidden="true" />
        </span>
        {tool.tier === 'free' ? <span className="tier-label">無料</span> : null}
      </div>
    </article>
  );
}
