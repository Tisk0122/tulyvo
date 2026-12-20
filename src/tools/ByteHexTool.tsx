import { Binary, Download } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
  Textarea,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';

type Mode = 'text-to-hex' | 'hex-to-text' | 'text-to-bytes';

export default function ByteHexTool() {
  const [mode, setMode] = useState<Mode>('text-to-hex');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    try {
      if (mode === 'text-to-hex') {
        const bytes = new TextEncoder().encode(input);
        setOutput(Array.from(bytes).map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' '));
      } else if (mode === 'hex-to-text') {
        const cleaned = input.replace(/[^0-9a-fA-F]/g, '');
        if (cleaned.length % 2 !== 0) throw new Error('16進数は2桁ずつ指定してください。');
        const bytes = new Uint8Array(cleaned.match(/.{2}/g)!.map((b) => parseInt(b, 16)));
        setOutput(new TextDecoder().decode(bytes));
      } else {
        const bytes = new TextEncoder().encode(input);
        setOutput(Array.from(bytes).join(' '));
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '変換できませんでした。');
      setOutput(null);
    }
  };

  useRunHotkey(run);

  return (
    <div className="tool-stack">
      <div className="field">
        <span className="field-label">変換</span>
        <SegmentedControl
          options={[
            { value: 'text-to-hex', label: 'テキスト → 16進数' },
            { value: 'hex-to-text', label: '16進数 → テキスト' },
            { value: 'text-to-bytes', label: 'テキスト → バイト列' },
          ]}
          value={mode}
          onChange={(v) => { setMode(v as Mode); setOutput(null); setError(null); }}
          ariaLabel="バイト・16進数変換"
        />
      </div>
      <div className="field">
        <label className="field-label">入力</label>
        <Textarea rows={8} value={input} onChange={(next) => setInput(next)} spellCheck={false} />
      </div>
      <RunBar onRun={run} onReset={() => { setInput(''); setOutput(null); setError(null); }} runLabel="変換する" />
      {error ? <div className="error-banner">{error}</div> : null}
      <OutputPanel title="結果" actions={<><CopyButton text={output ?? ''} onCopy={copy} label="コピー" message="結果をコピーしました" disabled={!output} /><button className="btn btn--secondary btn--sm" disabled={!output} onClick={() => output && downloadText(output, 'bytes.txt')}><Download size={15} />保存</button></>}>
        {output ? <Textarea rows={8} value={output} /> : <Placeholder icon={Binary} title="結果がここに表示されます" description="テキストまたは16進数を入力してください。" />}
      </OutputPanel>
    </div>
  );
}