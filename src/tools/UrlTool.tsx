import { Download, Link2 } from 'lucide-react';
import { useState } from 'react';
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
import {
  decodeUrlText,
  encodeUrlText,
  parsedUrlToJson,
  parseUrlParams,
  type ParsedUrl,
  type UrlEncodeMode,
} from '../lib/encoding';

type UrlMode = 'encode' | 'decode' | 'parse';

const MODE_OPTIONS: { value: UrlMode; label: string }[] = [
  { value: 'encode', label: 'エンコード' },
  { value: 'decode', label: 'デコード' },
  { value: 'parse', label: 'パラメータ解析' },
];

const URL_MODE_OPTIONS: { value: UrlEncodeMode; label: string }[] = [
  { value: 'component', label: '部品として' },
  { value: 'full', label: 'URL全体' },
];

const PLACEHOLDERS: Record<UrlMode, string> = {
  encode: 'エンコードしたいテキストやURLを入力してください。例: 検索 キーワード&lang=ja',
  decode: 'デコードしたい文字列を入力してください。例: https%3A%2F%2Fexample.com%2F%3Fq%3D%E6%97%A5%E6%9C%AC%E8%AA%9E',
  parse: 'URLまたはクエリ文字列を入力してください。例: https://example.com/search?q=tulyvo&lang=ja',
};

function urlModeHint(mode: UrlMode, urlMode: UrlEncodeMode): string {
  if (mode === 'parse') {
    return 'URLだけではなく「q=tulyvo&lang=ja」のようなクエリ文字列だけでも解析できます。値はデコードされた状態で表示されます。';
  }
  if (mode === 'encode') {
    return urlMode === 'component'
      ? 'encodeURIComponent 相当。スペースは %20 に、: や / なども含めてエンコードします。クエリの値やパスを変換するときに使います。'
      : 'encodeURI 相当。URLの構造（: / ? & = など）を保ったまま、日本語やスペースなどをエンコードします。';
  }
  return urlMode === 'component'
    ? 'decodeURIComponent 相当。%エンコードされた文字列をすべて元の文字に戻します。'
    : 'decodeURI 相当。URLの構造を保ったまま、%エンコードされた文字を元に戻します。';
}

export default function UrlTool() {
  const [mode, setMode] = useState<UrlMode>('encode');
  const [urlMode, setUrlMode] = useState<UrlEncodeMode>('component');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedUrl | null>(null);
  const [parsedJson, setParsedJson] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const clearResult = () => {
    setOutput(null);
    setParsed(null);
    setParsedJson(null);
  };

  const run = () => {
    if (!input.trim()) {
      setError(mode === 'parse' ? 'URLまたはクエリ文字列を入力してください。' : '処理する文字列を入力してください。');
      clearResult();
      return;
    }

    try {
      if (mode === 'parse') {
        const nextParsed = parseUrlParams(input);
        setParsed(nextParsed);
        setParsedJson(parsedUrlToJson(nextParsed));
        setOutput(null);
      } else {
        const nextOutput = mode === 'encode' ? encodeUrlText(input, urlMode) : decodeUrlText(input, urlMode);
        setOutput(nextOutput);
        setParsed(null);
        setParsedJson(null);
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '処理できませんでした。');
      clearResult();
    }
  };

  useRunHotkey(run);

  const changeMode = (next: UrlMode) => {
    setMode(next);
    setError(null);
    clearResult();
  };

  const reset = () => {
    setInput('');
    setUrlMode('component');
    setError(null);
    clearResult();
  };

  const copyText = mode === 'parse' ? (parsedJson ?? '') : (output ?? '');
  const canCopy = mode === 'parse' ? parsed !== null : output !== null;
  const runLabel = mode === 'encode' ? 'エンコードする' : mode === 'decode' ? 'デコードする' : '解析する';

  return (
    <div className="tool-stack">
      <div className="field">
        <span className="field-label">処理</span>
        <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={changeMode} ariaLabel="URLの処理" />
      </div>

      {mode !== 'parse' ? (
        <div className="option-bar">
          <div className="option-bar-item">
            <span className="field-label">変換の単位</span>
            <SegmentedControl
              options={URL_MODE_OPTIONS}
              value={urlMode}
              onChange={setUrlMode}
              ariaLabel="URLエンコードの単位"
            />
          </div>
        </div>
      ) : null}

      <div className="field">
        <div className="field-head">
          <label htmlFor="url-input" className="field-label">
            {mode === 'parse' ? 'URL・クエリ文字列' : 'テキスト'}
          </label>
          <span className="field-meta">{mode === 'parse' ? 'クエリ文字列だけでも可' : 'UTF-8対応'}</span>
        </div>
        <textarea
          id="url-input"
          className="textarea textarea--mono"
          rows={5}
          placeholder={PLACEHOLDERS[mode]}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          spellCheck={false}
        />
        <p className="field-hint">{urlModeHint(mode, urlMode)}</p>
      </div>

      <RunBar onRun={run} onReset={reset} runLabel={runLabel} />

      {error ? <ErrorBanner message={error} /> : null}

      {mode === 'parse' ? (
        <OutputPanel
          title="パラメータ"
          actions={
            <>
              <CopyButton
                text={copyText}
                onCopy={copy}
                label="JSONをコピー"
                message="パラメータをJSONとしてコピーしました"
                disabled={!canCopy}
              />
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={!canCopy}
                onClick={() => parsedJson !== null && downloadText(parsedJson, 'url-parameters.json', 'application/json;charset=utf-8')}
              >
                <Download size={15} aria-hidden="true" />
                JSONを保存
              </button>
            </>
          }
        >
          {parsed ? (
            <div className="parsed-result">
              {parsed.base ? (
                <div className="parsed-meta-row">
                  <span className="parsed-meta-label">ベースURL</span>
                  <code className="parsed-meta-value">{parsed.base}</code>
                </div>
              ) : null}
              {parsed.hash ? (
                <div className="parsed-meta-row">
                  <span className="parsed-meta-label">ハッシュ</span>
                  <code className="parsed-meta-value">{parsed.hash}</code>
                </div>
              ) : null}

              {parsed.params.length > 0 ? (
                <>
                  <div className="table-scroll">
                    <table className="param-table">
                      <thead>
                        <tr>
                          <th scope="col">キー</th>
                          <th scope="col">値</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsed.params.map((param, index) => (
                          <tr key={`${param.key}-${index}`}>
                            <td>
                              <code>{param.key}</code>
                            </td>
                            <td>
                              <code>{param.value || <span className="cell-empty">（空）</span>}</code>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="result-meta">
                    <span>{parsed.params.length}件のパラメータ</span>
                    <span className="meta-muted">重複したキーもすべて表示しています</span>
                  </div>
                </>
              ) : (
                <Placeholder
                  icon={Link2}
                  title="パラメータは含まれていません"
                  description="URLに「?キー=値」の形式のクエリが含まれていません。"
                  compact
                />
              )}
            </div>
          ) : (
            <Placeholder
              icon={Link2}
              title="ここにパラメータが表示されます"
              description="URLまたはクエリ文字列を入力して「解析する」を押してください。"
            />
          )}
        </OutputPanel>
      ) : (
        <OutputPanel
          title="変換結果"
          actions={
            <>
              <CopyButton
                text={copyText}
                onCopy={copy}
                label="コピー"
                message={mode === 'encode' ? 'エンコード結果をコピーしました' : 'デコード結果をコピーしました'}
                disabled={!canCopy}
              />
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={!canCopy}
                onClick={() => output !== null && downloadText(output, mode === 'encode' ? 'url-encoded.txt' : 'url-decoded.txt')}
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
              className="textarea textarea--mono"
              rows={6}
              value={output}
              aria-label="変換結果"
            />
          ) : (
            <Placeholder
              icon={Link2}
              title="ここに変換結果が表示されます"
              description={
                mode === 'encode'
                  ? 'テキストやURLを入力して「エンコードする」を押してください。'
                  : 'エンコードされた文字列を入力して「デコードする」を押してください。'
              }
            />
          )}
        </OutputPanel>
      )}
    </div>
  );
}
