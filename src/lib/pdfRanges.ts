export interface PageRangePart {
  /** 入力された範囲の表記（例: "1-3"） */
  label: string;
  /** 0始まりのページ番号 */
  indices: number[];
}

export type PageSelectionMode = 'all' | 'odd' | 'even' | 'custom';

export function normalizeRotation(angle: number): 0 | 90 | 180 | 270 {
  const normalized = ((Math.round(angle / 90) * 90) % 360 + 360) % 360;
  return normalized as 0 | 90 | 180 | 270;
}

/**
 * "1-3,5,7-8" のような指定を範囲ごとに分解する。
 * ページ番号は1始まりで入力し、0始まりのインデックスに変換して返す。
 */
export function parsePageRanges(input: string, totalPages: number): PageRangePart[] {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    throw new Error('PDFにページがありません。');
  }
  const raw = input.trim();
  if (raw === '') {
    throw new Error('ページ番号を入力してください。例: 1-3,5');
  }
  const tokens = raw.split(/[,、\s]+/).filter(Boolean);
  if (tokens.length === 0) {
    throw new Error('ページ番号を入力してください。例: 1-3,5');
  }
  const parts: PageRangePart[] = [];
  for (const token of tokens) {
    const normalized = token.replace(/[〜～~–—]/g, '-');
    const rangeMatch = normalized.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start < 1 || end < 1) {
        throw new Error(`範囲「${token}」が正しくありません。ページ番号は1以上で指定してください。`);
      }
      if (start > totalPages || end > totalPages) {
        throw new Error(`範囲「${token}」がページ数の範囲外です。このPDFは${totalPages}ページです。`);
      }
      if (start > end) {
        throw new Error(`範囲「${token}」は開始ページが終了ページより後になっています。`);
      }
      const indices: number[] = [];
      for (let page = start; page <= end; page += 1) indices.push(page - 1);
      parts.push({ label: `${start}-${end}`, indices });
      continue;
    }
    if (/^\d+$/.test(normalized)) {
      const page = Number(normalized);
      if (page < 1) {
        throw new Error(`ページ番号「${token}」が正しくありません。1以上で指定してください。`);
      }
      if (page > totalPages) {
        throw new Error(`ページ${page}は存在しません。このPDFは${totalPages}ページです。`);
      }
      parts.push({ label: String(page), indices: [page - 1] });
      continue;
    }
    if (/^\d+\s*-\s*$/.test(normalized) || /^\s*-\s*\d+$/.test(normalized)) {
      throw new Error(`範囲「${token}」が不完全です。「1-3」のように開始と終了を指定してください。`);
    }
    throw new Error(`「${token}」はページ番号として読み取れません。「1-3,5」のように入力してください。`);
  }
  return parts;
}

/** ページ番号・範囲指定から重複を除いた0始まりのページ一覧を作る。 */
export function parsePageSelection(input: string, totalPages: number, options?: { allowDuplicates?: boolean }): number[] {
  const parts = parsePageRanges(input, totalPages);
  const indices = parts.flatMap((part) => part.indices);
  if (options?.allowDuplicates) return indices;
  return Array.from(new Set(indices));
}

/** ページ範囲の表記を検証して、正規化した文字列を返す。 */
export function formatPageSelection(indices: number[]): string {
  if (indices.length === 0) return '';
  const sorted = Array.from(new Set(indices)).sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i <= sorted.length; i += 1) {
    const current = sorted[i];
    if (i === sorted.length || current !== prev + 1) {
      ranges.push(start === prev ? String(start + 1) : `${start + 1}-${prev + 1}`);
      start = current;
    }
    prev = current;
  }
  return ranges.join(',');
}

export function selectionForMode(mode: PageSelectionMode, totalPages: number, customInput = ''): number[] {
  if (totalPages < 1) return [];
  if (mode === 'all') return Array.from({ length: totalPages }, (_, index) => index);
  if (mode === 'odd') return Array.from({ length: totalPages }, (_, index) => index).filter((index) => (index + 1) % 2 === 1);
  if (mode === 'even') return Array.from({ length: totalPages }, (_, index) => index).filter((index) => (index + 1) % 2 === 0);
  return parsePageSelection(customInput, totalPages);
}

export function buildPageNumberLabel(
  pageNumber: number,
  totalPages: number,
  format: 'plain' | 'total' | 'page' | 'page-total' | 'dash' | 'japanese' | 'japanese-total',
): string {
  switch (format) {
    case 'total':
      return `${pageNumber} / ${totalPages}`;
    case 'page':
      return `Page ${pageNumber}`;
    case 'page-total':
      return `Page ${pageNumber} of ${totalPages}`;
    case 'dash':
      return `- ${pageNumber} -`;
    case 'japanese':
      return `ページ ${pageNumber}`;
    case 'japanese-total':
      return `ページ ${pageNumber} / ${totalPages}`;
    default:
      return String(pageNumber);
  }
}

export function normalizeHexColor(input: string): string {
  const value = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(value)) {
    return `#${value
      .split('')
      .map((char) => char + char)
      .join('')
      .toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(value)) return `#${value.toUpperCase()}`;
  return '#000000';
}

export function hexToRgb01(input: string): { r: number; g: number; b: number } {
  const hex = normalizeHexColor(input).slice(1);
  return {
    r: parseInt(hex.slice(0, 2), 16) / 255,
    g: parseInt(hex.slice(2, 4), 16) / 255,
    b: parseInt(hex.slice(4, 6), 16) / 255,
  };
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
