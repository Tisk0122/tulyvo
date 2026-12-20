import { Braces, Download } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SelectField,
  TextInput,
  Textarea,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { downloadText } from '../lib/download';
import { parseJson } from '../lib/json';

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function toInterfaceName(value: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9_]/g, '');
  if (!cleaned) return 'Root';
  return /^[A-Za-z_]/.test(cleaned) ? capitalize(cleaned) : `I${capitalize(cleaned)}`;
}

function primitiveType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'unknown[]';
  switch (typeof value) {
    case 'string':
      return 'string';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    default:
      return 'unknown';
  }
}

export default function JsonToTsTool() {
  const [input, setInput] = useState('');
  const [rootName, setRootName] = useState('Root');
  const [style, setStyle] = useState<'interface' | 'type'>('interface');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    const parsed = parseJson(input);
    if (!parsed.ok) {
      setError(`${parsed.error.line}行目・${parsed.error.column}列目 ${parsed.error.hint}`);
      setOutput(null);
      return;
    }
    const interfaces: string[] = [];
    const seen = new Map<unknown, string>();

    const generate = (value: unknown, name: string): string => {
      if (value === null || typeof value !== 'object') return primitiveType(value);
      if (Array.isArray(value)) {
        if (value.length === 0) return 'unknown[]';
        const itemTypes = Array.from(new Set(value.map((item) => generate(item, `${name}Item`))));
        return itemTypes.length === 1 ? `${itemTypes[0]}[]` : `(${itemTypes.join(' | ')})[]`;
      }
      const existing = seen.get(value);
      if (existing) return existing;
      const interfaceName = toInterfaceName(name || rootName);
      seen.set(value, interfaceName);
      const entries = Object.entries(value as Record<string, unknown>);
      const lines = entries.map(([key, val]) => {
        const safeKey = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
        const type = generate(val, key);
        return `  ${safeKey}: ${type};`;
      });
      const keyword = style === 'type' ? 'type' : 'interface';
      const body = style === 'type' ? `${interfaceName} = {\n${lines.join('\n')}\n}` : `${interfaceName} {\n${lines.join('\n')}\n}`;
      interfaces.push(`${keyword} ${body}`);
      return interfaceName;
    };

    const rootType = generate(parsed.value, rootName);
    if (rootType !== toInterfaceName(rootName) && typeof parsed.value !== 'object') {
      interfaces.unshift(`type ${toInterfaceName(rootName)} = ${rootType};`);
    }
    setOutput(interfaces.join('\n\n'));
    setError(null);
  };

  return (
    <div className="tool-stack">
      <div className="options-grid">
        <div className="field">
          <label className="field-label">JSON</label>
          <Textarea rows={12} value={input} onChange={(next) => setInput(next)} spellCheck={false} />
        </div>
        <div className="field">
          <label className="field-label">生成結果</label>
          <Textarea rows={12} readOnly value={output ?? ''} />
        </div>
      </div>
      <div className="option-bar">
        <SelectField label="形式" value={style} onChange={(e) => setStyle(e.target.value as 'interface' | 'type')}>
          <option value="interface">interface</option>
          <option value="type">type</option>
        </SelectField>
        <div className="field">
          <label className="field-label">ルート名</label>
          <TextInput value={rootName} onChange={setRootName} />
        </div>
      </div>
      <RunBar onRun={run} onReset={() => { setInput(''); setOutput(null); setError(null); }} runLabel="生成する" />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="TypeScript" actions={<><CopyButton text={output ?? ''} onCopy={copy} label="コピー" message="型定義をコピーしました" disabled={!output} /><button className="btn btn--secondary btn--sm" disabled={!output} onClick={() => output && downloadText(output, 'types.ts', 'text/plain;charset=utf-8')}><Download size={15} />保存</button></>}>
        {output ? <pre className="code-output">{output}</pre> : <Placeholder icon={Braces} title="型定義がここに表示されます" description="JSONを入力して生成してください。" />}
      </OutputPanel>
    </div>
  );
}