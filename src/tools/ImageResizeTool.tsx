import { Download, Image as ImageIcon, Scaling } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import { ImagePreviewCard } from '../components/ImagePreviewCard';
import {
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
  SelectField,
  Spinner,
  SwitchRow,
} from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useRunHotkey } from '../hooks/useHotkeys';
import { useImageFile, type ImageDimensions } from '../hooks/useImageFile';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { downloadBlob } from '../lib/download';
import { clamp, formatBytes, formatPercent, stripExtension } from '../lib/format';
import {
  IMAGE_FORMAT_LABELS,
  INPUT_IMAGE_ACCEPT,
  MAX_CANVAS_DIMENSION,
  extensionForMime,
  isSupportedImageType,
  renderImage,
  validateImageFile,
  validateOutputSize,
  type ImageMime,
} from '../lib/image';

type ResizeMode = 'dimensions' | 'percent';
type OutputFormat = 'original' | 'jpeg' | 'webp' | 'png';

const MODE_OPTIONS: { value: ResizeMode; label: string }[] = [
  { value: 'dimensions', label: 'サイズ指定' },
  { value: 'percent', label: 'パーセント指定' },
];

const PERCENT_PRESETS = [25, 50, 75, 100, 200];
const LOSSY_QUALITY = 0.92;

interface ResizeResult {
  blob: Blob;
  width: number;
  height: number;
  mime: ImageMime;
}

function formatForOutput(outputFormat: OutputFormat, inputMime: ImageMime | null): ImageMime | null {
  if (outputFormat === 'original') return inputMime;
  if (outputFormat === 'jpeg') return 'image/jpeg';
  if (outputFormat === 'webp') return 'image/webp';
  return 'image/png';
}

function outputFormatHint(mime: ImageMime | null): string {
  if (!mime) return '画像を選択すると、出力形式を選べます。';
  if (mime === 'image/jpeg') return 'JPEGを選ぶと透明部分は白で塗りつぶされます。画質は92%で書き出します。';
  if (mime === 'image/webp') return 'WebPは画質を保ちながら軽量化しやすい形式です。画質は92%で書き出します。';
  return 'PNGは可逆圧縮で、透明部分もそのまま保たれます。';
}

export default function ImageResizeTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [mode, setMode] = useState<ResizeMode>('dimensions');
  const [widthInput, setWidthInput] = useState('');
  const [heightInput, setHeightInput] = useState('');
  const [percentInput, setPercentInput] = useState('100');
  const [lockAspect, setLockAspect] = useState(true);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('original');
  const [result, setResult] = useState<ResizeResult | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const runRef = useRef(0);
  const { notify } = useToast();
  const resultUrl = useObjectUrl(result?.blob ?? null);

  const inputMime = file && isSupportedImageType(file.type) ? file.type : null;
  const outputMime = formatForOutput(outputFormat, inputMime);
  const working = busy || processing;
  const error = loadError ?? runError;

  useEffect(() => {
    if (meta) {
      // 画像のデコード完了時に、実際の画像サイズを入力欄へ反映する
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWidthInput(String(meta.width));
      setHeightInput(String(meta.height));
      setPercentInput('100');
      setResult(null);
      setRunError(null);
    }
  }, [meta]);

  const clearResultState = () => {
    runRef.current += 1;
    setProcessing(false);
    setResult(null);
    setRunError(null);
  };

  const computeTargetDims = (currentMeta: ImageDimensions): { width: number; height: number } => {
    if (mode === 'dimensions') {
      if (!/^\d+$/.test(widthInput.trim()) || !/^\d+$/.test(heightInput.trim())) {
        throw new Error('幅と高さは1以上の整数で入力してください。');
      }
      const width = Number(widthInput);
      const height = Number(heightInput);
      validateOutputSize(width, height);
      return { width, height };
    }

    const percent = Number(percentInput);
    if (!percentInput.trim() || !Number.isFinite(percent) || percent <= 0 || percent > 400) {
      throw new Error('パーセントは1から400の数値で入力してください。');
    }
    const width = Math.max(1, Math.round((currentMeta.width * percent) / 100));
    const height = Math.max(1, Math.round((currentMeta.height * percent) / 100));
    validateOutputSize(width, height);
    return { width, height };
  };

  let targetDims: { width: number; height: number } | null = null;
  let sizeError: string | null = null;
  if (meta) {
    try {
      targetDims = computeTargetDims(meta);
    } catch (caught) {
      sizeError = caught instanceof Error ? caught.message : 'サイズを計算できませんでした。';
    }
  }

  const applyWidth = (raw: string) => {
    setWidthInput(raw);
    const parsed = Number(raw);
    if (lockAspect && meta && /^\d+$/.test(raw.trim()) && parsed > 0) {
      setHeightInput(String(Math.max(1, Math.round((parsed * meta.height) / meta.width))));
    }
    clearResultState();
  };

  const applyHeight = (raw: string) => {
    setHeightInput(raw);
    const parsed = Number(raw);
    if (lockAspect && meta && /^\d+$/.test(raw.trim()) && parsed > 0) {
      setWidthInput(String(Math.max(1, Math.round((parsed * meta.width) / meta.height))));
    }
    clearResultState();
  };

  const toggleLockAspect = (next: boolean) => {
    setLockAspect(next);
    if (next && meta) {
      const parsed = Number(widthInput);
      if (/^\d+$/.test(widthInput.trim()) && parsed > 0) {
        setHeightInput(String(Math.max(1, Math.round((parsed * meta.height) / meta.width))));
      }
    }
    clearResultState();
  };

  const changeMode = (next: ResizeMode) => {
    if (next === mode) return;
    if (meta) {
      if (next === 'dimensions') {
        const percent = Number(percentInput);
        if (percentInput.trim() && Number.isFinite(percent) && percent > 0) {
          setWidthInput(String(Math.max(1, Math.round((meta.width * percent) / 100))));
          setHeightInput(String(Math.max(1, Math.round((meta.height * percent) / 100))));
        }
      } else {
        const width = Number(widthInput);
        if (/^\d+$/.test(widthInput.trim()) && width > 0) {
          setPercentInput(String(clamp(Math.round((width / meta.width) * 100), 1, 400)));
        }
      }
    }
    setMode(next);
    clearResultState();
  };

  const applyPercent = (raw: string) => {
    setPercentInput(raw);
    clearResultState();
  };

  const handleFile = (next: File) => {
    clearResultState();
    setLoadError(null);
    setRunError(null);
    void selectFile(next);
  };

  const run = async () => {
    if (!file || working || !meta) return;
    const decoded = getDecoded();
    if (!decoded || !outputMime) {
      setRunError('画像を読み込めませんでした。もう一度ファイルを選択してください。');
      return;
    }

    try {
      const dimensionsToUse = computeTargetDims(meta);
      runRef.current += 1;
      const runId = runRef.current;
      setProcessing(true);
      setRunError(null);
      try {
        const blob = await renderImage(decoded.source, dimensionsToUse.width, dimensionsToUse.height, outputMime, LOSSY_QUALITY);
        if (runRef.current !== runId) return;
        setResult({
          blob,
          width: dimensionsToUse.width,
          height: dimensionsToUse.height,
          mime: outputMime,
        });
      } catch (caught) {
        if (runRef.current !== runId) return;
        setRunError(caught instanceof Error ? caught.message : '画像をリサイズできませんでした。');
        setResult(null);
      } finally {
        if (runRef.current === runId) setProcessing(false);
      }
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'サイズを計算できませんでした。');
      setResult(null);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const reset = () => {
    clearResultState();
    clearFile();
    setMode('dimensions');
    setWidthInput('');
    setHeightInput('');
    setPercentInput('100');
    setLockAspect(true);
    setOutputFormat('original');
    setResult(null);
    setRunError(null);
  };

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(
      result.blob,
      `${stripExtension(file.name)}-${result.width}x${result.height}.${extensionForMime(result.mime)}`,
    );
    notify('画像のダウンロードを開始しました', 'success');
  };

  const percentValue = Number(percentInput);
  const resultMime = result?.mime ?? outputMime;
  const inputDisabled = !meta || working;

  return (
    <div className="tool-stack">
      <FileDropzone
        file={file}
        onFile={handleFile}
        onClear={reset}
        onError={(message) => {
          setLoadError(null);
          setRunError(message);
        }}
        validate={validateImageFile}
        accept={INPUT_IMAGE_ACCEPT}
        icon={ImageIcon}
        title="リサイズしたい画像をドラッグ＆ドロップ"
        subtitle="またはクリックしてファイルを選択"
        hint="JPEG・PNG・WebP・AVIF・GIF・BMP・TIFF・HEIC・SVG・ICO ／ 30MBまで"
        previewUrl={previewUrl}
        busy={working}
        busyLabel="画像を読み込んでいます…"
      />

      <div className="options-grid options-grid--resize">
        <div className="field">
          <span className="field-label">サイズの指定方法</span>
          <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={changeMode} ariaLabel="サイズの指定方法" />

          {mode === 'dimensions' ? (
            <div className="field-row resize-inputs">
              <div className="field">
                <label htmlFor="resize-width" className="field-label field-label--sub">
                  幅
                </label>
                <div className="input-with-suffix">
                  <input
                    id="resize-width"
                    type="number"
                    className="input input--mono"
                    min={1}
                    max={MAX_CANVAS_DIMENSION}
                    step={1}
                    inputMode="numeric"
                    placeholder="幅"
                    value={widthInput}
                    disabled={inputDisabled}
                    onChange={(event) => applyWidth(event.target.value)}
                  />
                  <span className="input-suffix">px</span>
                </div>
              </div>
              <div className="field">
                <label htmlFor="resize-height" className="field-label field-label--sub">
                  高さ
                </label>
                <div className="input-with-suffix">
                  <input
                    id="resize-height"
                    type="number"
                    className="input input--mono"
                    min={1}
                    max={MAX_CANVAS_DIMENSION}
                    step={1}
                    inputMode="numeric"
                    placeholder="高さ"
                    value={heightInput}
                    disabled={inputDisabled}
                    onChange={(event) => applyHeight(event.target.value)}
                  />
                  <span className="input-suffix">px</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="resize-percent">
              <div className="field">
                <label htmlFor="resize-percent" className="field-label field-label--sub">
                  拡大・縮小率
                </label>
                <div className="input-with-suffix resize-percent-input">
                  <input
                    id="resize-percent"
                    type="number"
                    className="input input--mono"
                    min={1}
                    max={400}
                    step={1}
                    inputMode="numeric"
                    value={percentInput}
                    disabled={inputDisabled}
                    onChange={(event) => applyPercent(event.target.value)}
                  />
                  <span className="input-suffix">%</span>
                </div>
              </div>
              <div className="chip-row" role="group" aria-label="拡大・縮小率のクイック選択">
                {PERCENT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`chip-btn ${percentValue === preset ? 'is-active' : ''}`.trim()}
                    aria-pressed={percentValue === preset}
                    disabled={!meta || working}
                    onClick={() => applyPercent(String(preset))}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
              <p className="field-hint">パーセント指定では、縦横比を保ったまま拡大・縮小します。</p>
            </div>
          )}

          <p className={`resize-summary ${sizeError ? 'field-hint--error' : ''}`.trim()}>
            {sizeError ??
              (targetDims
                ? `出力サイズ: ${targetDims.width} × ${targetDims.height}px`
                : '画像を選択すると、変更後のサイズがここに表示されます。')}
          </p>
        </div>

        <div className="stack-sm">
          <SelectField
            label="出力形式"
            value={outputFormat}
            disabled={working}
            onChange={(event) => {
              setOutputFormat(event.target.value as OutputFormat);
              clearResultState();
            }}
          >
            <option value="original">元の形式のまま{inputMime ? `（${IMAGE_FORMAT_LABELS[inputMime]}）` : ''}</option>
            <option value="jpeg">JPEG</option>
            <option value="webp">WebP</option>
            <option value="png">PNG</option>
          </SelectField>

          {mode === 'dimensions' ? (
            <div className="option-panel">
              <SwitchRow
                label="縦横比を固定"
                description="幅を変えると高さを、高さを変えると幅を自動計算します。"
                checked={lockAspect}
                onChange={toggleLockAspect}
                disabled={!meta || working}
              />
            </div>
          ) : null}

          <p className="field-hint">{outputFormatHint(outputMime)}</p>
        </div>
      </div>

      <RunBar
        onRun={run}
        onReset={reset}
        runLabel="リサイズする"
        loading={processing}
        disabled={!file || !meta || busy || Boolean(sizeError)}
      />

      {error || sizeError ? <ErrorBanner message={error ?? sizeError ?? ''} /> : null}

      <OutputPanel
        title="リサイズ結果"
        actions={
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={!result}
            onClick={handleDownload}
          >
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="画像をリサイズしています…" />
          </div>
        ) : result && file && meta && inputMime && resultMime ? (
          <>
            <div className="image-compare">
              <ImagePreviewCard
                label="変更前"
                src={previewUrl}
                alt="リサイズ前の画像"
                meta={`${IMAGE_FORMAT_LABELS[inputMime]}・${meta.width} × ${meta.height}px・${formatBytes(file.size)}`}
              />
              <ImagePreviewCard
                label="変更後"
                src={resultUrl}
                alt="リサイズ後の画像"
                meta={`${IMAGE_FORMAT_LABELS[resultMime]}・${result.width} × ${result.height}px・${formatBytes(result.blob.size)}`}
                badge={`${result.width} × ${result.height}px`}
                badgeTone="accent"
              />
            </div>
            <p className="tool-note">
              幅を元のサイズの {formatPercent((result.width / meta.width) * 100, 0)} に変更しました（元: {meta.width} × {meta.height}px → 変更後: {result.width} × {result.height}px）。
              {resultMime === 'image/jpeg' ? ' JPEGには透明部分がないため、透明な部分は白で塗りつぶされています。' : ''}
            </p>
          </>
        ) : (
          <Placeholder
            icon={Scaling}
            title="リサイズ結果がここに表示されます"
            description="画像を選択し、変更後のサイズを指定して「リサイズする」を押してください。"
          />
        )}
      </OutputPanel>

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
