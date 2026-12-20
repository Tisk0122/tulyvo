import { Clock3 } from 'lucide-react';
import { useState } from 'react';
import {
  CustomSelect,
  OutputPanel,
  Placeholder,
  RunBar,
  TextInput,
} from '../components/ui';

const ZONES = ['Asia/Tokyo', 'UTC', 'America/New_York', 'Europe/London', 'Asia/Shanghai'];

export default function TimezoneTool() {
  const [input, setInput] = useState('');
  const [from, setFrom] = useState('Asia/Tokyo');
  const [to, setTo] = useState('UTC');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    try {
      const date = input ? new Date(input) : new Date();
      if (Number.isNaN(date.getTime())) throw new Error('日時を解釈できませんでした。');
      const formatter = new Intl.DateTimeFormat('ja-JP', { timeZone: to, dateStyle: 'full', timeStyle: 'long' });
      setOutput(`${from}: ${date.toLocaleString('ja-JP', { timeZone: from })}\n${to}: ${formatter.format(date)}\nISO: ${date.toISOString()}`);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '変換できませんでした。');
      setOutput(null);
    }
  };

  return (
    <div className="tool-stack">
      <div className="field">
        <label className="field-label">日時（空なら現在時刻）</label>
        <TextInput value={input} onChange={setInput} placeholder="2026-12-20T12:00:00" />
      </div>
      <div className="option-bar">
        <div className="field">
          <label className="field-label">変換元</label>
          <CustomSelect value={from} onChange={setFrom} options={ZONES.map((z) => ({ value: z, label: z }))} />
        </div>
        <div className="field">
          <label className="field-label">変換先</label>
          <CustomSelect value={to} onChange={setTo} options={ZONES.map((z) => ({ value: z, label: z }))} />
        </div>
      </div>
      <RunBar onRun={run} onReset={() => { setInput(''); setOutput(null); setError(null); }} runLabel="変換する" />
      {error ? <div className="error-banner">{error}</div> : null}
      <OutputPanel title="結果">
        {output ? <pre className="code-output">{output}</pre> : <Placeholder icon={Clock3} title="結果がここに表示されます" description="日時を入力してください。" />}
      </OutputPanel>
    </div>
  );
}