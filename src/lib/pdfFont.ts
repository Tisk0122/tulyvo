import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { PDFFont } from 'pdf-lib';

/**
 * @pdf-lib/fontkit 1.1.1 の TrueType サブセットは、字形データが奇数バイト長だと位置表（loca）が
 * ずれて一部の文字が表示されなくなる。字形データを偶数バイトにそろえる修正を実行時に適用する。
 */
let subsetPatchState: 'unknown' | 'applied' | 'unavailable' = 'unknown';

function ensureTtfSubsetPatch(fontBytes: Uint8Array): boolean {
  if (subsetPatchState !== 'unknown') return subsetPatchState === 'applied';
  try {
    const probeFont = fontkit.create(fontBytes as unknown as Parameters<typeof fontkit.create>[0]);
    const probeSubset = probeFont.createSubset() as unknown as {
      glyf?: unknown[];
      offset?: number;
      _addGlyph?: (glyphId: number) => number;
    };
    const proto = Object.getPrototypeOf(probeSubset) as {
      _addGlyph?: (this: { glyf?: unknown[]; offset?: number }, glyphId: number) => number;
    } | null;
    if (proto && typeof proto._addGlyph === 'function' && Array.isArray(probeSubset.glyf)) {
      const original = proto._addGlyph;
      proto._addGlyph = function patchedAddGlyph(this: { glyf?: unknown[]; offset?: number }, glyphId: number) {
        const result = original.call(this, glyphId);
        const glyf = this.glyf;
        if (glyf && glyf.length > 0) {
          const last = glyf[glyf.length - 1] as { length: number; constructor: new (size: number) => { set: (source: unknown) => void } };
          if (last && last.length % 2 === 1) {
            const Padded = last.constructor;
            const padded = new Padded(last.length + 1);
            padded.set(last);
            glyf[glyf.length - 1] = padded;
            if (typeof this.offset === 'number') this.offset += 1;
          }
        }
        return result;
      };
      subsetPatchState = 'applied';
    } else {
      subsetPatchState = 'unavailable';
    }
  } catch {
    subsetPatchState = 'unavailable';
  }
  return subsetPatchState === 'applied';
}

/** PDFに埋め込む日本語フォント（SIL Open Font License 1.1） */
export const JAPANESE_FONT_NAME = 'Noto Sans JP';
export const JAPANESE_FONT_PATH = 'fonts/NotoSansJP-Regular.ttf';

/** WinAnsi（標準フォント）で表現できる追加記号 */
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'.split(''));

export function isWinAnsiChar(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  if (cp >= 0x20 && cp <= 0x7e) return true;
  if (cp >= 0xa0 && cp <= 0xff) return true;
  if (ch === '\t') return true;
  return WIN_ANSI_EXTRA.has(ch);
}

/** 標準フォントで描画できない文字（日本語など）を含むか。 */
export function hasNonStandardChars(text: string): boolean {
  for (const ch of text) {
    if (ch === '\n' || ch === '\r') continue;
    if (!isWinAnsiChar(ch)) return true;
  }
  return false;
}

/** Noto Sans JP がカバーする主な文字範囲（同期チェック用の目安） */
const SUPPORTED_RANGES: [number, number][] = [
  [0x0000, 0x024f],
  [0x2000, 0x206f],
  [0x2190, 0x21ff],
  [0x2200, 0x22ff],
  [0x2460, 0x24ff],
  [0x2500, 0x26ff],
  [0x3000, 0x30ff],
  [0x31f0, 0x31ff],
  [0x4e00, 0x9fff],
  [0xff00, 0xffef],
];

/** 入力時に即座に案内できる、明らかに対応外の文字（絵文字など）を探す。 */
export function findUnsupportedPreviewChars(text: string): string[] {
  const found = new Set<string>();
  for (const ch of text) {
    if (ch === '\n' || ch === '\r' || ch === '\t' || ch === ' ') continue;
    if (isWinAnsiChar(ch)) continue;
    const cp = ch.codePointAt(0) ?? 0;
    const covered = SUPPORTED_RANGES.some(([start, end]) => cp >= start && cp <= end);
    if (!covered) found.add(ch);
  }
  return Array.from(found);
}

export function validateOverlayTextSupport(text: string): string | null {
  const unsupported = findUnsupportedPreviewChars(text);
  if (unsupported.length === 0) return null;
  const shown = unsupported.slice(0, 8).join(' ');
  return `次の文字はPDFに描画できません: ${shown}${unsupported.length > 8 ? ' ほか' : ''}。絵文字や一部の特殊文字は使用できません。別の文字に変更してください。`;
}

type FontLoader = () => Promise<Uint8Array>;

let customLoader: FontLoader | null = null;
let fontBytesPromise: Promise<Uint8Array> | null = null;

async function defaultFontLoader(): Promise<Uint8Array> {
  const url = `${import.meta.env.BASE_URL}${JAPANESE_FONT_PATH}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** フォントの読み込み元を差し替える（テスト用）。nullで既定の取得方法に戻す。 */
export function setJapaneseFontLoader(loader: FontLoader | null): void {
  customLoader = loader;
  fontBytesPromise = null;
}

/**
 * 日本語フォントを必要なときだけ読み込む。
 * フォントファイルは大きいため、日本語を含むテキストを描画するまで取得しない。
 */
export function loadJapaneseFontBytes(): Promise<Uint8Array> {
  if (!fontBytesPromise) {
    const loader = customLoader ?? defaultFontLoader;
    fontBytesPromise = loader().catch((caught: unknown) => {
      fontBytesPromise = null;
      throw new Error('日本語フォント（Noto Sans JP）を読み込めませんでした。通信状態を確認して、もう一度お試しください。', {
        cause: caught,
      });
    });
  }
  return fontBytesPromise;
}

export interface EmbeddedTextFont {
  font: PDFFont;
  kind: 'standard' | 'japanese';
}

/**
 * テキストに含まれる文字に応じて、標準フォントまたは日本語フォント（サブセット埋め込み）を使う。
 * 対応していない文字は描画前に分かりやすいエラーで知らせる。
 */
export async function embedPdfTextFont(doc: PDFDocument, text: string): Promise<EmbeddedTextFont> {
  if (!hasNonStandardChars(text)) {
    return { font: await doc.embedFont(StandardFonts.Helvetica), kind: 'standard' };
  }
  const previewIssue = validateOverlayTextSupport(text);
  if (previewIssue) throw new Error(previewIssue);
  const bytes = await loadJapaneseFontBytes();
  doc.registerFontkit(fontkit);
  // サブセットで埋め込む。修正を適用できない環境では、字の欠けを避けるため全体を埋め込む。
  const subset = ensureTtfSubsetPatch(bytes);
  let font: PDFFont;
  try {
    font = await doc.embedFont(bytes, { subset });
  } catch (caught) {
    throw new Error('日本語フォントをPDFに埋め込めませんでした。PDFの内容を確認して、もう一度お試しください。', {
      cause: caught,
    });
  }
  const charset = new Set(font.getCharacterSet());
  const missing: string[] = [];
  for (const ch of text) {
    if (ch === '\r' || ch === '\n' || ch === '\t') continue;
    const cp = ch.codePointAt(0) ?? 0;
    if (!charset.has(cp) && !missing.includes(ch)) missing.push(ch);
  }
  if (missing.length > 0) {
    throw new Error(
      `次の文字は日本語フォント（${JAPANESE_FONT_NAME}）に含まれていないため描画できません: ${missing.slice(0, 8).join(' ')}${missing.length > 8 ? ' ほか' : ''}。別の文字に変更してください。`,
    );
  }
  return { font, kind: 'japanese' };
}

/** 入力中に実際のフォントで対応文字を確認する（フォントは一度だけ読み込む）。 */
export async function checkTextSupportWithJapaneseFont(text: string): Promise<string | null> {
  const previewIssue = validateOverlayTextSupport(text);
  if (previewIssue) return previewIssue;
  if (!hasNonStandardChars(text) || !text.trim()) return null;
  const doc = await PDFDocument.create();
  try {
    await embedPdfTextFont(doc, text);
    return null;
  } catch (caught) {
    return caught instanceof Error ? caught.message : '文字の対応を確認できませんでした。';
  }
}
