import { diffLines } from 'diff';

export type DiffRowType = 'same' | 'added' | 'removed';

export interface DiffRow {
  type: DiffRowType;
  oldLine: number | null;
  newLine: number | null;
  text: string;
}

export interface TextDiffResult {
  rows: DiffRow[];
  added: number;
  removed: number;
  unchanged: number;
  identical: boolean;
}

function splitPartLines(value: string): string[] {
  const lines = value.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

/**
 * 行単位の差分を、表示用の行配列に変換する。
 * 改行コードの違い（CRLF と LF）だけでは差分にしない。
 */
export function diffTexts(before: string, after: string): TextDiffResult {
  // 末尾の改行の有無だけで最終行が変更扱いにならないよう、両方に改行を補う
  const normalize = (value: string) => {
    const unified = value.replace(/\r\n?/g, '\n');
    if (unified === '' || unified.endsWith('\n')) return unified;
    return `${unified}\n`;
  };
  const parts = diffLines(normalize(before), normalize(after));

  const rows: DiffRow[] = [];
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  let oldLine = 1;
  let newLine = 1;

  for (const part of parts) {
    for (const text of splitPartLines(part.value)) {
      if (part.added) {
        rows.push({ type: 'added', oldLine: null, newLine: newLine++, text });
        added += 1;
      } else if (part.removed) {
        rows.push({ type: 'removed', oldLine: oldLine++, newLine: null, text });
        removed += 1;
      } else {
        rows.push({ type: 'same', oldLine: oldLine++, newLine: newLine++, text });
        unchanged += 1;
      }
    }
  }

  return {
    rows,
    added,
    removed,
    unchanged,
    identical: added === 0 && removed === 0,
  };
}
