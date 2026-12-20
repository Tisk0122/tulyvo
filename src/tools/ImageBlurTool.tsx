import { Download, Image as ImageIcon, Layers, Plus, Trash2 } from 'lucide-react';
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

type BlurMode = 'gaussian' | 'mosaic';
type RegionShape = 'rect' | 'circle';

interface BlurRegion {
  id: string;
  shape: RegionShape;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

export default function ImageBlurTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [mode, setMode] = useState<BlurMode>('gaussian');
  const [amount, setAmount] = useState(4);
  const [regionMode, setRegionMode] = useState<'whole' | 'partial'>('whole');
  const [regions, setRegions] = useState<BlurRegion[]>([]);
  const [draftShape, setDraftShape] = useState<RegionShape>('rect');
  const [draftX, setDraftX] = useState(20);
  const [draftY, setDraftY] = useState(20);
  const [draftW, setDraftW] = useState(40);
  const [draftH, setDraftH] = useState(30);
  const [draftR, setDraftR] = useState(15);
  const [outputFormat, setOutputFormat] = useState<'original' | 'png' | 'jpeg' | 'webp'>('original');
  const [result, setResult] = useState<{ blob: Blob; width: number; height: number; mime: ImageMime } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const runRef = useRef(0);
  const { notify } = useToast();
  const resultUrl = useObjectUrl(result?.blob ?? null);

  const inputMime = file && isSupportedImageType(file.type) ? file.type : null;
  const outputMime: ImageMime | null =
    outputFormat === 'original' ? inputMime : outputFormat === 'jpeg' ? 'image/jpeg' : outputFormat === 'webp' ? 'image/webp' : 'image/png';
  const working = busy || processing;
  const error = loadError ?? runError;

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

  const addRegion = () => {
    setRegions((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        shape: draftShape,
        x: draftX,
        y: draftY,
        w: draftW,
        h: draftH,
        r: draftR,
      },
    ]);
    invalidate();
  };

  const removeRegion = (id: string) => {
    setRegions((prev) => prev.filter((region) => region.id !== id));
    invalidate();
  };

  const run = async () => {
    if (!file || !meta || !outputMime || working) return;
    const decoded = getDecoded();
    if (!decoded) {
      setRunError('画像を読み込めませんでした。');
      return;
    }
    if (regionMode === 'partial' && regions.length === 0) {
      setRunError('範囲指定の場合は、ぼかす範囲を1つ以上追加してください。');
      return;
    }
    runRef.current += 1;
    const runId = runRef.current;
    setProcessing(true);
    setRunError(null);
    try {
      const width = meta.width;
      const height = meta.height;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('このブラウザでは画像の描画に対応していません。');

      const blurred = document.createElement('canvas');
      blurred.width = width;
      blurred.height = height;
      const blurredContext = blurred.getContext('2d');
      if (!blurredContext) throw new Error('このブラウザでは画像の描画に対応していません。');
      if (mode === 'gaussian') {
        blurredContext.filter = `blur(${amount}px)`;
        blurredContext.drawImage(decoded.source, 0, 0, width, height);
        blurredContext.filter = 'none';
      } else {
        const blockSize = Math.max(2, Math.round(amount * 2));
        const smallWidth = Math.max(1, Math.floor(width / blockSize));
        const smallHeight = Math.max(1, Math.floor(height / blockSize));
        const small = document.createElement('canvas');
        small.width = smallWidth;
        small.height = smallHeight;
        const smallContext = small.getContext('2d');
        if (!smallContext) throw new Error('このブラウザでは画像の描画に対応していません。');
        smallContext.imageSmoothingEnabled = false;
        smallContext.drawImage(decoded.source, 0, 0, smallWidth, smallHeight);
        blurredContext.imageSmoothingEnabled = false;
        blurredContext.drawImage(small, 0, 0, smallWidth, smallHeight, 0, 0, width, height);
      }

      context.drawImage(decoded.source, 0, 0, width, height);
      if (regionMode === 'whole') {
        context.drawImage(blurred, 0, 0);
      } else {
        for (const region of regions) {
          context.save();
          context.beginPath();
          if (region.shape === 'rect') {
            context.rect((region.x / 100) * width, (region.y / 100) * height, (region.w / 100) * width, (region.h / 100) * height);
          } else {
            const radius = (region.r / 100) * Math.min(width, height);
            context.arc((region.x / 100) * width, (region.y / 100) * height, radius, 0, Math.PI * 2);
          }
          context.clip();
          context.drawImage(blurred, 0, 0);
          context.restore();
        }
      }

      const blob = await renderImage(canvas, width, height, outputMime, 0.92);
      if (runRef.current !== runId) return;
      setResult({ blob, width, height, mime: outputMime });
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : 'ぼかし処理に失敗しました。');
      setResult(null);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const reset = () => {
    invalidate();
    clearFile();
    setMode('gaussian');
    setAmount(4);
    setRegionMode('whole');
    setRegions([]);
    setOutputFormat('original');
    setResult(null);
    setRunError(null);
  };

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(result.blob, `${stripExtension(file.name)}-blurred.${extensionForMime(result.mime)}`);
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
        title="ぼかしたい画像をドラッグ＆ドロップ"
        subtitle="またはクリックしてファイルを選択"
        hint="JPEG・PNG・WebP・AVIFなど ／ 30MBまで"
        previewUrl={previewUrl}
        busy={working}
        busyLabel="画像を読み込んでいます…"
      />

      <div className="options-grid">
        <div className="field">
          <span className="field-label">ぼかし方式</span>
          <SegmentedControl
            options={[{ value: 'gaussian', label: 'ガウシアン' }, { value: 'mosaic', label: 'モザイク' }]}
            value={mode}
            onChange={(value) => { setMode(value as BlurMode); invalidate(); }}
            ariaLabel="ぼかし方式"
          />
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="blur-amount" className="field-label">強さ</label>
            <span className="field-value">{amount}</span>
          </div>
          <input id="blur-amount" type="range" className="range" min={1} max={20} step={1} value={amount} disabled={working} onChange={(event) => { setAmount(Number(event.target.value)); invalidate(); }} />
        </div>
        <div className="field">
          <span className="field-label">適用範囲</span>
          <SegmentedControl
            options={[{ value: 'whole', label: '画像全体' }, { value: 'partial', label: '範囲を指定' }]}
            value={regionMode}
            onChange={(value) => { setRegionMode(value as typeof regionMode); invalidate(); }}
            ariaLabel="適用範囲"
          />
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

      {regionMode === 'partial' ? (
        <OutputPanel title="ぼかす範囲">
          <div className="stack-sm">
            <div className="options-grid">
              <div className="field">
                <span className="field-label">範囲の形</span>
                <SegmentedControl
                  options={[{ value: 'rect', label: '矩形' }, { value: 'circle', label: '円形' }]}
                  value={draftShape}
                  onChange={(value) => setDraftShape(value as RegionShape)}
                  ariaLabel="範囲の形"
                />
              </div>
              <div className="field">
                <div className="field-head"><span className="field-label">横位置</span><span className="field-value">{draftX}%</span></div>
                <input type="range" className="range" min={0} max={100} value={draftX} onChange={(event) => setDraftX(Number(event.target.value))} />
              </div>
              <div className="field">
                <div className="field-head"><span className="field-label">縦位置</span><span className="field-value">{draftY}%</span></div>
                <input type="range" className="range" min={0} max={100} value={draftY} onChange={(event) => setDraftY(Number(event.target.value))} />
              </div>
              {draftShape === 'rect' ? (
                <>
                  <div className="field">
                    <div className="field-head"><span className="field-label">幅</span><span className="field-value">{draftW}%</span></div>
                    <input type="range" className="range" min={1} max={100} value={draftW} onChange={(event) => setDraftW(Number(event.target.value))} />
                  </div>
                  <div className="field">
                    <div className="field-head"><span className="field-label">高さ</span><span className="field-value">{draftH}%</span></div>
                    <input type="range" className="range" min={1} max={100} value={draftH} onChange={(event) => setDraftH(Number(event.target.value))} />
                  </div>
                </>
              ) : (
                <div className="field">
                  <div className="field-head"><span className="field-label">半径</span><span className="field-value">{draftR}%</span></div>
                  <input type="range" className="range" min={1} max={100} value={draftR} onChange={(event) => setDraftR(Number(event.target.value))} />
                </div>
              )}
            </div>
            <div>
              <button type="button" className="btn btn--secondary btn--sm" onClick={addRegion}><Plus size={15} aria-hidden="true" />この範囲を追加</button>
            </div>
            {regions.length > 0 ? (
              <div className="file-list">
                {regions.map((region, index) => (
                  <div key={region.id} className="file-list-item">
                    <span className="file-list-name">範囲 {index + 1}（{region.shape === 'rect' ? '矩形' : '円形'}）</span>
                    <span className="file-list-meta">
                      {region.shape === 'rect' ? `位置 ${region.x}%, ${region.y}%・${region.w}% × ${region.h}%` : `中心 ${region.x}%, ${region.y}%・半径 ${region.r}%`}
                    </span>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => removeRegion(region.id)} aria-label={`範囲 ${index + 1} を削除`}><Trash2 size={14} aria-hidden="true" /></button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="tool-note">範囲が未追加です。位置とサイズを調整して「この範囲を追加」を押してください。</p>
            )}
          </div>
        </OutputPanel>
      ) : null}

      <RunBar onRun={run} onReset={reset} runLabel="ぼかす" loading={processing} disabled={!file || !meta || busy || (regionMode === 'partial' && regions.length === 0)} />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="ぼかし結果"
        actions={<button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}><Download size={15} aria-hidden="true" />ダウンロード</button>}
      >
        {processing ? (
          <div className="processing-card"><Spinner label="ぼかし処理をしています…" /></div>
        ) : result && file && meta ? (
          <div className="image-compare">
            <ImagePreviewCard label="変更前" src={previewUrl} alt="元画像" meta={`${meta.width} × ${meta.height}px・${formatBytes(file.size)}`} />
            <ImagePreviewCard label="変更後" src={resultUrl} alt="ぼかし後" meta={`${result.width} × ${result.height}px・${formatBytes(result.blob.size)}`} badge={mode === 'gaussian' ? 'ぼかし' : 'モザイク'} badgeTone="accent" />
          </div>
        ) : (
          <Placeholder icon={Layers} title="ぼかし結果がここに表示されます" description="画像を選択し、方式と範囲を指定して「ぼかす」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
