import { Database, Download } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SelectField,
  Textarea,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import { format as formatSql } from 'sql-formatter';

const DIALECTS = ['sql', 'mysql', 'postgresql', 'sqlite', 'tsql', 'oracle', 'redshift', 'db2'] as const;

export default function SqlTool() {
  const [input, setInput] = useState('');
  const [dialect, setDialect] = useState<string>('sql');
  const [keywordCase, setKeywordCase] = useState<'upper' | 'lower'>('upper');
  const [indent, setIndent] = useState('2');
  const [mode, setMode] = useState<'format' | 'minify'>('format');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    try {
      if (mode === 'minify') {
        setOutput(input.replace(/\s+/g, ' ').trim());
      } else {
        setOutput(formatSql(input, { language: dialect as never, keywordCase, tabWidth: Number(indent) }));
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'SQLを処理できませんでした。');
      setOutput(null);
    }
  };

  useRunHotkey(run);

  return (
    <div className="tool-stack">
      <div className="option-bar">
        <SelectField label="方言" value={dialect} onChange={(e) => setDialect(e.target.value)}>
          {DIALECTS.map((d) => <option key={d} value={d}>{d}</option>)}
        </SelectField>
        <SelectField label="キーワード" value={keywordCase} onChange={(e) => setKeywordCase(e.target.value as 'upper' | 'lower')}>
          <option value="upper">大文字</option>
          <option value="lower">小文字</option>
        </SelectField>
        <SelectField label="インデント" value={indent} onChange={(e) => setIndent(e.target.value)}>
          <option value="2">2</option>
          <option value="4">4</option>
        </SelectField>
        <SelectField label="処理" value={mode} onChange={(e) => setMode(e.target.value as 'format' | 'minify')}>
          <option value="format">整形</option>
          <option value="minify">圧縮</option>
        </SelectField>
      </div>
      <div className="field">
        <label className="field-label">SQL</label>
        <Textarea rows={12} value={input} onChange={(next) => setInput(next)} spellCheck={false} />
      </div>
      <RunBar onRun={run} onReset={() => { setInput(''); setOutput(null); setError(null); }} runLabel={mode === 'format' ? '整形する' : '圧縮する'} />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="結果" actions={<><CopyButton text={output ?? ''} onCopy={copy} label="コピー" message="SQLをコピーしました" disabled={!output} /><button className="btn btn--secondary btn--sm" disabled={!output} onClick={() => output && downloadText(output, 'query.sql')}><Download size={15} />保存</button></>}>
        {output ? <Textarea rows={12} value={output} /> : <Placeholder icon={Database} title="結果がここに表示されます" description="SQLを入力してください。" />}
      </OutputPanel>
      <p className="tool-note">sql-formatter が対応する方言のみサポートします。複雑な方言固有構文は整形できない場合があります。</p>
    </div>
  );
}