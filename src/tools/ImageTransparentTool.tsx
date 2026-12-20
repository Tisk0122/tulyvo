import { Download, Eraser, Image as ImageIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import { ImagePreviewCard } from '../components/ImagePreviewCard';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useRunHotkey } from '../hooks/useHotkeys';
import { useImageFile } from '../hooks/useImageFile';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { INPUT_IMAGE_ACCEPT, validateImageFile } from '../lib/image';

interface TransparentResult {
  blob: Blob;
  width: number;
  height: number;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const value = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function transparentInWorker(
  imageData: ImageData,
  target: { r: number; g: number; b: number },
  threshold: number,
): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/imagePixelWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ data: Uint8ClampedArray }>) => {
      worker.terminate();
      const result = new Uint8ClampedArray(event.data.data.length);
      result.set(event.data.data);
      resolve(new ImageData(result, imageData.width, imageData.height));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error('Workerで透過処理を実行できませんでした。'));
    };
    const copy = new Uint8ClampedArray(imageData.data);
    worker.postMessage({ type: 'transparent', data: copy, target, threshold }, [copy.buffer]);
  });
}

export default function ImageTransparentTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [color, setColor] = useState('#ffffff');
  const [tolerance, setTolerance] = useState(30);
  const [result, setResult] = useState<TransparentResult | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const runRef = useRef(0);
  const { notify } = useToast();
  const resultUrl = useObjectUrl(result?.blob ?? null);

  const working = busy || processing;
  const error = loadError ?? runError;

  const handleFile = (next: File) => {
    runRef.current += 1;
    setProcessing(false);
    setLoadError(null);
    setRunError(null);
    setResult(null);
    void selectFile(next);
  };

  const run = async () => {
    if (!file || !meta || working) return;
    const decoded = getDecoded();
    if (!decoded) {
      setRunError('画像を読み込めませんでした。');
      return;
    }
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
      context.drawImage(decoded.source, 0, 0, meta.width, meta.height);
      const imageData = context.getImageData(0, 0, meta.width, meta.height);
      const target = hexToRgb(color);
      const maxDistance = 441.67295593; // sqrt(255^2*3)
      const threshold = (tolerance / 100) * maxDistance;
      let processed = imageData;
      if (typeof Worker !== 'undefined') {
        processed = await transparentInWorker(imageData, target, threshold);
      } else {
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
          const dr = data[i] - target.r;
          const dg = data[i + 1] - target.g;
          const db = data[i + 2] - target.b;
          const distance = Math.sqrt(dr * dr + dg * dg + db * db);
          if (distance <= threshold) {
            data[i + 3] = 0;
          }
        }
      }
      context.putImageData(processed, 0, 0);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('透過画像を生成できませんでした。');
      if (runRef.current !== runId) return;
      setResult({ blob, width: meta.width, height: meta.height });
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : '透過処理に失敗しました。');
      setResult(null);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const reset = () => {
    runRef.current += 1;
    setProcessing(false);
    clearFile();
    setColor('#ffffff');
    setTolerance(30);
    setResult(null);
    setRunError(null);
  };

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(result.blob, `${stripExtension(file.name)}-transparent.png`);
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
        title="透過処理したい画像をドラッグ＆ドロップ"
        subtitle="またはクリックしてファイルを選択"
        hint="JPEG・PNG・WebP・AVIFなど ／ 30MBまで"
        previewUrl={previewUrl}
        busy={working}
        busyLabel="画像を読み込んでいます…"
      />

      <div className="options-grid">
        <div className="field">
          <label htmlFor="transparent-color" className="field-label">
            透明にする色
          </label>
          <input
            id="transparent-color"
            type="color"
            value={color}
            disabled={!meta || working}
            onChange={(event) => {
              setColor(event.target.value);
              runRef.current += 1;
              setResult(null);
            }}
          />
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="transparent-tolerance" className="field-label">
              許容範囲
            </label>
            <span className="field-value">{tolerance}</span>
          </div>
          <input
            id="transparent-tolerance"
            type="range"
            className="range"
            min={0}
            max={100}
            step={1}
            value={tolerance}
            disabled={!meta || working}
            onChange={(event) => {
              setTolerance(Number(event.target.value));
              runRef.current += 1;
              setResult(null);
            }}
          />
          <p className="field-hint">値を大きくすると、指定色に近い色も透明になります。</p>
        </div>
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="透過処理する" loading={processing} disabled={!file || !meta || busy} />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="透過処理結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}>
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="透過処理をしています…" />
          </div>
        ) : result && file && meta ? (
          <div className="image-compare">
            <ImagePreviewCard label="変更前" src={previewUrl} alt="元画像" meta={`${meta.width} × ${meta.height}px・${formatBytes(file.size)}`} />
            <ImagePreviewCard label="変更後" src={resultUrl} alt="透過後" meta={`PNG・${result.width} × ${result.height}px・${formatBytes(result.blob.size)}`} badge="透過済み" badgeTone="accent" />
          </div>
        ) : (
          <Placeholder icon={Eraser} title="透過結果がここに表示されます" description="画像を選択し、色と許容範囲を指定して「透過処理する」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
