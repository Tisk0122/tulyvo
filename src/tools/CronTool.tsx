import { Clock3, Download } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SelectField,
  TextInput,
  NumberInput,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import { CronExpressionParser } from 'cron-parser';

const TIMEZONES = ['Asia/Tokyo', 'UTC', 'America/New_York', 'Europe/London'];

export default function CronTool() {
  const [expr, setExpr] = useState('*/5 * * * *');
  const [tz, setTz] = useState('Asia/Tokyo');
  const [count, setCount] = useState('10');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    try {
      const interval = CronExpressionParser.parse(expr, { tz });
      const n = Math.min(Math.max(Number(count) || 10, 1), 50);
      const lines: string[] = [`式: ${expr}`, `タイムゾーン: ${tz}`, ''];
      const current = interval;
      for (let i = 0; i < n; i++) {
        const next = current.next();
        lines.push(`${i + 1}. ${next.toDate().toLocaleString('ja-JP', { timeZone: tz })} (${next.toISOString()})`);
      }
      setOutput(lines.join('\n'));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Cron式を解析できませんでした。');
      setOutput(null);
    }
  };

  useRunHotkey(run);

  return (
    <div className="tool-stack">
      <div className="field">
        <label className="field-label">Cron式</label>
        <TextInput value={expr} onChange={setExpr} />
      </div>
      <div className="option-bar">
        <SelectField label="タイムゾーン" value={tz} onChange={(e) => setTz(e.target.value)}>
          {TIMEZONES.map((z) => <option key={z} value={z}>{z}</option>)}
        </SelectField>
        <div className="field">
          <label className="field-label">表示件数</label>
          <NumberInput min={1} max={50} value={count} onChange={(next) => setCount(String(next))} />
        </div>
      </div>
      <RunBar onRun={run} onReset={() => { setExpr('*/5 * * * *'); setOutput(null); setError(null); }} runLabel="解析する" />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="実行予定" actions={<><CopyButton text={output ?? ''} onCopy={copy} label="コピー" message="結果をコピーしました" disabled={!output} /><button className="btn btn--secondary btn--sm" disabled={!output} onClick={() => output && downloadText(output, 'cron.txt')}><Download size={15} />保存</button></>}>
        {output ? <pre className="code-output">{output}</pre> : <Placeholder icon={Clock3} title="実行予定がここに表示されます" description="Cron式を入力してください。5フィールド形式（分 時 日 月 曜日）に対応します。" />}
      </OutputPanel>
    </div>
  );
}