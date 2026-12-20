import {
  AlignLeft,
  ArrowLeftRight,
  Binary,
  Braces,
  CaseSensitive,
  Clock3,
  Code2,
  Database,
  FileText,
  Fingerprint,
  GitCompareArrows,
  Hash,
  Image,
  ImageDown,
  KeyRound,
  Layers,
  LetterText,
  Link2,
  Palette,
  Pipette,
  QrCode,
  RefreshCw,
  Scaling,
  Table2,
  Type,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';

const ICONS = {
  // カテゴリー
  text: Type,
  image: Image,
  file: ArrowLeftRight,
  developer: Code2,
  data: Database,
  design: Palette,
  daily: Layers,
  // ツール
  characterCount: LetterText,
  textFormatter: AlignLeft,
  caseConverter: CaseSensitive,
  textCompare: GitCompareArrows,
  markdown: FileText,
  json: Braces,
  base64: Binary,
  url: Link2,
  uuid: Fingerprint,
  timestamp: Clock3,
  hash: Hash,
  imageCompress: ImageDown,
  imageConvert: RefreshCw,
  imageResize: Scaling,
  colorPicker: Pipette,
  csvJson: Table2,
  qrCode: QrCode,
  password: KeyRound,
} satisfies Record<string, LucideIcon>;

export type ToolIconName = keyof typeof ICONS;

interface ToolIconProps extends LucideProps {
  name: ToolIconName;
}

export function ToolIcon({ name, ...props }: ToolIconProps) {
  const Icon = ICONS[name];
  return <Icon aria-hidden="true" {...props} />;
}
