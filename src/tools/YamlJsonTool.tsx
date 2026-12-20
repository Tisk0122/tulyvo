import { ArrowLeftRight, Download } from 'lucide-react';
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
import { downloadText } from '../lib/download';
import * as yaml from 'js-yaml';

type Mode = 'yaml-to-json' | 'json-to-yaml';

export default function YamlJsonTool() {
  const [mode, setMode] = useState<Mode>('yaml-to-json');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    try {
      if (mode === 'yaml-to-json') {
        const value = yaml.load(input, { schema: yaml.JSON_SCHEMA });
        setOutput(JSON.stringify(value, null, 2));
      } else {
        const value = JSON.parse(input);
        setOutput(yaml.dump(value, { indent: 2, lineWidth: 120 }));
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '変換できませんでした。');
      setOutput(null);
    }
  };

  return (
    <div className="tool-stack">
      <div className="field">
        <span className="field-label">変換方向</span>
        <SegmentedControl
          options={[{ value: 'yaml-to-json', label: 'YAML → JSON' }, { value: 'json-to-yaml', label: 'JSON → YAML' }]}
          value={mode}
          onChange={(v) => { setMode(v as Mode); setOutput(null); setError(null); }}
          ariaLabel="YAMLとJSONの変換方向"
        />
      </div>
      <div className="options-grid">
        <div className="field">
          <label className="field-label">入力</label>
          <Textarea rows={12} value={input} onChange={(next) => setInput(next)} spellCheck={false} />
        </div>
        <div className="field">
          <label className="field-label">出力</label>
          <Textarea rows={12} readOnly value={output ?? ''} />
        </div>
      </div>
      <p className="tool-note">YAMLのアンカー・エイリアスは、JSON_SCHEMA で読み込むため一部の高度な構造には対応しません。安全のため外部エンティティは扱いません。</p>
      <RunBar onRun={run} onReset={() => { setInput(''); setOutput(null); setError(null); }} runLabel="変換する" />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="結果" actions={<><CopyButton text={output ?? ''} onCopy={copy} label="コピー" message="結果をコピーしました" disabled={!output} /><button className="btn btn--secondary btn--sm" disabled={!output} onClick={() => output && downloadText(output, mode === 'yaml-to-json' ? 'converted.json' : 'converted.yaml')}><Download size={15} />保存</button></>}>
        {output ? <pre className="code-output">{output}</pre> : <Placeholder icon={ArrowLeftRight} title="結果がここに表示されます" description="入力して変換してください。" />}
      </OutputPanel>
    </div>
  );
}