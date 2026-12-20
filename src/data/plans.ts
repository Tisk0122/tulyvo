export interface PlanFeature {
  label: string;
  /** 現在の Free プランで利用できるか。Pro の予定機能は false */
  available: boolean;
}

export interface Plan {
  id: 'free' | 'pro';
  name: string;
  priceLabel: string;
  priceNote: string;
  tagline: string;
  /** 現在購入・申し込みができるか。決済機能は未実装のため Pro は false */
  available: boolean;
  statusLabel: string;
  ctaLabel: string;
  features: PlanFeature[];
}

export const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    priceLabel: '¥0',
    priceNote: '登録不要・ずっと無料',
    tagline: '日常使いに必要な基本機能を、登録なしですぐに。',
    available: true,
    statusLabel: '現在利用可能',
    ctaLabel: '無料のツールを使う',
    features: [
      { label: '18種類の基本ツール', available: true },
      { label: 'テキスト処理・基本的な変換', available: true },
      { label: '基本的な画像処理（圧縮・変換・リサイズ）', available: true },
      { label: '一般的な開発者向け機能', available: true },
      { label: 'お気に入りと最近使ったツールの保存（この端末内）', available: true },
      { label: 'ブラウザ内で完結する処理', available: true },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    priceLabel: '未定',
    priceNote: '提供時期・料金は未定',
    tagline: '業務やチームでの利用に、より高度な処理と保存機能を。',
    available: false,
    statusLabel: '提供予定',
    ctaLabel: '提供開始までお待ちください',
    features: [
      { label: '複数ファイルの一括処理', available: false },
      { label: '高度な一括処理とカスタマイズ', available: false },
      { label: '作業履歴のクラウド保存', available: false },
      { label: '高度なデータ処理', available: false },
      { label: 'Pro専用ツール', available: false },
      { label: '優先サポート', available: false },
    ],
  },
];
