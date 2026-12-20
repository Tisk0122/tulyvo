import { Download, KeyRound } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SwitchRow,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadText } from '../lib/download';
import { clamp } from '../lib/format';
import {
  DEFAULT_PASSWORD_OPTIONS,
  PASSWORD_LIMITS,
  generatePassword,
  type PasswordOptions,
  type PasswordResult,
} from '../lib/password';

const LENGTH_PRESETS = [12, 16, 20, 24, 32];

const CHARSET_OPTIONS: { key: 'uppercase' | 'lowercase' | 'numbers' | 'symbols'; label: string; description: string }[] = [
  { key: 'uppercase', label: '英大文字', description: 'A–Z（26文字）' },
  { key: 'lowercase', label: '英小文字', description: 'a–z（26文字）' },
  { key: 'numbers', label: '数字', description: '0–9（10文字）' },
  { key: 'symbols', label: '記号', description: '! @ # $ % ^ & * ( ) など24種類' },
];

export default function PasswordTool() {
  const [options, setOptions] = useState<PasswordOptions>(DEFAULT_PASSWORD_OPTIONS);
  const [result, setResult] = useState<PasswordResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const updateOptions = (patch: Partial<PasswordOptions>) => {
    setOptions((current) => ({ ...current, ...patch }));
    setResult(null);
    setError(null);
  };

  const run = () => {
    try {
      const next = generatePassword(options);
      setResult(next);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'パスワードを生成できませんでした。');
      setResult(null);
    }
  };

  useRunHotkey(run);

  const reset = () => {
    setOptions(DEFAULT_PASSWORD_OPTIONS);
    setResult(null);
    setError(null);
  };

  const handleDownload = () => {
    if (!result) return;
    downloadText(`${result.password}\n`, 'password.txt');
  };

  return (
    <div className="tool-stack">
      <div className="field">
        <div className="field-head">
          <label htmlFor="password-length" className="field-label">
            文字数
          </label>
          <span className="field-value">{options.length} 文字</span>
        </div>
        <div className="password-length-row">
          <input
            id="password-length"
            type="range"
            className="range"
            min={PASSWORD_LIMITS.min}
            max={PASSWORD_LIMITS.max}
            step={1}
            value={options.length}
            onChange={(event) => updateOptions({ length: Number(event.target.value) })}
            aria-valuetext={`${options.length}文字`}
          />
          <div className="input-with-suffix password-length-number">
            <input
              id="password-length-number"
              type="number"
              className="input input--mono"
              min={PASSWORD_LIMITS.min}
              max={PASSWORD_LIMITS.max}
              step={1}
              inputMode="numeric"
              value={options.length}
              aria-label="パスワードの文字数"
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isFinite(next)) updateOptions({ length: clamp(Math.round(next), PASSWORD_LIMITS.min, PASSWORD_LIMITS.max) });
              }}
            />
            <span className="input-suffix">文字</span>
          </div>
        </div>
        <div className="chip-row" role="group" aria-label="文字数のクイック選択">
          {LENGTH_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={`chip-btn ${options.length === preset ? 'is-active' : ''}`.trim()}
              aria-pressed={options.length === preset}
              onClick={() => updateOptions({ length: preset })}
            >
              {preset}文字
            </button>
          ))}
        </div>
        <p className="field-hint">
          {PASSWORD_LIMITS.min}〜{PASSWORD_LIMITS.max}文字の範囲で指定できます。長いほど推測されにくくなります。
        </p>
      </div>

      <fieldset className="option-fieldset">
        <legend className="field-label">使う文字の種類</legend>
        <div className="switch-grid">
          {CHARSET_OPTIONS.map((item) => (
            <SwitchRow
              key={item.key}
              label={item.label}
              description={item.description}
              checked={options[item.key]}
              onChange={(checked) => updateOptions({ [item.key]: checked })}
            />
          ))}
        </div>
      </fieldset>

      <div className="option-panel option-panel--single">
        <SwitchRow
          label="紛らわしい文字を除外"
          description="0・O・1・l・I など、見間違えやすい文字を使いません。"
          checked={options.excludeAmbiguous}
          onChange={(checked) => updateOptions({ excludeAmbiguous: checked })}
        />
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="生成する" />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="生成したパスワード"
        actions={
          <>
            <CopyButton
              text={result?.password ?? ''}
              onCopy={copy}
              label="コピー"
              message="パスワードをコピーしました"
              disabled={!result}
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={!result}
              onClick={handleDownload}
            >
              <Download size={15} aria-hidden="true" />
              テキストを保存
            </button>
          </>
        }
      >
        {result ? (
          <>
            <div className="strength-row">
              <div className="strength-meter" aria-hidden="true">
                {[1, 2, 3, 4].map((level) => (
                  <span
                    key={level}
                    className={`strength-segment ${level <= result.strength.level ? 'is-on' : ''} strength-level-${result.strength.level}`.trim()}
                  />
                ))}
              </div>
              <span className={`strength-label strength-level-${result.strength.level}`}>
                強度: {result.strength.label}
              </span>
            </div>
            <div className="password-box">
              <code className="password-value">{result.password}</code>
            </div>
            <div className="result-meta">
              <span>推定エントロピー: {result.entropyBits.toFixed(1)} bit</span>
              <span className="meta-muted">使用文字: {result.poolSize}種類・{result.password.length}文字</span>
            </div>
          </>
        ) : (
          <Placeholder
            icon={KeyRound}
            title="ここにパスワードが表示されます"
            description="文字数と使う文字の種類を選び、「生成する」を押してください。"
          />
        )}
      </OutputPanel>

      <p className="tool-note">
        パスワードは暗号学的に安全な乱数（Web Crypto API）で生成し、ブラウザ内だけで処理します。生成した値は保存されません。ページを閉じると消去されるため、必要な場合はパスワード管理ツールなどに保存してください。
      </p>
    </div>
  );
}
