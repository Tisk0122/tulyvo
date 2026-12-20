import { formatUnixSeconds } from './format';

export type TimestampUnit = 'auto' | 'seconds' | 'milliseconds';
export type ResolvedTimestampUnit = 'seconds' | 'milliseconds';

export interface DateDetails {
  /** ミリ秒単位の Unix タイムスタンプ */
  milliseconds: number;
  /** 入力が秒だった場合はそのまま、ミリ秒だった場合は 1000 で割った値 */
  seconds: number;
  local: string;
  utc: string;
  iso: string;
  timeZone: string;
  offset: string;
  weekday: string;
  resolvedUnit?: ResolvedTimestampUnit;
}

function pad(value: number, length = 2): string {
  return String(Math.abs(value)).padStart(length, '0');
}

function formatLocal(date: Date): string {
  const year = date.getFullYear();
  const yearLabel = year < 0 ? `-${pad(year, 4)}` : pad(year, 4);
  return `${yearLabel}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`;
}

function formatUtc(date: Date): string {
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(
    date.getUTCHours(),
  )}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`;
}

export function getTimeZoneLabel(date = new Date()): { timeZone: string; offset: string } {
  let timeZone: string;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'ローカル';
  } catch {
    timeZone = 'ローカル';
  }

  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const offset = `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
  return { timeZone, offset };
}

function buildDateDetails(date: Date, seconds: number, resolvedUnit?: ResolvedTimestampUnit): DateDetails {
  const { timeZone, offset } = getTimeZoneLabel(date);
  const weekday = new Intl.DateTimeFormat('ja-JP', { weekday: 'short' }).format(date);
  return {
    milliseconds: date.getTime(),
    seconds,
    local: formatLocal(date),
    utc: formatUtc(date),
    iso: date.toISOString(),
    timeZone,
    offset,
    weekday,
    resolvedUnit,
  };
}

const MIN_TIME = -8.64e15;
const MAX_TIME = 8.64e15;

export function dateFromTimestamp(input: string, unit: TimestampUnit): DateDetails {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('タイムスタンプを入力してください。');
  }
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error('タイムスタンプは整数で入力してください。');
  }

  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    throw new Error('数値として解釈できませんでした。');
  }

  const resolvedUnit: ResolvedTimestampUnit =
    unit === 'auto' ? (Math.abs(value) < 1e11 ? 'seconds' : 'milliseconds') : unit;
  const milliseconds = resolvedUnit === 'seconds' ? value * 1000 : value;

  if (milliseconds < MIN_TIME || milliseconds > MAX_TIME) {
    throw new Error('有効な日時の範囲を超えています。値と単位を確認してください。');
  }

  const date = new Date(milliseconds);
  if (Number.isNaN(date.getTime())) {
    throw new Error('有効な日時に変換できませんでした。値と単位を確認してください。');
  }

  return buildDateDetails(date, value, resolvedUnit);
}

export function dateFromLocalInput(value: string): DateDetails {
  if (!value) {
    throw new Error('日時を入力してください。');
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error('日時の形式が正しくありません。');
  }
  return buildDateDetails(date, date.getTime() / 1000);
}

export function toDatetimeLocalValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`;
}

export interface DateOutputRow {
  label: string;
  value: string;
  copyable?: boolean;
}

export function buildTimestampRows(details: DateDetails, direction: 'toDate' | 'toTimestamp'): DateOutputRow[] {
  const zone = `${details.timeZone}（${details.offset}）`;
  const rows: DateOutputRow[] = [
    { label: 'ローカル時刻', value: details.local, copyable: true },
    { label: 'UTC', value: details.utc, copyable: true },
    { label: 'ISO 8601', value: details.iso, copyable: true },
    { label: '曜日', value: details.weekday },
    { label: 'タイムゾーン', value: zone },
    { label: 'Unix timestamp（秒）', value: formatUnixSeconds(details.milliseconds), copyable: true },
    { label: 'Unix timestamp（ミリ秒）', value: String(details.milliseconds), copyable: true },
  ];
  if (direction === 'toDate' && details.resolvedUnit) {
    rows.push({
      label: '判定した単位',
      value: details.resolvedUnit === 'seconds' ? '秒' : 'ミリ秒',
    });
  }
  return rows;
}
