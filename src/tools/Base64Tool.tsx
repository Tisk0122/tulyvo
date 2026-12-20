import { Binary, Download } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
  SwitchRow,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import { decodeBase64, encodeBase64 } from '../lib/encoding';

type Base64Mode = 'encode' | 'decode';

const MODE_OPTIONS: { value: Base64Mode; label: string }[] = [
  { value: 'encode', label: 'エンコード' },
  { value: 'decode', label: 'デコード' },
];

export default function Base64Tool() {
  const [mode, setMode] = useState<Base64Mode>('encode');
  const [input, setInput] = useState('');
  const [urlSafe, setUrlSafe] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    if (input.length === 0) {
      setError(mode === 'encode' ? 'エンコードするテキストを入力してください。' : 'デコードするBase64文字列を入力してください。');
      setOutput(null);
      return;
    }

    try {
      const next = mode === 'encode' ? encodeBase64(input, urlSafe) : decodeBase64(input);
      setError(null);
      setOutput(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '変換できませんでした。');
      setOutput(null);
    }
  };

  useRunHotkey(run);

  const changeMode = (next: Base64Mode) => {
    setMode(next);
    setOutput(null);
    setError(null);
  };

  const reset = () => {
    setInput('');
    setUrlSafe(false);
    setOutput(null);
    setError(null);
  };

  const inputLabel = mode === 'encode' ? 'テキスト' : 'Base64文字列';
  const outputLabel = mode === 'encode' ? 'Base64' : 'デコード結果';

  return (
    <div className="tool-stack">
      <div className="field">
        <span className="field-label">変換の方向</span>
        <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={changeMode} ariaLabel="Base64の変換方向" />
      </div>

      <div className="field">
        <div className="field-head">
          <label htmlFor="base64-input" className="field-label">
            {inputLabel}
          </label>
          <span className="field-meta">{mode === 'encode' ? 'UTF-8対応' : 'URL-safe形式にも対応'}</span>
        </div>
        <textarea
          id="base64-input"
          className={`textarea ${mode === 'decode' ? 'textarea--mono' : ''}`.trim()}
          rows={7}
          placeholder={
            mode === 'encode'
              ? 'エンコードしたいテキストを入力してください。日本語や絵文字も変換できます。'
              : 'デコードしたいBase64文字列を貼り付けてください。例: VHVseXZv'
          }
          value={input}
          onChange={(event) => setInput(event.target.value)}
          spellCheck={false}
        />
      </div>

      {mode === 'encode' ? (
        <div className="option-panel">
          <SwitchRow
            label="URL-safe形式で出力"
            description="「+」を「-」、「/」を「_」に置き換え、末尾の「=」を省略します。"
            checked={urlSafe}
            onChange={setUrlSafe}
          />
        </div>
      ) : (
        <p className="tool-note">
          標準のBase64とURL-safe形式（- と _ を使う形式）のどちらもデコードできます。空白や改行は自動で無視します。
        </p>
      )}

      <RunBar onRun={run} onReset={reset} runLabel={mode === 'encode' ? 'エンコードする' : 'デコードする'} />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title={outputLabel}
        actions={
          <>
            <CopyButton
              text={output ?? ''}
              onCopy={copy}
              label="コピー"
              message={mode === 'encode' ? 'Base64をコピーしました' : 'デコード結果をコピーしました'}
              disabled={output === null}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={output === null}
              onClick={() => output !== null && downloadText(output, mode === 'encode' ? 'base64.txt' : 'decoded.txt')}
            >
              <Download size={15} aria-hidden="true" />
              テキストを保存
            </button>
          </>
        }
      >
        {output !== null ? (
          <textarea
            readOnly
            className={`textarea ${mode === 'encode' ? 'textarea--mono' : ''}`.trim()}
            rows={7}
            value={output}
            aria-label={outputLabel}
          />
        ) : (
          <Placeholder
            icon={Binary}
            title="ここに変換結果が表示されます"
            description={
              mode === 'encode'
                ? 'テキストを入力して「エンコードする」を押してください。'
                : 'Base64文字列を入力して「デコードする」を押してください。'
            }
          />
        )}
      </OutputPanel>
    </div>
  );
}
