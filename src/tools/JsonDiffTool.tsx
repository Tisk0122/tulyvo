import { Download, GitCompareArrows } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  CustomSelect,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  Textarea,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { downloadText } from '../lib/download';
import { parseJson } from '../lib/json';
import { diffJson } from 'diff';

type DiffMode = 'ordered' | 'sorted';

export default function JsonDiffTool() {
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [mode, setMode] = useState<DiffMode>('sorted');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const sortKeys = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sortKeys);
    if (value && typeof value === 'object') {
      return Object.keys(value as Record<string, unknown>)
        .sort()
        .reduce<Record<string, unknown>>((acc, key) => {
          acc[key] = sortKeys((value as Record<string, unknown>)[key]);
          return acc;
        }, {});
    }
    return value;
  };

  const run = () => {
    const a = parseJson(left);
    const b = parseJson(right);
    if (!a.ok) {
      setError(`左側のJSON: ${a.error.line}行目・${a.error.column}列目 ${a.error.hint}`);
      setOutput(null);
      return;
    }
    if (!b.ok) {
      setError(`右側のJSON: ${b.error.line}行目・${b.error.column}列目 ${b.error.hint}`);
      setOutput(null);
      return;
    }
    const leftValue = mode === 'sorted' ? sortKeys(a.value) : a.value;
    const rightValue = mode === 'sorted' ? sortKeys(b.value) : b.value;
    const changes = diffJson(leftValue as never, rightValue as never);
    const lines: string[] = [];
    for (const change of changes) {
      const prefix = change.added ? '+' : change.removed ? '-' : ' ';
      const text = (change.value ?? '').replace(/\n$/, '');
      for (const line of text.split('\n')) {
        lines.push(`${prefix} ${line}`);
      }
    }
    setOutput(lines.join('\n'));
    setError(null);
  };

  return (
    <div className="tool-stack">
      <div className="options-grid">
        <div className="field">
          <label className="field-label">左側（変更前）</label>
          <Textarea rows={10} value={left} onChange={(next) => setLeft(next)} spellCheck={false} />
        </div>
        <div className="field">
          <label className="field-label">右側（変更後）</label>
          <Textarea rows={10} value={right} onChange={(next) => setRight(next)} spellCheck={false} />
        </div>
      </div>
      <div className="option-bar">
        <div className="option-bar-item">
          <span className="field-label">比較モード</span>
          <CustomSelect<DiffMode> value={mode} onChange={setMode} options={[{ value: 'sorted', label: 'キー順を無視して比較' }, { value: 'ordered', label: 'キー順も比較' }]} />
        </div>
      </div>
      <RunBar onRun={run} onReset={() => { setLeft(''); setRight(''); setOutput(null); setError(null); }} runLabel="比較する" />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="差分" actions={<><CopyButton text={output ?? ''} onCopy={copy} label="コピー" message="差分をコピーしました" disabled={!output} /><button className="btn btn--secondary btn--sm" disabled={!output} onClick={() => output && downloadText(output, 'json-diff.txt')}><Download size={15} />保存</button></>}>
        {output ? <pre className="code-output">{output}</pre> : <Placeholder icon={GitCompareArrows} title="差分がここに表示されます" description="2つのJSONを入力して比較してください。" />}
      </OutputPanel>
    </div>
  );
}