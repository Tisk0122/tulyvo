import { Braces, Copy, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SearchInput,
  Textarea,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { parseJson } from '../lib/json';

function pathLabel(path: (string | number)[]): string {
  return path.reduce<string>((acc, part) => {
    if (typeof part === 'number') return `${acc}[${part}]`;
    return acc ? `${acc}.${part}` : part;
  }, '');
}

function NodeView({ value, path, depth, query }: { value: unknown; path: (string | number)[]; depth: number; query: string }) {
  const [open, setOpen] = useState(depth < 2);
  const copy = useCopy();
  const label = pathLabel(path);
  const matches = query && label.toLowerCase().includes(query.toLowerCase());

  if (value === null || typeof value !== 'object') {
    return (
      <div className={`tree-row ${matches ? 'is-match' : ''}`}>
        <span className="tree-key">{path[path.length - 1] ?? 'root'}</span>
        <span className="tree-colon">: </span>
        <span className="tree-value">{JSON.stringify(value)}</span>
        <button className="tree-copy" onClick={() => copy(label || 'root')} title="パスをコピー"><Copy size={12} /></button>
      </div>
    );
  }

  const entries = Array.isArray(value)
    ? value.map((item, index) => [index, item] as const)
    : Object.entries(value as Record<string, unknown>);

  return (
    <div className={`tree-node ${matches ? 'is-match' : ''}`}>
      <button className="tree-toggle" onClick={() => setOpen((v) => !v)}>
        {open ? '▾' : '▸'}
      </button>
      <span className="tree-key">{path.length ? path[path.length - 1] : 'root'}</span>
      <span className="tree-type">{Array.isArray(value) ? `配列(${value.length})` : `オブジェクト(${entries.length})`}</span>
      <button className="tree-copy" onClick={() => copy(label || 'root')} title="パスをコピー"><Copy size={12} /></button>
      {open ? (
        <div className="tree-children">
          {entries.map(([key, val]) => (
            <NodeView key={String(key)} value={val} path={[...path, key as string | number]} depth={depth + 1} query={query} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function JsonTreeTool() {
  const [input, setInput] = useState('');
  const [parsed, setParsed] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const copy = useCopy();
  const output = useMemo(() => (parsed !== null ? JSON.stringify(parsed) : null), [parsed]);

  const run = () => {
    const result = parseJson(input);
    if (!result.ok) {
      setError(`${result.error.line}行目・${result.error.column}列目 ${result.error.hint}`);
      setParsed(null);
      return;
    }
    setParsed(result.value);
    setError(null);
  };

  return (
    <div className="tool-stack">
      <div className="field">
        <label className="field-label">JSON</label>
        <Textarea rows={8} value={input} onChange={(next) => setInput(next)} spellCheck={false} />
      </div>
      <div className="option-bar">
        <div className="field">
          <label className="field-label">検索</label>
          <div className="input-with-icon">
            <Search size={14} />
            <SearchInput value={query} onChange={setQuery} placeholder="キー名で検索" />
          </div>
        </div>
      </div>
      <RunBar onRun={run} onReset={() => { setInput(''); setParsed(null); setError(null); }} runLabel="表示する" />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="ツリー" actions={<CopyButton text={output ?? ''} onCopy={copy} label="JSONをコピー" message="JSONをコピーしました" disabled={!output} />}>
        {parsed !== null ? (
          <div className="json-tree"><NodeView value={parsed} path={[]} depth={0} query={query} /></div>
        ) : (
          <Placeholder icon={Braces} title="ツリーがここに表示されます" description="JSONを入力して表示してください。" />
        )}
      </OutputPanel>
    </div>
  );
}