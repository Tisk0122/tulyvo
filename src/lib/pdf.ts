import { PDFDocument, degrees, rgb, PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFRef } from 'pdf-lib';
import type { PDFEmbeddedPage, PDFFont, PDFPage } from 'pdf-lib';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { buildPageNumberLabel, clampNumber, hexToRgb01, normalizeRotation } from './pdfRanges';
import { embedPdfTextFont } from './pdfFont';
import { decodeImageFile, detectImageType, renderImage, validateImageFile } from './image';

export const MAX_PDF_FILE_BYTES = 150 * 1024 * 1024;
export const MM_TO_PT = 72 / 25.4;
export const A4_SIZE = { width: 595.28, height: 841.89 };
export const LETTER_SIZE = { width: 612, height: 792 };

export type PdfPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export const PDF_POSITIONS: { value: PdfPosition; label: string }[] = [
  { value: 'top-left', label: '左上' },
  { value: 'top-center', label: '上中央' },
  { value: 'top-right', label: '右上' },
  { value: 'middle-left', label: '左中央' },
  { value: 'center', label: '中央' },
  { value: 'middle-right', label: '右中央' },
  { value: 'bottom-left', label: '左下' },
  { value: 'bottom-center', label: '下中央' },
  { value: 'bottom-right', label: '右下' },
];

export type PdfMetadataField = 'title' | 'author' | 'subject' | 'keywords' | 'creator' | 'producer' | 'dates';

export const PDF_METADATA_FIELDS: { value: PdfMetadataField; label: string; infoKeys: string[] }[] = [
  { value: 'title', label: 'タイトル', infoKeys: ['Title'] },
  { value: 'author', label: '作成者', infoKeys: ['Author'] },
  { value: 'subject', label: '件名（サブジェクト）', infoKeys: ['Subject'] },
  { value: 'keywords', label: 'キーワード', infoKeys: ['Keywords'] },
  { value: 'creator', label: '作成ソフト', infoKeys: ['Creator'] },
  { value: 'producer', label: 'PDF作成エンジン', infoKeys: ['Producer'] },
  { value: 'dates', label: '作成日時・更新日時', infoKeys: ['CreationDate', 'ModDate'] },
];

export interface PdfPageInfo {
  /** 1始まりのページ番号 */
  pageNumber: number;
  /** 回転前のMediaBoxの幅（pt） */
  width: number;
  height: number;
  rotation: number;
  sizeLabel: string;
}

export interface PdfInfo {
  fileName: string;
  fileSize: number;
  pageCount: number;
  pdfVersion: string;
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDate: Date | null;
  modificationDate: Date | null;
  encrypted: boolean;
  pages: PdfPageInfo[];
}

/* -------------------------------------------------------------------------- */
/* Validation & loading                                                       */
/* -------------------------------------------------------------------------- */

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export function validatePdfFile(file: File): string | null {
  if (!isPdfFile(file)) return 'PDFファイルを選択してください。';
  if (file.size === 0) return 'ファイルが空です。別のPDFファイルを選択してください。';
  if (file.size > MAX_PDF_FILE_BYTES) {
    return 'PDFファイルが大きすぎます。150MB以下のファイルを選択してください。';
  }
  return null;
}

function hasPdfHeader(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 1024);
  for (let i = 0; i <= limit - 5; i += 1) {
    if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46 && bytes[i + 4] === 0x2d) {
      return true;
    }
  }
  return false;
}

export function assertPdfHeader(bytes: Uint8Array): void {
  if (bytes.length === 0) throw new Error('ファイルが空です。別のPDFファイルを選択してください。');
  if (!hasPdfHeader(bytes)) throw new Error('PDFファイルではないか、ファイルが破損しています。PDFファイルを選択してください。');
}

export function getPdfVersion(bytes: Uint8Array): string {
  const limit = Math.min(bytes.length, 1024);
  for (let i = 0; i <= limit - 8; i += 1) {
    if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46 && bytes[i + 4] === 0x2d) {
      const major = String.fromCharCode(bytes[i + 5]);
      const dot = String.fromCharCode(bytes[i + 6]);
      const minor = String.fromCharCode(bytes[i + 7]);
      if (/\d/.test(major) && dot === '.' && /\d/.test(minor)) return `${major}.${minor}`;
    }
  }
  return '不明';
}

function mapPdfLibraryError(caught: unknown): string {
  const name = caught instanceof Error ? caught.name : '';
  const message = caught instanceof Error ? caught.message : String(caught ?? '');
  if (name === 'EncryptedPDFError' || /encrypted/i.test(message)) {
    return 'このPDFは暗号化またはパスワード保護されています。現在のTulyvoでは解除に対応していないため、処理できません。';
  }
  if (/No PDF header|Invalid PDF|Failed to parse|Expected|xref|trailer|No catalog|Invalid object|object ref/i.test(message)) {
    return 'PDFファイルを読み込めませんでした。ファイルが破損している可能性があります。';
  }
  return 'PDFファイルを読み込めませんでした。ファイルが破損していないか確認してください。';
}

export async function loadPdfDocument(bytes: Uint8Array): Promise<PDFDocument> {
  assertPdfHeader(bytes);
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (caught) {
    throw new Error(mapPdfLibraryError(caught), { cause: caught });
  }
  let pageCount: number;
  try {
    pageCount = doc.getPageCount();
  } catch (caught) {
    throw new Error('PDFファイルを読み込めませんでした。ファイルが破損している可能性があります。', { cause: caught });
  }
  if (pageCount === 0) {
    throw new Error('PDFファイルを読み込めませんでした。ページが見つからないか、ファイルが破損している可能性があります。');
  }
  return doc;
}

export async function readPdfFile(file: File): Promise<Uint8Array> {
  const issue = validatePdfFile(file);
  if (issue) throw new Error(issue);
  const bytes = new Uint8Array(await file.arrayBuffer());
  assertPdfHeader(bytes);
  return bytes;
}

export async function savePdfBlob(doc: PDFDocument, options?: { useObjectStreams?: boolean }): Promise<Blob> {
  try {
    const saved = options ? await doc.save(options) : await doc.save();
    return new Blob([new Uint8Array(saved)], { type: 'application/pdf' });
  } catch (caught) {
    throw new Error('PDFを書き出せませんでした。ファイルサイズが大きすぎる可能性があります。', { cause: caught });
  }
}

export async function blobToBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

/* -------------------------------------------------------------------------- */
/* Info & metadata                                                            */
/* -------------------------------------------------------------------------- */

function safeString(getter: () => string | undefined): string {
  try {
    return getter() ?? '';
  } catch {
    return '';
  }
}

function safeDate(getter: () => Date | undefined): Date | null {
  try {
    const value = getter();
    if (!value || Number.isNaN(value.getTime())) return null;
    return value;
  } catch {
    return null;
  }
}

export function formatPdfDate(date: Date | null): string {
  if (!date) return '未設定';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function pageSizeLabel(width: number, height: number): string {
  const shortSide = Math.min(width, height);
  const longSide = Math.max(width, height);
  const known: { name: string; short: number; long: number }[] = [
    { name: 'A3', short: 841.89, long: 1190.55 },
    { name: 'A4', short: 595.28, long: 841.89 },
    { name: 'A5', short: 419.53, long: 595.28 },
    { name: 'B4', short: 728.5, long: 1031.8 },
    { name: 'B5', short: 515.9, long: 728.5 },
    { name: 'Letter', short: 612, long: 792 },
    { name: 'Legal', short: 612, long: 1008 },
    { name: 'はがき', short: 283.46, long: 419.53 },
  ];
  const match = known.find((entry) => Math.abs(entry.short - shortSide) <= 3 && Math.abs(entry.long - longSide) <= 3);
  return match ? match.name : '独自サイズ';
}

export function buildPdfInfo(doc: PDFDocument, bytes: Uint8Array, file?: { name: string; size: number }): PdfInfo {
  const pages: PdfPageInfo[] = doc.getPages().map((page, index) => {
    const { width, height } = page.getSize();
    return {
      pageNumber: index + 1,
      width,
      height,
      rotation: normalizeRotation(page.getRotation().angle),
      sizeLabel: pageSizeLabel(width, height),
    };
  });
  return {
    fileName: file?.name ?? 'PDF',
    fileSize: file?.size ?? bytes.length,
    pageCount: pages.length,
    pdfVersion: getPdfVersion(bytes),
    title: safeString(() => doc.getTitle()),
    author: safeString(() => doc.getAuthor()),
    subject: safeString(() => doc.getSubject()),
    keywords: safeString(() => doc.getKeywords()),
    creator: safeString(() => doc.getCreator()),
    producer: safeString(() => doc.getProducer()),
    creationDate: safeDate(() => doc.getCreationDate()),
    modificationDate: safeDate(() => doc.getModificationDate()),
    encrypted: false,
    pages,
  };
}

export async function inspectPdf(bytes: Uint8Array, file?: { name: string; size: number }): Promise<PdfInfo> {
  const doc = await loadPdfDocument(bytes);
  return buildPdfInfo(doc, bytes, file);
}

export async function openPdfFile(file: File): Promise<{ bytes: Uint8Array; doc: PDFDocument; info: PdfInfo }> {
  const bytes = await readPdfFile(file);
  const doc = await loadPdfDocument(bytes);
  const info = buildPdfInfo(doc, bytes, { name: file.name, size: file.size });
  return { bytes, doc, info };
}

export function stripMetadataFromDoc(doc: PDFDocument): void {
  const infoRef = doc.context.trailerInfo.Info;
  if (infoRef) {
    const info = doc.context.lookup(infoRef);
    if (info instanceof PDFDict) {
      for (const entry of PDF_METADATA_FIELDS) {
        for (const key of entry.infoKeys) info.delete(PDFName.of(key));
      }
      info.delete(PDFName.of('Trapped'));
    }
  }
  try {
    doc.catalog.delete(PDFName.of('Metadata'));
  } catch {
    // XMPメタデータがない場合は何もしない
  }
}

function copyMetadataFields(source: PDFDocument, target: PDFDocument): void {
  const title = safeString(() => source.getTitle());
  if (title) target.setTitle(title);
  const author = safeString(() => source.getAuthor());
  if (author) target.setAuthor(author);
  const subject = safeString(() => source.getSubject());
  if (subject) target.setSubject(subject);
  const keywords = safeString(() => source.getKeywords());
  if (keywords) target.setKeywords([keywords]);
  const creator = safeString(() => source.getCreator());
  if (creator) target.setCreator(creator);
  const producer = safeString(() => source.getProducer());
  if (producer) target.setProducer(producer);
  const created = safeDate(() => source.getCreationDate());
  if (created) target.setCreationDate(created);
  const modified = safeDate(() => source.getModificationDate());
  if (modified) target.setModificationDate(modified);
}

export async function removePdfMetadata(bytes: Uint8Array, fields: PdfMetadataField[] | 'all'): Promise<Blob> {
  const doc = await loadPdfDocument(bytes);
  const keys: string[] =
    fields === 'all'
      ? PDF_METADATA_FIELDS.flatMap((entry) => entry.infoKeys)
      : PDFMetadataFieldList(fields).flatMap((field) => PDF_METADATA_FIELDS.find((entry) => entry.value === field)?.infoKeys ?? []);
  const infoRef = doc.context.trailerInfo.Info;
  if (infoRef) {
    const info = doc.context.lookup(infoRef);
    if (info instanceof PDFDict) {
      for (const key of keys) info.delete(PDFName.of(key));
    }
  }
  try {
    doc.catalog.delete(PDFName.of('Metadata'));
  } catch {
    // XMPメタデータがない場合は何もしない
  }
  return savePdfBlob(doc);
}

function PDFMetadataFieldList(fields: PdfMetadataField[]): PdfMetadataField[] {
  return Array.from(new Set(fields));
}

/* -------------------------------------------------------------------------- */
/* Page assembly & basic page operations                                      */
/* -------------------------------------------------------------------------- */

export interface PageRef {
  bytes: Uint8Array;
  /** 0始まりのページ番号 */
  sourceIndex: number;
  rotationDelta?: number;
}

export async function assemblePdf(refs: PageRef[]): Promise<Blob> {
  if (refs.length === 0) throw new Error('出力するページがありません。');
  const out = await PDFDocument.create();
  const cache = new Map<Uint8Array, PDFDocument>();
  for (const ref of refs) {
    let source = cache.get(ref.bytes);
    if (!source) {
      source = await loadPdfDocument(ref.bytes);
      cache.set(ref.bytes, source);
    }
    if (!Number.isInteger(ref.sourceIndex) || ref.sourceIndex < 0 || ref.sourceIndex >= source.getPageCount()) {
      throw new Error('指定されたページが存在しません。');
    }
    const [page] = await out.copyPages(source, [ref.sourceIndex]);
    if (ref.rotationDelta) {
      const base = page.getRotation().angle;
      page.setRotation(degrees(normalizeRotation(base + ref.rotationDelta)));
    }
    out.addPage(page);
  }
  return savePdfBlob(out);
}

export async function extractPdfPages(bytes: Uint8Array, indices: number[]): Promise<Blob> {
  if (indices.length === 0) throw new Error('抽出するページを1つ以上選択してください。');
  const source = await loadPdfDocument(bytes);
  const total = source.getPageCount();
  for (const index of indices) {
    if (!Number.isInteger(index) || index < 0 || index >= total) {
      throw new Error(`指定されたページが存在しません。このPDFは${total}ページです。`);
    }
  }
  const out = await PDFDocument.create();
  const pages = await out.copyPages(source, indices);
  pages.forEach((page) => out.addPage(page));
  return savePdfBlob(out);
}

export async function rotatePdfPages(bytes: Uint8Array, indices: number[], delta: number): Promise<Blob> {
  if (indices.length === 0) throw new Error('回転するページを1つ以上選択してください。');
  const source = await loadPdfDocument(bytes);
  const pages = source.getPages();
  for (const index of indices) {
    if (!Number.isInteger(index) || index < 0 || index >= pages.length) {
      throw new Error('指定されたページが存在しません。');
    }
    const page = pages[index];
    const base = page.getRotation().angle;
    page.setRotation(degrees(normalizeRotation(base + delta)));
  }
  return savePdfBlob(source);
}

/* -------------------------------------------------------------------------- */
/* Rotation-normalized overlay editing                                        */
/* -------------------------------------------------------------------------- */

type Matrix6 = [number, number, number, number, number, number];

function rotationMatrixFor(angle: number, width: number, height: number): Matrix6 {
  switch (normalizeRotation(angle)) {
    case 90:
      return [0, -1, 1, 0, 0, width];
    case 180:
      return [-1, 0, 0, -1, width, height];
    case 270:
      return [0, 1, -1, 0, height, 0];
    default:
      return [1, 0, 0, 1, 0, 0];
  }
}

async function embedNormalizedPage(
  outDoc: PDFDocument,
  srcPage: PDFPage,
): Promise<{ embedded: PDFEmbeddedPage | null; width: number; height: number }> {
  const { width, height } = srcPage.getSize();
  const angle = normalizeRotation(srcPage.getRotation().angle);
  const swapped = angle === 90 || angle === 270;
  const displayWidth = swapped ? height : width;
  const displayHeight = swapped ? width : height;
  const matrix = rotationMatrixFor(angle, width, height);
  try {
    const embedded = await outDoc.embedPage(srcPage, undefined, matrix);
    return { embedded, width: displayWidth, height: displayHeight };
  } catch {
    return { embedded: null, width: displayWidth, height: displayHeight };
  }
}

function drawNormalizedPage(
  page: PDFPage,
  embedded: PDFEmbeddedPage | null,
  displayWidth: number,
  displayHeight: number,
  target?: { x: number; y: number; width: number; height: number },
): void {
  if (!embedded) return;
  const rect = target ?? { x: 0, y: 0, width: displayWidth, height: displayHeight };
  page.drawPage(embedded, {
    x: rect.x,
    y: rect.y,
    xScale: rect.width / displayWidth,
    yScale: rect.height / displayHeight,
  });
}

async function normalizePdfPages(bytes: Uint8Array): Promise<{ source: PDFDocument; out: PDFDocument; pages: PDFPage[] }> {
  const source = await loadPdfDocument(bytes);
  const out = await PDFDocument.create();
  const pages: PDFPage[] = [];
  for (const srcPage of source.getPages()) {
    const { embedded, width, height } = await embedNormalizedPage(out, srcPage);
    const page = out.addPage([width, height]);
    drawNormalizedPage(page, embedded, width, height);
    pages.push(page);
  }
  return { source, out, pages };
}

function resolveOverlayPageIndices(pages: 'all' | number[], totalPages: number): Set<number> {
  if (pages === 'all') return new Set(Array.from({ length: totalPages }, (_, index) => index));
  const target = new Set<number>();
  for (const pageNumber of pages) {
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > totalPages) {
      throw new Error(`ページ${pageNumber}は存在しません。このPDFは${totalPages}ページです。`);
    }
    target.add(pageNumber - 1);
  }
  if (target.size === 0) throw new Error('適用するページを1つ以上指定してください。');
  return target;
}

function positionCenter(
  position: PdfPosition,
  pageWidth: number,
  pageHeight: number,
  boxWidth: number,
  boxHeight: number,
  margin: number,
): { cx: number; cy: number } {
  const vertical = position.startsWith('top') ? 'top' : position.startsWith('bottom') ? 'bottom' : 'middle';
  const horizontal = position.endsWith('left') ? 'left' : position.endsWith('right') ? 'right' : 'center';
  const cx = horizontal === 'left' ? margin + boxWidth / 2 : horizontal === 'right' ? pageWidth - margin - boxWidth / 2 : pageWidth / 2;
  const cy = vertical === 'top' ? pageHeight - margin - boxHeight / 2 : vertical === 'bottom' ? margin + boxHeight / 2 : pageHeight / 2;
  return { cx, cy };
}

/* -------------------------------------------------------------------------- */
/* Text layout helpers                                                        */
/* -------------------------------------------------------------------------- */

function normalizeTextLines(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').split('\n');
}

/** 1行を最大幅に収まるように折り返す。日本語は文字単位、英語は空白や句読点を優先する。 */
function wrapSingleLineToWidth(raw: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  if (raw === '' || maxWidth <= 0) return [raw];
  if (font.widthOfTextAtSize(raw, fontSize) <= maxWidth) return [raw];
  const chars = Array.from(raw);
  const lines: string[] = [];
  let current: string[] = [];
  let breakAt = -1;
  const measures = (value: string[]) => font.widthOfTextAtSize(value.join(''), fontSize);
  for (const ch of chars) {
    const candidate = [...current, ch];
    if (current.length > 0 && measures(candidate) > maxWidth) {
      if (breakAt > 0 && breakAt <= current.length) {
        lines.push(current.slice(0, breakAt).join(''));
        current = current.slice(breakAt);
        breakAt = -1;
        const next = [...current, ch];
        if (current.length > 0 && measures(next) > maxWidth) {
          lines.push(current.join(''));
          current = [ch];
        } else {
          current = next;
        }
      } else {
        lines.push(current.join(''));
        current = [ch];
        breakAt = -1;
      }
    } else {
      current = candidate;
    }
    if (ch === ' ' || ch === '\u3000' || '、。，．・：；！？）」』】'.includes(ch)) breakAt = current.length;
  }
  if (current.length > 0) lines.push(current.join(''));
  return lines.length > 0 ? lines : [''];
}

interface DrawTextBlockOptions {
  fontSize: number;
  color: ReturnType<typeof rgb>;
  opacity: number;
  rotation: number;
  position: PdfPosition;
  margin: number;
}

/** 複数行テキストを位置・回転・余白に合わせて描画する。ページからはみ出す場合は縮小して収める。 */
function drawTextBlock(page: PDFPage, lines: string[], font: PDFFont, options: DrawTextBlockOptions): void {
  const { width: pageWidth, height: pageHeight } = page.getSize();
  const margin = Math.max(0, options.margin);
  const availableW = Math.max(1, pageWidth - margin * 2);
  const availableH = Math.max(1, pageHeight - margin * 2);
  const lineHeightRatio = 1.25;
  const lineHeightFor = (size: number) => size * lineHeightRatio;
  let fontSize = options.fontSize;
  let widths = lines.map((line) => font.widthOfTextAtSize(line, fontSize));
  let blockWidth = Math.max(1, ...widths);
  let blockHeight = (lines.length - 1) * lineHeightFor(fontSize) + fontSize;
  const rad = (options.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let bboxW = Math.abs(cos) * blockWidth + Math.abs(sin) * blockHeight;
  let bboxH = Math.abs(sin) * blockWidth + Math.abs(cos) * blockHeight;
  const fit = Math.min(1, availableW / Math.max(1, bboxW), availableH / Math.max(1, bboxH));
  if (fit < 1) {
    fontSize = Math.max(0.5, fontSize * fit);
    widths = lines.map((line) => font.widthOfTextAtSize(line, fontSize));
    blockWidth = Math.max(1, ...widths);
    blockHeight = (lines.length - 1) * lineHeightFor(fontSize) + fontSize;
    bboxW = Math.abs(cos) * blockWidth + Math.abs(sin) * blockHeight;
    bboxH = Math.abs(sin) * blockWidth + Math.abs(cos) * blockHeight;
  }
  const { cx, cy } = positionCenter(options.position, pageWidth, pageHeight, bboxW, bboxH, margin);
  const clampedCx = Math.min(pageWidth - margin - bboxW / 2, Math.max(margin + bboxW / 2, cx));
  const clampedCy = Math.min(pageHeight - margin - bboxH / 2, Math.max(margin + bboxH / 2, cy));
  const localCenterX = blockWidth / 2;
  const localCenterY = blockHeight / 2 - fontSize * 0.3;
  const anchorX = clampedCx - (cos * localCenterX - sin * localCenterY);
  const anchorY = clampedCy - (sin * localCenterX + cos * localCenterY);
  const lineHeight = lineHeightFor(fontSize);
  lines.forEach((line, lineIndex) => {
    if (line === '') return;
    const leftPad = (blockWidth - widths[lineIndex]) / 2;
    const ly = -lineIndex * lineHeight;
    const x = anchorX + cos * leftPad - sin * ly;
    const y = anchorY + sin * leftPad + cos * ly;
    page.drawText(line, {
      x,
      y,
      size: fontSize,
      font,
      color: options.color,
      opacity: options.opacity,
      rotate: degrees(options.rotation),
    });
  });
}

export interface PageNumberOptions {
  start: number;
  position: PdfPosition;
  fontSize: number;
  colorHex: string;
  format: 'plain' | 'total' | 'page' | 'page-total' | 'dash' | 'japanese' | 'japanese-total';
  skipFirst: boolean;
  margin: number;
  opacity?: number;
  rotation?: number;
}

export async function addPageNumbers(bytes: Uint8Array, options: PageNumberOptions): Promise<Blob> {
  if (!Number.isInteger(options.start) || options.start < 0) throw new Error('開始番号は0以上の整数で指定してください。');
  if (!Number.isFinite(options.fontSize) || options.fontSize < 4 || options.fontSize > 200) {
    throw new Error('フォントサイズは4〜200で指定してください。');
  }
  const { out, pages } = await normalizePdfPages(bytes);
  const total = pages.length;
  const margin = Math.max(0, options.margin);
  const labels: string[] = [];
  let number = options.start;
  pages.forEach((_, index) => {
    if (options.skipFirst && index === 0) return;
    labels.push(buildPageNumberLabel(number, total, options.format));
    number += 1;
  });
  const { font } = await embedPdfTextFont(out, labels.join('\n'));
  const { r, g, b } = hexToRgb01(options.colorHex);
  const color = rgb(r, g, b);
  const opacity = clampNumber(options.opacity ?? 1, 0, 1);
  const rotation = options.rotation ?? 0;
  let labelIndex = 0;
  pages.forEach((page, index) => {
    if (options.skipFirst && index === 0) return;
    const label = labels[labelIndex];
    labelIndex += 1;
    drawTextBlock(page, [label], font, {
      fontSize: options.fontSize,
      color,
      opacity,
      rotation,
      position: options.position,
      margin,
    });
  });
  return savePdfBlob(out);
}

export interface TextOverlayOptions {
  text: string;
  pages: 'all' | number[];
  position: PdfPosition;
  fontSize: number;
  colorHex: string;
  opacity: number;
  rotation: number;
  margin: number;
  /** ページ幅に合わせて自動で折り返す（既定: true） */
  wrapToPage?: boolean;
}

export async function addTextToPdf(bytes: Uint8Array, options: TextOverlayOptions): Promise<Blob> {
  if (!options.text.trim()) throw new Error('追加するテキストを入力してください。');
  if (!Number.isFinite(options.fontSize) || options.fontSize < 4 || options.fontSize > 300) {
    throw new Error('フォントサイズは4〜300で指定してください。');
  }
  const { out, pages } = await normalizePdfPages(bytes);
  const targets = resolveOverlayPageIndices(options.pages, pages.length);
  const { font } = await embedPdfTextFont(out, options.text);
  const { r, g, b } = hexToRgb01(options.colorHex);
  const color = rgb(r, g, b);
  const opacity = clampNumber(options.opacity, 0, 1);
  const baseLines = normalizeTextLines(options.text);
  const shouldWrap = options.wrapToPage !== false;
  const margin = Math.max(0, options.margin);

  pages.forEach((page, index) => {
    if (!targets.has(index)) return;
    const { width: pageWidth, height: pageHeight } = page.getSize();
    const availableW = Math.max(1, pageWidth - margin * 2);
    const availableH = Math.max(1, pageHeight - margin * 2);
    let wrapWidth = availableW;
    if (shouldWrap) {
      const mod = ((options.rotation % 180) + 180) % 180;
      if (mod > 45 && mod < 135) wrapWidth = availableH;
      else if (mod !== 0) wrapWidth = Math.max(20, Math.min(availableW, availableH) * 0.85);
    }
    const lines = shouldWrap
      ? baseLines.flatMap((line) => wrapSingleLineToWidth(line, font, options.fontSize, wrapWidth))
      : baseLines;
    drawTextBlock(page, lines, font, {
      fontSize: options.fontSize,
      color,
      opacity,
      rotation: options.rotation,
      position: options.position,
      margin,
    });
  });
  return savePdfBlob(out);
}

export interface ImageOverlayOptions {
  imageBytes: Uint8Array;
  mime: 'image/png' | 'image/jpeg';
  pages: 'all' | number[];
  position: PdfPosition;
  widthPercent: number;
  opacity: number;
  rotation: number;
  margin: number;
  /** 画像の下に添える説明テキスト（日本語対応） */
  caption?: string;
  captionFontSize?: number;
  captionColorHex?: string;
  captionOpacity?: number;
}

export async function addImageToPdf(bytes: Uint8Array, options: ImageOverlayOptions): Promise<Blob> {
  if (!(options.widthPercent > 0) || options.widthPercent > 100) {
    throw new Error('画像サイズは1〜100%で指定してください。');
  }
  const caption = options.caption?.trim() ?? '';
  const captionFontSize = options.captionFontSize ?? 12;
  if (caption && (!Number.isFinite(captionFontSize) || captionFontSize < 4 || captionFontSize > 200)) {
    throw new Error('説明テキストのフォントサイズは4〜200で指定してください。');
  }
  const { out, pages } = await normalizePdfPages(bytes);
  const image = options.mime === 'image/jpeg' ? await out.embedJpg(options.imageBytes) : await out.embedPng(options.imageBytes);
  const targets = resolveOverlayPageIndices(options.pages, pages.length);
  const opacity = clampNumber(options.opacity, 0, 1);
  const rad = (options.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const margin = Math.max(0, options.margin);
  let captionFont: PDFFont | null = null;
  let captionColor = rgb(0, 0, 0);
  if (caption) {
    captionFont = (await embedPdfTextFont(out, caption)).font;
    const parsed = hexToRgb01(options.captionColorHex ?? '#000000');
    captionColor = rgb(parsed.r, parsed.g, parsed.b);
  }
  const captionOpacity = clampNumber(options.captionOpacity ?? 1, 0, 1);
  const captionLineHeight = captionFontSize * 1.25;
  const captionGap = 6;

  pages.forEach((page, index) => {
    if (!targets.has(index)) return;
    const { width: pageWidth, height: pageHeight } = page.getSize();
    const availableW = Math.max(1, pageWidth - margin * 2);
    const availableH = Math.max(1, pageHeight - margin * 2);

    // 説明テキストを画像の幅（最大は利用可能幅）に合わせて折り返す
    const desiredImageWidth = (pageWidth * options.widthPercent) / 100;
    let captionLines: string[] = [];
    let captionBlockHeight = 0;
    let captionBlockWidth = 0;
    if (caption && captionFont) {
      const wrapWidth = Math.min(availableW, Math.max(desiredImageWidth, captionFontSize * 2));
      captionLines = normalizeTextLines(caption).flatMap((line) =>
        wrapSingleLineToWidth(line, captionFont as PDFFont, captionFontSize, wrapWidth),
      );
      captionBlockWidth = Math.max(1, ...captionLines.map((line) => (captionFont as PDFFont).widthOfTextAtSize(line, captionFontSize)));
      captionBlockHeight = (captionLines.length - 1) * captionLineHeight + captionFontSize;
      if (captionBlockHeight + captionGap > availableH - 8) {
        throw new Error('説明テキストが長すぎてページに収まりません。文字数を減らすか、フォントサイズを小さくしてください。');
      }
    }

    const extraHeight = captionBlockHeight > 0 ? captionBlockHeight + captionGap : 0;
    const aspect = image.height / image.width;
    let drawWidth = desiredImageWidth;
    let drawHeight = drawWidth * aspect;
    const bboxAt = (w: number, h: number) => ({
      w: Math.abs(cos) * w + Math.abs(sin) * h,
      h: Math.abs(sin) * w + Math.abs(cos) * h,
    });
    let box = bboxAt(drawWidth, drawHeight);
    const fit = Math.min(
      1,
      availableW / Math.max(1, box.w),
      (availableH - extraHeight) / Math.max(1, box.h),
    );
    if (fit < 1) {
      drawWidth *= fit;
      drawHeight *= fit;
      box = bboxAt(drawWidth, drawHeight);
    }
    const combinedW = Math.max(box.w, captionBlockWidth);
    const combinedH = box.h + extraHeight;
    const { cx, cy } = positionCenter(options.position, pageWidth, pageHeight, combinedW, combinedH, margin);
    const clampedCx = Math.min(pageWidth - margin - combinedW / 2, Math.max(margin + combinedW / 2, cx));
    const clampedCy = Math.min(pageHeight - margin - combinedH / 2, Math.max(margin + combinedH / 2, cy));
    const imageCenterY = clampedCy + (combinedH / 2 - box.h / 2);
    const localCenterX = drawWidth / 2;
    const localCenterY = drawHeight / 2;
    const x = clampedCx - (cos * localCenterX - sin * localCenterY);
    const y = imageCenterY - (sin * localCenterX + cos * localCenterY);
    page.drawImage(image, {
      x,
      y,
      width: drawWidth,
      height: drawHeight,
      opacity,
      rotate: degrees(options.rotation),
    });
    if (caption && captionFont && captionLines.length > 0) {
      const captionTop = clampedCy - combinedH / 2 + captionBlockHeight;
      captionLines.forEach((line, lineIndex) => {
        if (line === '') return;
        const lineWidth = captionFont.widthOfTextAtSize(line, captionFontSize);
        page.drawText(line, {
          x: clampedCx - lineWidth / 2,
          y: captionTop - captionFontSize * 0.88 - lineIndex * captionLineHeight,
          size: captionFontSize,
          font: captionFont,
          color: captionColor,
          opacity: captionOpacity,
        });
      });
    }
  });
  return savePdfBlob(out);
}

export interface PageLayoutOptions {
  target: 'keep' | 'a4' | 'letter' | 'custom';
  orientation: 'auto' | 'portrait' | 'landscape';
  marginMm: number;
  customWidthMm?: number;
  customHeightMm?: number;
}

export async function adjustPdfPageLayout(bytes: Uint8Array, options: PageLayoutOptions): Promise<Blob> {
  if (!Number.isFinite(options.marginMm) || options.marginMm < 0 || options.marginMm > 200) {
    throw new Error('余白は0〜200mmで指定してください。');
  }
  if (options.target === 'custom') {
    const customW = options.customWidthMm ?? 0;
    const customH = options.customHeightMm ?? 0;
    if (!(customW >= 10 && customW <= 2000) || !(customH >= 10 && customH <= 2000)) {
      throw new Error('用紙サイズは幅・高さとも10〜2000mmで指定してください。');
    }
  }
  const margin = options.marginMm * MM_TO_PT;
  const source = await loadPdfDocument(bytes);
  const out = await PDFDocument.create();
  for (const srcPage of source.getPages()) {
    const { embedded, width, height } = await embedNormalizedPage(out, srcPage);
    let pageWidth: number;
    let pageHeight: number;
    if (options.target === 'keep') {
      pageWidth = width + margin * 2;
      pageHeight = height + margin * 2;
    } else {
      let base = A4_SIZE;
      if (options.target === 'letter') base = LETTER_SIZE;
      if (options.target === 'custom') {
        base = { width: (options.customWidthMm ?? 0) * MM_TO_PT, height: (options.customHeightMm ?? 0) * MM_TO_PT };
      }
      const landscape = options.orientation === 'landscape' || (options.orientation === 'auto' && width > height);
      const shortSide = Math.min(base.width, base.height);
      const longSide = Math.max(base.width, base.height);
      pageWidth = landscape ? longSide : shortSide;
      pageHeight = landscape ? shortSide : longSide;
    }
    if (pageWidth <= margin * 2 + 1 || pageHeight <= margin * 2 + 1) {
      throw new Error('余白が大きすぎてページの内容を配置できません。余白を小さくしてください。');
    }
    const page = out.addPage([pageWidth, pageHeight]);
    if (options.target === 'keep') {
      drawNormalizedPage(page, embedded, width, height, { x: margin, y: margin, width, height });
    } else {
      const availableW = pageWidth - margin * 2;
      const availableH = pageHeight - margin * 2;
      const scale = Math.min(availableW / width, availableH / height);
      const drawWidth = width * scale;
      const drawHeight = height * scale;
      drawNormalizedPage(page, embedded, width, height, {
        x: (pageWidth - drawWidth) / 2,
        y: (pageHeight - drawHeight) / 2,
        width: drawWidth,
        height: drawHeight,
      });
    }
  }
  return savePdfBlob(out);
}

export async function scalePdfPages(bytes: Uint8Array, scalePercent: number, resizePage: boolean): Promise<Blob> {
  if (!Number.isFinite(scalePercent) || scalePercent < 10 || scalePercent > 400) {
    throw new Error('拡大・縮小率は10〜400%で指定してください。');
  }
  const factor = scalePercent / 100;
  const source = await loadPdfDocument(bytes);
  const out = await PDFDocument.create();
  for (const srcPage of source.getPages()) {
    const { embedded, width, height } = await embedNormalizedPage(out, srcPage);
    if (resizePage) {
      const pageWidth = width * factor;
      const pageHeight = height * factor;
      const page = out.addPage([pageWidth, pageHeight]);
      drawNormalizedPage(page, embedded, width, height, { x: 0, y: 0, width: pageWidth, height: pageHeight });
    } else {
      const page = out.addPage([width, height]);
      const drawWidth = width * factor;
      const drawHeight = height * factor;
      drawNormalizedPage(page, embedded, width, height, {
        x: (width - drawWidth) / 2,
        y: (height - drawHeight) / 2,
        width: drawWidth,
        height: drawHeight,
      });
    }
  }
  return savePdfBlob(out);
}

/* -------------------------------------------------------------------------- */
/* PDF.js rendering                                                           */
/* -------------------------------------------------------------------------- */

let pdfJsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

async function getPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import('pdfjs-dist').then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
      return pdfjs;
    });
  }
  return pdfJsPromise;
}

export async function openPdfJsDocument(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  assertPdfHeader(bytes);
  const pdfjs = await getPdfJs();
  try {
    return await pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
  } catch (caught) {
    const name = caught && typeof caught === 'object' && 'name' in caught ? String((caught as { name?: string }).name) : '';
    const message = caught instanceof Error ? caught.message : '';
    if (name === 'PasswordException' || /password/i.test(message)) {
      throw new Error('このPDFはパスワードで保護されています。現在のTulyvoでは解除に対応していないため、表示・変換できません。', { cause: caught });
    }
    if (name === 'InvalidPDFException' || /invalid pdf|structure|corrupt/i.test(message)) {
      throw new Error('PDFファイルを読み込めませんでした。ファイルが破損している可能性があります。', { cause: caught });
    }
    throw new Error('PDFを表示できませんでした。ファイルが破損していないか確認してください。', { cause: caught });
  }
}

export function destroyPdfJsDocument(doc: PDFDocumentProxy | null | undefined): void {
  if (!doc) return;
  try {
    void doc.loadingTask.destroy();
  } catch {
    // 既に破棄済みの場合は無視
  }
}

export function limitPdfRenderScale(baseWidth: number, baseHeight: number, desiredScale: number): number {
  const maxPixels = 24_000_000;
  const maxDimension = 8192;
  let scale = desiredScale;
  if (baseWidth > 0 && baseWidth * scale > maxDimension) scale = maxDimension / baseWidth;
  if (baseHeight > 0 && baseHeight * scale > maxDimension) scale = Math.min(scale, maxDimension / baseHeight);
  const pixels = baseWidth * baseHeight * scale * scale;
  if (pixels > maxPixels) scale *= Math.sqrt(maxPixels / pixels);
  return Math.max(0.05, scale);
}

export async function renderPdfPageToCanvas(
  page: PDFPageProxy,
  desiredScale: number,
  options?: { rotationDelta?: number; background?: string },
): Promise<HTMLCanvasElement> {
  const rotation = normalizeRotation((page.rotate ?? 0) + (options?.rotationDelta ?? 0));
  const baseViewport = page.getViewport({ scale: 1, rotation });
  const scale = limitPdfRenderScale(baseViewport.width, baseViewport.height, desiredScale);
  const viewport = page.getViewport({ scale, rotation });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('このブラウザではPDFの描画に対応していません。');
  if (options?.background) {
    context.fillStyle = options.background;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  return canvas;
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/* -------------------------------------------------------------------------- */
/* Rasterize PDF -> images / PDF                                              */
/* -------------------------------------------------------------------------- */

export interface PdfToImagesOptions {
  format: 'png' | 'jpeg';
  scale: number;
  quality: number;
  indices?: number[];
  onProgress?: (done: number, total: number) => void;
  isCancelled?: () => boolean;
}

export interface RenderedPdfImage {
  pageNumber: number;
  blob: Blob;
}

export async function pdfToImages(bytes: Uint8Array, options: PdfToImagesOptions): Promise<{ images: RenderedPdfImage[]; cancelled: boolean }> {
  // 先にpdf-libで検証し、暗号化・破損を明確なメッセージにする
  await loadPdfDocument(bytes);
  const doc = await openPdfJsDocument(bytes);
  const images: RenderedPdfImage[] = [];
  let cancelled = false;
  try {
    const indices = options.indices ?? Array.from({ length: doc.numPages }, (_, index) => index);
    const valid = indices.filter((index) => Number.isInteger(index) && index >= 0 && index < doc.numPages);
    if (valid.length === 0) throw new Error('変換するページがありません。');
    for (let i = 0; i < valid.length; i += 1) {
      if (options.isCancelled?.()) {
        cancelled = true;
        break;
      }
      const pageNumber = valid[i] + 1;
      const page = await doc.getPage(pageNumber);
      try {
        const canvas = await renderPdfPageToCanvas(page, options.scale, {
          background: options.format === 'jpeg' ? '#ffffff' : undefined,
        });
        const mime = options.format === 'png' ? 'image/png' : 'image/jpeg';
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, options.quality));
        canvas.width = 0;
        canvas.height = 0;
        if (!blob) throw new Error(`ページ${pageNumber}を画像に変換できませんでした。解像度を下げて再度お試しください。`);
        images.push({ pageNumber, blob });
      } finally {
        page.cleanup();
      }
      options.onProgress?.(i + 1, valid.length);
      await yieldToMain();
    }
    return { images, cancelled };
  } finally {
    await doc.loadingTask.destroy();
  }
}

export interface PdfOptimizeOptions {
  dpi: number;
  quality: number;
  removeMetadata: boolean;
  onProgress?: (done: number, total: number) => void;
  isCancelled?: () => boolean;
}

export interface PdfOptimizeResult {
  blob: Blob | null;
  cancelled: boolean;
  pageCount: number;
}

/**
 * 各ページを指定解像度・画質のJPEGに描画し直し、同じページサイズのPDFにまとめる。
 * 画像中心のPDFでは大きく削減できる一方、テキストは画像になるため選択・検索できなくなる。
 */
export async function optimizePdfByRasterization(bytes: Uint8Array, options: PdfOptimizeOptions): Promise<PdfOptimizeResult> {
  const source = await loadPdfDocument(bytes);
  const pdfjsDoc = await openPdfJsDocument(bytes);
  const out = await PDFDocument.create();
  const total = pdfjsDoc.numPages;
  const dpi = clampNumber(options.dpi, 36, 300);
  const quality = clampNumber(options.quality, 0.1, 1);
  try {
    for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
      if (options.isCancelled?.()) return { blob: null, cancelled: true, pageCount: total };
      const page = await pdfjsDoc.getPage(pageNumber);
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const canvas = await renderPdfPageToCanvas(page, dpi / 72, { background: '#ffffff' });
        const jpegBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
        canvas.width = 0;
        canvas.height = 0;
        if (!jpegBlob) throw new Error(`ページ${pageNumber}を圧縮できませんでした。解像度または画質を下げて再度お試しください。`);
        const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
        const image = await out.embedJpg(jpegBytes);
        const outPage = out.addPage([baseViewport.width, baseViewport.height]);
        outPage.drawImage(image, { x: 0, y: 0, width: baseViewport.width, height: baseViewport.height });
      } finally {
        page.cleanup();
      }
      options.onProgress?.(pageNumber, total);
      await yieldToMain();
    }
    stripMetadataFromDoc(out);
    if (!options.removeMetadata) copyMetadataFields(source, out);
    const blob = await savePdfBlob(out);
    return { blob, cancelled: false, pageCount: total };
  } finally {
    await pdfjsDoc.loadingTask.destroy();
  }
}

/** 高圧縮（ラスタライズ）の仕上がりを確認するため、1ページ目をプレビュー画像にする。 */
export async function renderRasterPreviewPage(
  bytes: Uint8Array,
  options: { dpi: number; quality: number },
): Promise<{ blob: Blob; width: number; height: number }> {
  await loadPdfDocument(bytes);
  const pdfjsDoc = await openPdfJsDocument(bytes);
  try {
    const page = await pdfjsDoc.getPage(1);
    const dpi = clampNumber(options.dpi, 36, 300);
    const quality = clampNumber(options.quality, 0.1, 1);
    const canvas = await renderPdfPageToCanvas(page, dpi / 72, { background: '#ffffff' });
    const width = canvas.width;
    const height = canvas.height;
    let blob: Blob | null = null;
    try {
      blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    }
    if (!blob) throw new Error('プレビューを作成できませんでした。解像度または画質を下げて再度お試しください。');
    return { blob, width, height };
  } finally {
    await pdfjsDoc.loadingTask.destroy();
  }
}

/* -------------------------------------------------------------------------- */
/* Compression: A. structure-preserving optimization                          */
/* -------------------------------------------------------------------------- */

export interface PdfStructureOptimizeOptions {
  removeMetadata: boolean;
}

export interface PdfStructureOptimizeResult {
  blob: Blob;
  pageCount: number;
}

/**
 * ページの中身（テキスト・ベクター・画像）に触れず、PDFの構造だけを整理する。
 * メタデータ削除とオブジェクトストリームでの保存を行う。
 */
export async function optimizePdfStructure(
  bytes: Uint8Array,
  options: PdfStructureOptimizeOptions,
): Promise<PdfStructureOptimizeResult> {
  const doc = await loadPdfDocument(bytes);
  if (options.removeMetadata) stripMetadataFromDoc(doc);
  const blob = await savePdfBlob(doc, { useObjectStreams: true });
  return { blob, pageCount: doc.getPageCount() };
}

/* -------------------------------------------------------------------------- */
/* Compression: B. in-place image optimization                                */
/* -------------------------------------------------------------------------- */

export interface PdfImageOptimizeOptions {
  /** 画像の長辺の上限（px）。これより大きい画像を縮小する */
  maxEdge: number;
  quality: number;
  removeMetadata: boolean;
  onProgress?: (done: number, total: number) => void;
  isCancelled?: () => boolean;
}

export interface PdfImageOptimizeResult {
  blob: Blob | null;
  cancelled: boolean;
  pageCount: number;
  imagesTotal: number;
  imagesOptimized: number;
  imagesSkipped: number;
}

function readPdfNumber(dict: PDFDict, key: string): number | null {
  const value = dict.lookup(PDFName.of(key));
  return value instanceof PDFNumber ? value.asNumber() : null;
}

function readPdfFilterNames(dict: PDFDict): string[] {
  const filter = dict.lookup(PDFName.of('Filter'));
  if (filter instanceof PDFName) return [filter.decodeText()];
  if (filter instanceof PDFArray) {
    return filter.asArray().map((entry) => (entry instanceof PDFName ? entry.decodeText() : ''));
  }
  return [];
}

async function inflatePdfBytes(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('このブラウザは非圧縮に対応していません。');
  const stream = new Blob([data as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function encodeCanvasJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array | null> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}

function replaceImageStream(
  doc: PDFDocument,
  ref: PDFRef,
  original: PDFRawStream,
  width: number,
  height: number,
  jpegBytes: Uint8Array,
): void {
  const context = doc.context;
  const dict = original.dict.clone(context);
  dict.set(PDFName.of('Width'), PDFNumber.of(width));
  dict.set(PDFName.of('Height'), PDFNumber.of(height));
  dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
  dict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
  dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
  dict.delete(PDFName.of('DecodeParms'));
  dict.delete(PDFName.of('Decode'));
  dict.delete(PDFName.of('Mask'));
  dict.set(PDFName.of('Length'), PDFNumber.of(jpegBytes.length));
  context.assign(ref, PDFRawStream.of(dict, jpegBytes));
}

const MAX_IMAGE_PIXELS = 40_000_000;

/**
 * PDF内の画像（JPEG・Flate圧縮のRGB/グレー画像）だけを縮小・再圧縮する。
 * テキスト・ベクター要素・ページ構造はそのまま残る。SMask・マスク付き画像などは対象外。
 */
export async function optimizePdfImages(
  bytes: Uint8Array,
  options: PdfImageOptimizeOptions,
): Promise<PdfImageOptimizeResult> {
  const doc = await loadPdfDocument(bytes);
  const pageCount = doc.getPageCount();
  const entries = doc.context.enumerateIndirectObjects();
  const smaskRefs = new Set<PDFRef>();
  const imageStreams: { ref: PDFRef; stream: PDFRawStream }[] = [];
  for (const [ref, obj] of entries) {
    if (!(obj instanceof PDFRawStream)) continue;
    const subtype = obj.dict.lookup(PDFName.of('Subtype'));
    if (!(subtype instanceof PDFName) || subtype.decodeText() !== 'Image') continue;
    const smask = obj.dict.get(PDFName.of('SMask'));
    if (smask instanceof PDFRef) smaskRefs.add(smask);
    imageStreams.push({ ref, stream: obj });
  }

  const candidates = imageStreams.filter(({ ref, stream }) => {
    if (smaskRefs.has(ref)) return false;
    const dict = stream.dict;
    if (dict.get(PDFName.of('SMask')) !== undefined) return false;
    if (dict.get(PDFName.of('Mask')) !== undefined) return false;
    if (dict.get(PDFName.of('ImageMask')) !== undefined) return false;
    if (dict.get(PDFName.of('Decode')) !== undefined) return false;
    const filters = readPdfFilterNames(dict);
    if (filters.length !== 1) return false;
    if (filters[0] !== 'DCTDecode' && filters[0] !== 'FlateDecode') return false;
    const width = readPdfNumber(dict, 'Width');
    const height = readPdfNumber(dict, 'Height');
    if (!width || !height || width < 1 || height < 1) return false;
    if (width * height > MAX_IMAGE_PIXELS) return false;
    return true;
  });

  const total = candidates.length;
  const maxEdge = clampNumber(options.maxEdge, 200, 10000);
  const quality = clampNumber(options.quality, 0.1, 1);
  let optimized = 0;
  let skipped = 0;
  let done = 0;

  const baseResult = {
    pageCount,
    imagesTotal: total,
  };

  for (const { ref, stream } of candidates) {
    if (options.isCancelled?.()) {
      return { blob: null, cancelled: true, imagesOptimized: optimized, imagesSkipped: skipped + (total - done), ...baseResult };
    }
    const dict = stream.dict;
    const filters = readPdfFilterNames(dict);
    const sourceWidth = readPdfNumber(dict, 'Width') ?? 0;
    const sourceHeight = readPdfNumber(dict, 'Height') ?? 0;
    let replaced = false;
    try {
      if (filters[0] === 'DCTDecode') {
        let bitmap: ImageBitmap | null = null;
        try {
          const blob = new Blob([stream.contents as unknown as BlobPart], { type: 'image/jpeg' });
          bitmap = await createImageBitmap(blob, { imageOrientation: 'none' });
        } catch {
          bitmap = null;
        }
        if (bitmap) {
          try {
            const srcW = bitmap.width;
            const srcH = bitmap.height;
            const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
            const targetW = Math.max(1, Math.round(srcW * scale));
            const targetH = Math.max(1, Math.round(srcH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('canvas unavailable');
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, targetW, targetH);
            context.imageSmoothingEnabled = true;
            context.imageSmoothingQuality = 'high';
            context.drawImage(bitmap, 0, 0, targetW, targetH);
            const jpegBytes = await encodeCanvasJpeg(canvas, quality);
            canvas.width = 0;
            canvas.height = 0;
            if (jpegBytes && jpegBytes.length < stream.contents.length) {
              replaceImageStream(doc, ref, stream, targetW, targetH, jpegBytes);
              replaced = true;
            }
          } finally {
            bitmap.close();
          }
        }
      } else {
        const colorSpace = dict.lookup(PDFName.of('ColorSpace'));
        let components = 0;
        if (colorSpace instanceof PDFName) {
          const name = colorSpace.decodeText();
          if (name === 'DeviceRGB') components = 3;
          else if (name === 'DeviceGray') components = 1;
        }
        const bpc = readPdfNumber(dict, 'BitsPerComponent');
        const parms = dict.lookup(PDFName.of('DecodeParms'));
        let predictable = true;
        if (parms instanceof PDFDict) {
          const predictor = parms.lookup(PDFName.of('Predictor'));
          if (predictor instanceof PDFNumber && predictor.asNumber() !== 1) predictable = false;
        } else if (parms !== undefined) {
          predictable = false;
        }
        if (components > 0 && bpc === 8 && predictable) {
          const inflated = await inflatePdfBytes(stream.contents);
          if (inflated.length >= sourceWidth * sourceHeight * components) {
            const scale = Math.min(1, maxEdge / Math.max(sourceWidth, sourceHeight));
            const targetW = Math.max(1, Math.round(sourceWidth * scale));
            const targetH = Math.max(1, Math.round(sourceHeight * scale));
            const source = document.createElement('canvas');
            source.width = sourceWidth;
            source.height = sourceHeight;
            const sourceContext = source.getContext('2d');
            if (!sourceContext) throw new Error('canvas unavailable');
            const imageData = sourceContext.createImageData(sourceWidth, sourceHeight);
            const data = imageData.data;
            const pixelCount = sourceWidth * sourceHeight;
            for (let i = 0; i < pixelCount; i += 1) {
              const o = i * 4;
              if (components === 3) {
                data[o] = inflated[i * 3];
                data[o + 1] = inflated[i * 3 + 1];
                data[o + 2] = inflated[i * 3 + 2];
              } else {
                const gray = inflated[i];
                data[o] = gray;
                data[o + 1] = gray;
                data[o + 2] = gray;
              }
              data[o + 3] = 255;
            }
            sourceContext.putImageData(imageData, 0, 0);
            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('canvas unavailable');
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, targetW, targetH);
            context.imageSmoothingEnabled = true;
            context.imageSmoothingQuality = 'high';
            context.drawImage(source, 0, 0, targetW, targetH);
            source.width = 0;
            source.height = 0;
            const jpegBytes = await encodeCanvasJpeg(canvas, quality);
            canvas.width = 0;
            canvas.height = 0;
            if (jpegBytes && jpegBytes.length < stream.contents.length) {
              replaceImageStream(doc, ref, stream, targetW, targetH, jpegBytes);
              replaced = true;
            }
          }
        }
      }
    } catch {
      replaced = false;
    }
    if (replaced) optimized += 1;
    else skipped += 1;
    done += 1;
    options.onProgress?.(done, total);
    await yieldToMain();
  }

  if (options.removeMetadata) stripMetadataFromDoc(doc);
  const blob = await savePdfBlob(doc, { useObjectStreams: true });
  return { blob, cancelled: false, imagesOptimized: optimized, imagesSkipped: skipped, ...baseResult };
}

/* -------------------------------------------------------------------------- */
/* Images -> PDF                                                              */
/* -------------------------------------------------------------------------- */

export interface ImageToPdfOptions {
  pageSize: 'fit' | 'a4' | 'letter';
  orientation: 'auto' | 'portrait' | 'landscape';
  marginMm: number;
  jpegQuality: number;
  onProgress?: (done: number, total: number) => void;
  isCancelled?: () => boolean;
}

export async function createPdfFromImageFiles(files: File[], options: ImageToPdfOptions): Promise<Blob | null> {
  if (files.length === 0) throw new Error('画像を1つ以上追加してください。');
  if (!Number.isFinite(options.marginMm) || options.marginMm < 0 || options.marginMm > 100) {
    throw new Error('余白は0〜100mmで指定してください。');
  }
  const margin = options.marginMm * MM_TO_PT;
  const out = await PDFDocument.create();
  for (let i = 0; i < files.length; i += 1) {
      if (options.isCancelled?.()) return null;
      const file = files[i];
      const issue = validateImageFile(file);
      if (issue) throw new Error(`${file.name}: ${issue}`);
      const decoded = await decodeImageFile(file);
      try {
        const type = detectImageType(file);
        const usePng = type === 'image/png';
        const embedBlob = usePng
          ? await renderImage(decoded.source, decoded.width, decoded.height, 'image/png')
          : await renderImage(decoded.source, decoded.width, decoded.height, 'image/jpeg', clampNumber(options.jpegQuality, 0.3, 1), '#ffffff');
        if (options.isCancelled?.()) return null;
        const embedBytes = new Uint8Array(await embedBlob.arrayBuffer());
        const image = usePng ? await out.embedPng(embedBytes) : await out.embedJpg(embedBytes);
        let pageWidth: number;
        let pageHeight: number;
        if (options.pageSize === 'fit') {
          pageWidth = decoded.width * 0.75 + margin * 2;
          pageHeight = decoded.height * 0.75 + margin * 2;
        } else {
          const base = options.pageSize === 'a4' ? A4_SIZE : LETTER_SIZE;
          const landscape =
            options.orientation === 'landscape' || (options.orientation === 'auto' && decoded.width > decoded.height);
          const shortSide = Math.min(base.width, base.height);
          const longSide = Math.max(base.width, base.height);
          pageWidth = landscape ? longSide : shortSide;
          pageHeight = landscape ? shortSide : longSide;
        }
        if (pageWidth <= margin * 2 + 1 || pageHeight <= margin * 2 + 1) {
          throw new Error('余白が大きすぎます。余白を小さくしてください。');
        }
        const availableW = pageWidth - margin * 2;
        const availableH = pageHeight - margin * 2;
        let drawWidth: number;
        let drawHeight: number;
        if (options.pageSize === 'fit') {
          drawWidth = decoded.width * 0.75;
          drawHeight = decoded.height * 0.75;
        } else {
          const scale = Math.min(availableW / image.width, availableH / image.height);
          drawWidth = image.width * scale;
          drawHeight = image.height * scale;
        }
        const page = out.addPage([pageWidth, pageHeight]);
        page.drawImage(image, {
          x: (pageWidth - drawWidth) / 2,
          y: (pageHeight - drawHeight) / 2,
          width: drawWidth,
          height: drawHeight,
        });
      } finally {
        decoded.close();
      }
      options.onProgress?.(i + 1, files.length);
      await yieldToMain();
  }
  stripMetadataFromDoc(out);
  return savePdfBlob(out);
}

export interface EncodedOverlayImage {
  bytes: Uint8Array;
  mime: 'image/png';
  width: number;
  height: number;
}

/** ロゴ・画像オーバーレイ用に、透過を保ったPNGへ変換する。 */
export async function encodeOverlayImage(file: File): Promise<EncodedOverlayImage> {
  if (file.size > 20 * 1024 * 1024) throw new Error('ロゴ画像は20MB以下にしてください。');
  const issue = validateImageFile(file);
  if (issue) throw new Error(issue);
  const decoded = await decodeImageFile(file);
  try {
    const blob = await renderImage(decoded.source, decoded.width, decoded.height, 'image/png');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { bytes, mime: 'image/png', width: decoded.width, height: decoded.height };
  } finally {
    decoded.close();
  }
}
