import { Download, Image as ImageIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { pdfToImages } from '../lib/pdf';
import { parsePageSelection } from '../lib/pdfRanges';

type RasterFormat = 'png' | 'jpeg';

interface RasterItem {
  pageNumber: number;
  blob: Blob;
  url: string;
}

interface PdfRasterToolProps {
  fixedFormat?: RasterFormat;
}

export default function PdfRasterTool({ fixedFormat }: PdfRasterToolProps) {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [format, setFormat] = useState<RasterFormat>(fixedFormat ?? 'png');
  const [scale, setScale] = useState(2);
  const [quality, setQuality] = useState(92);
  const [pageRange, setPageRange] = useState('');
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [images, setImages] = useState<RasterItem[]>([]);
  const [resultFormat, setResultFormat] = useState<RasterFormat>(fixedFormat ?? 'png');
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [cancelled, setCancelled] = useState(false);
  const cancelRef = useRef(false);
  const urlsRef = useRef<Set<string>>(new Set());
  const { notify } = useToast();

  const revokeUrls = () => {
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current.clear();
  };

  useEffect(
    () => () => {
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current.clear();
    },
    [],
  );

  const reset = () => {
    revokeUrls();
    clear();
    setPageRange('');
    setImages([]);
    setRunError(null);
    setProgress({ done: 0, total: 0 });
    setCancelled(false);
    cancelRef.current = true;
  };

  const clearResult = () => {
    revokeUrls();
    setImages([]);
    setRunError(null);
    setCancelled(false);
  };

  const handleFiles = async (files: File[]) => {
    clearResult();
    setPageRange('');
    await load(files[0]);
  };

  const run = async () => {
    if (!pdf) {
      setRunError('PDFファイルを選択してください。');
      return;
    }
    setRunError(null);
    setCancelled(false);
    let indices: number[] | undefined;
    try {
      if (pageRange.trim() !== '') {
        indices = parsePageSelection(pageRange, pdf.info.pageCount);
      }
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'ページ指定が正しくありません。');
      return;
    }
    revokeUrls();
    setImages([]);
    cancelRef.current = false;
    setProcessing(true);
    const runFormat = fixedFormat ?? format;
    const totalPages = indices ? indices.length : pdf.info.pageCount;
    setProgress({ done: 0, total: totalPages });
    setResultFormat(runFormat);
    try {
      const { images: rendered, cancelled: wasCancelled } = await pdfToImages(pdf.bytes, {
        format: runFormat,
        scale,
        quality: quality / 100,
        indices,
        onProgress: (done, total) => setProgress({ done, total }),
        isCancelled: () => cancelRef.current,
      });
      const next = rendered.map((item) => {
        const url = URL.createObjectURL(item.blob);
        urlsRef.current.add(url);
        return { ...item, url };
      });
      setImages(next);
      setCancelled(wasCancelled);
      notify(
        wasCancelled ? `変換をキャンセルしました（${next.length}ページ分）` : `${next.length}ページを${runFormat === 'png' ? 'PNG' : 'JPEG'}に変換しました`,
        wasCancelled ? 'info' : 'success',
      );
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'PDFを画像に変換できませんでした。');
      setImages([]);
      revokeUrls();
    } finally {
      setProcessing(false);
    }
  };

  const extension = resultFormat === 'png' ? 'png' : 'jpg';

  const downloadOne = (item: RasterItem) => {
    if (!pdf) return;
    downloadBlob(item.blob, `${stripExtension(pdf.file.name)}-page-${item.pageNumber}.${extension}`);
  };

  const downloadZip = async () => {
    if (!pdf || images.length === 0) return;
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    images.forEach((item) => {
      zip.file(`page-${String(item.pageNumber).padStart(3, '0')}.${extension}`, item.blob);
    });
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, `${stripExtension(pdf.file.name)}-${resultFormat}.zip`);
    notify('ZIPのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="画像に変換したいPDFをドラッグ＆ドロップ"
        disabled={processing || loading}
      />

      {pdf ? (
        <div className="pdf-file-summary">
          <strong>{pdf.file.name}</strong>
          <span>{pdf.info.pageCount}ページ</span>
          <span className="pdf-file-summary-meta">{formatBytes(pdf.file.size)}</span>
        </div>
      ) : null}

      <div className="options-grid">
        {!fixedFormat ? (
          <div className="field">
            <span className="field-label">出力形式</span>
            <SegmentedControl
              options={[
                { value: 'png', label: 'PNG' },
                { value: 'jpeg', label: 'JPEG' },
              ]}
              value={format}
              onChange={(value) => {
                setFormat(value as RasterFormat);
                clearResult();
              }}
              ariaLabel="出力形式"
            />
            <p className="field-hint">PNGは可逆形式で透過を保持できます。JPEGは写真向けでファイルサイズを抑えられます。</p>
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="pdf-raster-range" className="field-label">
            変換するページ（空欄なら全ページ）
          </label>
          <input
            id="pdf-raster-range"
            className="input input--mono"
            value={pageRange}
            disabled={processing}
            placeholder="例: 1-3,5"
            onChange={(event) => {
              setPageRange(event.target.value);
              clearResult();
            }}
          />
          <p className="field-hint">ページ番号は1から始まります。カンマ区切りで範囲を指定できます。</p>
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="pdf-raster-scale" className="field-label">
              解像度
            </label>
            <span className="field-value">{scale}x（約{Math.round(scale * 72)}dpi）</span>
          </div>
          <input
            id="pdf-raster-scale"
            type="range"
            className="range"
            min={1}
            max={4}
            step={0.5}
            value={scale}
            disabled={processing}
            onChange={(event) => {
              setScale(Number(event.target.value));
              clearResult();
            }}
          />
          <p className="field-hint">数値を大きくすると高精細になりますが、処理時間とファイルサイズが増えます。</p>
        </div>
        {(fixedFormat ?? format) === 'jpeg' ? (
          <div className="field">
            <div className="field-head">
              <label htmlFor="pdf-raster-quality" className="field-label">
                JPEG画質
              </label>
              <span className="field-value">{quality}%</span>
            </div>
            <input
              id="pdf-raster-quality"
              type="range"
              className="range"
              min={30}
              max={100}
              step={1}
              value={quality}
              disabled={processing}
              onChange={(event) => {
                setQuality(Number(event.target.value));
                clearResult();
              }}
            />
          </div>
        ) : null}
      </div>

      <RunBar
        onRun={() => void run()}
        onReset={reset}
        onCancel={() => {
          cancelRef.current = true;
        }}
        runLabel="画像に変換"
        loading={processing}
        disabled={!pdf || loading}
      />

      {loadError || runError ? <ErrorBanner message={loadError ?? runError ?? ''} /> : null}

      <OutputPanel
        title="変換結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={images.length === 0} onClick={() => void downloadZip()}>
            <Download size={15} aria-hidden="true" />
            ZIPでダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label={`ページを変換しています… ${progress.done} / ${progress.total}`} />
          </div>
        ) : images.length > 0 && pdf ? (
          <div className="stack-sm">
            <p className="tool-note">
              {cancelled ? '変換をキャンセルしました。作成済みのページはダウンロードできます。' : `${images.length}ページを画像に変換しました。個別またはZIPでダウンロードできます。`}
            </p>
            <div className="pdf-raster-grid">
              {images.map((item) => (
                <figure key={`${item.pageNumber}-${resultFormat}`} className="pdf-raster-card">
                  <div className="pdf-raster-thumb">
                    <img src={item.url} alt={`ページ ${item.pageNumber}`} loading="lazy" />
                  </div>
                  <figcaption className="pdf-raster-meta">
                    <span>ページ {item.pageNumber}</span>
                    <span>{formatBytes(item.blob.size)}</span>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => downloadOne(item)} aria-label={`ページ${item.pageNumber}をダウンロード`} title="ダウンロード">
                      <Download size={14} aria-hidden="true" />
                    </button>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        ) : (
          <Placeholder
            icon={ImageIcon}
            title="変換結果がここに表示されます"
            description="PDFを選択し、解像度などを指定して「画像に変換」を押してください。"
          />
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
