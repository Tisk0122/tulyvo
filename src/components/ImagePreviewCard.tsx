import type { ReactNode } from 'react';

interface ImagePreviewCardProps {
  label: string;
  src: string | null;
  alt: string;
  meta: string;
  badge?: ReactNode;
  badgeTone?: 'neutral' | 'success' | 'warning' | 'accent';
}

export function ImagePreviewCard({
  label,
  src,
  alt,
  meta,
  badge,
  badgeTone = 'neutral',
}: ImagePreviewCardProps) {
  return (
    <figure className="preview-card">
      <div className="preview-card-head">
        <span className="preview-card-label">{label}</span>
        {badge ? <span className={`preview-badge preview-badge--${badgeTone}`}>{badge}</span> : null}
      </div>
      <div className="preview-stage">
        {src ? <img src={src} alt={alt} className="preview-image" /> : <span className="preview-empty">プレビューなし</span>}
      </div>
      <figcaption className="preview-meta">{meta}</figcaption>
    </figure>
  );
}
