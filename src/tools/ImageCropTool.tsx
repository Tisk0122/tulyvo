import { Crop, Download, Image as ImageIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import { ImagePreviewCard } from '../components/ImagePreviewCard';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useRunHotkey } from '../hooks/useHotkeys';
import { useImageFile } from '../hooks/useImageFile';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { INPUT_IMAGE_ACCEPT, extensionForMime, isSupportedImageType, renderImage, validateImageFile, type ImageMime } from '../lib/image';

type Aspect = 'free' | '1:1' | '4:3' | '16:9' | '3:2' | '9:16';

const ASPECTS: { value: Aspect; label: string; ratio: number | null }[] = [
  { value: 'free', label: '自由', ratio: null },
  { value: '1:1', label: '1:1', ratio: 1 },
  { value: '4:3', label: '4:3', ratio: 4 / 3 },
  { value: '16:9', label: '16:9', ratio: 16 / 9 },
  { value: '3:2', label: '3:2', ratio: 3 / 2 },
  { value: '9:16', label: '9:16', ratio: 9 / 16 },
];

export default function ImageCropTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [aspect, setAspect] = useState<Aspect>('free');
  const [x, setX] = useState('0');
  const [y, setY] = useState('0');
  const [w, setW] = useState('');
  const [h, setH] = useState('');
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
    setAspect('free');
    setX('0'); setY('0'); setW(''); setH('');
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

  const applyAspect = (next: Aspect) => {
    setAspect(next);
    const ratio = ASPECTS.find((a) => a.value === next)?.ratio ?? null;
    if (ratio && meta) {
      const width = Math.min(meta.width, Math.round(meta.height * ratio));
      const height = Math.round(width / ratio);
      setW(String(width));
      setH(String(height));
    }
    runRef.current += 1;
    setResult(null);
  };

  const run = async () => {
    if (!file || !meta || !outputMime || working) return;
    const decoded = getDecoded();
    if (!decoded) { setRunError('画像を読み込めませんでした。'); return; }
    const xi = Number(x), yi = Number(y), wi = Number(w), hi = Number(h);
    if (!Number.isInteger(xi) || !Number.isInteger(yi) || !Number.isInteger(wi) || !Number.isInteger(hi) || wi < 1 || hi < 1) {
      setRunError('切り抜き範囲は1以上の整数で入力してください。');
      return;
    }
    if (xi < 0 || yi < 0 || xi + wi > meta.width || yi + hi > meta.height) {
      setRunError('切り抜き範囲が画像の範囲を超えています。');
      return;
    }
    runRef.current += 1;
    const runId = runRef.current;
    setProcessing(true);
    setRunError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = wi;
      canvas.height = hi;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('このブラウザでは画像の描画に対応していません。');
      context.drawImage(decoded.source, xi, yi, wi, hi, 0, 0, wi, hi);
      const blob = await renderImage(canvas, wi, hi, outputMime, 0.92);
      if (runRef.current !== runId) return;
      setResult({ blob, width: wi, height: hi, mime: outputMime });
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : '画像をトリミングできませんでした。');
      setResult(null);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(result.blob, `${stripExtension(file.name)}-cropped.${extensionForMime(result.mime)}`);
    notify('画像のダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <FileDropzone file={file} onFile={handleFile} onClear={reset} onError={(m) => { setLoadError(null); setRunError(m); }} validate={validateImageFile} accept={INPUT_IMAGE_ACCEPT} icon={ImageIcon} title="トリミングしたい画像をドラッグ＆ドロップ" subtitle="またはクリックしてファイルを選択" hint="JPEG・PNG・WebP・AVIFなど ／ 30MBまで" previewUrl={previewUrl} busy={working} busyLabel="画像を読み込んでいます…" />
      <div className="options-grid">
        <div className="field">
          <span className="field-label">縦横比</span>
          <SegmentedControl options={ASPECTS.map((a) => ({ value: a.value, label: a.label }))} value={aspect} onChange={(v) => applyAspect(v as Aspect)} ariaLabel="縦横比" />
        </div>
        <div className="field-row resize-inputs">
          {[
            { label: 'X', value: x, set: setX },
            { label: 'Y', value: y, set: setY },
            { label: '幅', value: w, set: setW },
            { label: '高さ', value: h, set: setH },
          ].map((item) => (
            <div className="field" key={item.label}>
              <label className="field-label field-label--sub">{item.label}</label>
              <input type="number" className="input input--mono" min={0} value={item.value} disabled={!meta || working} onChange={(e) => { item.set(e.target.value); runRef.current += 1; setResult(null); }} />
            </div>
          ))}
        </div>
        <div className="field">
          <span className="field-label">出力形式</span>
          <SegmentedControl options={[{ value: 'original', label: '元の形式' }, { value: 'png', label: 'PNG' }, { value: 'jpeg', label: 'JPEG' }, { value: 'webp', label: 'WebP' }]} value={outputFormat} onChange={(v) => { setOutputFormat(v as typeof outputFormat); runRef.current += 1; setResult(null); }} ariaLabel="出力形式" />
        </div>
      </div>
      <RunBar onRun={run} onReset={reset} runLabel="トリミングする" loading={processing} disabled={!file || !meta || busy} />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="トリミング結果" actions={<button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}><Download size={15} />ダウンロード</button>}>
        {processing ? <div className="processing-card"><Spinner label="画像をトリミングしています…" /></div> : result && file && meta ? (
          <div className="image-compare">
            <ImagePreviewCard label="変更前" src={previewUrl} alt="元画像" meta={`${meta.width} × ${meta.height}px`} />
            <ImagePreviewCard label="変更後" src={resultUrl} alt="トリミング後" meta={`${result.width} × ${result.height}px・${formatBytes(result.blob.size)}`} badge={`${result.width} × ${result.height}px`} badgeTone="accent" />
          </div>
        ) : <Placeholder icon={Crop} title="トリミング結果がここに表示されます" description="画像を選択し、範囲を指定して「トリミングする」を押してください。" />}
      </OutputPanel>
      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
