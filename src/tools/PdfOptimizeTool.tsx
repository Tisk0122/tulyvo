import { Download, Eye, Gauge } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PdfComparePreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, RunBar, SegmentedControl, SelectField, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, formatPercent, stripExtension } from '../lib/format';
import {
  blobToBytes,
  inspectPdf,
  optimizePdfByRasterization,
  optimizePdfImages,
  optimizePdfStructure,
  renderRasterPreviewPage,
  type PdfInfo,
} from '../lib/pdf';

type CompressMode = 'structure' | 'images' | 'raster';
type Preset = 'quality' | 'standard' | 'strong' | 'custom';

const PRESETS: Record<Exclude<Preset, 'custom'>, { dpi: number; quality: number }> = {
  quality: { dpi: 150, quality: 88 },
  standard: { dpi: 110, quality: 75 },
  strong: { dpi: 72, quality: 50 },
};

const DPI_OPTIONS = [
  { value: '72', label: '72dpi（画面表示向け・高圧縮）' },
  { value: '96', label: '96dpi' },
  { value: '110', label: '110dpi（標準）' },
  { value: '150', label: '150dpi（高品質）' },
  { value: '200', label: '200dpi' },
  { value: '300', label: '300dpi（印刷向け）' },
];

const MAX_EDGE_OPTIONS = [
  { value: '3000', label: '3000px（高画質・印刷向け）' },
  { value: '2000', label: '2000px（標準）' },
  { value: '1200', label: '1200px（高圧縮）' },
  { value: '800', label: '800px（軽量・画面向け）' },
];

const MODE_LABELS: Record<CompressMode, string> = {
  structure: 'A. PDF構造を維持する最適化',
  images: 'B. 画像最適化',
  raster: 'C. 高圧縮（ページを画像化）',
};

const MODE_TEXT_SUPPORT: Record<CompressMode, string> = {
  structure: '維持（テキスト・ベクターを保持）',
  images: '維持（テキスト・ベクターはそのまま）',
  raster: '不可（画像になるため選択・検索できない）',
};

interface OptimizeResult {
  blob: Blob;
  bytes: Uint8Array;
  beforeInfo: PdfInfo;
  afterInfo: PdfInfo;
  beforeSize: number;
  afterSize: number;
  mode: CompressMode;
  dpi?: number;
  quality?: number;
  maxEdge?: number;
  removeMetadata: boolean;
  imagesTotal?: number;
  imagesOptimized?: number;
  imagesSkipped?: number;
}

interface RasterPreview {
  url: string;
  width: number;
  height: number;
  size: number;
}

interface PdfOptimizeToolProps {
  mode?: 'compress' | 'images';
}

export default function PdfOptimizeTool({ mode = 'compress' }: PdfOptimizeToolProps) {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const isImagesMode = mode === 'images';
  const [compressMode, setCompressMode] = useState<CompressMode>(isImagesMode ? 'images' : 'structure');
  const [preset, setPreset] = useState<Preset>('standard');
  const [dpi, setDpi] = useState(110);
  const [quality, setQuality] = useState(75);
  const [maxEdge, setMaxEdge] = useState(2000);
  const [imageQuality, setImageQuality] = useState(80);
  const [removeMetadata, setRemoveMetadata] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [cancelled, setCancelled] = useState(false);
  const [result, setResult] = useState<OptimizeResult | null>(null);
  const [preview, setPreview] = useState<RasterPreview | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const cancelRef = useRef(false);
  const previewUrlRef = useRef<string | null>(null);
  const { notify } = useToast();

  const currentMode: CompressMode = isImagesMode ? 'images' : compressMode;
  const actionName = isImagesMode ? '画像を最適化' : currentMode === 'raster' ? '高圧縮する' : 'PDFを圧縮';
  const resultName = isImagesMode ? '画像最適化結果' : '圧縮結果';
  const fileSuffix = isImagesMode ? 'optimized' : 'compressed';

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  const clearPreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreview(null);
  };

  const clearResult = () => {
    setResult(null);
    setCancelled(false);
    setRunError(null);
    clearPreview();
  };

  const handleFiles = async (files: File[]) => {
    setRunError(null);
    setResult(null);
    setCancelled(false);
    clearPreview();
    await load(files[0]);
  };

  const applyPreset = (value: Preset) => {
    setPreset(value);
    if (value !== 'custom') {
      setDpi(PRESETS[value].dpi);
      setQuality(PRESETS[value].quality);
    }
    clearResult();
  };

  const reset = () => {
    clear();
    cancelRef.current = true;
    setCompressMode(isImagesMode ? 'images' : 'structure');
    setPreset('standard');
    setDpi(110);
    setQuality(75);
    setMaxEdge(2000);
    setImageQuality(80);
    setRemoveMetadata(true);
    setRunError(null);
    setResult(null);
    setCancelled(false);
    setProgress({ done: 0, total: 0 });
    clearPreview();
  };

  const runPreview = async () => {
    if (!pdf) return;
    setRunError(null);
    clearPreview();
    setPreviewBusy(true);
    try {
      const rendered = await renderRasterPreviewPage(pdf.bytes, { dpi, quality: quality / 100 });
      const url = URL.createObjectURL(rendered.blob);
      previewUrlRef.current = url;
      setPreview({ url, width: rendered.width, height: rendered.height, size: rendered.blob.size });
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'プレビューを作成できませんでした。');
    } finally {
      setPreviewBusy(false);
    }
  };

  const run = async () => {
    if (!pdf) {
      setRunError('PDFファイルを選択してください。');
      return;
    }
    cancelRef.current = false;
    setProcessing(true);
    setRunError(null);
    setResult(null);
    setCancelled(false);
    setProgress({ done: 0, total: currentMode === 'images' ? 0 : pdf.info.pageCount });
    try {
      let blob: Blob | null = null;
      if (currentMode === 'structure') {
        const optimized = await optimizePdfStructure(pdf.bytes, { removeMetadata });
        blob = optimized.blob;
        setProgress({ done: optimized.pageCount, total: optimized.pageCount });
      } else if (currentMode === 'images') {
        const optimized = await optimizePdfImages(pdf.bytes, {
          maxEdge,
          quality: imageQuality / 100,
          removeMetadata,
          onProgress: (done, total) => setProgress({ done, total }),
          isCancelled: () => cancelRef.current,
        });
        if (optimized.cancelled || !optimized.blob) {
          setCancelled(true);
          notify(`${actionName}をキャンセルしました`, 'info');
          return;
        }
        blob = optimized.blob;
        const bytes = await blobToBytes(blob);
        const afterInfo = await inspectPdf(bytes, { name: `${fileSuffix}.pdf`, size: blob.size });
        const next: OptimizeResult = {
          blob,
          bytes,
          beforeInfo: pdf.info,
          afterInfo,
          beforeSize: pdf.file.size,
          afterSize: blob.size,
          mode: currentMode,
          quality: imageQuality,
          maxEdge,
          removeMetadata,
          imagesTotal: optimized.imagesTotal,
          imagesOptimized: optimized.imagesOptimized,
          imagesSkipped: optimized.imagesSkipped,
        };
        finishResult(next);
        return;
      } else {
        const optimized = await optimizePdfByRasterization(pdf.bytes, {
          dpi,
          quality: quality / 100,
          removeMetadata,
          onProgress: (done, total) => setProgress({ done, total }),
          isCancelled: () => cancelRef.current,
        });
        if (optimized.cancelled || !optimized.blob) {
          setCancelled(true);
          notify(`${actionName}をキャンセルしました`, 'info');
          return;
        }
        blob = optimized.blob;
      }
      if (!blob) return;
      const bytes = await blobToBytes(blob);
      const afterInfo = await inspectPdf(bytes, { name: `${fileSuffix}.pdf`, size: blob.size });
      const next: OptimizeResult = {
        blob,
        bytes,
        beforeInfo: pdf.info,
        afterInfo,
        beforeSize: pdf.file.size,
        afterSize: blob.size,
        mode: currentMode,
        dpi: currentMode === 'raster' ? dpi : undefined,
        quality: currentMode === 'raster' ? quality : undefined,
        removeMetadata,
      };
      finishResult(next);
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'PDFを処理できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const finishResult = (next: OptimizeResult) => {
    setResult(next);
    if (next.afterSize < next.beforeSize) {
      notify(`${actionName}しました（${formatBytes(next.beforeSize)} → ${formatBytes(next.afterSize)}）`, 'success');
    } else {
      notify('処理は完了しましたが、ファイルサイズは削減できませんでした', 'info');
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-${fileSuffix}.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  const savedBytes = result ? result.beforeSize - result.afterSize : 0;
  const reductionRate = result && result.beforeSize > 0 ? (savedBytes / result.beforeSize) * 100 : 0;
  const reduced = result ? result.afterSize < result.beforeSize : false;
  const unchanged = result ? result.afterSize === result.beforeSize : false;

  const resultMode = result?.mode ?? currentMode;
  const resultQuality = result
    ? resultMode === 'structure'
      ? '無劣化（画像・テキストを再圧縮しない）'
      : resultMode === 'images'
        ? `画像のみ再圧縮（長辺最大 ${result.maxEdge}px・画質 ${result.quality}%）`
        : `全ページを画像化（${result.dpi}dpi・画質 ${result.quality}%）`
    : '';

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title={isImagesMode ? '画像を最適化したいPDFをドラッグ＆ドロップ' : '圧縮したいPDFをドラッグ＆ドロップ'}
        disabled={processing || loading}
      />

      {pdf ? (
        <div className="pdf-file-summary">
          <strong>{pdf.file.name}</strong>
          <span>{pdf.info.pageCount}ページ</span>
          <span className="pdf-file-summary-meta">{formatBytes(pdf.file.size)}</span>
        </div>
      ) : null}

      {!isImagesMode ? (
        <div className="field">
          <span className="field-label">圧縮方式</span>
          <SegmentedControl
            options={[
              { value: 'structure', label: 'A. 構造を維持' },
              { value: 'images', label: 'B. 画像を最適化' },
              { value: 'raster', label: 'C. 高圧縮' },
            ]}
            value={compressMode}
            onChange={(value) => {
              setCompressMode(value as CompressMode);
              clearResult();
            }}
            ariaLabel="圧縮方式"
          />
          <p className="field-hint">
            {currentMode === 'structure' &&
              'A. PDF構造を維持する最適化: メタデータ削除とオブジェクトストリームで構造を整理します。テキスト・ベクター・画像はそのまま保持し、画質は劣化しません。'}
            {currentMode === 'images' &&
              'B. 画像最適化: PDF内の画像だけを縮小・再圧縮します。テキスト・ベクター要素はそのまま残り、検索・選択も維持されます。'}
            {currentMode === 'raster' &&
              'C. 高圧縮: 各ページを指定した解像度の画像（JPEG）として描画し直します。テキストの選択・検索、リンク、注釈、フォームなどは保持されませんが、最も小さくなる場合があります。'}
          </p>
        </div>
      ) : (
        <div className="pdf-result-note">
          B. 画像最適化: PDF内の画像だけを縮小・再圧縮します。テキスト・ベクター要素はそのまま残り、検索・選択も維持されます。透過マスク付き画像など一部の画像は対象外です。
        </div>
      )}

      <div className="options-grid">
        {currentMode === 'images' ? (
          <>
            <SelectField
              label="画像の解像度（長辺の上限）"
              value={String(maxEdge)}
              disabled={processing}
              onChange={(event) => {
                setMaxEdge(Number(event.target.value));
                clearResult();
              }}
            >
              {MAX_EDGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
            <div className="field">
              <div className="field-head">
                <label htmlFor="pdf-optimize-image-quality" className="field-label">
                  画像品質
                </label>
                <span className="field-value">{imageQuality}%</span>
              </div>
              <input
                id="pdf-optimize-image-quality"
                type="range"
                className="range"
                min={30}
                max={100}
                step={1}
                value={imageQuality}
                disabled={processing}
                onChange={(event) => {
                  setImageQuality(Number(event.target.value));
                  clearResult();
                }}
              />
              <p className="field-hint">長辺が上限を超える画像は縮小します。元より大きくなる画像は元のデータを残します。</p>
            </div>
          </>
        ) : null}

        {currentMode === 'raster' ? (
          <>
            <div className="field">
              <span className="field-label">圧縮レベル</span>
              <SegmentedControl
                options={[
                  { value: 'quality', label: '高品質' },
                  { value: 'standard', label: '標準' },
                  { value: 'strong', label: '高圧縮' },
                  { value: 'custom', label: 'カスタム' },
                ]}
                value={preset}
                onChange={(value) => applyPreset(value as Preset)}
                ariaLabel="圧縮レベル"
              />
              <p className="field-hint">
                高品質: 150dpi・画質88% ／ 標準: 110dpi・画質75% ／ 高圧縮: 72dpi・画質50%。数値を変えるとカスタムになります。
              </p>
            </div>
            <SelectField
              label="画像の解像度（dpi）"
              value={String(dpi)}
              disabled={processing}
              onChange={(event) => {
                setDpi(Number(event.target.value));
                setPreset('custom');
                clearResult();
              }}
            >
              {DPI_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
            <div className="field">
              <div className="field-head">
                <label htmlFor="pdf-optimize-quality" className="field-label">
                  画像品質
                </label>
                <span className="field-value">{quality}%</span>
              </div>
              <input
                id="pdf-optimize-quality"
                type="range"
                className="range"
                min={20}
                max={100}
                step={1}
                value={quality}
                disabled={processing}
                onChange={(event) => {
                  setQuality(Number(event.target.value));
                  setPreset('custom');
                  clearResult();
                }}
              />
              <p className="field-hint">数値を下げるほどファイルサイズを抑えられますが、画像や文字が粗くなります。</p>
            </div>
          </>
        ) : null}

        <div className="field">
          <span className="field-label">メタデータ</span>
          <label className="icon-size-option">
            <input
              type="checkbox"
              checked={removeMetadata}
              disabled={processing}
              onChange={(event) => {
                setRemoveMetadata(event.target.checked);
                clearResult();
              }}
            />
            不要なメタデータを削除する
          </label>
          <p className="field-hint">オフにすると、タイトル・作成者など元のメタデータを可能な範囲で保持します。</p>
        </div>
      </div>

      {currentMode === 'raster' ? (
        <div className="pdf-result-note pdf-result-note--warning">
          高圧縮（C）は各ページを画像として描画し直します。テキストの選択・検索、リンク、注釈、フォームなどは失われます。元のPDFは上書きせず、結果は別ファイルとしてダウンロードします。
        </div>
      ) : (
        <div className="pdf-result-note">
          {currentMode === 'structure'
            ? 'A. メタデータ削除とPDF構造（オブジェクトストリーム）の整理だけを行います。ページの内容は変更しないため、テキスト・ベクター・画像はそのまま残ります。削減量はPDFの作りのよって小さくなる場合があります。'
            : 'B. PDF内の画像だけを対象に、解像度と画質を調整して再圧縮します。テキスト・ベクター要素、ページ構造はそのまま維持されます。画像がないPDFや対象外の画像だけのPDFでは削減できない場合があります。'}
        </div>
      )}

      {currentMode === 'raster' && pdf ? (
        <div className="field">
          <div className="pdf-range-row">
            <button type="button" className="btn btn--secondary btn--sm" disabled={previewBusy || processing} onClick={() => void runPreview()}>
              <Eye size={15} aria-hidden="true" />
              1ページ目をプレビュー
            </button>
            <span className="field-hint">現在のdpi・画質で1ページ目を画像化し、仕上がりを確認できます。</span>
          </div>
          {previewBusy ? (
            <div className="processing-card">
              <Spinner label="プレビューを作成しています…" />
            </div>
          ) : preview ? (
            <div className="pdf-bytes-preview">
              <img
                src={preview.url}
                alt="高圧縮の仕上がりプレビュー（1ページ目）"
                style={{ display: 'block', maxWidth: '100%', height: 'auto', borderRadius: 10, border: '1px solid var(--line)', background: '#fff' }}
              />
              <p className="field-hint">
                1ページ目: {preview.width} × {preview.height}px・{formatBytes(preview.size)}
                {pdf ? ` ／ 全${pdf.info.pageCount}ページの推定サイズ（目安）: ${formatBytes(preview.size * pdf.info.pageCount)}` : ''}
                。推定サイズはページごとの内容で変わります。
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      <RunBar
        onRun={() => void run()}
        onReset={reset}
        onCancel={
          currentMode === 'raster' || currentMode === 'images'
            ? () => {
                cancelRef.current = true;
              }
            : undefined
        }
        runLabel={actionName}
        loading={processing}
        disabled={!pdf || loading}
      />

      {loadError || runError ? <ErrorBanner message={loadError ?? runError ?? ''} /> : null}

      <OutputPanel
        title={resultName}
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={download}>
            <Download size={15} aria-hidden="true" />
            処理後のPDFをダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner
              label={
                currentMode === 'images'
                  ? progress.total > 0
                    ? `画像を処理しています… ${progress.done} / ${progress.total}`
                    : '画像を確認しています…'
                  : `ページを処理しています… ${progress.done} / ${progress.total}`
              }
            />
          </div>
        ) : result ? (
          <div className="stack-sm">
            <div className="pdf-stat-grid">
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">元のファイルサイズ</span>
                <span className="pdf-stat-value">{formatBytes(result.beforeSize)}</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">処理後のサイズ</span>
                <span className={`pdf-stat-value ${reduced ? 'pdf-stat-value--good' : 'pdf-stat-value--warn'}`.trim()}>{formatBytes(result.afterSize)}</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">{savedBytes > 0 ? '削減容量' : savedBytes < 0 ? '増加容量' : 'サイズの変化'}</span>
                <span className={`pdf-stat-value ${savedBytes > 0 ? 'pdf-stat-value--good' : 'pdf-stat-value--warn'}`.trim()}>
                  {savedBytes >= 0 ? formatBytes(savedBytes) : `+${formatBytes(Math.abs(savedBytes))}`}
                </span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">{savedBytes > 0 ? '削減率' : savedBytes < 0 ? '増加率' : 'サイズの変化'}</span>
                <span className={`pdf-stat-value ${reduced ? 'pdf-stat-value--good' : 'pdf-stat-value--warn'}`.trim()}>
                  {savedBytes > 0 ? formatPercent(reductionRate) : savedBytes < 0 ? `+${formatPercent(Math.abs(reductionRate))}` : '0.0%'}
                </span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">ページ数</span>
                <span className="pdf-stat-value">
                  {result.beforeInfo.pageCount} → {result.afterInfo.pageCount}
                </span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">圧縮方式</span>
                <span className="pdf-stat-value" style={{ fontSize: 13 }}>
                  {MODE_LABELS[resultMode]}
                </span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">画質</span>
                <span className="pdf-stat-value" style={{ fontSize: 12.5 }}>
                  {resultQuality}
                </span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">テキスト選択・検索</span>
                <span className="pdf-stat-value" style={{ fontSize: 12.5 }}>
                  {MODE_TEXT_SUPPORT[resultMode]}
                </span>
              </div>
            </div>

            {reduced ? (
              <div className="pdf-result-note pdf-result-note--success">
                ファイルサイズを {formatBytes(savedBytes)}（{formatPercent(reductionRate)}）削減しました。方式: {MODE_LABELS[resultMode]}。設定: メタデータ{result.removeMetadata ? '削除' : '保持'}
                {resultMode === 'structure'
                  ? '・オブジェクトストリーム保存'
                  : resultMode === 'images'
                    ? `・画像長辺最大 ${result.maxEdge}px・画質 ${result.quality}%`
                    : `・${result.dpi}dpi・画質 ${result.quality}%`}
                。
              </div>
            ) : (
              <div className="pdf-result-note pdf-result-note--warning">
                サイズは削減できませんでした。
                {unchanged
                  ? '処理後のファイルは元のファイルと同じサイズです。'
                  : `処理後のファイルは元のファイルより ${formatBytes(result.afterSize - result.beforeSize)} 大きくなっています。`}
                この設定・方式では効果が少ないため、別の方式を試すか、元のPDFを使用してください。
              </div>
            )}

            {resultMode === 'images' ? (
              <div className="pdf-result-note">
                対象画像: {result.imagesTotal ?? 0}件 ／ 再圧縮できた画像: {result.imagesOptimized ?? 0}件 ／ 変更しなかった画像: {result.imagesSkipped ?? 0}件。
                {(result.imagesTotal ?? 0) === 0
                  ? 'このPDFには再圧縮できる画像（JPEG・Flate圧縮のRGB/グレー画像）が見つかりませんでした。'
                  : 'テキスト・ベクター要素は維持されています。透過マスク付き画像や特殊な色空間の画像は対象外です。'}
              </div>
            ) : null}

            {resultMode === 'raster' ? (
              <div className="pdf-result-note">
                画質について: 各ページを画像（JPEG）として描画し直しています。テキストの選択・検索、リンク、注釈などは保持されません。解像度・画質を下げるほどファイルは小さくなりますが、文字や画像がぼやけます。
              </div>
            ) : null}

            {resultMode === 'structure' ? (
              <div className="pdf-result-note">
                ページの内容（テキスト・ベクター・画像）は変更していません。PDFの内部構造を整理し、オブジェクトストリームで保存しています。
              </div>
            ) : null}

            <PdfComparePreview
              beforeBytes={pdf?.bytes ?? null}
              afterBytes={result.bytes}
              beforeLabel="処理前"
              afterLabel="処理後"
              afterNote={`${formatBytes(result.afterSize)}`}
            />
          </div>
        ) : cancelled ? (
          <div className="pdf-result-note">{actionName}をキャンセルしました。元のPDFは変更されていません。</div>
        ) : (
          <div className="pdf-compare-empty">
            <span>
              <Gauge size={15} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
              PDFを選択して「{actionName}」を押すと、処理前後のサイズとプレビューが表示されます。
            </span>
          </div>
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。元のPDFは上書きせず、処理に失敗しても変更されません。</p>
    </div>
  );
}
