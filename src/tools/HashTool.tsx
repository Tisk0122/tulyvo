import { Download, Hash } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import { HASH_ALGORITHMS, hashText, type HashAlgorithm } from '../lib/hash';

const ALGORITHM_OPTIONS = HASH_ALGORITHMS.map((item) => ({ value: item.value, label: item.label }));

export default function HashTool() {
  const [input, setInput] = useState('');
  const [algorithm, setAlgorithm] = useState<HashAlgorithm>('SHA-256');
  const [output, setOutput] = useState<string | null>(null);
  const [outputAlgorithm, setOutputAlgorithm] = useState<HashAlgorithm>('SHA-256');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const runRef = useRef(0);
  const copy = useCopy();

  const run = async () => {
    if (loading) return;
    if (input.length === 0) {
      setError('ハッシュ値を計算するテキストを入力してください。');
      setOutput(null);
      return;
    }

    runRef.current += 1;
    const runId = runRef.current;
    setLoading(true);
    setError(null);
    try {
      const digest = await hashText(input, algorithm);
      if (runRef.current !== runId) return;
      setOutput(digest);
      setOutputAlgorithm(algorithm);
    } catch (caught) {
      if (runRef.current !== runId) return;
      setError(caught instanceof Error ? caught.message : 'ハッシュ値を計算できませんでした。');
      setOutput(null);
    } finally {
      if (runRef.current === runId) setLoading(false);
    }
  };

  useRunHotkey(run);

  const reset = () => {
    runRef.current += 1;
    setLoading(false);
    setInput('');
    setAlgorithm('SHA-256');
    setOutput(null);
    setError(null);
  };

  const changeAlgorithm = (next: HashAlgorithm) => {
    runRef.current += 1;
    setLoading(false);
    setAlgorithm(next);
    setOutput(null);
    setError(null);
  };

  const inputBytes = new TextEncoder().encode(input).length;
  const outputMeta = HASH_ALGORITHMS.find((item) => item.value === outputAlgorithm);

  return (
    <div className="tool-stack">
      <div className="field">
        <div className="field-head">
          <label htmlFor="hash-input" className="field-label">
            テキスト
          </label>
          <span className="field-meta">入力 {inputBytes.toLocaleString('ja-JP')} バイト</span>
        </div>
        <textarea
          id="hash-input"
          className="textarea"
          rows={7}
          placeholder="ハッシュ値を計算したいテキストを入力してください。"
          value={input}
          onChange={(event) => {
            runRef.current += 1;
            setLoading(false);
            setInput(event.target.value);
          }}
          spellCheck={false}
        />
      </div>

      <div className="field">
        <span className="field-label">アルゴリズム</span>
        <SegmentedControl
          options={ALGORITHM_OPTIONS}
          value={algorithm}
          onChange={changeAlgorithm}
          ariaLabel="ハッシュアルゴリズム"
        />
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="計算する" loading={loading} />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="ハッシュ値"
        actions={
          <>
            <CopyButton
              text={output ?? ''}
              onCopy={copy}
              label="コピー"
              message={`${outputAlgorithm}のハッシュ値をコピーしました`}
              disabled={output === null}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={output === null}
              onClick={() => output !== null && downloadText(`${outputAlgorithm}: ${output}\n`, 'hash.txt')}
            >
              <Download size={15} aria-hidden="true" />
              テキストを保存
            </button>
          </>
        }
      >
        {output !== null ? (
          <>
            <div className="hash-result">
              <span className="hash-algorithm">{outputAlgorithm}</span>
              <code className="hash-value">{output}</code>
            </div>
            <div className="result-meta">
              <span>{outputMeta?.bits ?? 256}ビット・16進数で表示</span>
              <span className="meta-muted">Web Crypto APIで計算</span>
            </div>
          </>
        ) : loading ? (
          <Placeholder icon={Hash} title="ハッシュ値を計算しています…" compact />
        ) : (
          <Placeholder
            icon={Hash}
            title="ここにハッシュ値が表示されます"
            description="テキストを入力し、アルゴリズムを選んで「計算する」を押してください。"
          />
        )}
      </OutputPanel>

      <p className="tool-note">
        SHA-256・SHA-384・SHA-512は、ブラウザに搭載されたWeb Crypto APIで計算します。入力したテキストは外部に送信されません。
      </p>
    </div>
  );
}
