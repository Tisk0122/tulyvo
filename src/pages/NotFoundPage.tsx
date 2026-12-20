import { ArrowRight, SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';

export default function NotFoundPage() {
  usePageMeta({
    title: 'ページが見つかりません | Tulyvo',
    description: 'お探しのページは見つかりませんでした。Tulyvo（トゥリーヴォ）のトップページからツールを探せます。',
  });

  return (
    <div className="not-found">
      <div className="container not-found-inner">
        <span className="not-found-code" aria-hidden="true" />
        <span className="not-found-icon" aria-hidden="true">
          <SearchX size={26} />
        </span>
        <h1 className="not-found-title">ページが見つかりません</h1>
        <p className="not-found-desc">
          URLが間違っているか、ページが移動または削除された可能性があります。トップページから、使いたいツールを探してください。
        </p>
        <div className="not-found-actions">
          <Link to="/" className="btn btn--primary btn--md">
            トップページへ
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link to="/#tools" className="btn btn--secondary btn--md">
            ツール一覧を見る
          </Link>
        </div>
      </div>
    </div>
  );
}
