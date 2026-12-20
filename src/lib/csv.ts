export type CsvDelimiter = ',' | '\t' | ';';

export const CSV_DELIMITER_LABELS: Record<CsvDelimiter, string> = {
  ',': 'カンマ',
  '\t': 'タブ',
  ';': 'セミコロン',
};

function countDelimiterOutsideQuotes(line: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (inQuotes && line[index + 1] === '"') {
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && character === delimiter) {
      count += 1;
    }
  }
  return count;
}

export function detectDelimiter(input: string): CsvDelimiter {
  const text = input.replace(/^\uFEFF/, '');
  const lines = text
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim() !== '')
    .slice(0, 8);
  if (lines.length === 0) return ',';

  let best: CsvDelimiter = ',';
  let bestScore = -1;

  for (const delimiter of [',', '\t', ';'] as CsvDelimiter[]) {
    const counts = lines.map((line) => countDelimiterOutsideQuotes(line, delimiter));
    const positiveCount = counts.filter((count) => count > 0).length;
    if (positiveCount === 0) continue;

    const coverage = positiveCount / lines.length;
    const firstCount = counts[0];
    const sameAsFirst = counts.filter((count) => count === firstCount).length;
    const score = coverage * 1000 + Math.min(firstCount, 20) * 10 + sameAsFirst;
    if (score > bestScore) {
      bestScore = score;
      best = delimiter;
    }
  }

  return best;
}

/**
 * RFC 4180 準拠の CSV パーサー。
 * 引用符内の区切り文字・改行・二重引用符（""）に対応する。
 */
export function parseCsv(input: string, delimiter: CsvDelimiter): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let quoteClosed = false;
  let quoteStartLine = 1;
  let line = 1;

  const finishField = () => {
    row.push(field);
    field = '';
    quoteClosed = false;
  };

  const finishRow = () => {
    row.push(field);
    field = '';
    quoteClosed = false;
    rows.push(row);
    row = [];
  };

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (inQuotes) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
          quoteClosed = true;
        }
      } else if (character === '\r') {
        if (text[index + 1] === '\n') index += 1;
        field += '\n';
        line += 1;
      } else if (character === '\n') {
        field += '\n';
        line += 1;
      } else {
        field += character;
      }
      continue;
    }

    if (quoteClosed) {
      if (character === delimiter) {
        finishField();
      } else if (character === '\r' || character === '\n') {
        if (character === '\r' && text[index + 1] === '\n') index += 1;
        finishRow();
        line += 1;
      } else if (character === ' ' || character === '\t') {
        // 閉じ引用符の後ろの空白は無視する
      } else {
        throw new Error(`${line}行目: 引用符を閉じた後に文字があります。引用符の位置を確認してください。`);
      }
      continue;
    }

    if (character === '"') {
      if (field === '') {
        inQuotes = true;
        quoteStartLine = line;
      } else {
        throw new Error(
          `${line}行目: 引用符はフィールドの先頭に置くか、" を2つ重ねてエスケープしてください。`,
        );
      }
    } else if (character === delimiter) {
      finishField();
    } else if (character === '\r' || character === '\n') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      finishRow();
      line += 1;
    } else {
      field += character;
    }
  }

  if (inQuotes) {
    throw new Error(`${quoteStartLine}行目で始まった引用符（"）が閉じられていません。`);
  }

  if (field !== '' || row.length > 0 || quoteClosed) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function uniqueKey(base: string, used: Set<string>): string {
  let key = base;
  let suffix = 2;
  while (used.has(key)) {
    key = `${base}_${suffix}`;
    suffix += 1;
  }
  used.add(key);
  return key;
}

export interface CsvToJsonOptions {
  delimiter: CsvDelimiter;
  header: boolean;
}

export interface CsvToJsonResult {
  data: Record<string, string>[];
  columns: string[];
  rows: number;
}

export function csvToJson(input: string, options: CsvToJsonOptions): CsvToJsonResult {
  if (!input.trim()) {
    throw new Error('変換するCSVを入力してください。');
  }

  const allRows = parseCsv(input, options.delimiter);
  const rows = allRows.filter((row) => row.some((cell) => cell.trim() !== ''));

  if (rows.length === 0) {
    throw new Error('CSVにデータがありません。');
  }

  const used = new Set<string>();
  let columns: string[];
  let dataRows: string[][];

  if (options.header) {
    columns = rows[0].map((cell, index) => uniqueKey(cell.trim() || `column${index + 1}`, used));
    dataRows = rows.slice(1);
  } else {
    const width = Math.max(...rows.map((row) => row.length));
    columns = Array.from({ length: width }, (_, index) => uniqueKey(`column${index + 1}`, used));
    dataRows = rows;
  }

  // 見出しより列が多い行がある場合は、追加の列名を全行で共通にする
  const maxRowLength = dataRows.reduce((max, row) => Math.max(max, row.length), columns.length);
  const extraColumns: { index: number; key: string }[] = [];
  for (let index = columns.length; index < maxRowLength; index += 1) {
    extraColumns.push({ index, key: uniqueKey(`column${index + 1}`, used) });
  }

  const data = dataRows.map((row) => {
    const record: Record<string, string> = {};
    columns.forEach((column, index) => {
      record[column] = row[index] ?? '';
    });
    extraColumns.forEach(({ index, key }) => {
      record[key] = row[index] ?? '';
    });
    return record;
  });

  return {
    data,
    columns: [...columns, ...extraColumns.map(({ key }) => key)],
    rows: data.length,
  };
}

function stringifyCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function escapeCsvCell(value: string, delimiter: CsvDelimiter): string {
  const needsQuotes =
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r') ||
    value.includes(delimiter) ||
    value !== value.trim();
  if (!needsQuotes) return value;
  return `"${value.replace(/"/g, '""')}"`;
}

export interface JsonToCsvOptions {
  delimiter: CsvDelimiter;
  header: boolean;
}

export interface JsonToCsvResult {
  csv: string;
  columns: string[];
  rows: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function jsonToCsv(input: string, options: JsonToCsvOptions): JsonToCsvResult {
  if (!input.trim()) {
    throw new Error('変換するJSONを入力してください。');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new Error('JSONを解析できませんでした。構文を確認してください。');
  }

  let items: unknown[];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (isPlainObject(parsed)) {
    items = [parsed];
  } else {
    throw new Error('JSONはオブジェクトの配列、または1つのオブジェクトを入力してください。');
  }

  if (items.length === 0) {
    throw new Error('変換するデータがありません。JSON配列が空です。');
  }
  if (!items.every(isPlainObject)) {
    throw new Error('配列のすべての要素がオブジェクトである必要があります。');
  }

  const columns: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    for (const key of Object.keys(item)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }

  if (columns.length === 0) {
    throw new Error('変換できる列がありません。オブジェクトにキーがありません。');
  }

  const lines: string[] = [];
  if (options.header) {
    lines.push(columns.map((column) => escapeCsvCell(column, options.delimiter)).join(options.delimiter));
  }
  for (const item of items) {
    lines.push(
      columns
        .map((column) => escapeCsvCell(stringifyCell(item[column]), options.delimiter))
        .join(options.delimiter),
    );
  }

  return { csv: lines.join('\n'), columns, rows: items.length };
}
