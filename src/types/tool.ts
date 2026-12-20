import type { ToolIconName } from '../components/ToolIcon';

export type CategoryId = 'text' | 'image' | 'file' | 'developer' | 'data' | 'design' | 'daily' | 'pdf';

export type ToolTier = 'free' | 'pro';

export interface Category {
  id: CategoryId;
  name: string;
  shortName: string;
  description: string;
  icon: ToolIconName;
  /** カテゴリーカードの見出しに使う、代表的なツールのスラッグ */
  highlights: string[];
}

export interface ToolMeta {
  slug: string;
  name: string;
  /** カードや検索結果に出す一行の説明 */
  shortDescription: string;
  /** ツールページと検索エンジン向けの詳しい説明 */
  description: string;
  /** 最初の要素が主カテゴリー。2つ目以降は関連カテゴリーにも表示される */
  categories: CategoryId[];
  keywords: string[];
  icon: ToolIconName;
  tier: ToolTier;
  /** 小さいほど上位に表示する、編集部によるおすすめ順 */
  popularRank?: number;
  /** 新着順の並び替えに使う追加日（YYYY-MM-DD） */
  addedAt: string;
  /** ツールページに表示する使い方の手順 */
  usage: string[];
}
