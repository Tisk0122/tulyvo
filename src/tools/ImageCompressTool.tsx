import { Download, Image as ImageIcon, ImageDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import { ImagePreviewCard } from '../components/ImagePreviewCard';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useRunHotkey } from '../hooks/useHotkeys';
import { useImageFile } from '../hooks/useImageFile';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { downloadBlob } from '../lib/download';
import { formatBytes, formatPercent, stripExtension } from '../lib/format';
import {
  IMAGE_FORMAT_LABELS,
  IMAGE_MIME_TYPES,
  INPUT_IMAGE_ACCEPT,
  extensionForMime,
  isSupportedImageType,
  renderImage,
  supportsImageEncode,
  validateImageFile,
  type ImageMime,
} from '../lib/image';

const FORMAT_OPTIONS = IMAGE_MIME_TYPES.map((mime) => ({ value: mime, label: IMAGE_FORMAT_LABELS[mime] }));

type CompressMode = 'quality' | 'size' | 'balance';

interface CompressResult {
  blob: Blob;
  quality: number;
  targetAchieved: boolean | null;
}

function formatHint(mime: ImageMime): string {
  if (mime === 'image/png') return 'PNGは可逆圧縮のため、画質の調整は適用されません。WebPやJPEGに変換すると、ファイルサイズを大きく減らせる場合があります。';
  if (mime === 'image/jpeg') return 'JPEGには透明部分がないため、透明な部分は背景色で塗りつぶされます。';
  if (mime === 'image/webp' || mime === 'image/avif') return '透過情報を保ったまま圧縮できます。';
  return 'この形式は画質の指定がありません。';
}

const LOSSY = new Set<ImageMime>(['image/jpeg', 'image/webp', 'image/avif']);

export default function ImageCompressTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [targetMime, setTargetMime] = useState<ImageMime | null>(null);
  const [quality, setQuality] = useState(80);
  const [mode, setMode] = useState<CompressMode>('quality');
  const [targetKb, setTargetKb] = useState('');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [avifSupported, setAvifSupported] = useState(true);
  const [result, setResult] = useState<CompressResult | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const runRef = useRef(0);
  const cancelRef = useRef(false);
  const { notify } = useToast();
  const resultUrl = useObjectUrl(result?.blob ?? null);

  useEffect(() => {
    let active = true;
    void supportsImageEncode('image/avif').then((supported) => { if (active) setAvifSupported(supported); });
    return () => { active = false; };
  }, []);

  const formatOptions = avifSupported ? FORMAT_OPTIONS : FORMAT_OPTIONS.filter((option) => option.value !== 'image/avif');
  const inputMime = file && isSupportedImageType(file.type) ? file.type : null;
  const requestedMime: ImageMime = targetMime ?? inputMime ?? 'image/jpeg';
  const effectiveMime: ImageMime = !avifSupported && requestedMime === 'image/avif' ? 'image/webp' : requestedMime;
  const isLossy = LOSSY.has(effectiveMime);
  const targetBytes = targetKb.trim() === '' ? null : Math.round(Number(targetKb) * 1024);
  const working = busy || processing;
  const error = loadError ?? runError;

  const invalidateRun = () => {
    runRef.current += 1;
    cancelRef.current = true;
    setProcessing(false);
  };

  const handleFile = (next: File) => {
    invalidateRun();
    setLoadError(null);
    setRunError(null);
    setResult(null);
    setTargetMime(null);
    setQuality(80);
    setMode('quality');
    setTargetKb('');
    void selectFile(next);
  };

  const renderAt = async (source: CanvasImageSource, width: number, height: number, mime: ImageMime, q: number) => {
    return renderImage(source, width, height, mime, q, mime === 'image/jpeg' ? bgColor : '#ffffff');
  };

  const run = async () => {
    if (!file || working) return;
    const decoded = getDecoded();
    if (!decoded || !meta) {
      setRunError('画像を読み込めませんでした。もう一度ファイルを選択してください。');
      return;
    }
    if (targetBytes !== null && (!Number.isFinite(targetBytes) || targetBytes < 1024)) {
      setRunError('目標ファイルサイズは1KB以上の数値で指定してください。');
      return;
    }
    runRef.current += 1;
    const runId = runRef.current;
    cancelRef.current = false;
    setProcessing(true);
    setRunError(null);
    try {
      let chosenQuality = quality / 100;
      let blob: Blob;
      let achieved: boolean | null = null;
      if (!isLossy) {
        blob = await renderAt(decoded.source, meta.width, meta.height, effectiveMime, 1);
      } else if (targetBytes !== null && mode !== 'quality') {
        const maxQuality = mode === 'size' ? 0.85 : 0.95;
        let low = 0.05;
        let high = maxQuality;
        let best: { blob: Blob; quality: number } | null = null;
        for (let i = 0; i < 8; i += 1) {
          if (cancelRef.current) break;
          const mid = (low + high) / 2;
          const candidate = await renderAt(decoded.source, meta.width, meta.height, effectiveMime, mid);
          if (candidate.size <= targetBytes) {
            best = { blob: candidate, quality: mid };
            low = mid;
          } else {
            high = mid;
          }
          if (runRef.current !== runId) return;
        }
        if (!best) {
          chosenQuality = 0.05;
          best = { blob: await renderAt(decoded.source, meta.width, meta.height, effectiveMime, chosenQuality), quality: chosenQuality };
        }
        blob = best.blob;
        chosenQuality = best.quality;
        achieved = blob.size <= targetBytes;
      } else {
        blob = await renderAt(decoded.source, meta.width, meta.height, effectiveMime, chosenQuality);
      }
      if (runRef.current !== runId || cancelRef.current) return;
      setResult({ blob, quality: chosenQuality, targetAchieved: targetBytes === null ? null : achieved });
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : '画像を圧縮できませんでした。');
      setResult(null);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const reset = () => {
    invalidateRun();
    clearFile();
    setTargetMime(null);
    setQuality(80);
    setMode('quality');
    setTargetKb('');
    setBgColor('#ffffff');
    setResult(null);
    setRunError(null);
  };

  const changeMime = (next: ImageMime) => {
    invalidateRun();
    setTargetMime(next);
    setResult(null);
    setRunError(null);
  };

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(result.blob, `${stripExtension(file.name)}-compressed.${extensionForMime(effectiveMime)}`);
    notify('画像のダウンロードを開始しました', 'success');
  };

  const reduction = file && result ? ((file.size - result.blob.size) / file.size) * 100 : 0;
  const reductionLabel =
    reduction > 0.05 ? `${formatPercent(reduction)}削減` : reduction < -0.05 ? `${formatPercent(Math.abs(reduction))}増加` : 'サイズは同じ';
  const reductionTone = reduction > 0.05 ? 'success' : reduction < -0.05 ? 'warning' : 'neutral';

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
        title="画像をドラッグ＆ドロップ"
        subtitle="またはクリックしてファイルを選択"
        hint="JPEG・PNG・WebP・AVIF・GIF・BMP・TIFF・HEIC・SVG・ICO ／ 30MBまで"
        previewUrl={previewUrl}
        busy={working}
        busyLabel="画像を読み込んでいます…"
      />

      <div className="options-grid">
        <div className="field">
          <span className="field-label">出力形式</span>
          <SegmentedControl options={formatOptions} value={effectiveMime} onChange={changeMime} ariaLabel="出力形式" />
          {!avifSupported ? <p className="field-hint">このブラウザはAVIF書き出しに対応していないため、AVIFは選択肢から外しています。</p> : null}
        </div>
        <div className="field">
          <span className="field-label">圧縮モード</span>
          <SegmentedControl
            options={[
              { value: 'quality', label: '画質優先' },
              { value: 'balance', label: 'バランス' },
              { value: 'size', label: 'サイズ優先' },
            ]}
            value={mode}
            onChange={(value) => { invalidateRun(); setMode(value as CompressMode); setResult(null); setRunError(null); }}
            ariaLabel="圧縮モード"
          />
          <p className="field-hint">
            画質優先は指定した画質を使います。サイズ優先・バランスは目標サイズに収まる画質を自動で探します。
          </p>
        </div>
        {mode === 'quality' ? (
          <div className="field">
            <div className="field-head">
              <label htmlFor="compress-quality" className="field-label">画質</label>
              <span className="field-value">{isLossy ? `${quality}%` : '—'}</span>
            </div>
            <input
              id="compress-quality"
              type="range"
              className="range"
              min={10}
              max={100}
              step={1}
              value={quality}
              disabled={!isLossy || processing}
              onChange={(event) => { invalidateRun(); setQuality(Number(event.target.value)); setResult(null); setRunError(null); }}
            />
          </div>
        ) : (
          <div className="field">
            <div className="field-head">
              <label htmlFor="compress-target" className="field-label">目標ファイルサイズ</label>
              <span className="field-value">KB</span>
            </div>
            <input
              id="compress-target"
              type="number"
              className="input"
              min={1}
              step={1}
              placeholder="例: 200"
              value={targetKb}
              disabled={processing}
              onChange={(event) => { invalidateRun(); setTargetKb(event.target.value); setResult(null); setRunError(null); }}
            />
            <p className="field-hint">指定サイズを必ず達成できるとは限りません。結果に達成状況を表示します。</p>
          </div>
        )}
        {effectiveMime === 'image/jpeg' ? (
          <div className="field">
            <label htmlFor="compress-bg" className="field-label">JPEG背景色</label>
            <input id="compress-bg" type="color" value={bgColor} disabled={processing} onChange={(event) => { invalidateRun(); setBgColor(event.target.value); setResult(null); }} />
          </div>
        ) : null}
        <div className="field">
          <p className="field-hint">{formatHint(effectiveMime)}</p>
        </div>
      </div>

      <RunBar
        onRun={run}
        onReset={reset}
        onCancel={() => { cancelRef.current = true; runRef.current += 1; setProcessing(false); }}
        runLabel="圧縮する"
        loading={processing}
        disabled={!file || busy}
      />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="圧縮結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}>
            <Download size={15} aria-hidden="true" />ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card"><Spinner label="画像を圧縮しています…" /></div>
        ) : result && file && meta && inputMime ? (
          <>
            <div className="image-compare">
              <ImagePreviewCard label="圧縮前" src={previewUrl} alt="圧縮前の画像" meta={`${IMAGE_FORMAT_LABELS[inputMime]}・${meta.width} × ${meta.height}px・${formatBytes(file.size)}`} />
              <ImagePreviewCard
                label="圧縮後"
                src={resultUrl}
                alt="圧縮後の画像"
                meta={`${IMAGE_FORMAT_LABELS[effectiveMime]}・${meta.width} × ${meta.height}px・${formatBytes(result.blob.size)}`}
                badge={reductionLabel}
                badgeTone={reductionTone}
              />
            </div>
            <p className="tool-note">
              圧縮後のファイルサイズは {formatBytes(result.blob.size)} です（元のサイズ: {formatBytes(file.size)}）。
              使用した画質: {isLossy ? `${Math.round(result.quality * 100)}%` : 'なし'}。
              {targetBytes !== null && mode !== 'quality'
                ? result.targetAchieved
                  ? ` 目標サイズ ${formatBytes(targetBytes)} を達成しました。`
                  : ` 目標サイズ ${formatBytes(targetBytes)} には届きませんでした。画質を下げるか、別の形式を試してください。`
                : ''}
              {reduction < -0.05 ? ' 元のファイルより大きくなっています。画質を下げるか、WebPやAVIF形式を試してください。' : ''}
            </p>
          </>
        ) : (
          <Placeholder icon={ImageDown} title="圧縮結果がここに表示されます" description="画像を選択し、出力形式と圧縮モードを指定して「圧縮する」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
