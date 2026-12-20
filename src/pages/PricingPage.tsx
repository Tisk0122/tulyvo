import { ArrowRight, Check, Clock3, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PLANS } from '../data/plans';
import { usePageMeta } from '../hooks/usePageMeta';

export default function PricingPage() {
  usePageMeta({
    title: '料金プラン | Tulyvo',
    description:
      'Tulyvo（トゥリーヴォ）の料金プラン。現在は18種類すべてのツールを無料で利用できます。Proプランは将来の提供に向けて準備中です。',
  });

  return (
    <div className="pricing-page">
      <div className="container">
        <header className="pricing-hero">
          <p className="page-kicker">料金プラン</p>
          <h1 className="pricing-title">シンプルに、使えるほどに。</h1>
          <p className="page-lead">
            現在、Tulyvoの18種類のツールはすべて無料で利用できます。Proプランは、これからの提供に向けて準備中です。
          </p>
        </header>

        <div className="pricing-notice" role="note">
          <Info size={18} aria-hidden="true" />
          <div>
            <p className="pricing-notice-title">現在、決済機能はありません</p>
            <p className="pricing-notice-desc">
              有料プランの購入や事前登録は受け付けていません。Proプランは将来の提供予定であり、料金と機能は変更される可能性があります。
            </p>
          </div>
        </div>

        <div className="plan-grid">
          {PLANS.map((plan) => (
            <article
              key={plan.id}
              className={`plan-card ${plan.available ? 'plan-card--current' : 'plan-card--planned'}`}
              aria-labelledby={`plan-${plan.id}-name`}
            >
              <div className="plan-head">
                <div>
                  <h2 id={`plan-${plan.id}-name`} className="plan-name">
                    {plan.name}
                  </h2>
                  <p className="plan-tagline">{plan.tagline}</p>
                </div>
                <span
                  className={`plan-status ${plan.available ? 'plan-status--available' : 'plan-status--planned'}`}
                >
                  {plan.available ? <Check size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />}
                  {plan.statusLabel}
                </span>
              </div>

              <div className="plan-price">
                <span className="plan-price-value">{plan.priceLabel}</span>
                <span className="plan-price-note">{plan.priceNote}</span>
              </div>

              {plan.available ? (
                <Link to="/#tools" className="btn btn--primary btn--md plan-cta">
                  {plan.ctaLabel}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              ) : (
                <button type="button" className="btn btn--secondary btn--md plan-cta" disabled>
                  {plan.ctaLabel}
                </button>
              )}

              <div className="plan-divider" />

              <p className="plan-feature-heading">
                {plan.available ? 'Freeプランに含まれるもの' : 'Proプランで予定している機能'}
              </p>
              <ul className="plan-features">
                {plan.features.map((feature) => (
                  <li key={feature.label} className={`plan-feature ${feature.available ? 'is-included' : 'is-planned'}`}>
                    <span className="plan-check" aria-hidden="true">
                      {feature.available ? <Check size={14} /> : <Clock3 size={13} />}
                    </span>
                    <span>{feature.label}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <section className="pricing-notes" aria-labelledby="pricing-notes-title">
          <h2 id="pricing-notes-title" className="pricing-notes-title">
            プラン設計について
          </h2>
          <div className="pricing-notes-grid">
            <div className="pricing-note-card">
              <h3>Free</h3>
              <p>
                テキスト処理、基本的な変換、画像の圧縮・形式変換・リサイズ、一般的な開発者向け機能を、登録なしで利用できます。お気に入りと最近使ったツールは、この端末のブラウザに保存されます。
              </p>
            </div>
            <div className="pricing-note-card">
              <h3>
                Pro <span className="pricing-note-tag">提供予定</span>
              </h3>
              <p>
                複数ファイルの一括処理、高度な一括処理とカスタマイズ、作業履歴のクラウド保存、高度なデータ処理、Pro専用ツールなどを予定しています。提供時期と料金は未定です。
              </p>
            </div>
          </div>
        </section>

        <div className="pricing-bottom-cta">
          <p>まずは無料のツールから。</p>
          <Link to="/#tools" className="text-link">
            ツール一覧を見る
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
