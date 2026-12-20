export interface JsonError {
  rawMessage: string;
  hint: string;
  line: number;
  column: number;
  position: number;
  snippet: string[];
}

export type JsonParseResult = { ok: true; value: unknown } | { ok: false; error: JsonError };

function escapeTabs(value: string): string {
  return value.replace(/\t/g, '  ');
}

function buildSnippet(input: string, lineIndex: number, column: number): string[] {
  const lines = input.split(/\r\n|\r|\n/);
  const start = Math.max(0, lineIndex - 1);
  const end = Math.min(lines.length - 1, lineIndex + 1);
  const snippet: string[] = [];

  for (let index = start; index <= end; index += 1) {
    const lineNumber = String(index + 1);
    const marker = index === lineIndex ? '>' : ' ';
    snippet.push(`${marker} ${lineNumber.padStart(3, ' ')} | ${escapeTabs(lines[index] ?? '')}`);
    if (index === lineIndex) {
      const prefix = escapeTabs((lines[index] ?? '').slice(0, Math.max(0, column - 1)));
      snippet.push(`  ${' '.repeat(lineNumber.length)} | ${' '.repeat(prefix.length)}^`);
    }
  }

  return snippet;
}

/**
 * JSONの構文を先頭から走査し、最初に構文が壊れる位置（0始まり）を返す。
 * JSON.parse のエラーメッセージに位置情報が含まれない場合でも、行・列を示すために使う。
 */
function findJsonErrorPosition(input: string): number | null {
  const length = input.length;
  let index = 0;
  let error: number | null = null;

  const fail = (position: number): false => {
    error = Math.min(Math.max(position, 0), length);
    return false;
  };

  const skipWhitespace = () => {
    while (index < length && (input[index] === ' ' || input[index] === '\t' || input[index] === '\n' || input[index] === '\r')) {
      index += 1;
    }
  };

  const parseString = (): boolean => {
    index += 1; // 開き引用符
    while (index < length) {
      const character = input[index];
      if (character === '"') {
        index += 1;
        return true;
      }
      if (character === '\\') {
        index += 1;
        if (index >= length) return fail(length);
        const escaped = input[index];
        if ('"\\/bfnrt'.includes(escaped)) {
          index += 1;
        } else if (escaped === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(input.slice(index + 1, index + 5))) return fail(index);
          index += 5;
        } else {
          return fail(index);
        }
      } else if (character.charCodeAt(0) < 0x20) {
        return fail(index);
      } else {
        index += 1;
      }
    }
    return fail(length);
  };

  const parseNumber = (): boolean => {
    if (input[index] === '-') index += 1;
    if (input[index] === '0') {
      index += 1;
    } else if (/[1-9]/.test(input[index] ?? '')) {
      index += 1;
      while (/[0-9]/.test(input[index] ?? '')) index += 1;
    } else {
      return fail(index);
    }
    if (input[index] === '.') {
      index += 1;
      if (!/[0-9]/.test(input[index] ?? '')) return fail(index);
      while (/[0-9]/.test(input[index] ?? '')) index += 1;
    }
    if (input[index] === 'e' || input[index] === 'E') {
      index += 1;
      if (input[index] === '+' || input[index] === '-') index += 1;
      if (!/[0-9]/.test(input[index] ?? '')) return fail(index);
      while (/[0-9]/.test(input[index] ?? '')) index += 1;
    }
    return true;
  };

  const parseLiteral = (word: string): boolean => {
    if (input.startsWith(word, index)) {
      index += word.length;
      return true;
    }
    return fail(index);
  };

  const parseValue = (): boolean => {
    skipWhitespace();
    if (index >= length) return fail(length);
    const character = input[index];
    if (character === '{') return parseObject();
    if (character === '[') return parseArray();
    if (character === '"') return parseString();
    if (character === '-' || (character >= '0' && character <= '9')) return parseNumber();
    if (character === 't') return parseLiteral('true');
    if (character === 'f') return parseLiteral('false');
    if (character === 'n') return parseLiteral('null');
    return fail(index);
  };

  const parseObject = (): boolean => {
    index += 1; // {
    skipWhitespace();
    if (input[index] === '}') {
      index += 1;
      return true;
    }
    while (true) {
      skipWhitespace();
      if (index >= length) return fail(length);
      if (input[index] !== '"') return fail(index);
      if (!parseString()) return false;
      skipWhitespace();
      if (input[index] !== ':') return fail(index);
      index += 1;
      if (!parseValue()) return false;
      skipWhitespace();
      if (input[index] === ',') {
        index += 1;
        continue;
      }
      if (input[index] === '}') {
        index += 1;
        return true;
      }
      return fail(index);
    }
  };

  const parseArray = (): boolean => {
    index += 1; // [
    skipWhitespace();
    if (input[index] === ']') {
      index += 1;
      return true;
    }
    while (true) {
      if (!parseValue()) return false;
      skipWhitespace();
      if (input[index] === ',') {
        index += 1;
        continue;
      }
      if (input[index] === ']') {
        index += 1;
        return true;
      }
      return fail(index);
    }
  };

  skipWhitespace();
  if (index >= length) return length;
  if (!parseValue()) return error;
  skipWhitespace();
  if (index < length) {
    fail(index);
    return error;
  }
  return null;
}

function hintForMessage(message: string): string {
  if (/end of (json )?(input|data)|unexpected end/i.test(message)) {
    return '入力が途中で終わっています。閉じ括弧（} や ]）や引用符（"）が閉じられているか確認してください。';
  }
  if (/double-quoted property name|expected property name|property name must be a string|expected property name or '}'/i.test(message)) {
    return 'オブジェクトのキーは、ダブルクォートで囲んだ文字列にしてください。';
  }
  if (/expected ':'/i.test(message)) {
    return 'キーの後ろにはコロン（:）を入れてください。';
  }
  if (/unexpected non-whitespace character after json/i.test(message)) {
    return 'JSONの後ろに余分な文字があります。オブジェクトや配列の外側を確認してください。';
  }
  if (/unexpected token/i.test(message)) {
    return '値の前後に不要な文字がないか、カンマや引用符の位置を確認してください。';
  }
  if (/not valid json|unexpected character|expected/i.test(message)) {
    return '値の前後に不要な文字がないか、カンマや引用符の位置を確認してください。';
  }
  return 'JSONの構文を確認してください。';
}

export function parseJson(input: string): JsonParseResult {
  if (!input.trim()) {
    return {
      ok: false,
      error: {
        rawMessage: 'Empty input',
        hint: 'JSONを入力してください。',
        line: 1,
        column: 1,
        position: 0,
        snippet: [],
      },
    };
  }

  try {
    return { ok: true, value: JSON.parse(input) as unknown };
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : String(error);
    let position: number | null = findJsonErrorPosition(input);

    if (position === null) {
      // 走査で特定できない場合は、エラーメッセージ内の位置情報を使う
      const positionMatch = rawMessage.match(/(?:at position|position)\s+(\d+)/i);
      if (positionMatch) {
        position = Number(positionMatch[1]);
      } else if (/end of (json )?(input|data)|unexpected end/i.test(rawMessage)) {
        position = input.length;
      } else {
        position = 0;
      }
    }

    const safePosition = Math.min(Math.max(position, 0), input.length);
    const before = input.slice(0, safePosition);
    const lineParts = before.split(/\r\n|\r|\n/);
    const lineIndex = lineParts.length - 1;
    const column = lineParts[lineParts.length - 1].length + 1;

    return {
      ok: false,
      error: {
        rawMessage,
        hint: hintForMessage(rawMessage),
        line: lineIndex + 1,
        column,
        position: safePosition,
        snippet: buildSnippet(input, lineIndex, column),
      },
    };
  }
}

export function formatJson(value: unknown, indent: 2 | 4 = 2): string {
  return JSON.stringify(value, null, indent);
}

export function minifyJson(value: unknown): string {
  return JSON.stringify(value);
}

export function summarizeJson(value: unknown): string {
  if (value === null) return '値は null です。';
  if (Array.isArray(value)) {
    return `配列（要素数 ${value.length.toLocaleString('ja-JP')}）`;
  }
  if (typeof value === 'object') {
    const count = Object.keys(value as Record<string, unknown>).length;
    return `オブジェクト（キー数 ${count.toLocaleString('ja-JP')}）`;
  }
  if (typeof value === 'string') return `文字列（${value.length.toLocaleString('ja-JP')}文字）`;
  return `${typeof value === 'number' ? '数値' : typeof value === 'boolean' ? '真偽値' : typeof value}`;
}
