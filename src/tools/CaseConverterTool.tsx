import { CaseSensitive, Check, Download } from 'lucide-react';
import { useState } from 'react';
import { CopyButton, ErrorBanner, OutputPanel, Placeholder, RunBar } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import {
  CASE_STYLE_LABELS,
  convertCase,
  type LetterCaseStyle,
} from '../lib/text';

const CASE_STYLES = Object.keys(CASE_STYLE_LABELS) as LetterCaseStyle[];

const CASE_EXAMPLES: Record<LetterCaseStyle, string> = {
  uppercase: 'HELLO WORLD',
  lowercase: 'hello world',
  title: 'Hello World',
  camel: 'helloWorld',
  pascal: 'HelloWorld',
  snake: 'hello_world',
  kebab: 'hello-world',
};

export default function CaseConverterTool() {
  const [text, setText] = useState('');
  const [style, setStyle] = useState<LetterCaseStyle>('uppercase');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    if (!text.trim()) {
      setError('変換するテキストを入力してください。');
      setOutput(null);
      return;
    }
    setError(null);
    setOutput(convertCase(text, style));
  };

  useRunHotkey(run);

  const reset = () => {
    setText('');
    setStyle('uppercase');
    setOutput(null);
    setError(null);
  };

  return (
    <div className="tool-stack">
      <div className="field">
        <label htmlFor="case-converter-input" className="field-label">
          テキスト
        </label>
        <textarea
          id="case-converter-input"
          className="textarea"
          rows={6}
          placeholder="変換したいテキストを入力してください。例: user profile settings"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>

      <fieldset className="option-fieldset">
        <legend className="field-label">変換する表記</legend>
        <div className="case-options" role="group" aria-label="変換する表記">
          {CASE_STYLES.map((item) => {
            const active = style === item;
            return (
              <button
                key={item}
                type="button"
                className={`case-option ${active ? 'is-active' : ''}`.trim()}
                aria-pressed={active}
                onClick={() => setStyle(item)}
              >
                <span className="case-option-label">{CASE_STYLE_LABELS[item]}</span>
                <span className="case-option-example">{CASE_EXAMPLES[item]}</span>
                {active ? <Check size={15} className="case-option-check" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
        <p className="field-hint">
          UPPERCASE・lowercase・Title Caseは単語の区切りを保ちます。camelCase〜kebab-caseは、空白・ハイフン・アンダースコア・大文字の位置で単語を区切って変換します。
        </p>
      </fieldset>

      <RunBar onRun={run} onReset={reset} runLabel="変換する" />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="変換結果"
        actions={
          <>
            <CopyButton
              text={output ?? ''}
              onCopy={copy}
              label="コピー"
              message="変換結果をコピーしました"
              disabled={output === null}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={output === null}
              onClick={() => output !== null && downloadText(output, 'converted-text.txt')}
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
            icon={CaseSensitive}
            title="ここに変換結果が表示されます"
            description="テキストを入力し、変換したい表記を選んで「変換する」を押してください。"
          />
        )}
      </OutputPanel>
    </div>
  );
}
