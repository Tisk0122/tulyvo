import { Download, QrCode } from 'lucide-react';
import { toDataURL } from 'qrcode';
import { useRef, useState } from 'react';
import {
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
  SelectField,
  Spinner,
} from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useRunHotkey } from '../hooks/useHotkeys';
import { downloadDataUrl } from '../lib/download';
import { formatNumber } from '../lib/format';

type ErrorLevel = 'L' | 'M' | 'Q' | 'H';

const SIZE_OPTIONS = [256, 512, 1024].map((size) => ({ value: String(size), label: `${size}px` }));

const LEVEL_OPTIONS: { value: ErrorLevel; label: string; description: string; ratio: string }[] = [
  { value: 'L', label: 'L', description: '約7%の誤りを訂正', ratio: '約7%' },
  { value: 'M', label: 'M', description: '約15%の誤りを訂正（標準）', ratio: '約15%' },
  { value: 'Q', label: 'Q', description: '約25%の誤りを訂正', ratio: '約25%' },
  { value: 'H', label: 'H', description: '約30%の誤りを訂正', ratio: '約30%' },
];

/** バイトモード・誤り訂正レベルLでのQRコード（バージョン40）の最大データ量 */
const MAX_QR_BYTES = 2953;

interface QrResult {
  dataUrl: string;
  size: number;
  level: ErrorLevel;
  bytes: number;
}

export default function QrCodeTool() {
  const [input, setInput] = useState('');
  const [size, setSize] = useState('512');
  const [level, setLevel] = useState<ErrorLevel>('M');
  const [result, setResult] = useState<QrResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const { notify } = useToast();

  const clearResultState = () => {
    requestRef.current += 1;
    setResult(null);
    setError(null);
    setLoading(false);
  };

  const run = async () => {
    if (loading) return;
    if (input.length === 0) {
      setError('QRコードにするテキストまたはURLを入力してください。');
      setResult(null);
      return;
    }

    const bytes = new TextEncoder().encode(input).length;
    if (bytes > MAX_QR_BYTES) {
      setError('入力内容が多すぎてQRコードに収まりません。テキストを短くしてください。');
      setResult(null);
      return;
    }

    const numericSize = Number(size);
    requestRef.current += 1;
    const requestId = requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const dataUrl = await toDataURL(input, {
        errorCorrectionLevel: level,
        width: numericSize,
        margin: 4,
        color: { dark: '#111318ff', light: '#ffffffff' },
      });
      if (requestRef.current !== requestId) return;
      setResult({ dataUrl, size: numericSize, level, bytes });
    } catch (caught) {
      if (requestRef.current !== requestId) return;
      const raw = caught instanceof Error ? caught.message : '';
      setError(
        /too (big|large)|overflow|code length/i.test(raw)
          ? '入力内容が多すぎてQRコードに収まりません。テキストを短くするか、誤り訂正レベルを下げてください。'
          : 'QRコードを生成できませんでした。入力内容を確認してください。',
      );
      setResult(null);
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  };

  useRunHotkey(run);

  const reset = () => {
    requestRef.current += 1;
    setLoading(false);
    setInput('');
    setSize('512');
    setLevel('M');
    setResult(null);
    setError(null);
  };

  const handleDownload = () => {
    if (!result) return;
    downloadDataUrl(result.dataUrl, 'qrcode.png');
    notify('QRコードのダウンロードを開始しました', 'success');
  };

  const levelInfo = result ? LEVEL_OPTIONS.find((option) => option.value === result.level) : null;

  return (
    <div className="tool-stack">
      <div className="field">
        <div className="field-head">
          <label htmlFor="qr-input" className="field-label">
            テキストまたはURL
          </label>
          <span className="field-meta">最大 {formatNumber(MAX_QR_BYTES)} バイト</span>
        </div>
        <textarea
          id="qr-input"
          className="textarea"
          rows={5}
          placeholder={'QRコードにしたいテキストやURLを入力してください。\n例: https://example.com/page'}
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            clearResultState();
          }}
          spellCheck={false}
        />
      </div>

      <div className="options-grid">
        <div className="field">
          <span className="field-label">画像サイズ</span>
          <SegmentedControl
            options={SIZE_OPTIONS}
            value={size}
            onChange={(next) => {
              setSize(next);
              clearResultState();
            }}
            ariaLabel="QRコードの画像サイズ"
          />
          <p className="field-hint">PNG画像の一辺のピクセル数です。印刷や掲示には大きいサイズが向いています。</p>
        </div>

        <SelectField
          label="誤り訂正レベル"
          value={level}
          onChange={(event) => {
            setLevel(event.target.value as ErrorLevel);
            clearResultState();
          }}
        >
          {LEVEL_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}：{option.description}
            </option>
          ))}
        </SelectField>
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="生成する" loading={loading} />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="生成したQRコード"
        actions={
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={!result}
            onClick={handleDownload}
          >
            <Download size={15} aria-hidden="true" />
            PNGをダウンロード
          </button>
        }
      >
        {loading ? (
          <div className="processing-card">
            <Spinner label="QRコードを生成しています…" />
          </div>
        ) : result ? (
          <div className="qr-result">
            <div className="qr-frame">
              <img
                src={result.dataUrl}
                alt="入力したテキストまたはURLのQRコード"
                width={result.size}
                height={result.size}
                className="qr-image"
              />
            </div>
            <dl className="qr-meta">
              <div>
                <dt>画像サイズ</dt>
                <dd>
                  {result.size} × {result.size}px
                </dd>
              </div>
              <div>
                <dt>誤り訂正レベル</dt>
                <dd>
                  {result.level}（{levelInfo?.ratio ?? ''}の誤りを訂正）
                </dd>
              </div>
              <div>
                <dt>データ量</dt>
                <dd>{formatNumber(result.bytes)} バイト</dd>
              </div>
            </dl>
            <p className="tool-note">
              黒い部分と白い余白を残したまま使用してください。印刷や配布の前に、スマートフォンで読み取れるか確認することをおすすめします。
            </p>
          </div>
        ) : (
          <Placeholder
            icon={QrCode}
            title="ここにQRコードが表示されます"
            description="テキストやURLを入力し、サイズを選んで「生成する」を押してください。"
          />
        )}
      </OutputPanel>

      <p className="tool-note">
        QRコードはブラウザ内で生成されます。入力したテキストやURLは外部に送信されません。
      </p>
    </div>
  );
}
