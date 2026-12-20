interface Segment {
  segment: string;
  isWordLike?: boolean;
}

interface SegmenterLike {
  segment(input: string): Iterable<Segment>;
}

type SegmenterConstructor = new (
  locales?: string | string[],
  options?: { granularity: 'grapheme' | 'word' },
) => SegmenterLike;

function getSegmenter(granularity: 'grapheme' | 'word'): SegmenterLike | null {
  const Segmenter = (Intl as unknown as { Segmenter?: SegmenterConstructor }).Segmenter;
  if (typeof Segmenter !== 'function') return null;
  try {
    return new Segmenter('ja', { granularity });
  } catch {
    return null;
  }
}

export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  const segmenter = getSegmenter('grapheme');
  if (segmenter) {
    return Array.from(segmenter.segment(text), (item) => item.segment);
  }
  return Array.from(text);
}

export interface TextStats {
  characters: number;
  charactersNoWhitespace: number;
  words: number;
  lines: number;
  bytes: number;
}

export function countWords(text: string): number {
  if (!text.trim()) return 0;
  const segmenter = getSegmenter('word');
  if (segmenter) {
    let count = 0;
    for (const item of segmenter.segment(text)) {
      if (item.isWordLike) count += 1;
    }
    return count;
  }
  return text
    .trim()
    .split(/\s+/)
    .filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

export function analyzeText(text: string): TextStats {
  if (!text) {
    return { characters: 0, charactersNoWhitespace: 0, words: 0, lines: 0, bytes: 0 };
  }

  const characters = splitGraphemes(text).length;
  const charactersNoWhitespace = splitGraphemes(text.replace(/\s+/gu, '')).length;
  const words = countWords(text);
  const lines = text.split(/\r\n|\r|\n/).length;
  const bytes = new TextEncoder().encode(text).length;

  return { characters, charactersNoWhitespace, words, lines, bytes };
}

export interface TextFormatOptions {
  trimLines: boolean;
  collapseSpaces: boolean;
  unifyNewlines: boolean;
  removeEmptyLines: boolean;
  removeDuplicateLines: boolean;
}

export const DEFAULT_FORMAT_OPTIONS: TextFormatOptions = {
  trimLines: true,
  collapseSpaces: true,
  unifyNewlines: true,
  removeEmptyLines: false,
  removeDuplicateLines: false,
};

/**
 * 行ごとの処理を、元の改行コードを保ったまま行う。
 * 「改行の統一」がオンの場合だけ、出力の改行を LF にそろえる。
 */
export function formatText(input: string, options: TextFormatOptions): string {
  if (!input) return '';

  const parts = input.split(/(\r\n|\r|\n)/);
  let lines = parts.filter((_, index) => index % 2 === 0);
  let endings = parts.filter((_, index) => index % 2 === 1);
  endings.push('');

  if (options.trimLines) {
    lines = lines.map((line) => line.trim());
  }

  if (options.collapseSpaces) {
    lines = lines.map((line) => line.replace(/[^\S\r\n]+/g, ' '));
  }

  if (options.removeEmptyLines) {
    const keptLines: string[] = [];
    const keptEndings: string[] = [];
    lines.forEach((line, index) => {
      if (line.trim() !== '') {
        keptLines.push(line);
        keptEndings.push(endings[index]);
      }
    });
    lines = keptLines;
    endings = keptEndings;
  }

  if (options.removeDuplicateLines) {
    const seen = new Set<string>();
    const keptLines: string[] = [];
    const keptEndings: string[] = [];
    lines.forEach((line, index) => {
      if (!seen.has(line)) {
        seen.add(line);
        keptLines.push(line);
        keptEndings.push(endings[index]);
      }
    });
    lines = keptLines;
    endings = keptEndings;
  }

  if (options.unifyNewlines) {
    return lines.join('\n');
  }

  return lines.map((line, index) => line + (endings[index] ?? '')).join('');
}

export function toTitleCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/(?<![\p{L}\p{N}'’])\p{L}/gu, (character) => character.toUpperCase());
}

export type LetterCaseStyle = 'uppercase' | 'lowercase' | 'title' | 'camel' | 'pascal' | 'snake' | 'kebab';

export const CASE_STYLE_LABELS: Record<LetterCaseStyle, string> = {
  uppercase: 'UPPERCASE',
  lowercase: 'lowercase',
  title: 'Title Case',
  camel: 'camelCase',
  pascal: 'PascalCase',
  snake: 'snake_case',
  kebab: 'kebab-case',
};

/** 区切り文字とキャメル境界で単語に分ける。英数字以外の文字（日本語など）も1語として残す。 */
export function splitIdentifierWords(input: string): string[] {
  const normalized = input
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2');

  return normalized.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function capitalize(word: string): string {
  const lower = word.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function convertCase(text: string, style: LetterCaseStyle): string {
  switch (style) {
    case 'uppercase':
      return text.toUpperCase();
    case 'lowercase':
      return text.toLowerCase();
    case 'title':
      return toTitleCase(text);
    case 'camel': {
      const words = splitIdentifierWords(text);
      return words.map((word, index) => (index === 0 ? word.toLowerCase() : capitalize(word))).join('');
    }
    case 'pascal':
      return splitIdentifierWords(text).map(capitalize).join('');
    case 'snake':
      return splitIdentifierWords(text).map((word) => word.toLowerCase()).join('_');
    case 'kebab':
      return splitIdentifierWords(text).map((word) => word.toLowerCase()).join('-');
    default:
      return text;
  }
}
