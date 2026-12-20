import { Type, Download } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
  Textarea,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';

type Mode = 'char-to-points' | 'points-to-char' | 'escape';

function toHex(value: number): string {
  return 'U+' + value.toString(16).toUpperCase().padStart(4, '0');
}

function utf8Bytes(char: string): string {
  return Array.from(new TextEncoder().encode(char)).map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

export default function UnicodeTool() {
  const [mode, setMode] = useState<Mode>('char-to-points');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    try {
      if (mode === 'char-to-points') {
        const lines = Array.from(input).map((ch) => `${ch}  ${toHex(ch.codePointAt(0) ?? 0)}  UTF-8: ${utf8Bytes(ch)}  UTF-16: 0x${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase()}`);
        setOutput(lines.join('\n'));
      } else if (mode === 'points-to-char') {
        const points = input.match(/U\+[0-9A-Fa-f]+|0x[0-9A-Fa-f]+|\d+/g) ?? [];
        setOutput(points.map((p) => {
          const value = p.startsWith('U+') || p.startsWith('u+') ? parseInt(p.slice(2), 16) : p.startsWith('0x') ? parseInt(p, 16) : parseInt(p, 10);
          return String.fromCodePoint(value);
        }).join(''));
      } else {
        setOutput(Array.from(input).map((ch) => `\\u{${(ch.codePointAt(0) ?? 0).toString(16)}}`).join(''));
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
            { value: 'char-to-points', label: '文字 → コードポイント' },
            { value: 'points-to-char', label: 'コードポイント → 文字' },
            { value: 'escape', label: 'エスケープ' },
          ]}
          value={mode}
          onChange={(v) => { setMode(v as Mode); setOutput(null); setError(null); }}
          ariaLabel="Unicode変換"
        />
      </div>
      <div className="field">
        <label className="field-label">入力</label>
        <Textarea rows={8} value={input} onChange={(next) => setInput(next)} spellCheck={false} />
      </div>
      <RunBar onRun={run} onReset={() => { setInput(''); setOutput(null); setError(null); }} runLabel="変換する" />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="結果" actions={<><CopyButton text={output ?? ''} onCopy={copy} label="コピー" message="結果をコピーしました" disabled={!output} /><button className="btn btn--secondary btn--sm" disabled={!output} onClick={() => output && downloadText(output, 'unicode.txt')}><Download size={15} />保存</button></>}>
        {output ? <Textarea rows={8} value={output} /> : <Placeholder icon={Type} title="結果がここに表示されます" description="文字またはコードポイントを入力してください。" />}
      </OutputPanel>
    </div>
  );
}