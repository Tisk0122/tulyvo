import { Regex, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  Textarea,
  TextInput,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';

const FLAGS = ['g', 'i', 'm', 's', 'u', 'y'] as const;

export default function RegexTesterTool() {
  const [pattern, setPattern] = useState('');
  const [flags, setFlags] = useState<string>('g');
  const [text, setText] = useState('');
  const [replacement, setReplacement] = useState('');
  const copy = useCopy();

  const toggleFlag = (flag: string) => {
    setFlags((prev) => (prev.includes(flag) ? prev.replace(flag, '') : prev + flag));
  };

  const result = useMemo(() => {
    if (!pattern) return { error: null as string | null, matches: [] as { index: number; text: string; groups: string[] }[], replaced: '', count: 0 };
    let regex: RegExp;
    try {
      regex = new RegExp(pattern, flags);
    } catch (caught) {
      return { error: caught instanceof Error ? caught.message : '正規表現を解析できませんでした。', matches: [], replaced: '', count: 0 };
    }
    const input = text.slice(0, 200000);
    const matches: { index: number; text: string; groups: string[] }[] = [];
    if (flags.includes('g')) {
      for (const match of input.matchAll(regex)) {
        matches.push({ index: match.index ?? 0, text: match[0], groups: match.slice(1) });
        if (matches.length >= 1000) break;
      }
    } else {
      const match = input.match(regex);
      if (match) matches.push({ index: match.index ?? 0, text: match[0], groups: match.slice(1) });
    }
    const replaced = (() => {
      try {
        return input.replace(regex, replacement);
      } catch {
        return '';
      }
    })();
    return { error: null as string | null, matches, replaced, count: matches.length };
  }, [pattern, flags, text, replacement]);

  return (
    <div className="tool-stack">
      <div className="field">
        <label className="field-label">正規表現</label>
        <TextInput value={pattern} onChange={(next) => setPattern(next)} placeholder="例: (\\w+)@(\\w+\\.\\w+)" spellCheck={false} />
      </div>
      <div className="option-bar">
        {FLAGS.map((flag) => (
          <button key={flag} className={`btn btn--sm ${flags.includes(flag) ? 'btn--primary' : 'btn--secondary'}`} onClick={() => toggleFlag(flag)}>
            {flag}
          </button>
        ))}
      </div>
      <div className="field">
        <label className="field-label">テスト文字列</label>
        <Textarea value={text} onChange={setText} rows={8} />
      </div>
      <div className="field">
        <label className="field-label">置換文字列</label>
        <TextInput value={replacement} onChange={(next) => setReplacement(next)} placeholder="例: $2 / $1" />
      </div>
      {result?.error ? <ErrorBanner message={result.error} /> : null}
      <OutputPanel title="マッチ結果" actions={<CopyButton text={result?.matches.map((m) => m.text).join('\n') ?? ''} onCopy={copy} label="コピー" message="マッチ結果をコピーしました" disabled={!result || result.count === 0} />}>
        {result ? (
          <div className="regex-result">
            <p className="result-meta"><span>{result.count}件のマッチ</span></p>
            <ul className="regex-match-list">
              {result.matches.slice(0, 200).map((m, i) => (
                <li key={i}>
                  <code>{m.text}</code>
                  <span className="meta-muted"> (位置 {m.index})</span>
                  {m.groups.length ? <div className="meta-muted">グループ: {m.groups.map((g, gi) => `$${gi + 1}=${g}`).join(', ')}</div> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <Placeholder icon={Regex} title="マッチ結果がここに表示されます" description="正規表現とテスト文字列を入力してください。" />
        )}
      </OutputPanel>
      <OutputPanel title="置換プレビュー">
        {result ? <Textarea rows={6} value={result.replaced} /> : <Placeholder icon={Search} title="置換結果がここに表示されます" description="置換文字列を入力してください。" />}
      </OutputPanel>
    </div>
  );
}