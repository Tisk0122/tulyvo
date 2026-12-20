import { AlertCircle, Braces, CheckCircle2, Download } from 'lucide-react';
import { useState } from 'react';
import { CopyButton, OutputPanel, Placeholder, RunBar, SegmentedControl, SelectField } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import {
  formatJson,
  minifyJson,
  parseJson,
  summarizeJson,
  type JsonError,
} from '../lib/json';

type JsonMode = 'format' | 'minify' | 'validate';

const MODE_OPTIONS: { value: JsonMode; label: string }[] = [
  { value: 'format', label: '整形' },
  { value: 'minify', label: '圧縮' },
  { value: 'validate', label: '検証' },
];

interface JsonResult {
  output: string | null;
  summary: string;
  typeLabel: string;
  message: string;
}

export default function JsonTool() {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<JsonMode>('format');
  const [indent, setIndent] = useState<'2' | '4'>('2');
  const [result, setResult] = useState<JsonResult | null>(null);
  const [error, setError] = useState<JsonError | null>(null);
  const copy = useCopy();

  const run = () => {
    const parsed = parseJson(input);
    if (!parsed.ok) {
      setError(parsed.error);
      setResult(null);
      return;
    }

    setError(null);
    const typeLabel = summarizeJson(parsed.value);
    if (mode === 'format') {
      setResult({
        output: formatJson(parsed.value, indent === '4' ? 4 : 2),
        summary: '見やすく整形しました',
        typeLabel,
        message: '整形しました',
      });
    } else if (mode === 'minify') {
      setResult({
        output: minifyJson(parsed.value),
        summary: '余分な空白を除いて1行に圧縮しました',
        typeLabel,
        message: '圧縮しました',
      });
    } else {
      setResult({
        output: null,
        summary: '構文エラーは見つかりませんでした',
        typeLabel,
        message: '検証しました',
      });
    }
  };

  useRunHotkey(run);

  const reset = () => {
    setInput('');
    setMode('format');
    setIndent('2');
    setResult(null);
    setError(null);
  };

  const changeMode = (next: JsonMode) => {
    setMode(next);
    setResult(null);
    setError(null);
  };

  const hasOutput = result !== null && result.output !== null;
  const outputFilename = mode === 'minify' ? 'minified.json' : 'formatted.json';

  return (
    <div className="tool-stack">
      <div className="field">
        <div className="field-head">
          <label htmlFor="json-input" className="field-label">
            JSON
          </label>
          <span className="field-meta">入力はブラウザ内だけで処理されます</span>
        </div>
        <textarea
          id="json-input"
          className="textarea textarea--mono"
          rows={11}
          placeholder={'JSONを貼り付けてください。\n例: {"name":"Tulyvo","tools":18}'}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          spellCheck={false}
        />
      </div>

      <div className="option-bar">
        <div className="option-bar-item">
          <span className="field-label">処理</span>
          <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={changeMode} ariaLabel="JSONの処理" />
        </div>
        {mode === 'format' ? (
          <SelectField
            label="インデント"
            value={indent}
            onChange={(event) => setIndent(event.target.value as '2' | '4')}
            className="select-field--compact"
          >
            <option value="2">2スペース</option>
            <option value="4">4スペース</option>
          </SelectField>
        ) : null}
      </div>

      <RunBar onRun={run} onReset={reset} runLabel={mode === 'validate' ? '検証する' : mode === 'minify' ? '圧縮する' : '整形する'} />

      {error ? (
        <div className="json-error" role="alert">
          <div className="json-error-head">
            <AlertCircle size={18} aria-hidden="true" />
            <div>
              <p className="json-error-title">
                {error.rawMessage === 'Empty input' ? 'JSONが入力されていません' : 'JSONを解析できませんでした'}
              </p>
              {error.snippet.length > 0 ? (
                <p className="json-error-location">
                  {error.line}行目・{error.column}列目
                </p>
              ) : null}
            </div>
          </div>
          <p className="json-error-hint">{error.hint}</p>
          {error.snippet.length > 0 ? (
            <pre className="json-error-snippet" aria-label="エラー箇所の周辺">
              <code>{error.snippet.join('\n')}</code>
            </pre>
          ) : null}
          {error.rawMessage !== 'Empty input' ? <p className="json-error-raw">詳細: {error.rawMessage}</p> : null}
        </div>
      ) : null}

      <OutputPanel
        title={mode === 'validate' ? '検証結果' : '出力'}
        actions={
          <>
            <CopyButton
              text={result?.output ?? ''}
              onCopy={copy}
              label="コピー"
              message={mode === 'minify' ? '圧縮したJSONをコピーしました' : '整形したJSONをコピーしました'}
              disabled={!hasOutput}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={!hasOutput}
              onClick={() => result?.output != null && downloadText(result.output, outputFilename, 'application/json;charset=utf-8')}
            >
              <Download size={15} aria-hidden="true" />
              JSONを保存
            </button>
          </>
        }
      >
        {result ? (
          <>
            {result.output !== null ? (
              <textarea
                readOnly
                className="textarea textarea--mono"
                rows={12}
                value={result.output}
                aria-label="変換結果のJSON"
              />
            ) : (
              <div className="validation-success" role="status">
                <span className="validation-success-icon" aria-hidden="true">
                  <CheckCircle2 size={24} />
                </span>
                <div>
                  <p className="validation-success-title">有効なJSONです</p>
                  <p className="validation-success-desc">{result.typeLabel}</p>
                </div>
              </div>
            )}
            <div className="result-meta">
              <span>{result.summary}</span>
              <span className="meta-muted">{result.typeLabel}</span>
            </div>
          </>
        ) : (
          <Placeholder
            icon={Braces}
            title="ここに結果が表示されます"
            description="JSONを入力し、処理を選んで実行してください。構文エラーがある場合は、該当の行と列を表示します。"
          />
        )}
      </OutputPanel>
    </div>
  );
}
