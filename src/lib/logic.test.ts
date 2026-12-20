import { describe, expect, it } from 'vitest';
import {
  csvToJson,
  detectDelimiter,
  jsonToCsv,
  parseCsv,
} from './csv';
import {
  getColorFormats,
  hexToHsl,
  hexToRgb,
  hslToHex,
  normalizeHex,
  rgbToHex,
  rgbToHsl,
} from './color';
import {
  buildTimestampRows,
  dateFromLocalInput,
  dateFromTimestamp,
  toDatetimeLocalValue,
} from './datetime';
import {
  decodeBase64,
  decodeUrlText,
  encodeBase64,
  encodeUrlText,
  parseUrlParams,
  parsedUrlToJson,
} from './encoding';
import { hashText } from './hash';
import { formatJson, minifyJson, parseJson, summarizeJson } from './json';
import { generatePassword } from './password';
import { searchTools } from './search';
import {
  analyzeText,
  convertCase,
  formatText,
  splitIdentifierWords,
  toTitleCase,
} from './text';
import { diffTexts } from './textDiff';
import { generateUuids } from './uuid';

describe('text utilities', () => {
  it('counts characters, words, lines and bytes', () => {
    const stats = analyzeText('Hello world\n日本語のテスト');
    expect(stats.characters).toBe(19);
    expect(stats.charactersNoWhitespace).toBe(17);
    expect(stats.lines).toBe(2);
    expect(stats.bytes).toBe(new TextEncoder().encode('Hello world\n日本語のテスト').length);
    expect(stats.words).toBeGreaterThanOrEqual(4);
  });

  it('returns zeroed stats for empty text', () => {
    expect(analyzeText('')).toEqual({ characters: 0, charactersNoWhitespace: 0, words: 0, lines: 0, bytes: 0 });
  });

  it('formats text with each option', () => {
    const input = '  Hello   world  \r\n\r\n  Hello   world  \r\n  Next\tline  ';
    const output = formatText(input, {
      trimLines: true,
      collapseSpaces: true,
      unifyNewlines: true,
      removeEmptyLines: true,
      removeDuplicateLines: true,
    });
    expect(output).toBe('Hello world\nNext line');
  });

  it('keeps original line endings when newline unification is off', () => {
    const output = formatText('  a  \r\n  b  ', {
      trimLines: true,
      collapseSpaces: true,
      unifyNewlines: false,
      removeEmptyLines: false,
      removeDuplicateLines: false,
    });
    expect(output).toBe('a\r\nb');
  });

  it('removes only duplicate lines and keeps order', () => {
    const output = formatText('b\na\nb\nc\na', {
      trimLines: true,
      collapseSpaces: false,
      unifyNewlines: true,
      removeEmptyLines: false,
      removeDuplicateLines: true,
    });
    expect(output).toBe('b\na\nc');
  });

  it('converts letter cases', () => {
    expect(convertCase('Hello World', 'uppercase')).toBe('HELLO WORLD');
    expect(convertCase('Hello World', 'lowercase')).toBe('hello world');
    expect(toTitleCase("hello WORLD, don't STOP")).toBe("Hello World, Don't Stop");
    expect(convertCase('user profile settings', 'camel')).toBe('userProfileSettings');
    expect(convertCase('user_profile-settings', 'pascal')).toBe('UserProfileSettings');
    expect(convertCase('XMLHttpRequest', 'snake')).toBe('xml_http_request');
    expect(convertCase('userProfileSettings', 'kebab')).toBe('user-profile-settings');
    expect(splitIdentifierWords('userID')).toEqual(['user', 'ID']);
  });
});

describe('text diff', () => {
  it('detects added lines', () => {
    const result = diffTexts('one\ntwo\nthree', 'one\ntwo\nthree\nfour');
    expect(result.added).toBe(1);
    expect(result.removed).toBe(0);
    expect(result.unchanged).toBe(3);
    expect(result.identical).toBe(false);
    expect(result.rows.filter((row) => row.type === 'added').map((row) => row.text)).toEqual(['four']);
  });

  it('detects removed and replaced lines', () => {
    const result = diffTexts('one\ntwo\nthree\nfour\nfive', 'one\nTWO\nthree\nfour\nfive');
    expect(result.added).toBeGreaterThanOrEqual(1);
    expect(result.removed).toBeGreaterThanOrEqual(1);
    expect(result.identical).toBe(false);
    expect(result.rows.some((row) => row.type === 'added' && row.text === 'TWO')).toBe(true);
    expect(result.rows.some((row) => row.type === 'removed' && row.text === 'two')).toBe(true);
  });

  it('ignores line ending differences and reports identical content', () => {
    expect(diffTexts('a\r\nb', 'a\nb').identical).toBe(true);
    const trailing = diffTexts('a\nb', 'a\nb\n');
    expect(trailing.identical).toBe(true);
    expect(trailing.unchanged).toBe(2);
    expect(trailing.rows).toHaveLength(2);
  });

  it('handles empty input on one or both sides', () => {
    expect(diffTexts('', '').rows).toHaveLength(0);
    const added = diffTexts('', 'a\nb');
    expect(added.added).toBe(2);
    const removed = diffTexts('a', '');
    expect(removed.removed).toBe(1);
  });
});

describe('JSON utilities', () => {
  it('formats and minifies JSON', () => {
    const parsed = parseJson('{"name":"Tulyvo","items":[1,2]}');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(formatJson(parsed.value)).toBe('{\n  "name": "Tulyvo",\n  "items": [\n    1,\n    2\n  ]\n}');
    expect(minifyJson(parsed.value)).toBe('{"name":"Tulyvo","items":[1,2]}');
    expect(summarizeJson(parsed.value)).toContain('オブジェクト');
  });

  it('reports the error line, column and snippet', () => {
    const parsed = parseJson('{\n  "a": 1,\n  "b": \n}');
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error.line).toBe(4);
    expect(parsed.error.column).toBe(1);
    expect(parsed.error.position).toBe(20);
    expect(parsed.error.hint.length).toBeGreaterThan(0);
    expect(parsed.error.snippet.length).toBeGreaterThan(0);
  });

  it('finds error positions even when the message has no position', () => {
    const cases: { input: string; line: number; column: number }[] = [
      { input: '{"a": }', line: 1, column: 7 },
      { input: '{"a": 1,}', line: 1, column: 9 },
      { input: '[1, 2,]', line: 1, column: 7 },
      { input: '{"a": 1} extra', line: 1, column: 10 },
      { input: '{\n  "a": 1\n', line: 3, column: 1 },
      { input: '{\n  "a": \n  "b": 2\n}', line: 3, column: 6 },
      { input: '[1 2]', line: 1, column: 4 },
      { input: '"unterminated', line: 1, column: 14 },
    ];
    for (const testCase of cases) {
      const parsed = parseJson(testCase.input);
      expect(parsed.ok).toBe(false);
      if (parsed.ok) continue;
      expect({ input: testCase.input, line: parsed.error.line, column: parsed.error.column }).toEqual({
        input: testCase.input,
        line: testCase.line,
        column: testCase.column,
      });
    }
  });

  it('reports empty input in Japanese', () => {
    const parsed = parseJson('   ');
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error.hint).toBe('JSONを入力してください。');
  });
});

describe('encoding utilities', () => {
  it('round-trips UTF-8 text through Base64', () => {
    const text = 'Tulyvo 日本語 🚀';
    const encoded = encodeBase64(text);
    expect(encoded).toBe('VHVseXZvIOaXpeacrOiqniDwn5qA');
    expect(decodeBase64(encoded)).toBe(text);
    expect(decodeBase64(encoded.replace(/=+$/, ''))).toBe(text);
  });

  it('supports URL-safe Base64 output', () => {
    const encoded = encodeBase64('ÿÿ?', true);
    expect(encoded).not.toMatch(/[+/=]/);
    expect(decodeBase64(encoded)).toBe('ÿÿ?');
  });

  it('rejects invalid Base64 and non-UTF8 bytes', () => {
    expect(() => decodeBase64('***')).toThrow();
    expect(() => decodeBase64('/w==')).toThrow(/UTF-8/);
  });

  it('encodes and decodes URLs', () => {
    const encoded = encodeUrlText('検索 キーワード&lang=ja', 'component');
    expect(encoded).toBe('%E6%A4%9C%E7%B4%A2%20%E3%82%AD%E3%83%BC%E3%83%AF%E3%83%BC%E3%83%89%26lang%3Dja');
    expect(decodeUrlText(encoded, 'component')).toBe('検索 キーワード&lang=ja');
    expect(encodeUrlText('https://example.com/日本', 'full')).toBe('https://example.com/%E6%97%A5%E6%9C%AC');
    expect(() => decodeUrlText('%E6%A4', 'component')).toThrow();
  });

  it('parses URL parameters including duplicates and empty values', () => {
    const parsed = parseUrlParams('https://example.com/search?q=tulyvo&q=json&empty=#top');
    expect(parsed.base).toBe('https://example.com/search');
    expect(parsed.params).toEqual([
      { key: 'q', value: 'tulyvo' },
      { key: 'q', value: 'json' },
      { key: 'empty', value: '' },
    ]);
    expect(parsed.hash).toBe('#top');
    expect(JSON.parse(parsedUrlToJson(parsed)).parameters).toHaveLength(3);
  });

  it('parses query-only strings', () => {
    expect(parseUrlParams('q=tulyvo&lang=ja')).toEqual({
      base: null,
      hash: '',
      params: [
        { key: 'q', value: 'tulyvo' },
        { key: 'lang', value: 'ja' },
      ],
    });
    expect(parseUrlParams('?a=1').base).toBeNull();
    expect(parseUrlParams('mailto:hello@example.com?subject=hi')).toEqual({
      base: 'mailto:hello@example.com',
      hash: '',
      params: [{ key: 'subject', value: 'hi' }],
    });
    expect(() => parseUrlParams('not a url')).toThrow();
  });
});

describe('UUID and hash utilities', () => {
  it('generates valid v4 UUIDs in the requested quantity and case', () => {
    const uuids = generateUuids(20);
    expect(uuids).toHaveLength(20);
    for (const uuid of uuids) {
      expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
    expect(new Set(uuids).size).toBe(20);
    expect(generateUuids(3, true)[0]).toMatch(/^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/);
    expect(() => generateUuids(0)).toThrow();
    expect(() => generateUuids(101)).toThrow();
  });

  it('calculates SHA-256 and SHA-512 digests', async () => {
    expect(await hashText('abc', 'SHA-256')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(await hashText('abc', 'SHA-512')).toBe(
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    );
    expect(await hashText('abc', 'SHA-384')).toHaveLength(96);
  });
});

describe('timestamp utilities', () => {
  it('converts seconds, milliseconds and auto-detected timestamps', () => {
    const seconds = dateFromTimestamp('0', 'auto');
    expect(seconds.iso).toBe('1970-01-01T00:00:00.000Z');
    expect(seconds.resolvedUnit).toBe('seconds');
    expect(seconds.milliseconds).toBe(0);

    const millis = dateFromTimestamp('1700000000000', 'auto');
    expect(millis.iso).toBe('2023-11-14T22:13:20.000Z');
    expect(millis.resolvedUnit).toBe('milliseconds');
    expect(millis.milliseconds).toBe(1700000000000);
    expect(dateFromTimestamp('1700000000', 'seconds').iso).toBe('2023-11-14T22:13:20.000Z');
  });

  it('rejects invalid timestamp input', () => {
    expect(() => dateFromTimestamp('', 'auto')).toThrow();
    expect(() => dateFromTimestamp('abc', 'auto')).toThrow();
    expect(() => dateFromTimestamp('1.5', 'auto')).toThrow();
    expect(() => dateFromTimestamp('99999999999999999', 'milliseconds')).toThrow();
  });

  it('converts datetime-local values and builds rows', () => {
    const details = dateFromLocalInput('2026-12-19T12:34:56');
    expect(details.local).toBe('2026-12-19 12:34:56');
    expect(details.utc.endsWith('UTC')).toBe(true);
    expect(details.iso).toMatch(/^2026-12-19T/);
    expect(details.seconds).toBe(details.milliseconds / 1000);
    expect(toDatetimeLocalValue(new Date(details.milliseconds))).toBe('2026-12-19T12:34:56');
    const rows = buildTimestampRows(details, 'toTimestamp');
    expect(rows.some((row) => row.label === 'タイムゾーン')).toBe(true);
    expect(rows.some((row) => row.label === 'Unix timestamp（ミリ秒）')).toBe(true);
  });
});

describe('CSV utilities', () => {
  it('parses quoted fields, escaped quotes and newlines', () => {
    const rows = parseCsv('name,note\r\n佐藤,"React, TypeScript"\r\n鈴木,"line 1\nline 2"\r\n田中,"He said ""hi"""', ',');
    expect(rows).toEqual([
      ['name', 'note'],
      ['佐藤', 'React, TypeScript'],
      ['鈴木', 'line 1\nline 2'],
      ['田中', 'He said "hi"'],
    ]);
  });

  it('reports unclosed quotes and invalid quote positions', () => {
    expect(() => parseCsv('a,"b', ',')).toThrow(/閉じられていません/);
    expect(() => parseCsv('a,b"c', ',')).toThrow(/引用符/);
    expect(() => parseCsv('"a"x,b', ',')).toThrow(/引用符を閉じた後/);
  });

  it('detects delimiters outside quotes', () => {
    expect(detectDelimiter('a,b\n"x,y",z')).toBe(',');
    expect(detectDelimiter('a;b\n"x;y";z')).toBe(';');
    expect(detectDelimiter('a\tb\n1\t2')).toBe('\t');
  });

  it('converts CSV to JSON with headers, duplicate headers and extra cells', () => {
    const result = csvToJson('name,name,,city\n佐藤,A,メモ,東京,追加1\n鈴木,B,メモ,大阪,追加2', {
      delimiter: ',',
      header: true,
    });
    expect(result.columns).toEqual(['name', 'name_2', 'column3', 'city', 'column5']);
    expect(result.data).toHaveLength(2);
    expect(result.data[0]).toEqual({
      name: '佐藤',
      name_2: 'A',
      column3: 'メモ',
      city: '東京',
      column5: '追加1',
    });
    expect(result.data[1].column5).toBe('追加2');
  });

  it('converts CSV without headers', () => {
    const result = csvToJson('a,b\n1,2', { delimiter: ',', header: false });
    expect(result.data).toEqual([
      { column1: 'a', column2: 'b' },
      { column1: '1', column2: '2' },
    ]);
  });

  it('converts JSON to CSV with escaping and nested values', () => {
    const result = jsonToCsv(
      JSON.stringify([
        { name: '佐藤', note: 'a,b', meta: { ok: true } },
        { name: '鈴木', note: 'line1\nline2', extra: null },
      ]),
      { delimiter: ',', header: true },
    );
    expect(result.columns).toEqual(['name', 'note', 'meta', 'extra']);
    expect(result.rows).toBe(2);
    expect(result.csv).toBe(
      'name,note,meta,extra\n佐藤,"a,b","{""ok"":true}",\n鈴木,"line1\nline2",,',
    );
  });

  it('validates JSON input for CSV conversion', () => {
    expect(() => jsonToCsv('not json', { delimiter: ',', header: true })).toThrow(/JSON/);
    expect(() => jsonToCsv('123', { delimiter: ',', header: true })).toThrow();
    expect(() => jsonToCsv('[]', { delimiter: ',', header: true })).toThrow();
    expect(() => jsonToCsv('[{"a":1},2]', { delimiter: ',', header: true })).toThrow();
    expect(() => csvToJson('', { delimiter: ',', header: true })).toThrow();
  });
});

describe('color utilities', () => {
  it('normalizes and converts HEX colors', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('2f54eb')).toBe('#2F54EB');
    expect(normalizeHex('#12345')).toBeNull();
    expect(hexToRgb('#2F54EB')).toEqual({ r: 47, g: 84, b: 235 });
    expect(rgbToHex({ r: 47, g: 84, b: 235 })).toBe('#2F54EB');
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 });
    expect(hslToHex({ h: 0, s: 100, l: 50 })).toBe('#FF0000');
    expect(hslToHex({ h: 120, s: 100, l: 25 })).toBe('#008000');
    expect(hexToHsl('#FFFFFF')).toEqual({ h: 0, s: 0, l: 100 });
    expect(getColorFormats('#2f54eb').rgbText).toBe('rgb(47, 84, 235)');
    expect(getColorFormats('#2f54eb').hslText).toBe('hsl(228, 82%, 55%)');
  });
});

describe('password generator', () => {
  it('uses all selected character sets and respects length', () => {
    for (let index = 0; index < 20; index += 1) {
      const result = generatePassword({
        length: 4,
        uppercase: true,
        lowercase: true,
        numbers: true,
        symbols: true,
        excludeAmbiguous: false,
      });
      expect(result.password).toHaveLength(4);
      expect(result.password).toMatch(/[A-Z]/);
      expect(result.password).toMatch(/[a-z]/);
      expect(result.password).toMatch(/[0-9]/);
      expect(result.password).toMatch(/[!@#$%^&*()\-_=+[\]{};:,.?/]/);
      expect(result.poolSize).toBe(86);
    }
  });

  it('excludes ambiguous characters and respects disabled sets', () => {
    for (let index = 0; index < 20; index += 1) {
      const result = generatePassword({
        length: 64,
        uppercase: true,
        lowercase: false,
        numbers: true,
        symbols: false,
        excludeAmbiguous: true,
      });
      expect(result.password).toMatch(/^[A-HJ-NP-Z2-9]+$/);
      expect(result.password).toHaveLength(64);
      expect(result.poolSize).toBe(32);
    }
  });

  it('validates length and character set selection', () => {
    expect(() =>
      generatePassword({ length: 3, uppercase: true, lowercase: false, numbers: false, symbols: false, excludeAmbiguous: false }),
    ).toThrow();
    expect(() =>
      generatePassword({ length: 12, uppercase: false, lowercase: false, numbers: false, symbols: false, excludeAmbiguous: false }),
    ).toThrow(/1つ以上/);
    expect(() =>
      generatePassword({ length: 3, uppercase: true, lowercase: true, numbers: true, symbols: true, excludeAmbiguous: false }),
    ).toThrow();
  });
});

describe('search', () => {
  it('finds tools by name, description, keywords and category', () => {
    expect(searchTools('JSON').map((tool) => tool.slug)).toContain('json');
    expect(searchTools('画像 圧縮')[0].slug).toBe('image-compress');
    expect(searchTools('文字数')[0].slug).toBe('character-count');
    expect(searchTools('ＪＳＯＮ').map((tool) => tool.slug)).toContain('json');
    expect(searchTools('暗号').map((tool) => tool.slug)).toContain('password');
    expect(searchTools('存在しない語句')).toEqual([]);
    expect(searchTools('').length).toBeGreaterThan(0);
  });
});
