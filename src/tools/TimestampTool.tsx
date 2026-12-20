import { Clock3, Download, Globe2 } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  DatePicker,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
  SelectField,
  TextInput,
  TimePicker,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import {
  buildTimestampRows,
  dateFromLocalInput,
  dateFromTimestamp,
  getTimeZoneLabel,
  toDatetimeLocalValue,
  type DateDetails,
  type TimestampUnit,
} from '../lib/datetime';
import { formatUnixSeconds } from '../lib/format';

type TimestampMode = 'toDate' | 'toTimestamp';

const MODE_OPTIONS: { value: TimestampMode; label: string }[] = [
  { value: 'toDate', label: 'Timestamp → 日時' },
  { value: 'toTimestamp', label: '日時 → Timestamp' },
];

const UNIT_OPTIONS: { value: TimestampUnit; label: string }[] = [
  { value: 'auto', label: '自動判定' },
  { value: 'seconds', label: '秒' },
  { value: 'milliseconds', label: 'ミリ秒' },
];

export default function TimestampTool() {
  const [mode, setMode] = useState<TimestampMode>('toDate');
  const [timestampInput, setTimestampInput] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [datePart, setDatePart] = useState('');
  const [timePart, setTimePart] = useState('00:00');
  const [unit, setUnit] = useState<TimestampUnit>('auto');
  const [result, setResult] = useState<DateDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const timeZone = getTimeZoneLabel();

  const run = () => {
    try {
      const next = mode === 'toDate' ? dateFromTimestamp(timestampInput, unit) : dateFromLocalInput(dateInput);
      setResult(next);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '変換できませんでした。');
      setResult(null);
    }
  };

  useRunHotkey(run);

  const changeMode = (next: TimestampMode) => {
    setMode(next);
    setResult(null);
    setError(null);
  };

  const fillNow = () => {
    const now = new Date();
    if (mode === 'toDate') {
      setTimestampInput(String(unit === 'milliseconds' ? now.getTime() : Math.floor(now.getTime() / 1000)));
    } else {
      const local = toDatetimeLocalValue(now);
      setDatePart(local.slice(0, 10));
      setTimePart(local.slice(11, 16));
      setDateInput(local);
    }
  };

  const reset = () => {
    setTimestampInput('');
    setDateInput('');
    setDatePart('');
    setTimePart('00:00');
    setUnit('auto');
    setResult(null);
    setError(null);
  };

  const rows = result
    ? buildTimestampRows(result, mode).filter((row) =>
        mode === 'toDate' ? row.label !== 'ローカル時刻' : row.label !== 'Unix timestamp（秒）',
      )
    : [];

  const heroLabel = mode === 'toDate' ? 'ローカル時刻' : 'Unix timestamp（秒）';
  const heroValue = result ? (mode === 'toDate' ? result.local : formatUnixSeconds(result.milliseconds)) : '';
  const heroSub = result
    ? mode === 'toDate'
      ? `${result.timeZone}（${result.offset}）・${result.weekday}曜日`
      : result.iso
    : '';

  const allText = result
    ? [`${heroLabel}: ${heroValue}`, ...rows.map((row) => `${row.label}: ${row.value}`)].join('\n')
    : '';

  return (
    <div className="tool-stack">
      <div className="field">
        <span className="field-label">変換の方向</span>
        <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={changeMode} ariaLabel="タイムスタンプの変換方向" />
      </div>

      <div className="timezone-bar">
        <Globe2 size={16} aria-hidden="true" />
        <span>
          この端末のタイムゾーン: <strong>{timeZone.timeZone}</strong>（{timeZone.offset}）
        </span>
      </div>

      {mode === 'toDate' ? (
        <div className="field-row field-row--timestamp">
          <div className="field">
            <label htmlFor="timestamp-input" className="field-label">
              Unix Timestamp
            </label>
            <TextInput value={timestampInput} onChange={setTimestampInput} placeholder="例: 1766140200" />
            <p className="field-hint">整数で入力してください。自動判定では11桁以下を秒、12桁以上をミリ秒として扱います。</p>
          </div>
          <SelectField
            label="単位"
            value={unit}
            onChange={(event) => setUnit(event.target.value as TimestampUnit)}
            className="select-field--unit"
          >
            {UNIT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
        </div>
      ) : (
        <div className="field">
          <label htmlFor="datetime-input" className="field-label">
            日時（ローカル時刻）
          </label>
          <div className="field-row field-row--timestamp">
            <DatePicker value={datePart} onChange={(value) => { setDatePart(value); setDateInput(value ? `${value}T${timePart || '00:00'}:00` : ''); }} />
            <TimePicker value={timePart} onChange={(value) => { setTimePart(value); setDateInput(datePart ? `${datePart}T${value || '00:00'}:00` : ''); }} />
          </div>
          <p className="field-hint">
            入力した日時は、この端末のタイムゾーン（{timeZone.timeZone}）として解釈されます。
          </p>
        </div>
      )}

      <div className="inline-action-row">
        <button type="button" className="chip-btn" onClick={fillNow}>
          <Clock3 size={14} aria-hidden="true" />
          現在時刻を入力
        </button>
        <span className="field-hint">入力後、「変換する」を押してください。</span>
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="変換する" />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="変換結果"
        actions={
          <>
            <CopyButton
              text={allText}
              onCopy={copy}
              label="すべてコピー"
              message="変換結果をコピーしました"
              disabled={!result}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={!result}
              onClick={() => result && downloadText(`${allText}\n`, 'timestamp.txt')}
            >
              <Download size={15} aria-hidden="true" />
              テキストを保存
            </button>
          </>
        }
      >
        {result ? (
          <>
            <div className="timestamp-hero">
              <span className="timestamp-hero-label">{heroLabel}</span>
              <code className="timestamp-hero-value">{heroValue}</code>
              <span className="timestamp-hero-sub">{heroSub}</span>
            </div>
            <dl className="kv-list">
              {rows.map((row) => (
                <div className="kv-row" key={row.label}>
                  <dt className="kv-label">{row.label}</dt>
                  <dd className="kv-value">
                    <code>{row.value}</code>
                  </dd>
                  <span className="kv-action">
                    {row.copyable ? (
                      <CopyButton
                        text={row.value}
                        onCopy={copy}
                        label={`${row.label}をコピー`}
                        message={`${row.label}をコピーしました`}
                        iconOnly
                        variant="ghost"
                      />
                    ) : null}
                  </span>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <Placeholder
            icon={Clock3}
            title="ここに変換結果が表示されます"
            description="Timestampまたは日時を入力して「変換する」を押してください。"
          />
        )}
      </OutputPanel>
    </div>
  );
}
