import { describe, expect, it } from 'vitest';
import {
  buildPageNumberLabel,
  formatPageSelection,
  hexToRgb01,
  normalizeHexColor,
  normalizeRotation,
  parsePageRanges,
  parsePageSelection,
  selectionForMode,
} from './pdfRanges';

describe('PDF page range parsing', () => {
  it('parses single pages, ranges and multiple ranges', () => {
    expect(parsePageRanges('1-3,5,7-8', 10)).toEqual([
      { label: '1-3', indices: [0, 1, 2] },
      { label: '5', indices: [4] },
      { label: '7-8', indices: [6, 7] },
    ]);
    expect(parsePageSelection('1, 3, 1', 5)).toEqual([0, 2]);
    expect(parsePageSelection('1, 3', 5, { allowDuplicates: true })).toEqual([0, 2]);
    expect(parsePageSelection('2〜4', 5)).toEqual([1, 2, 3]);
  });

  it('reports clear errors for empty, invalid and out-of-range input', () => {
    expect(() => parsePageRanges('', 5)).toThrow(/ページ番号を入力/);
    expect(() => parsePageRanges('abc', 5)).toThrow(/読み取れません/);
    expect(() => parsePageRanges('0', 5)).toThrow(/1以上/);
    expect(() => parsePageRanges('6', 5)).toThrow(/ページ6は存在しません.*5ページ/);
    expect(() => parsePageRanges('1-6', 5)).toThrow(/範囲外/);
    expect(() => parsePageRanges('4-2', 5)).toThrow(/開始ページが終了ページより後/);
    expect(() => parsePageRanges('1-', 5)).toThrow(/不完全/);
    expect(() => parsePageRanges('1', 0)).toThrow();
  });

  it('computes odd, even and all selections', () => {
    expect(selectionForMode('all', 4)).toEqual([0, 1, 2, 3]);
    expect(selectionForMode('odd', 4)).toEqual([0, 2]);
    expect(selectionForMode('even', 4)).toEqual([1, 3]);
    expect(selectionForMode('custom', 4, '2,4')).toEqual([1, 3]);
  });

  it('formats page selections into ranges', () => {
    expect(formatPageSelection([0, 1, 2, 4, 6, 7])).toBe('1-3,5,7-8');
    expect(formatPageSelection([])).toBe('');
  });
});

describe('PDF editing helpers', () => {
  it('normalizes rotations and colors', () => {
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(0)).toBe(0);
    expect(normalizeHexColor('abc')).toBe('#AABBCC');
    expect(normalizeHexColor('#2f54eb')).toBe('#2F54EB');
    expect(normalizeHexColor('invalid')).toBe('#000000');
    expect(hexToRgb01('#FF8000')).toEqual({ r: 1, g: 128 / 255, b: 0 });
  });

  it('builds page number labels', () => {
    expect(buildPageNumberLabel(2, 10, 'plain')).toBe('2');
    expect(buildPageNumberLabel(2, 10, 'total')).toBe('2 / 10');
    expect(buildPageNumberLabel(2, 10, 'page')).toBe('Page 2');
    expect(buildPageNumberLabel(2, 10, 'page-total')).toBe('Page 2 of 10');
    expect(buildPageNumberLabel(2, 10, 'dash')).toBe('- 2 -');
    expect(buildPageNumberLabel(2, 10, 'japanese')).toBe('ページ 2');
    expect(buildPageNumberLabel(2, 10, 'japanese-total')).toBe('ページ 2 / 10');
  });
});
