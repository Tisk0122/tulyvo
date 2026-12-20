import { AlignLeft, Download } from 'lucide-react';
import { useState } from 'react';
import { CopyButton, ErrorBanner, OutputPanel, Placeholder, RunBar, SwitchRow } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import { formatNumber } from '../lib/format';
import {
  DEFAULT_FORMAT_OPTIONS,
  formatText,
  splitGraphemes,
  type TextFormatOptions,
} from '../lib/text';

interface FormatResult {
  output: string;
  before: number;
  after: number;
}

const OPTION_ITEMS: { key: keyof TextFormatOptions; label: string; description: string }[] = [
  { key: 'trimLines', label: '各行の前後の空白を削除', description: '行頭・行末のスペースやタブを取り除きます。' },
  {
    key: 'collapseSpaces',
    label: '連続した空白を1つにまとめる',
    description: '行内の連続する空白や全角スペースを、1つの半角スペースにします。',
  },
  { key: 'unifyNewlines', label: '改行コードを統一する', description: 'CRLF・CR を LF（\\n）にそろえます。' },
  { key: 'removeEmptyLines', label: '空行を削除する', description: '空白だけの行も空行として削除します。' },
  { key: 'removeDuplicateLines', label: '重複した行を削除する', description: '最初に現れた行だけを残します。' },
];

export default function TextFormatterTool() {
  const [text, setText] = useState('');
  const [options, setOptions] = useState<TextFormatOptions>(DEFAULT_FORMAT_OPTIONS);
  const [result, setResult] = useState<FormatResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const updateOption = (key: keyof TextFormatOptions, value: boolean) => {
    setOptions((current) => ({ ...current, [key]: value }));
  };

  const run = () => {
    if (!text.trim()) {
      setError('整形するテキストを入力してください。');
      setResult(null);
      return;
    }
    setError(null);
    const output = formatText(text, options);
    setResult({
      output,
      before: splitGraphemes(text).length,
      after: splitGraphemes(output).length,
    });
  };

  useRunHotkey(run);

  const reset = () => {
    setText('');
    setOptions(DEFAULT_FORMAT_OPTIONS);
    setResult(null);
    setError(null);
  };

  const difference = result ? result.before - result.after : 0;

  return (
    <div className="tool-stack">
      <div className="field">
        <div className="field-head">
          <label htmlFor="text-formatter-input" className="field-label">
            テキスト
          </label>
          <span className="field-meta">元のテキストは変更されません</span>
        </div>
        <textarea
          id="text-formatter-input"
          className="textarea"
          rows={8}
          placeholder={'整形したいテキストを貼り付けてください。\n\n例: 余分な空白や空行、重複した行を含むテキスト'}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>

      <fieldset className="option-fieldset">
        <legend className="field-label">適用する処理</legend>
        <div className="switch-grid">
          {OPTION_ITEMS.map((item) => (
            <SwitchRow
              key={item.key}
              label={item.label}
              description={item.description}
              checked={options[item.key]}
              onChange={(checked) => updateOption(item.key, checked)}
            />
          ))}
        </div>
      </fieldset>

      <RunBar onRun={run} onReset={reset} runLabel="整形する" />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="整形結果"
        actions={
          <>
            <CopyButton
              text={result?.output ?? ''}
              onCopy={copy}
              label="コピー"
              message="整形結果をコピーしました"
              disabled={!result}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={!result}
              onClick={() => result && downloadText(result.output, 'formatted-text.txt')}
            >
              <Download size={15} aria-hidden="true" />
              テキストを保存
            </button>
          </>
        }
      >
        {result ? (
          <>
            <div className="result-meta">
              <span>
                {formatNumber(result.before)}文字 → {formatNumber(result.after)}文字
              </span>
              <span className={difference === 0 ? 'meta-muted' : 'meta-positive'}>
                {difference > 0
                  ? `${formatNumber(difference)}文字を削減`
                  : difference < 0
                    ? `${formatNumber(Math.abs(difference))}文字を追加`
                    : '文字数は変わりません'}
              </span>
            </div>
            <textarea
              readOnly
              className="textarea textarea--mono"
              rows={9}
              value={result.output}
              aria-label="整形結果"
            />
          </>
        ) : (
          <Placeholder
            icon={AlignLeft}
            title="ここに整形結果が表示されます"
            description="テキストと適用する処理を選び、「整形する」を押してください。"
          />
        )}
      </OutputPanel>
    </div>
  );
}
