import { Download, Image as ImageIcon, SlidersHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import { ImagePreviewCard } from '../components/ImagePreviewCard';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner, SwitchRow } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useRunHotkey } from '../hooks/useHotkeys';
import { useImageFile } from '../hooks/useImageFile';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { INPUT_IMAGE_ACCEPT, extensionForMime, isSupportedImageType, renderImage, validateImageFile, type ImageMime } from '../lib/image';

export default function ImageFilterTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [hue, setHue] = useState(0);
  const [blur, setBlur] = useState(0);
  const [grayscale, setGrayscale] = useState(false);
  const [sepia, setSepia] = useState(false);
  const [outputFormat, setOutputFormat] = useState<'original' | 'png' | 'jpeg' | 'webp'>('original');
  const [result, setResult] = useState<{ blob: Blob; width: number; height: number; mime: ImageMime } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const runRef = useRef(0);
  const { notify } = useToast();
  const resultUrl = useObjectUrl(result?.blob ?? null);

  const inputMime = file && isSupportedImageType(file.type) ? file.type : null;
  const outputMime: ImageMime | null = outputFormat === 'original' ? inputMime : outputFormat === 'jpeg' ? 'image/jpeg' : outputFormat === 'webp' ? 'image/webp' : 'image/png';
  const working = busy || processing;
  const error = loadError ?? runError;

  const reset = () => {
    runRef.current += 1;
    setProcessing(false);
    clearFile();
    setBrightness(100); setContrast(100); setSaturation(100); setHue(0); setBlur(0);
    setGrayscale(false); setSepia(false);
    setOutputFormat('original');
    setResult(null);
    setRunError(null);
  };

  const handleFile = (next: File) => {
    runRef.current += 1;
    setProcessing(false);
    setLoadError(null);
    setRunError(null);
    setResult(null);
    void selectFile(next);
  };

  const run = async () => {
    if (!file || !meta || !outputMime || working) return;
    const decoded = getDecoded();
    if (!decoded) { setRunError('画像を読み込めませんでした。'); return; }
    runRef.current += 1;
    const runId = runRef.current;
    setProcessing(true);
    setRunError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = meta.width;
      canvas.height = meta.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('このブラウザでは画像の描画に対応していません。');
      const filters = [
        `brightness(${brightness}%)`,
        `contrast(${contrast}%)`,
        `saturate(${saturation}%)`,
        `hue-rotate(${hue}deg)`,
        blur > 0 ? `blur(${blur}px)` : '',
        grayscale ? 'grayscale(100%)' : '',
        sepia ? 'sepia(100%)' : '',
      ].filter(Boolean).join(' ');
      context.filter = filters || 'none';
      context.drawImage(decoded.source, 0, 0, meta.width, meta.height);
      context.filter = 'none';
      const blob = await renderImage(canvas, meta.width, meta.height, outputMime, 0.92);
      if (runRef.current !== runId) return;
      setResult({ blob, width: meta.width, height: meta.height, mime: outputMime });
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : '画像を加工できませんでした。');
      setResult(null);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(result.blob, `${stripExtension(file.name)}-filtered.${extensionForMime(result.mime)}`);
    notify('画像のダウンロードを開始しました', 'success');
  };

  const slider = (label: string, value: number, set: (n: number) => void, min: number, max: number, suffix = '%') => (
    <div className="field">
      <div className="field-head">
        <label className="field-label">{label}</label>
        <span className="field-value">{value}{suffix}</span>
      </div>
      <input type="range" className="range" min={min} max={max} step={1} value={value} disabled={!meta || working} onChange={(e) => { set(Number(e.target.value)); runRef.current += 1; setResult(null); }} />
    </div>
  );

  return (
    <div className="tool-stack">
      <FileDropzone file={file} onFile={handleFile} onClear={reset} onError={(m) => { setLoadError(null); setRunError(m); }} validate={validateImageFile} accept={INPUT_IMAGE_ACCEPT} icon={ImageIcon} title="加工したい画像をドラッグ＆ドロップ" subtitle="またはクリックしてファイルを選択" hint="JPEG・PNG・WebP・AVIFなど ／ 30MBまで" previewUrl={previewUrl} busy={working} busyLabel="画像を読み込んでいます…" />
      <div className="options-grid">
        {slider('明るさ', brightness, setBrightness, 0, 200)}
        {slider('コントラスト', contrast, setContrast, 0, 200)}
        {slider('彩度', saturation, setSaturation, 0, 200)}
        {slider('色相', hue, setHue, 0, 360, '°')}
        {slider('ぼかし', blur, setBlur, 0, 20, 'px')}
        <div className="option-panel">
          <SwitchRow label="グレースケール" checked={grayscale} onChange={(v) => { setGrayscale(v); runRef.current += 1; setResult(null); }} disabled={!meta || working} />
          <SwitchRow label="セピア" checked={sepia} onChange={(v) => { setSepia(v); runRef.current += 1; setResult(null); }} disabled={!meta || working} />
        </div>
        <div className="field">
          <span className="field-label">出力形式</span>
          <SegmentedControl options={[{ value: 'original', label: '元の形式' }, { value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }, { value: 'webp', label: 'WebP' }]} value={outputFormat} onChange={(v) => { setOutputFormat(v as typeof outputFormat); runRef.current += 1; setResult(null); }} ariaLabel="出力形式" />
        </div>
      </div>
      <RunBar onRun={run} onReset={reset} runLabel="加工する" loading={processing} disabled={!file || !meta || busy} />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="加工結果" actions={<button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}><Download size={15} />ダウンロード</button>}>
        {processing ? <div className="processing-card"><Spinner label="画像を加工しています…" /></div> : result && file && meta ? (
          <div className="image-compare">
            <ImagePreviewCard label="変更前" src={previewUrl} alt="元画像" meta={`${meta.width} × ${meta.height}px・${formatBytes(file.size)}`} />
            <ImagePreviewCard label="変更後" src={resultUrl} alt="加工後" meta={`${result.width} × ${result.height}px・${formatBytes(result.blob.size)}`} badge="加工済み" badgeTone="accent" />
          </div>
        ) : <Placeholder icon={SlidersHorizontal} title="加工結果がここに表示されます" description="画像を選択し、フィルターを調整して「加工する」を押してください。" />}
      </OutputPanel>
      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
