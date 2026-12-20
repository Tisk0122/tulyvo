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
import { downloadText } from '../lib/download';
import { html_beautify } from 'js-beautify';

type Mode = 'format' | 'minify' | 'validate' | 'to-json' | 'from-json';

function validateXml(input: string): string | null {
  const parser = new DOMParser();
  const doc = parser.parseFromString(input, 'application/xml');
  const error = doc.querySelector('parsererror');
  return error ? (error.textContent ?? 'XMLの構文エラーです。') : null;
}

function formatXml(input: string, indent: number): string {
  return html_beautify(input, { indent_size: indent, wrap_line_length: 0, preserve_newlines: false });
}

function minifyXml(input: string): string {
  return input.replace(/>\s+</g, '><').trim();
}

function xmlToJson(node: Node): unknown {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent?.trim();
    return text ? text : null;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const element = node as Element;
  const result: Record<string, unknown> = {};
  for (const attr of Array.from(element.attributes)) result[`@${attr.name}`] = attr.value;
  const children: Record<string, unknown[]> = {};
  for (const child of Array.from(element.childNodes)) {
    const converted = xmlToJson(child);
    if (converted === null) continue;
    const tag = child.nodeName;
    if (!children[tag]) children[tag] = [];
    children[tag].push(converted);
  }
  for (const [tag, values] of Object.entries(children)) {
    result[tag] = values.length === 1 ? values[0] : values;
  }
  if (Object.keys(result).length === 0) return element.textContent?.trim() || '';
  return result;
}

function jsonToXml(value: unknown, root = 'root', indent = 0): string {
  const pad = '  '.repeat(indent);
  if (value === null || value === undefined) return `${pad}<${root}/>`;
  if (typeof value !== 'object') return `${pad}<${root}>${String(value)}</${root}>`;
  if (Array.isArray(value)) {
    return value.map((item) => jsonToXml(item, root, indent)).join('\n');
  }
  const entries = Object.entries(value as Record<string, unknown>);
  const attrs = entries.filter(([k]) => k.startsWith('@')).map(([k, v]) => ` ${k.slice(1)}="${String(v)}"`).join('');
  const children = entries.filter(([k]) => !k.startsWith('@'));
  if (children.length === 0) return `${pad}<${root}${attrs}/>`;
  const inner = children.map(([k, v]) => jsonToXml(v, k, indent + 1)).join('\n');
  return `${pad}<${root}${attrs}>\n${inner}\n${pad}</${root}>`;
}

export default function XmlTool() {
  const [mode, setMode] = useState<Mode>('format');
  const [input, setInput] = useState('');
  const [indent, setIndent] = useState('2');
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    try {
      if (mode === 'validate') {
        const issue = validateXml(input);
        if (issue) throw new Error(issue);
        setOutput('有効なXMLです。');
      } else if (mode === 'format') {
        const issue = validateXml(input);
        if (issue) throw new Error(issue);
        setOutput(formatXml(input, Number(indent)));
      } else if (mode === 'minify') {
        const issue = validateXml(input);
        if (issue) throw new Error(issue);
        setOutput(minifyXml(input));
      } else if (mode === 'to-json') {
        const issue = validateXml(input);
        if (issue) throw new Error(issue);
        const doc = new DOMParser().parseFromString(input, 'application/xml');
        setOutput(JSON.stringify(xmlToJson(doc.documentElement), null, 2));
      } else {
        const value = JSON.parse(input);
        setOutput(jsonToXml(value));
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '処理できませんでした。');
      setOutput(null);
    }
  };

  return (
    <div className="tool-stack">
      <div className="option-bar">
        <div className="option-bar-item">
          <span className="field-label">処理</span>
          <SegmentedControl
            options={[
              { value: 'format', label: '整形' },
              { value: 'minify', label: '圧縮' },
              { value: 'validate', label: '検証' },
              { value: 'to-json', label: 'XML→JSON' },
              { value: 'from-json', label: 'JSON→XML' },
            ]}
            value={mode}
            onChange={(v) => { setMode(v as Mode); setOutput(null); setError(null); }}
            ariaLabel="XMLの処理"
          />
        </div>
        {mode === 'format' ? (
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
      <RunBar onRun={run} onReset={() => { setInput(''); setOutput(null); setError(null); }} runLabel="実行する" />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="結果" actions={<><CopyButton text={output ?? ''} onCopy={copy} label="コピー" message="結果をコピーしました" disabled={!output} /><button className="btn btn--secondary btn--sm" disabled={!output} onClick={() => output && downloadText(output, 'result.txt')}><Download size={15} />保存</button></>}>
        {output ? <pre className="code-output">{output}</pre> : <Placeholder icon={Braces} title="結果がここに表示されます" description="XMLまたはJSONを入力してください。" />}
      </OutputPanel>
      <p className="tool-note">外部エンティティ（XXE）は処理しません。XMLはブラウザのDOMParserで解析します。</p>
    </div>
  );
}