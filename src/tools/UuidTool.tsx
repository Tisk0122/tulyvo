import { Download, Fingerprint } from 'lucide-react';
import { useState } from 'react';
import { CopyButton, ErrorBanner, OutputPanel, Placeholder, RunBar, SwitchRow } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import { clamp } from '../lib/format';
import { generateUuids } from '../lib/uuid';

const QUICK_COUNTS = [1, 5, 10, 20];

export default function UuidTool() {
  const [count, setCount] = useState(5);
  const [uppercase, setUppercase] = useState(false);
  const [uuids, setUuids] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    try {
      setUuids(generateUuids(count, uppercase));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'UUIDを生成できませんでした。');
      setUuids(null);
    }
  };

  useRunHotkey(run);

  const reset = () => {
    setCount(5);
    setUppercase(false);
    setUuids(null);
    setError(null);
  };

  const allText = uuids ? uuids.join('\n') : '';
  const hasResult = uuids !== null && uuids.length > 0;

  return (
    <div className="tool-stack">
      <div className="field-row field-row--count">
        <div className="field">
          <label htmlFor="uuid-count" className="field-label">
            生成する件数
          </label>
          <div className="input-with-suffix">
            <input
              id="uuid-count"
              type="number"
              className="input input--mono"
              min={1}
              max={100}
              step={1}
              inputMode="numeric"
              value={count}
              onChange={(event) => {
                const next = Number(event.target.value);
                setCount(Number.isFinite(next) ? clamp(Math.round(next), 1, 100) : 1);
              }}
            />
            <span className="input-suffix">件</span>
          </div>
          <p className="field-hint">1件から100件まで指定できます。</p>
        </div>

        <div className="field">
          <span className="field-label">クイック選択</span>
          <div className="chip-row" role="group" aria-label="生成件数のクイック選択">
            {QUICK_COUNTS.map((value) => (
              <button
                key={value}
                type="button"
                className={`chip-btn ${count === value ? 'is-active' : ''}`.trim()}
                aria-pressed={count === value}
                onClick={() => setCount(value)}
              >
                {value}件
              </button>
            ))}
          </div>
          <p className="field-hint">ボタンを押すと件数が入ります。</p>
        </div>
      </div>

      <div className="option-panel">
        <SwitchRow
          label="大文字で出力"
          description="英字を大文字に変換します（例: 550E8400-E29B-41D4-A716-446655440000）。"
          checked={uppercase}
          onChange={setUppercase}
        />
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="生成する" />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="生成したUUID"
        actions={
          <>
            <CopyButton
              text={allText}
              onCopy={copy}
              label="すべてコピー"
              message={hasResult ? `${uuids?.length}件のUUIDをコピーしました` : 'コピーしました'}
              disabled={!hasResult}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={!hasResult}
              onClick={() => hasResult && downloadText(`${allText}\n`, 'uuid-list.txt')}
            >
              <Download size={15} aria-hidden="true" />
              テキストを保存
            </button>
          </>
        }
      >
        {hasResult && uuids ? (
          <>
            <div className="result-meta">
              <span>{uuids.length}件のUUID v4を生成しました</span>
              <span className="meta-muted">暗号学的に安全な乱数を使用</span>
            </div>
            <ul className="uuid-list">
              {uuids.map((uuid, index) => (
                <li key={`${uuid}-${index}`} className="uuid-item">
                  <code className="uuid-value">{uuid}</code>
                  <CopyButton
                    text={uuid}
                    onCopy={copy}
                    label="このUUIDをコピー"
                    message="UUIDをコピーしました"
                    iconOnly
                    variant="ghost"
                  />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Placeholder
            icon={Fingerprint}
            title="ここにUUIDが表示されます"
            description="件数を指定して「生成する」を押してください。生成したUUIDは1件ずつコピーできます。"
          />
        )}
      </OutputPanel>

      <p className="tool-note">
        UUID v4は、128ビットのうち122ビットを乱数で埋めた識別子です。生成処理はブラウザ内で完結し、外部に送信されません。
      </p>
    </div>
  );
}
