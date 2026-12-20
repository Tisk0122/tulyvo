import { Braces, Download } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
  SelectField,
  Textarea,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import { html_beautify, css_beautify, js_beautify } from 'js-beautify';

type Language = 'html' | 'css' | 'js';
type Action = 'format' | 'minify';

export default function CodeFormatTool() {
  const [language, setLanguage] = useState<Language>('html');
  const [action, setAction] = useState<Action>('format');
  const [input, setInput] = useState('');
  const [indent, setIndent] = useState('2');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    try {
      const size = Number(indent);
      if (action === 'format') {
        if (language === 'html') setOutput(html_beautify(input, { indent_size: size }));
        else if (language === 'css') setOutput(css_beautify(input, { indent_size: size }));
        else setOutput(js_beautify(input, { indent_size: size }));
      } else {
        if (language === 'html') setOutput(input.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim());
        else if (language === 'css') setOutput(input.replace(/\s+/g, ' ').replace(/\s*([{}:;,])\s*/g, '$1').trim());
        else setOutput(input.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}();,=+\-*/])\s*/g, '$1').trim());
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '処理できませんでした。');
      setOutput(null);
    }
  };

  useRunHotkey(run);

  return (
    <div className="tool-stack">
      <div className="option-bar">
        <div className="option-bar-item">
          <span className="field-label">言語</span>
          <SegmentedControl options={[{ value: 'html', label: 'HTML' }, { value: 'css', label: 'CSS' }, { value: 'js', label: 'JavaScript' }]} value={language} onChange={(v) => { setLanguage(v as Language); setOutput(null); }} ariaLabel="言語" />
        </div>
        <div className="option-bar-item">
          <span className="field-label">処理</span>
          <SegmentedControl options={[{ value: 'format', label: '整形' }, { value: 'minify', label: '圧縮' }]} value={action} onChange={(v) => { setAction(v as Action); setOutput(null); }} ariaLabel="処理" />
        </div>
        {action === 'format' ? (
          <SelectField label="インデント" value={indent} onChange={(e) => setIndent(e.target.value)}>
            <option value="2">2スペース</option>
            <option value="4">4スペース</option>
          </SelectField>
        ) : null}
      </div>
      <div className="field">
        <label className="field-label">入力</label>
        <Textarea rows={12} value={input} onChange={(next) => setInput(next)} spellCheck={false} />
      </div>
      <RunBar onRun={run} onReset={() => { setInput(''); setOutput(null); setError(null); }} runLabel={action === 'format' ? '整形する' : '圧縮する'} />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="結果" actions={<><CopyButton text={output ?? ''} onCopy={copy} label="コピー" message="結果をコピーしました" disabled={!output} /><button className="btn btn--secondary btn--sm" disabled={!output} onClick={() => output && downloadText(output, `formatted.${language}`)}><Download size={15} />保存</button></>}>
        {output ? <Textarea rows={12} value={output} /> : <Placeholder icon={Braces} title="結果がここに表示されます" description="コードを入力してください。" />}
      </OutputPanel>
    </div>
  );
}