const BASE64_CHUNK_SIZE = 0x8000;

export function encodeBase64(text: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let index = 0; index < bytes.length; index += BASE64_CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(index, index + BASE64_CHUNK_SIZE));
  }
  const encoded = btoa(binary);
  if (!urlSafe) return encoded;
  return encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeBase64(input: string): string {
  let cleaned = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');

  if (!cleaned) {
    throw new Error('デコードするBase64文字列を入力してください。');
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
    throw new Error('Base64として解釈できない文字が含まれています。');
  }
  if (cleaned.length % 4 === 1) {
    throw new Error('Base64の文字数が正しくありません。途中で切れていないか確認してください。');
  }

  const remainder = cleaned.length % 4;
  if (remainder !== 0) {
    cleaned += '='.repeat(4 - remainder);
  }

  let binary: string;
  try {
    binary = atob(cleaned);
  } catch {
    throw new Error('Base64をデコードできませんでした。入力を確認してください。');
  }

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('デコードしたデータをUTF-8のテキストとして解釈できませんでした。');
  }
}

export type UrlEncodeMode = 'component' | 'full';

export function encodeUrlText(input: string, mode: UrlEncodeMode): string {
  if (!input) return '';
  try {
    return mode === 'component' ? encodeURIComponent(input) : encodeURI(input);
  } catch {
    throw new Error('エンコードできない文字が含まれています。文字列を確認してください。');
  }
}

export function decodeUrlText(input: string, mode: UrlEncodeMode): string {
  if (!input) return '';
  try {
    return mode === 'component' ? decodeURIComponent(input) : decodeURI(input);
  } catch {
    throw new Error('%エンコードの形式が正しくありません。% の後に16進数の2桁が続いているか確認してください。');
  }
}

export interface UrlParam {
  key: string;
  value: string;
}

export interface ParsedUrl {
  /** クエリ文字列だけを入力した場合は null */
  base: string | null;
  hash: string;
  params: UrlParam[];
}

const DUMMY_BASE = 'https://tulyvo.invalid';

export function parseUrlParams(input: string): ParsedUrl {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('URLまたはクエリ文字列を入力してください。');
  }

  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmed);
  let url: URL;
  let searchOnly = false;

  try {
    if (hasScheme) {
      url = new URL(trimmed);
    } else if (trimmed.startsWith('?')) {
      searchOnly = true;
      url = new URL(trimmed, DUMMY_BASE);
    } else if (trimmed.startsWith('/') || trimmed.startsWith('.')) {
      url = new URL(trimmed, DUMMY_BASE);
    } else if (trimmed.includes('=')) {
      searchOnly = true;
      url = new URL(`?${trimmed}`, DUMMY_BASE);
    } else {
      throw new Error('format');
    }
  } catch {
    throw new Error(
      'URLまたはクエリ文字列として解釈できませんでした。「https://example.com/?q=tulyvo」または「q=tulyvo&lang=ja」の形式で入力してください。',
    );
  }

  let base: string | null = null;
  if (!searchOnly) {
    if (!hasScheme) {
      base = url.pathname;
    } else if (url.origin === 'null') {
      // mailto: など階層を持たないスキームは、URL の原点が "null" になる
      base = trimmed.split(/[?#]/, 1)[0];
    } else {
      base = `${url.origin}${url.pathname}`;
    }
  }

  return {
    base,
    hash: url.hash,
    params: Array.from(url.searchParams.entries()).map(([key, value]) => ({ key, value })),
  };
}

export function parsedUrlToJson(parsed: ParsedUrl): string {
  return JSON.stringify(
    {
      ...(parsed.base ? { url: parsed.base } : {}),
      parameters: parsed.params,
      ...(parsed.hash ? { hash: parsed.hash } : {}),
    },
    null,
    2,
  );
}
