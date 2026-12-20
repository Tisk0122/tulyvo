import { Link2 } from 'lucide-react';
import { useState } from 'react';
import { OutputPanel, Placeholder, RunBar, TextInput } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';

interface Part { label: string; value: string }

export default function UrlParseTool() {
  const [input, setInput] = useState('');
  const [parts, setParts] = useState<Part[]>([]);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    try {
      const url = new URL(input.trim());
      const params = Array.from(url.searchParams.entries()).map(([k, v]) => `${k}=${v}`).join('\n');
      setParts([
        { label: 'プロトコル', value: url.protocol },
        { label: 'ユーザー名', value: url.username || '（なし）' },
        { label: 'パスワード', value: url.password ? '（設定あり）' : '（なし）' },
        { label: 'ホスト', value: url.hostname },
        { label: 'ポート', value: url.port || '（既定）' },
        { label: 'オリジン', value: url.origin },
        { label: 'パス', value: url.pathname },
        { label: 'クエリ', value: url.search || '（なし）' },
        { label: 'ハッシュ', value: url.hash || '（なし）' },
        { label: 'パラメータ', value: params || '（なし）' },
      ]);
      setError(null);
    } catch {
      setError('URLとして解釈できませんでした。プロトコルを含めて入力してください。');
      setParts([]);
    }
  };

  useRunHotkey(run);

  const text = parts.map((p) => `${p.label}: ${p.value}`).join('\n');

  return (
    <div className="tool-stack">
      <div className="field">
        <label className="field-label">URL</label>
        <TextInput value={input} onChange={setInput} placeholder="https://example.com:8080/path?q=tulyvo#section" />
      </div>
      <RunBar onRun={run} onReset={() => { setInput(''); setParts([]); setError(null); }} runLabel="解析する" />
      {error ? <div className="error-banner">{error}</div> : null}
      <OutputPanel title="URL構造" actions={<button className="btn btn--secondary btn--sm" disabled={!parts.length} onClick={() => copy(text)}>コピー</button>}>
        {parts.length ? (
          <div className="parsed-result">
            {parts.map((p) => (
              <div key={p.label} className="parsed-meta-row">
                <span className="parsed-meta-label">{p.label}</span>
                <code className="parsed-meta-value">{p.value}</code>
              </div>
            ))}
          </div>
        ) : (
          <Placeholder icon={Link2} title="URL構造がここに表示されます" description="URLを入力して解析してください。" />
        )}
      </OutputPanel>
    </div>
  );
}