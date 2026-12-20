import { Download, Image as ImageIcon, RotateCw } from 'lucide-react';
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

type OutputFormat = 'original' | 'jpeg' | 'webp' | 'png' | 'avif';

export default function ImageRotateTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [angle, setAngle] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('original');
  const [result, setResult] = useState<{ blob: Blob; width: number; height: number; mime: ImageMime } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const runRef = useRef(0);
  const { notify } = useToast();
  const resultUrl = useObjectUrl(result?.blob ?? null);

  const inputMime = file && isSupportedImageType(file.type) ? file.type : null;
  const outputMime: ImageMime | null =
    outputFormat === 'original' ? inputMime : outputFormat === 'jpeg' ? 'image/jpeg' : outputFormat === 'webp' ? 'image/webp' : outputFormat === 'avif' ? 'image/avif' : 'image/png';
  const working = busy || processing;
  const error = loadError ?? runError;

  const reset = () => {
    runRef.current += 1;
    setProcessing(false);
    clearFile();
    setAngle(0);
    setFlipH(false);
    setFlipV(false);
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
    if (!decoded) {
      setRunError('画像を読み込めませんでした。もう一度ファイルを選択してください。');
      return;
    }
    runRef.current += 1;
    const runId = runRef.current;
    setProcessing(true);
    setRunError(null);
    try {
      const radians = (angle * Math.PI) / 180;
      const cos = Math.cos(radians);
      const sin = Math.sin(radians);
      const width = Math.ceil(Math.abs(meta.width * cos) + Math.abs(meta.height * sin));
      const height = Math.ceil(Math.abs(meta.width * sin) + Math.abs(meta.height * cos));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('このブラウザでは画像の描画に対応していません。');
      context.translate(width / 2, height / 2);
      context.rotate(radians);
      context.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      context.drawImage(decoded.source, -meta.width / 2, -meta.height / 2);
      const blob = await renderImage(canvas, width, height, outputMime, 0.92);
      if (runRef.current !== runId) return;
      setResult({ blob, width, height, mime: outputMime });
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : '画像を回転できませんでした。');
      setResult(null);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(result.blob, `${stripExtension(file.name)}-rotated.${extensionForMime(result.mime)}`);
    notify('画像のダウンロードを開始しました', 'success');
  };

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
        title="回転・反転したい画像をドラッグ＆ドロップ"
        subtitle="またはクリックしてファイルを選択"
        hint="JPEG・PNG・WebP・AVIF・GIF・BMP・TIFF・HEIC・SVG・ICO ／ 30MBまで"
        previewUrl={previewUrl}
        busy={working}
        busyLabel="画像を読み込んでいます…"
      />

      <div className="options-grid">
        <div className="field">
          <div className="field-head">
            <label htmlFor="rotate-angle" className="field-label">回転角度</label>
            <span className="field-value">{angle}°</span>
          </div>
          <input id="rotate-angle" type="range" className="range" min={0} max={360} step={1} value={angle} disabled={!meta || working} onChange={(e) => { setAngle(Number(e.target.value)); runRef.current += 1; setResult(null); }} />
        </div>
        <div className="field">
          <span className="field-label">反転</span>
          <div className="chip-row">
            <button type="button" className={`chip-btn ${flipH ? 'is-active' : ''}`} onClick={() => { setFlipH((v) => !v); runRef.current += 1; setResult(null); }} disabled={!meta || working}>水平反転</button>
            <button type="button" className={`chip-btn ${flipV ? 'is-active' : ''}`} onClick={() => { setFlipV((v) => !v); runRef.current += 1; setResult(null); }} disabled={!meta || working}>垂直反転</button>
          </div>
        </div>
        <div className="field">
          <span className="field-label">出力形式</span>
          <SegmentedControl
            options={[
              { value: 'original', label: '元の形式' },
              { value: 'png', label: 'PNG' },
              { value: 'jpeg', label: 'JPEG' },
              { value: 'webp', label: 'WebP' },
              { value: 'avif', label: 'AVIF' },
            ]}
            value={outputFormat}
            onChange={(v) => { setOutputFormat(v as OutputFormat); runRef.current += 1; setResult(null); }}
            ariaLabel="出力形式"
          />
        </div>
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="回転する" loading={processing} disabled={!file || !meta || busy} />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel title="回転結果" actions={<button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}><Download size={15} />ダウンロード</button>}>
        {processing ? <div className="processing-card"><Spinner label="画像を回転しています…" /></div> : result && file && meta ? (
          <>
            <div className="image-compare">
              <ImagePreviewCard label="変更前" src={previewUrl} alt="元画像" meta={`${meta.width} × ${meta.height}px・${formatBytes(file.size)}`} />
              <ImagePreviewCard label="変更後" src={resultUrl} alt="回転後" meta={`${result.width} × ${result.height}px・${formatBytes(result.blob.size)}`} badge={`${angle}°`} badgeTone="accent" />
            </div>
          </>
        ) : <Placeholder icon={RotateCw} title="回転結果がここに表示されます" description="画像を選択し、角度や反転を指定して「回転する」を押してください。" />}
      </OutputPanel>
      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
