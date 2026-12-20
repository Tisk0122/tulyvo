import { Download, Image as ImageIcon, ImagePlus, Trash2, Type, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import { ImagePreviewCard } from '../components/ImagePreviewCard';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useRunHotkey } from '../hooks/useHotkeys';
import { useImageFile } from '../hooks/useImageFile';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import {
  INPUT_IMAGE_ACCEPT,
  decodeImageFile,
  extensionForMime,
  isSupportedImageType,
  renderImage,
  validateImageFile,
  type ImageMime,
} from '../lib/image';
import JSZip from 'jszip';

type WatermarkPosition = 'top-left' | 'top-center' | 'top-right' | 'middle-left' | 'center' | 'middle-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
type WatermarkMode = 'text' | 'logo';

const POSITIONS: { value: WatermarkPosition; label: string }[] = [
  { value: 'top-left', label: '左上' },
  { value: 'top-center', label: '上中央' },
  { value: 'top-right', label: '右上' },
  { value: 'middle-left', label: '左中央' },
  { value: 'center', label: '中央' },
  { value: 'middle-right', label: '右中央' },
  { value: 'bottom-left', label: '左下' },
  { value: 'bottom-center', label: '下中央' },
  { value: 'bottom-right', label: '右下' },
];

interface WatermarkSettings {
  mode: WatermarkMode;
  text: string;
  fontSize: number;
  color: string;
  opacity: number;
  position: WatermarkPosition;
  rotation: number;
  padding: number;
  logoSize: number;
  logo: HTMLImageElement | null;
}

function positionOffset(
  position: WatermarkPosition,
  canvasWidth: number,
  canvasHeight: number,
  itemWidth: number,
  itemHeight: number,
  padding: number,
): { x: number; y: number } {
  const vertical = position.startsWith('top') ? 'top' : position.startsWith('bottom') ? 'bottom' : 'middle';
  const horizontal = position.endsWith('left') ? 'left' : position.endsWith('right') ? 'right' : 'center';
  const x = horizontal === 'left' ? padding : horizontal === 'right' ? canvasWidth - itemWidth - padding : (canvasWidth - itemWidth) / 2;
  const y = vertical === 'top' ? padding : vertical === 'bottom' ? canvasHeight - itemHeight - padding : (canvasHeight - itemHeight) / 2;
  return { x, y };
}

function applyWatermark(context: CanvasRenderingContext2D, width: number, height: number, settings: WatermarkSettings) {
  context.save();
  context.globalAlpha = settings.opacity / 100;
  if (settings.mode === 'text') {
    const text = settings.text;
    if (!text.trim()) {
      context.restore();
      return;
    }
    context.fillStyle = settings.color;
    context.font = `bold ${settings.fontSize}px sans-serif`;
    context.textBaseline = 'middle';
    const metrics = context.measureText(text);
    const itemWidth = metrics.width;
    const itemHeight = settings.fontSize;
    const { x, y } = positionOffset(settings.position, width, height, itemWidth, itemHeight, settings.padding);
    const centerX = x + itemWidth / 2;
    const centerY = y + itemHeight / 2;
    context.translate(centerX, centerY);
    context.rotate((settings.rotation * Math.PI) / 180);
    context.fillText(text, -itemWidth / 2, 0);
  } else if (settings.logo) {
    const logoWidth = Math.max(8, Math.round((width * settings.logoSize) / 100));
    const logoHeight = Math.max(1, Math.round((logoWidth * settings.logo.naturalHeight) / settings.logo.naturalWidth));
    const { x, y } = positionOffset(settings.position, width, height, logoWidth, logoHeight, settings.padding);
    const centerX = x + logoWidth / 2;
    const centerY = y + logoHeight / 2;
    context.translate(centerX, centerY);
    context.rotate((settings.rotation * Math.PI) / 180);
    context.drawImage(settings.logo, -logoWidth / 2, -logoHeight / 2, logoWidth, logoHeight);
  }
  context.restore();
}

function drawToCanvas(source: CanvasImageSource, width: number, height: number, settings: WatermarkSettings): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('このブラウザでは画像の描画に対応していません。');
  context.drawImage(source, 0, 0, width, height);
  applyWatermark(context, width, height, settings);
  return canvas;
}

export default function ImageWatermarkTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [mode, setMode] = useState<WatermarkMode>('text');
  const [text, setText] = useState('Tulyvo');
  const [fontSize, setFontSize] = useState(32);
  const [color, setColor] = useState('#ffffff');
  const [opacity, setOpacity] = useState(60);
  const [position, setPosition] = useState<WatermarkPosition>('bottom-right');
  const [rotation, setRotation] = useState(0);
  const [padding, setPadding] = useState(16);
  const [logoSize, setLogoSize] = useState(20);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [outputFormat, setOutputFormat] = useState<'original' | 'png' | 'jpeg' | 'webp'>('original');
  const [result, setResult] = useState<{ blob: Blob; width: number; height: number; mime: ImageMime } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [batchProcessing, setBatchProcessing] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchDone, setBatchDone] = useState(0);
  const runRef = useRef(0);
  const batchInputRef = useRef<HTMLInputElement>(null);
  const { notify } = useToast();
  const resultUrl = useObjectUrl(result?.blob ?? null);

  const inputMime = file && isSupportedImageType(file.type) ? file.type : null;
  const outputMime: ImageMime | null =
    outputFormat === 'original' ? inputMime : outputFormat === 'jpeg' ? 'image/jpeg' : outputFormat === 'webp' ? 'image/webp' : 'image/png';
  const working = busy || processing || batchProcessing;
  const error = loadError ?? runError ?? logoError ?? batchError;

  useEffect(() => () => { if (logoUrl) URL.revokeObjectURL(logoUrl); }, [logoUrl]);

  const settings: WatermarkSettings = { mode, text, fontSize, color, opacity, position, rotation, padding, logoSize, logo };

  const invalidate = () => {
    runRef.current += 1;
    setProcessing(false);
    setResult(null);
  };

  const handleFile = (next: File) => {
    invalidate();
    setLoadError(null);
    setRunError(null);
    void selectFile(next);
  };

  const handleLogo = async (next: File) => {
    setLogoError(null);
    if (!next.type.startsWith('image/')) {
      setLogoError('ロゴには画像ファイルを選択してください。');
      return;
    }
    if (next.size > 10 * 1024 * 1024) {
      setLogoError('ロゴ画像は10MB以下にしてください。');
      return;
    }
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    const url = URL.createObjectURL(next);
    try {
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      await image.decode();
      setLogoUrl(url);
      setLogo(image);
      setMode('logo');
      invalidate();
    } catch {
      URL.revokeObjectURL(url);
      setLogoError('ロゴ画像を読み込めませんでした。');
    }
  };

  const run = async () => {
    if (!file || !meta || !outputMime || working) return;
    const decoded = getDecoded();
    if (!decoded) {
      setRunError('画像を読み込めませんでした。');
      return;
    }
    if (mode === 'text' && !text.trim()) {
      setRunError('テキストを入力してください。');
      return;
    }
    if (mode === 'logo' && !logo) {
      setRunError('ロゴ画像を選択してください。');
      return;
    }
    runRef.current += 1;
    const runId = runRef.current;
    setProcessing(true);
    setRunError(null);
    try {
      const canvas = drawToCanvas(decoded.source, meta.width, meta.height, settings);
      const blob = await renderImage(canvas, meta.width, meta.height, outputMime, 0.92);
      if (runRef.current !== runId) return;
      setResult({ blob, width: meta.width, height: meta.height, mime: outputMime });
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : 'ウォーターマークの追加に失敗しました。');
      setResult(null);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const reset = () => {
    invalidate();
    clearFile();
    setMode('text');
    setText('Tulyvo');
    setFontSize(32);
    setColor('#ffffff');
    setOpacity(60);
    setPosition('bottom-right');
    setRotation(0);
    setPadding(16);
    setLogoSize(20);
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    setLogoUrl(null);
    setLogo(null);
    setLogoError(null);
    setOutputFormat('original');
    setRunError(null);
    setBatchFiles([]);
    setBatchError(null);
    setBatchDone(0);
  };

  const runBatch = async () => {
    if (batchFiles.length === 0 || batchProcessing) return;
    if (mode === 'text' && !text.trim()) {
      setBatchError('テキストを入力してください。');
      return;
    }
    if (mode === 'logo' && !logo) {
      setBatchError('ロゴ画像を選択してください。');
      return;
    }
    setBatchProcessing(true);
    setBatchError(null);
    setBatchDone(0);
    const zip = new JSZip();
    let ok = 0;
    try {
      for (const batchFile of batchFiles) {
        const decoded = await decodeImageFile(batchFile);
        try {
          const mime = outputFormat === 'original' ? (isSupportedImageType(batchFile.type) ? batchFile.type : 'image/png') : outputFormat === 'jpeg' ? 'image/jpeg' : outputFormat === 'webp' ? 'image/webp' : 'image/png';
          const canvas = drawToCanvas(decoded.source, decoded.width, decoded.height, settings);
          const blob = await renderImage(canvas, decoded.width, decoded.height, mime, 0.92);
          zip.file(`${stripExtension(batchFile.name)}-watermarked.${extensionForMime(mime)}`, blob);
          ok += 1;
          setBatchDone(ok);
        } finally {
          decoded.close();
        }
      }
      if (ok === 0) throw new Error('処理できたファイルがありません。');
      downloadBlob(await zip.generateAsync({ type: 'blob' }), 'watermarked-images.zip');
      notify(`${ok}件の画像にウォーターマークを適用しました`, 'success');
    } catch (caught) {
      setBatchError(caught instanceof Error ? caught.message : '一括適用に失敗しました。');
    } finally {
      setBatchProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(result.blob, `${stripExtension(file.name)}-watermarked.${extensionForMime(result.mime)}`);
    notify('画像のダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <FileDropzone
        file={file}
        onFile={handleFile}
        onClear={reset}
        onError={(message) => { setLoadError(null); setRunError(message); }}
        validate={validateImageFile}
        accept={INPUT_IMAGE_ACCEPT}
        icon={ImageIcon}
        title="ウォーターマークを追加したい画像をドラッグ＆ドロップ"
        subtitle="またはクリックしてファイルを選択"
        hint="JPEG・PNG・WebP・AVIFなど ／ 30MBまで"
        previewUrl={previewUrl}
        busy={working}
        busyLabel="画像を読み込んでいます…"
      />

      <div className="options-grid">
        <div className="field">
          <span className="field-label">ウォーターマークの種類</span>
          <SegmentedControl
            options={[{ value: 'text', label: 'テキスト' }, { value: 'logo', label: '画像ロゴ' }]}
            value={mode}
            onChange={(value) => { setMode(value as WatermarkMode); invalidate(); }}
            ariaLabel="ウォーターマークの種類"
          />
        </div>
        {mode === 'text' ? (
          <div className="field">
            <label htmlFor="watermark-text" className="field-label">テキスト</label>
            <input id="watermark-text" type="text" className="input" value={text} disabled={working} onChange={(event) => { setText(event.target.value); invalidate(); }} />
          </div>
        ) : (
          <div className="field">
            <span className="field-label">ロゴ画像</span>
            <div className="logo-picker">
              {logoUrl ? <img src={logoUrl} alt="ロゴのプレビュー" className="logo-thumb" /> : null}
              <label className="btn btn--secondary btn--sm">
                <ImagePlus size={15} aria-hidden="true" />ロゴを選択
                <input type="file" accept="image/*" className="sr-only" onChange={(event) => { const next = event.target.files?.[0]; event.target.value = ''; if (next) void handleLogo(next); }} />
              </label>
            </div>
          </div>
        )}
        <div className="field">
          <span className="field-label">位置</span>
          <SegmentedControl
            options={POSITIONS.map((entry) => ({ value: entry.value, label: entry.label }))}
            value={position}
            onChange={(value) => { setPosition(value as WatermarkPosition); invalidate(); }}
            ariaLabel="ウォーターマークの位置"
          />
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="watermark-opacity" className="field-label">透明度</label>
            <span className="field-value">{opacity}%</span>
          </div>
          <input id="watermark-opacity" type="range" className="range" min={0} max={100} step={1} value={opacity} disabled={working} onChange={(event) => { setOpacity(Number(event.target.value)); invalidate(); }} />
        </div>
        {mode === 'text' ? (
          <>
            <div className="field">
              <div className="field-head">
                <label htmlFor="watermark-size" className="field-label">文字サイズ</label>
                <span className="field-value">{fontSize}px</span>
              </div>
              <input id="watermark-size" type="range" className="range" min={8} max={256} step={1} value={fontSize} disabled={working} onChange={(event) => { setFontSize(Number(event.target.value)); invalidate(); }} />
            </div>
            <div className="field">
              <label htmlFor="watermark-color" className="field-label">文字色</label>
              <input id="watermark-color" type="color" value={color} disabled={working} onChange={(event) => { setColor(event.target.value); invalidate(); }} />
            </div>
          </>
        ) : (
          <div className="field">
            <div className="field-head">
              <label htmlFor="watermark-logo-size" className="field-label">ロゴサイズ</label>
              <span className="field-value">{logoSize}%</span>
            </div>
            <input id="watermark-logo-size" type="range" className="range" min={5} max={80} step={1} value={logoSize} disabled={working} onChange={(event) => { setLogoSize(Number(event.target.value)); invalidate(); }} />
          </div>
        )}
        <div className="field">
          <div className="field-head">
            <label htmlFor="watermark-rotation" className="field-label">回転</label>
            <span className="field-value">{rotation}°</span>
          </div>
          <input id="watermark-rotation" type="range" className="range" min={-180} max={180} step={1} value={rotation} disabled={working} onChange={(event) => { setRotation(Number(event.target.value)); invalidate(); }} />
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="watermark-padding" className="field-label">余白</label>
            <span className="field-value">{padding}px</span>
          </div>
          <input id="watermark-padding" type="range" className="range" min={0} max={200} step={1} value={padding} disabled={working} onChange={(event) => { setPadding(Number(event.target.value)); invalidate(); }} />
        </div>
        <div className="field">
          <span className="field-label">出力形式</span>
          <SegmentedControl
            options={[{ value: 'original', label: '元の形式' }, { value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }, { value: 'webp', label: 'WebP' }]}
            value={outputFormat}
            onChange={(value) => { setOutputFormat(value as typeof outputFormat); invalidate(); }}
            ariaLabel="出力形式"
          />
        </div>
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="追加する" loading={processing} disabled={!file || !meta || busy || batchProcessing || (mode === 'text' ? !text.trim() : !logo)} />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="ウォーターマーク結果"
        actions={<button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}><Download size={15} aria-hidden="true" />ダウンロード</button>}
      >
        {processing ? (
          <div className="processing-card"><Spinner label="ウォーターマークを追加しています…" /></div>
        ) : result && file && meta ? (
          <div className="image-compare">
            <ImagePreviewCard label="変更前" src={previewUrl} alt="元画像" meta={`${meta.width} × ${meta.height}px・${formatBytes(file.size)}`} />
            <ImagePreviewCard label="変更後" src={resultUrl} alt="ウォーターマーク後" meta={`${result.width} × ${result.height}px・${formatBytes(result.blob.size)}`} badge="ウォーターマーク" badgeTone="accent" />
          </div>
        ) : (
          <Placeholder icon={Type} title="ウォーターマーク結果がここに表示されます" description="画像を選択し、テキストまたはロゴを指定して「追加する」を押してください。" />
        )}
      </OutputPanel>

      <OutputPanel title="複数画像への一括適用">
        <div className="stack-sm">
          <div className="file-drop">
            <input ref={batchInputRef} type="file" accept={INPUT_IMAGE_ACCEPT} multiple className="file-input" tabIndex={-1} aria-hidden="true" onChange={(event) => { const selected = event.target.files; if (selected) setBatchFiles((prev) => [...prev, ...Array.from(selected)]); event.target.value = ''; }} />
            <button type="button" className="dropzone-trigger" onClick={() => batchInputRef.current?.click()} disabled={batchProcessing}>
              <span className="dropzone-icon" aria-hidden="true"><Upload size={22} /></span>
              <span className="dropzone-title">一括適用する画像を追加</span>
              <span className="dropzone-subtitle">現在の設定をすべての画像に適用します</span>
            </button>
          </div>
          {batchFiles.length > 0 ? (
            <div className="file-list">
              {batchFiles.map((entry, index) => (
                <div key={`${entry.name}-${index}`} className="file-list-item">
                  <ImageIcon size={16} aria-hidden="true" />
                  <span className="file-list-name">{entry.name}</span>
                  <span className="file-list-meta">{formatBytes(entry.size)}</span>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setBatchFiles((prev) => prev.filter((_, i) => i !== index))} disabled={batchProcessing} aria-label={`${entry.name}を削除`}><Trash2 size={14} aria-hidden="true" /></button>
                </div>
              ))}
            </div>
          ) : null}
          {batchProcessing ? <div className="processing-card"><Spinner label={`一括適用中… ${batchDone}/${batchFiles.length}`} /></div> : null}
          {batchError ? <ErrorBanner message={batchError} /> : null}
          <button type="button" className="btn btn--primary" disabled={batchFiles.length === 0 || batchProcessing || (mode === 'text' ? !text.trim() : !logo)} onClick={() => void runBatch()}>
            一括適用してZIPでダウンロード
          </button>
        </div>
      </OutputPanel>

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
