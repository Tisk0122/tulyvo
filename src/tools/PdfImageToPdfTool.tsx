import { Download, FileImage, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { PdfBytesPreview } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { INPUT_IMAGE_ACCEPT, validateImageFile } from '../lib/image';
import { blobToBytes, createPdfFromImageFiles, inspectPdf, type PdfInfo } from '../lib/pdf';

type AcceptMode = 'any' | 'png' | 'jpeg';

interface ImageItem {
  id: string;
  file: File;
}

interface ImagePdfResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

interface PdfImageToPdfToolProps {
  acceptMode?: AcceptMode;
}

const MODE_COPY: Record<AcceptMode, { accept: string; title: string; subtitle: string; hint: string; emptyTitle: string; emptyDesc: string }> = {
  any: {
    accept: INPUT_IMAGE_ACCEPT,
    title: 'PDFにしたい画像をドラッグ＆ドロップ',
    subtitle: 'またはクリックして複数ファイルを選択',
    hint: 'JPEG・PNG・WebP・GIFなど ／ 複数選択可 ／ 1ファイル30MBまで',
    emptyTitle: 'PDF結果がここに表示されます',
    emptyDesc: '画像を追加し、「PDFを作成」を押してください。',
  },
  png: {
    accept: 'image/png,.png',
    title: 'PDFにしたいPNG画像をドラッグ＆ドロップ',
    subtitle: 'またはクリックして複数ファイルを選択',
    hint: 'PNG ／ 複数選択可 ／ 1ファイル30MBまで',
    emptyTitle: 'PNGから作成したPDFがここに表示されます',
    emptyDesc: 'PNG画像を追加し、「PDFを作成」を押してください。',
  },
  jpeg: {
    accept: 'image/jpeg,.jpg,.jpeg',
    title: 'PDFにしたいJPEG画像をドラッグ＆ドロップ',
    subtitle: 'またはクリックして複数ファイルを選択',
    hint: 'JPEG ／ 複数選択可 ／ 1ファイル30MBまで',
    emptyTitle: 'JPEGから作成したPDFがここに表示されます',
    emptyDesc: 'JPEG画像を追加し、「PDFを作成」を押してください。',
  },
};

function matchesMode(file: File, mode: AcceptMode): boolean {
  if (mode === 'png') return file.type === 'image/png' || /\.png$/i.test(file.name);
  if (mode === 'jpeg') return file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
  return true;
}

export default function PdfImageToPdfTool({ acceptMode = 'any' }: PdfImageToPdfToolProps) {
  const copy = MODE_COPY[acceptMode];
  const [items, setItems] = useState<ImageItem[]>([]);
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('a4');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [marginMm, setMarginMm] = useState('10');
  const [quality, setQuality] = useState(90);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [result, setResult] = useState<ImagePdfResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);
  const { notify } = useToast();

  const addFiles = (selected: FileList | null) => {
    if (!selected) return;
    const next: ImageItem[] = [];
    let rejection: string | null = null;
    for (const file of Array.from(selected)) {
      if (!matchesMode(file, acceptMode)) {
        rejection = `${file.name}: ${acceptMode === 'png' ? 'PNGファイル' : 'JPEGファイル'}を選択してください。`;
        continue;
      }
      const issue = validateImageFile(file);
      if (issue) {
        rejection = `${file.name}: ${issue}`;
        continue;
      }
      next.push({ id: `${file.name}-${file.size}-${Math.random()}`, file });
    }
    if (rejection) setError(rejection);
    else setError(null);
    if (next.length > 0) {
      setItems((prev) => [...prev, ...next]);
      setResult(null);
    }
  };

  const clearAll = () => {
    cancelRef.current = true;
    setItems([]);
    setResult(null);
    setError(null);
    setProgress({ done: 0, total: 0 });
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const swapIndex = index + direction;
    if (swapIndex < 0 || swapIndex >= items.length) return;
    const next = [...items];
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
    setItems(next);
    setResult(null);
  };

  const run = async () => {
    if (items.length === 0) {
      setError('画像を1つ以上追加してください。');
      return;
    }
    const margin = Number(marginMm);
    if (!Number.isFinite(margin) || margin < 0 || margin > 100) {
      setError('余白は0〜100mmの数値で指定してください。');
      return;
    }
    cancelRef.current = false;
    setProcessing(true);
    setError(null);
    setResult(null);
    setProgress({ done: 0, total: items.length });
    try {
      const blob = await createPdfFromImageFiles(
        items.map((item) => item.file),
        {
          pageSize,
          orientation,
          marginMm: margin,
          jpegQuality: quality / 100,
          onProgress: (done, total) => setProgress({ done, total }),
          isCancelled: () => cancelRef.current,
        },
      );
      if (!blob) {
        notify('PDFの作成をキャンセルしました', 'info');
        return;
      }
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'images.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify(`${info.pageCount}ページのPDFを作成しました`, 'success');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'PDFを作成できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || items.length === 0) return;
    const base = stripExtension(items[0].file.name);
    downloadBlob(result.blob, items.length > 1 ? `${base}-images.pdf` : `${base}.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <div
        className={`file-drop ${dragging ? 'is-dragging' : ''}`.trim()}
        onDragEnter={(event) => {
          event.preventDefault();
          if (event.dataTransfer.types.includes('Files')) setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          addFiles(event.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={copy.accept}
          multiple
          className="file-input"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = '';
          }}
        />
        <button type="button" className="dropzone-trigger" onClick={() => inputRef.current?.click()} disabled={processing}>
          <span className="dropzone-icon" aria-hidden="true">
            <Upload size={24} />
          </span>
          <span className="dropzone-title">{copy.title}</span>
          <span className="dropzone-subtitle">{copy.subtitle}</span>
          <span className="dropzone-hint">{copy.hint}</span>
        </button>
        {dragging ? (
          <div className="drop-overlay" aria-hidden="true">
            <Upload size={26} />
            <span>ここにドロップして読み込む</span>
          </div>
        ) : null}
      </div>

      {items.length > 0 ? (
        <div className="file-list">
          {items.map((item, index) => (
            <div key={item.id} className="file-list-item">
              <FileImage size={16} aria-hidden="true" />
              <span className="file-list-name">
                {index + 1}. {item.file.name}
              </span>
              <span className="file-list-meta">{formatBytes(item.file.size)}</span>
              <span className="pdf-file-actions">
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => moveItem(index, -1)} disabled={index === 0 || processing} aria-label={`${item.file.name}を前へ`} title="前へ">
                  ↑
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => moveItem(index, 1)} disabled={index === items.length - 1 || processing} aria-label={`${item.file.name}を後ろへ`} title="後ろへ">
                  ↓
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    setItems((prev) => prev.filter((entry) => entry.id !== item.id));
                    setResult(null);
                  }}
                  disabled={processing}
                  aria-label={`${item.file.name}を削除`}
                  title="削除"
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="options-grid">
        <div className="field">
          <span className="field-label">ページサイズ</span>
          <SegmentedControl
            options={[
              { value: 'a4', label: 'A4' },
              { value: 'letter', label: 'Letter' },
              { value: 'fit', label: '画像サイズ' },
            ]}
            value={pageSize}
            onChange={(value) => {
              setPageSize(value as typeof pageSize);
              setResult(null);
            }}
            ariaLabel="ページサイズ"
          />
          <p className="field-hint">「画像サイズ」は画像の縦横比に合わせたページを作成します。A4・Letterでは画像全体が収まるように配置します。</p>
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="image-pdf-margin" className="field-label">
              余白
            </label>
            <span className="field-value">mm</span>
          </div>
          <input
            id="image-pdf-margin"
            type="number"
            className="input"
            min={0}
            max={100}
            step={1}
            value={marginMm}
            disabled={processing}
            onChange={(event) => {
              setMarginMm(event.target.value);
              setResult(null);
            }}
          />
          <p className="field-hint">0〜100mmで指定できます。初期値は10mmです。</p>
        </div>
        {pageSize !== 'fit' ? (
          <div className="field">
            <span className="field-label">ページの向き</span>
            <SegmentedControl
              options={[
                { value: 'auto', label: '自動' },
                { value: 'portrait', label: '縦' },
                { value: 'landscape', label: '横' },
              ]}
              value={orientation}
              onChange={(value) => {
                setOrientation(value as typeof orientation);
                setResult(null);
              }}
              ariaLabel="ページの向き"
            />
            <p className="field-hint">「自動」では画像の縦横比に合わせて向きを決めます。</p>
          </div>
        ) : null}
        {acceptMode !== 'png' ? (
          <div className="field">
            <div className="field-head">
              <label htmlFor="image-pdf-quality" className="field-label">
                JPEG画質
              </label>
              <span className="field-value">{quality}%</span>
            </div>
            <input
              id="image-pdf-quality"
              type="range"
              className="range"
              min={40}
              max={100}
              step={1}
              value={quality}
              disabled={processing}
              onChange={(event) => {
                setQuality(Number(event.target.value));
                setResult(null);
              }}
            />
            <p className="field-hint">
              {acceptMode === 'jpeg'
                ? 'JPEGの画質を指定します。画質を下げるとファイルサイズを抑えられます。'
                : 'PNGは画質を保つためPNGのまま埋め込みます。それ以外の画像はJPEGに変換します。'}
            </p>
          </div>
        ) : (
          <div className="field">
            <span className="field-label">画質</span>
            <p className="field-hint">PNGは可逆圧縮のため、画質を落とさずPNGのまま埋め込みます。透過も保持されます。</p>
          </div>
        )}
      </div>

      <RunBar
        onRun={() => void run()}
        onReset={clearAll}
        onCancel={() => {
          cancelRef.current = true;
        }}
        runLabel="PDFを作成"
        loading={processing}
        disabled={items.length === 0}
      />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="PDF結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={download}>
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label={`PDFを作成しています… ${progress.done} / ${progress.total}`} />
          </div>
        ) : result ? (
          <div className="stack-sm">
            <div className="pdf-stat-grid">
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">ページ数</span>
                <span className="pdf-stat-value">{result.info.pageCount}ページ</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">ファイルサイズ</span>
                <span className="pdf-stat-value">{formatBytes(result.blob.size)}</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">PDFバージョン</span>
                <span className="pdf-stat-value">{result.info.pdfVersion}</span>
              </div>
            </div>
            <PdfBytesPreview bytes={result.bytes} />
          </div>
        ) : (
          <Placeholder icon={ImageIcon} title={copy.emptyTitle} description={copy.emptyDesc} />
        )}
      </OutputPanel>

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元の画像は変更されません。</p>
    </div>
  );
}
