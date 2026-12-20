import type { Category, CategoryId } from '../types/tool';

export const CATEGORIES: Category[] = [
  {
    id: 'text',
    name: 'テキスト・文章',
    shortName: 'テキスト',
    description: '文字数の集計から整形、比較、Markdownプレビューまで。文章を整えるためのツールをまとめました。',
    icon: 'text',
    highlights: ['character-count', 'text-formatter', 'markdown-preview'],
  },
  {
    id: 'image',
    name: '画像・写真',
    shortName: '画像',
    description: '画像の圧縮、形式変換、リサイズをブラウザ内で。画質とファイルサイズを手軽に調整できます。',
    icon: 'image',
    highlights: ['image-compress', 'image-convert', 'image-resize'],
  },
  {
    id: 'file',
    name: 'ファイル変換',
    shortName: '変換',
    description: '画像形式やCSV・JSON、Base64など、扱いたい形式へすばやく変換します。',
    icon: 'file',
    highlights: ['image-convert', 'csv-json', 'base64'],
  },
  {
    id: 'developer',
    name: '開発者向け',
    shortName: '開発',
    description: 'JSON、URL、UUID、タイムスタンプ、ハッシュなど、開発中のちょっとした確認や変換に。',
    icon: 'developer',
    highlights: ['json', 'uuid', 'hash'],
  },
  {
    id: 'data',
    name: 'データ処理',
    shortName: 'データ',
    description: 'JSONやCSVの整形・検証・変換。表データとプログラムで扱いやすい形式を行き来できます。',
    icon: 'data',
    highlights: ['csv-json', 'json'],
  },
  {
    id: 'design',
    name: 'カラー・デザイン',
    shortName: 'カラー',
    description: '色を選んでHEX・RGB・HSLを変換・コピー。配色作業やCSSの色指定をスムーズにします。',
    icon: 'design',
    highlights: ['color-picker'],
  },
  {
    id: 'daily',
    name: '日常・便利ツール',
    shortName: '日常',
    description: 'QRコードやパスワードなど、日常的に使える便利なツールをそろえました。',
    icon: 'daily',
    highlights: ['qr-code', 'password'],
  },
  {
    id: 'pdf',
    name: 'PDF・ドキュメント',
    shortName: 'PDF',
    description: 'PDFの結合・分割・ページ編集・変換・圧縮・メタデータ確認・プレビューまで、ブラウザ内で処理します。',
    icon: 'file',
    highlights: ['pdf-merge', 'pdf-split', 'pdf-preview'],
  },
];

export const CATEGORY_MAP: Record<CategoryId, Category> = Object.fromEntries(
  CATEGORIES.map((category) => [category.id, category]),
) as Record<CategoryId, Category>;

export function isCategoryId(value: string): value is CategoryId {
  return value in CATEGORY_MAP;
}

export function getCategory(id: CategoryId): Category {
  return CATEGORY_MAP[id];
}
