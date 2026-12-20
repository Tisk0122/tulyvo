import { BarChart3, Download } from 'lucide-react';
import { useState } from 'react';
import { CopyButton, ErrorBanner, OutputPanel, Placeholder, RunBar } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import { formatBytes, formatNumber } from '../lib/format';
import { analyzeText, type TextStats } from '../lib/text';

interface CountResult {
  stats: TextStats;
}

function buildSummary(stats: TextStats): string {
  return [
    `文字数: ${formatNumber(stats.characters)}`,
    `空白を除いた文字数: ${formatNumber(stats.charactersNoWhitespace)}`,
    `単語数: ${formatNumber(stats.words)}`,
    `行数: ${formatNumber(stats.lines)}`,
    `バイト数: ${formatNumber(stats.bytes)}`,
  ].join('\n');
}

const STAT_ITEMS: { key: keyof TextStats; label: string; unit: string }[] = [
  { key: 'characters', label: '文字数', unit: '文字' },
  { key: 'charactersNoWhitespace', label: '空白を除いた文字数', unit: '文字' },
  { key: 'words', label: '単語数', unit: '語' },
  { key: 'lines', label: '行数', unit: '行' },
  { key: 'bytes', label: 'バイト数', unit: 'バイト' },
];

export default function CharacterCountTool() {
  const [text, setText] = useState('');
  const [result, setResult] = useState<CountResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    if (text.length === 0) {
      setError('集計するテキストを入力してください。');
      setResult(null);
      return;
    }
    setError(null);
    setResult({ stats: analyzeText(text) });
  };

  useRunHotkey(run);

  const reset = () => {
    setText('');
    setResult(null);
    setError(null);
  };

  const summary = result ? buildSummary(result.stats) : '';

  return (
    <div className="tool-stack">
      <div className="field">
        <div className="field-head">
          <label htmlFor="character-count-input" className="field-label">
            テキスト
          </label>
          <span className="field-meta">{formatNumber(text.length)} 文字を入力中</span>
        </div>
        <textarea
          id="character-count-input"
          className="textarea"
          rows={9}
          placeholder="文字数を数えたい文章を入力してください。"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="集計する" />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="集計結果"
        actions={
          <>
            <CopyButton text={summary} onCopy={copy} label="要約をコピー" message="集計結果をコピーしました" disabled={!result} />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={!result}
              onClick={() => result && downloadText(`${summary}\n`, 'text-count.txt')}
            >
              <Download size={15} aria-hidden="true" />
              テキストを保存
            </button>
          </>
        }
      >
        {result ? (
          <>
            <div className="stat-grid">
              {STAT_ITEMS.map((item, index) => (
                <div key={item.key} className={`stat-card ${index === 0 ? 'stat-card--primary' : ''}`.trim()}>
                  <span className="stat-label">{item.label}</span>
                  <span className="stat-value-row">
                    <strong className="stat-value">{formatNumber(result.stats[item.key])}</strong>
                    <span className="stat-unit">{item.unit}</span>
                  </span>
                  {item.key === 'bytes' ? <span className="stat-sub">{formatBytes(result.stats.bytes)}</span> : null}
                </div>
              ))}
            </div>
            <p className="tool-note">
              文字数は見た目の1文字（絵文字や結合文字を含む）を1文字として数えます。単語数は、日本語を含む文章を辞書ベースで分割して数えます。
            </p>
          </>
        ) : (
          <Placeholder
            icon={BarChart3}
            title="ここに集計結果が表示されます"
            description="テキストを入力して「集計する」を押してください。"
          />
        )}
      </OutputPanel>
    </div>
  );
}
