import { CheckCircle2, Download, GitCompareArrows, Plus, Minus } from 'lucide-react';
import { useState } from 'react';
import { CopyButton, ErrorBanner, OutputPanel, Placeholder, RunBar } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import { diffTexts, type TextDiffResult } from '../lib/textDiff';

const MAX_VISIBLE_ROWS = 1000;

function buildUnifiedText(result: TextDiffResult): string {
  const lines = result.rows.map((row) => {
    const sign = row.type === 'added' ? '+' : row.type === 'removed' ? '-' : ' ';
    return `${sign} ${row.text}`;
  });
  return ['--- 変更前', '+++ 変更後', ...lines].join('\n');
}

export default function TextCompareTool() {
  const [before, setBefore] = useState('');
  const [after, setAfter] = useState('');
  const [result, setResult] = useState<TextDiffResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    if (before.length === 0 && after.length === 0) {
      setError('比較する2つのテキストを入力してください。');
      setResult(null);
      return;
    }
    setError(null);
    setResult(diffTexts(before, after));
  };

  useRunHotkey(run);

  const reset = () => {
    setBefore('');
    setAfter('');
    setResult(null);
    setError(null);
  };

  const unifiedText = result ? buildUnifiedText(result) : '';
  const visibleRows = result ? result.rows.slice(0, MAX_VISIBLE_ROWS) : [];
  const isTruncated = result ? result.rows.length > MAX_VISIBLE_ROWS : false;

  return (
    <div className="tool-stack">
      <div className="compare-inputs">
        <div className="field">
          <div className="field-head">
            <label htmlFor="compare-before" className="field-label">
              変更前
            </label>
            <span className="field-meta field-meta--removed">削除された行は赤で表示</span>
          </div>
          <textarea
            id="compare-before"
            className="textarea textarea--mono"
            rows={9}
            placeholder="変更前のテキストを入力してください。"
            value={before}
            onChange={(event) => setBefore(event.target.value)}
          />
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="compare-after" className="field-label">
              変更後
            </label>
            <span className="field-meta field-meta--added">追加された行は緑で表示</span>
          </div>
          <textarea
            id="compare-after"
            className="textarea textarea--mono"
            rows={9}
            placeholder="変更後のテキストを入力してください。"
            value={after}
            onChange={(event) => setAfter(event.target.value)}
          />
        </div>
      </div>
      <p className="field-hint">改行コードの違い（CRLF と LF）は差分として扱いません。空のテキストとも比較できます。</p>

      <RunBar onRun={run} onReset={reset} runLabel="比較する" />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="比較結果"
        actions={
          <>
            <CopyButton
              text={unifiedText}
              onCopy={copy}
              label="差分をコピー"
              message="差分をコピーしました"
              disabled={!result}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={!result}
              onClick={() => result && downloadText(`${unifiedText}\n`, 'diff.txt')}
            >
              <Download size={15} aria-hidden="true" />
              差分を保存
            </button>
          </>
        }
      >
        {result ? (
          <>
            <div className="diff-summary">
              {result.identical ? (
                <span className="diff-badge diff-badge--same">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  差分はありません
                </span>
              ) : (
                <>
                  <span className="diff-badge diff-badge--added">
                    <Plus size={14} aria-hidden="true" />
                    追加 {result.added}行
                  </span>
                  <span className="diff-badge diff-badge--removed">
                    <Minus size={14} aria-hidden="true" />
                    削除 {result.removed}行
                  </span>
                </>
              )}
              <span className="diff-badge diff-badge--neutral">一致 {result.unchanged}行</span>
            </div>

            {result.rows.length === 0 ? (
              <Placeholder
                icon={GitCompareArrows}
                title="比較できる行がありません"
                description="両方のテキストが空のため、差分はありません。"
                compact
              />
            ) : (
              <div className="diff-view" aria-label="テキストの差分">
                <div className="diff-row diff-row--head" aria-hidden="true">
                  <span>旧</span>
                  <span>新</span>
                  <span />
                  <span>内容</span>
                </div>
                {visibleRows.map((row, index) => (
                  <div key={index} className={`diff-row diff-row--${row.type}`}>
                    <span className="diff-line-no">{row.oldLine ?? ''}</span>
                    <span className="diff-line-no">{row.newLine ?? ''}</span>
                    <span className="diff-sign" aria-label={row.type === 'added' ? '追加' : row.type === 'removed' ? '削除' : '変更なし'}>
                      {row.type === 'added' ? '+' : row.type === 'removed' ? '−' : ' '}
                    </span>
                    <code className="diff-text">{row.text || ' '}</code>
                  </div>
                ))}
              </div>
            )}

            {isTruncated ? (
              <p className="tool-note">
                差分が大きいため、先頭{MAX_VISIBLE_ROWS.toLocaleString('ja-JP')}行のみ表示しています。全文の差分は「差分を保存」から確認できます。
              </p>
            ) : null}
          </>
        ) : (
          <Placeholder
            icon={GitCompareArrows}
            title="ここに差分が表示されます"
            description="変更前と変更後のテキストを入力して「比較する」を押してください。"
          />
        )}
      </OutputPanel>
    </div>
  );
}
