import { Download, Image as ImageIcon, SlidersHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import { ImagePreviewCard } from '../components/ImagePreviewCard';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useRunHotkey } from '../hooks/useHotkeys';
import { useImageFile } from '../hooks/useImageFile';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { downloadBlob } from '../lib/download';
import { formatBytes } from '../lib/format';
import { INPUT_IMAGE_ACCEPT, validateImageFile } from '../lib/image';

type CompareMode = 'side' | 'slider' | 'overlay' | 'difference';

export default function ImageCompareTool() {
  const left = useImageFile();
  const right = useImageFile();
  const [mode, setMode] = useState<CompareMode>('slider');
  const [opacity, setOpacity] = useState(50);
  const [sliderPos, setSliderPos] = useState(50);
  const [zoom, setZoom] = useState(100);
  const [result, setResult] = useState<{ blob: Blob; width: number; height: number } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const runRef = useRef(0);
  const { notify } = useToast();
  const resultUrl = useObjectUrl(result?.blob ?? null);

  const working = left.busy || right.busy || processing;
  const error = left.loadError ?? right.loadError ?? runError;

  const invalidate = () => {
    runRef.current += 1;
    setResult(null);
    setRunError(null);
  };

  const handleLeft = (file: File) => {
    invalidate();
    void left.selectFile(file);
  };
  const handleRight = (file: File) => {
    invalidate();
    void right.selectFile(file);
  };

  const run = async () => {
    if (!left.meta || !right.meta || working) return;
    const leftDecoded = left.getDecoded();
    const rightDecoded = right.getDecoded();
    if (!leftDecoded || !rightDecoded) return;
    runRef.current += 1;
    const runId = runRef.current;
    setProcessing(true);
    setRunError(null);
    try {
      const width = left.meta.width;
      const height = left.meta.height;
      const canvas = document.createElement('canvas');
      canvas.width = mode === 'side' ? width * 2 : width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('このブラウザでは画像の描画に対応していません。');

      if (mode === 'side') {
        context.drawImage(leftDecoded.source, 0, 0, width, height);
        context.drawImage(rightDecoded.source, width, 0, width, height);
      } else if (mode === 'overlay') {
        context.drawImage(leftDecoded.source, 0, 0, width, height);
        context.globalAlpha = opacity / 100;
        context.drawImage(rightDecoded.source, 0, 0, width, height);
        context.globalAlpha = 1;
      } else if (mode === 'slider') {
        context.drawImage(leftDecoded.source, 0, 0, width, height);
        context.save();
        context.beginPath();
        context.rect(0, 0, (sliderPos / 100) * width, height);
        context.clip();
        context.drawImage(rightDecoded.source, 0, 0, width, height);
        context.restore();
      } else {
        const rightCanvas = document.createElement('canvas');
        rightCanvas.width = width;
        rightCanvas.height = height;
        const rightContext = rightCanvas.getContext('2d');
        if (!rightContext) throw new Error('このブラウザでは画像の描画に対応していません。');
        const leftData = context.createImageData(width, height);
        const leftCanvas = document.createElement('canvas');
        leftCanvas.width = width;
        leftCanvas.height = height;
        const leftContext = leftCanvas.getContext('2d');
        if (!leftContext) throw new Error('このブラウザでは画像の描画に対応していません。');
        leftContext.drawImage(leftDecoded.source, 0, 0, width, height);
        rightContext.drawImage(rightDecoded.source, 0, 0, width, height);
        const a = leftContext.getImageData(0, 0, width, height).data;
        const b = rightContext.getImageData(0, 0, width, height).data;
        for (let i = 0; i < leftData.data.length; i += 4) {
          leftData.data[i] = Math.abs(a[i] - b[i]);
          leftData.data[i + 1] = Math.abs(a[i + 1] - b[i + 1]);
          leftData.data[i + 2] = Math.abs(a[i + 2] - b[i + 2]);
          leftData.data[i + 3] = 255;
        }
        context.putImageData(leftData, 0, 0);
      }
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('比較画像を生成できませんでした。');
      if (runRef.current !== runId) return;
      setResult({ blob, width: canvas.width, height });
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : '画像比較に失敗しました。');
      setResult(null);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(left.meta) && Boolean(right.meta) && !working);

  const reset = () => {
    invalidate();
    setProcessing(false);
    left.clearFile();
    right.clearFile();
    setMode('slider');
    setOpacity(50);
    setSliderPos(50);
    setZoom(100);
    setResult(null);
    setRunError(null);
  };

  const handleDownload = () => {
    if (!result) return;
    downloadBlob(result.blob, 'image-compare.png');
    notify('画像のダウンロードを開始しました', 'success');
  };

  const scaleStyle = { transform: `scale(${zoom / 100})`, transformOrigin: 'top left' };

  return (
    <div className="tool-stack">
      <div className="options-grid">
        <FileDropzone
          file={left.file}
          onFile={handleLeft}
          onClear={left.clearFile}
          onError={(message) => { left.setLoadError(null); setRunError(message); }}
          validate={validateImageFile}
          accept={INPUT_IMAGE_ACCEPT}
          icon={ImageIcon}
          title="比較したい画像Aをドラッグ＆ドロップ"
          subtitle="またはクリックしてファイルを選択"
          hint="JPEG・PNG・WebPなど ／ 30MBまで"
          previewUrl={left.previewUrl}
          busy={left.busy || working}
          busyLabel="画像を読み込んでいます…"
        />
        <FileDropzone
          file={right.file}
          onFile={handleRight}
          onClear={right.clearFile}
          onError={(message) => { right.setLoadError(null); setRunError(message); }}
          validate={validateImageFile}
          accept={INPUT_IMAGE_ACCEPT}
          icon={ImageIcon}
          title="比較したい画像Bをドラッグ＆ドロップ"
          subtitle="またはクリックしてファイルを選択"
          hint="JPEG・PNG・WebPなど ／ 30MBまで"
          previewUrl={right.previewUrl}
          busy={right.busy || working}
          busyLabel="画像を読み込んでいます…"
        />
      </div>

      <div className="options-grid">
        <div className="field">
          <span className="field-label">比較モード</span>
          <SegmentedControl
            options={[
              { value: 'side', label: '左右' },
              { value: 'slider', label: 'スライダー' },
              { value: 'overlay', label: '重ね合わせ' },
              { value: 'difference', label: '差分' },
            ]}
            value={mode}
            onChange={(value) => { setMode(value as CompareMode); invalidate(); }}
            ariaLabel="比較モード"
          />
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="compare-zoom" className="field-label">拡大・縮小</label>
            <span className="field-value">{zoom}%</span>
          </div>
          <input id="compare-zoom" type="range" className="range" min={50} max={200} step={5} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
        </div>
        {mode === 'slider' ? (
          <div className="field">
            <div className="field-head">
              <label htmlFor="compare-slider" className="field-label">スライダー位置</label>
              <span className="field-value">{sliderPos}%</span>
            </div>
            <input id="compare-slider" type="range" className="range" min={0} max={100} step={1} value={sliderPos} onChange={(event) => { setSliderPos(Number(event.target.value)); invalidate(); }} />
          </div>
        ) : null}
        {mode === 'overlay' ? (
          <div className="field">
            <div className="field-head">
              <label htmlFor="compare-opacity" className="field-label">画像Bの透明度</label>
              <span className="field-value">{opacity}%</span>
            </div>
            <input id="compare-opacity" type="range" className="range" min={0} max={100} step={1} value={opacity} disabled={!left.meta || !right.meta || working} onChange={(event) => { setOpacity(Number(event.target.value)); invalidate(); }} />
          </div>
        ) : null}
      </div>

      {left.previewUrl && right.previewUrl && left.meta && right.meta ? (
        <OutputPanel title="比較プレビュー">
          <div className="compare-zoom-frame">
            {mode === 'side' ? (
              <div className="compare-side" style={scaleStyle}>
                <img src={left.previewUrl} alt="画像A" />
                <img src={right.previewUrl} alt="画像B" />
              </div>
            ) : mode === 'slider' ? (
              <div className="compare-slider" style={{ aspectRatio: `${left.meta.width} / ${left.meta.height}` }}>
                <img src={left.previewUrl} alt="画像A" style={scaleStyle} className="compare-slider-image" />
                <div className="compare-slider-overlay" style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}>
                  <img src={right.previewUrl} alt="画像B" style={scaleStyle} className="compare-slider-image" />
                </div>
                <div className="compare-slider-line" style={{ left: `${sliderPos}%` }} />
              </div>
            ) : mode === 'overlay' ? (
              <div className="compare-overlay" style={scaleStyle}>
                <img src={left.previewUrl} alt="画像A" />
                <img src={right.previewUrl} alt="画像B" style={{ opacity: opacity / 100 }} />
              </div>
            ) : resultUrl ? (
              <div style={scaleStyle}><img src={resultUrl} alt="差分画像" className="preview-image" /></div>
            ) : (
              <p className="tool-note">「比較する」を押すと差分画像を表示します。</p>
            )}
          </div>
          <p className="tool-note">画像A: {left.meta.width} × {left.meta.height}px ／ 画像B: {right.meta.width} × {right.meta.height}px</p>
        </OutputPanel>
      ) : null}

      <RunBar onRun={run} onReset={reset} runLabel="比較画像を生成" loading={processing} disabled={!left.meta || !right.meta || left.busy || right.busy} />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="比較結果"
        actions={<button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}><Download size={15} aria-hidden="true" />ダウンロード</button>}
      >
        {processing ? (
          <div className="processing-card"><Spinner label="比較画像を生成しています…" /></div>
        ) : result && left.meta && right.meta ? (
          <div className="image-compare">
            <ImagePreviewCard label="画像A" src={left.previewUrl} alt="画像A" meta={`${left.meta.width} × ${left.meta.height}px`} />
            <ImagePreviewCard label="比較結果" src={resultUrl} alt="比較結果" meta={`PNG・${result.width} × ${result.height}px・${formatBytes(result.blob.size)}`} badge={mode === 'side' ? '左右' : mode === 'slider' ? 'スライダー' : mode === 'overlay' ? '重ね合わせ' : '差分'} badgeTone="accent" />
          </div>
        ) : (
          <Placeholder icon={SlidersHorizontal} title="比較結果がここに表示されます" description="2つの画像を選択し、比較モードを指定して「比較する」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
