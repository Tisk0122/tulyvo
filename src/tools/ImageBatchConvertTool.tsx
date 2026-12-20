import { Download, Image as ImageIcon, Layers, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, SelectField, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { downloadBlob } from '../lib/download';
import { formatBytes, formatPercent, stripExtension } from '../lib/format';
import {
  IMAGE_FORMAT_LABELS,
  IMAGE_MIME_TYPES,
  INPUT_IMAGE_ACCEPT,
  decodeImageFile,
  detectImageType,
  extensionForMime,
  renderImage,
  supportsImageEncode,
  validateImageFile,
  type ImageMime,
} from '../lib/image';
import JSZip from 'jszip';

type BatchStatus = 'pending' | 'processing' | 'done' | 'error' | 'cancelled';

interface BatchItem {
  id: string;
  file: File;
  status: BatchStatus;
  result: Blob | null;
  error: string | null;
  width: number;
  height: number;
  targetMime: ImageMime;
  quality: number;
  resizeWidth: string;
  resizeHeight: string;
  bgColor: string;
}

interface Defaults {
  targetMime: ImageMime;
  quality: number;
  resizeWidth: string;
  resizeHeight: string;
  bgColor: string;
}

const FORMAT_OPTIONS = IMAGE_MIME_TYPES.map((mime) => ({ value: mime, label: IMAGE_FORMAT_LABELS[mime] }));

function targetSize(item: BatchItem): { width: number; height: number } | null {
  const parsedWidth = item.resizeWidth.trim() === '' ? null : Number(item.resizeWidth);
  const parsedHeight = item.resizeHeight.trim() === '' ? null : Number(item.resizeHeight);
  return {
    width: parsedWidth && parsedHeight ? parsedWidth : parsedWidth ?? 0,
    height: parsedHeight && parsedWidth ? parsedHeight : parsedHeight ?? 0,
  };
}

export default function ImageBatchConvertTool() {
  const [items, setItems] = useState<BatchItem[]>([]);
  const [defaults, setDefaults] = useState<Defaults>({
    targetMime: 'image/png',
    quality: 90,
    resizeWidth: '',
    resizeHeight: '',
    bgColor: '#ffffff',
  });
  const [processing, setProcessing] = useState(false);
  const [avifSupported, setAvifSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);
  const { notify } = useToast();

  useEffect(() => {
    let active = true;
    void supportsImageEncode('image/avif').then((supported) => { if (active) setAvifSupported(supported); });
    return () => { active = false; };
  }, []);

  const formatOptions = avifSupported ? FORMAT_OPTIONS : FORMAT_OPTIONS.filter((option) => option.value !== 'image/avif');

  const addFiles = (selected: FileList | null) => {
    if (!selected) return;
    const next: BatchItem[] = [];
    for (const file of Array.from(selected)) {
      const err = validateImageFile(file);
      if (err) {
        setError(`${file.name}: ${err}`);
        continue;
      }
      next.push({
        id: `${file.name}-${file.size}-${Math.random()}`,
        file,
        status: 'pending',
        result: null,
        error: null,
        width: 0,
        height: 0,
        targetMime: defaults.targetMime,
        quality: defaults.quality,
        resizeWidth: defaults.resizeWidth,
        resizeHeight: defaults.resizeHeight,
        bgColor: defaults.bgColor,
      });
    }
    setError(null);
    setItems((prev) => [...prev, ...next]);
  };

  const updateItem = (id: string, patch: Partial<BatchItem>) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, ...patch, status: item.status === 'processing' ? item.status : 'pending', result: item.status === 'processing' ? item.result : null, error: null }
          : item,
      ),
    );
  };

  const removeItem = (id: string) => setItems((prev) => prev.filter((item) => item.id !== id));
  const clearAll = () => {
    cancelRef.current = true;
    setItems([]);
    setError(null);
  };

  const processItem = async (id: string, snapshot?: BatchItem): Promise<void> => {
    let current = snapshot;
    if (!current) {
      // Read the latest item from a synchronous state snapshot passed by the caller.
      current = items.find((item) => item.id === id);
    }
    if (!current) return;
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, status: 'processing', error: null, result: null } : item)));
    try {
      if (cancelRef.current) {
        setItems((prev) => prev.map((item) => (item.id === id ? { ...item, status: 'cancelled' } : item)));
        return;
      }
      const inputType = detectImageType(current.file);
      const hasResize = current.resizeWidth.trim() !== '' || current.resizeHeight.trim() !== '';
      if (inputType === 'image/gif' && current.targetMime === 'image/gif' && !hasResize) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === id
              ? { ...item, status: 'done', result: current!.file, width: 0, height: 0 }
              : item,
          ),
        );
        return;
      }
      const decoded = await decodeImageFile(current.file);
      try {
        const resize = targetSize(current);
        let width = decoded.width;
        let height = decoded.height;
        if (resize) {
          if (resize.width && resize.height) {
            width = resize.width;
            height = resize.height;
          } else if (resize.width) {
            width = resize.width;
            height = Math.max(1, Math.round((decoded.height * resize.width) / decoded.width));
          } else if (resize.height) {
            height = resize.height;
            width = Math.max(1, Math.round((decoded.width * resize.height) / decoded.height));
          }
        }
        const blob = await renderImage(
          decoded.source,
          width,
          height,
          current.targetMime,
          current.quality / 100,
          current.targetMime === 'image/jpeg' ? current.bgColor : '#ffffff',
        );
        if (cancelRef.current) {
          setItems((prev) => prev.map((item) => (item.id === id ? { ...item, status: 'cancelled' } : item)));
          return;
        }
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, status: 'done', result: blob, width, height, error: null } : item,
          ),
        );
      } finally {
        decoded.close();
      }
    } catch (caught) {
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, status: 'error', error: caught instanceof Error ? caught.message : '変換できませんでした。' }
            : item,
        ),
      );
    }
  };

  const runQueue = async (queue: BatchItem[]) => {
    if (queue.length === 0) return;
    cancelRef.current = false;
    setProcessing(true);
    setError(null);
    for (const item of queue) {
      if (cancelRef.current) break;
      await processItem(item.id, item);
    }
    setProcessing(false);
    if (cancelRef.current) {
      notify('一括変換をキャンセルしました', 'info');
    } else {
      notify('一括変換が完了しました', 'success');
    }
  };

  const run = () => void runQueue(items.filter((item) => item.status !== 'processing'));

  const retryFailed = () => {
    const failed = items.filter((item) => item.status === 'error' || item.status === 'cancelled');
    if (failed.length === 0) {
      setError('再処理が必要なファイルはありません。');
      return;
    }
    void runQueue(failed);
  };

  const reprocess = (id: string) => {
    const item = items.find((entry) => entry.id === id);
    if (item) void runQueue([item]);
  };

  const cancel = () => {
    cancelRef.current = true;
  };

  const downloadZip = async () => {
    const done = items.filter((item) => item.result);
    if (done.length === 0) return;
    const zip = new JSZip();
    done.forEach((item) => {
      if (item.result) {
        zip.file(
          `${stripExtension(item.file.name)}-converted.${extensionForMime(item.targetMime)}`,
          item.result,
        );
      }
    });
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, 'converted-images.zip');
    notify('ZIPのダウンロードを開始しました', 'success');
  };

  const downloadOne = (item: BatchItem) => {
    if (!item.result) return;
    downloadBlob(item.result, `${stripExtension(item.file.name)}-converted.${extensionForMime(item.targetMime)}`);
  };

  const doneCount = items.filter((item) => item.status === 'done').length;
  const failedCount = items.filter((item) => item.status === 'error' || item.status === 'cancelled').length;

  return (
    <div className="tool-stack">
      <div
        className={`file-drop ${dragging ? 'is-dragging' : ''}`}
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
          accept={INPUT_IMAGE_ACCEPT}
          multiple
          className="file-input"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = '';
          }}
        />
        <button type="button" className="dropzone-trigger" onClick={() => inputRef.current?.click()}>
          <span className="dropzone-icon" aria-hidden="true"><Upload size={24} /></span>
          <span className="dropzone-title">一括変換したい画像をドラッグ＆ドロップ</span>
          <span className="dropzone-subtitle">またはクリックして複数ファイルを選択</span>
          <span className="dropzone-hint">複数選択可 ／ 1ファイル30MBまで</span>
        </button>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      {items.length > 0 ? (
        <div className="file-list">
          {items.map((item, index) => {
            const done = item.status === 'done' && item.result;
            const ratio = done && item.result ? ((item.file.size - item.result.size) / item.file.size) * 100 : 0;
            return (
              <details key={item.id} className="batch-item">
                <summary className="batch-item-summary">
                  <ImageIcon size={16} aria-hidden="true" />
                  <span className="file-list-name">{index + 1}. {item.file.name}</span>
                  <span className="file-list-meta">
                    {formatBytes(item.file.size)}
                    {done && item.result ? ` → ${formatBytes(item.result.size)}（${ratio >= 0 ? formatPercent(ratio) + '削減' : formatPercent(Math.abs(ratio)) + '増加'}）` : ''}
                  </span>
                  <span className={`batch-status batch-status--${item.status}`}>
                    {item.status === 'processing' ? '処理中…' : item.status === 'done' ? '完了' : item.status === 'error' ? 'エラー' : item.status === 'cancelled' ? 'キャンセル' : '待機'}
                  </span>
                </summary>
                <div className="batch-item-body">
                  <div className="batch-item-settings">
                    <SelectField
                      label="出力形式"
                      value={item.targetMime}
                      disabled={item.status === 'processing'}
                      onChange={(event) => updateItem(item.id, { targetMime: event.target.value as ImageMime })}
                    >
                      {formatOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </SelectField>
                    <label className="field">
                      <span className="field-label">品質 {item.quality}%</span>
                      <input
                        type="range"
                        className="range"
                        min={10}
                        max={100}
                        step={1}
                        value={item.quality}
                        disabled={item.status === 'processing' || ['image/png', 'image/bmp', 'image/tiff', 'image/x-icon', 'image/gif'].includes(item.targetMime)}
                        onChange={(event) => updateItem(item.id, { quality: Number(event.target.value) })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">幅（px）</span>
                      <input type="number" className="input" min={1} max={16384} placeholder="元のサイズ" value={item.resizeWidth} disabled={item.status === 'processing'} onChange={(event) => updateItem(item.id, { resizeWidth: event.target.value })} />
                    </label>
                    <label className="field">
                      <span className="field-label">高さ（px）</span>
                      <input type="number" className="input" min={1} max={16384} placeholder="元のサイズ" value={item.resizeHeight} disabled={item.status === 'processing'} onChange={(event) => updateItem(item.id, { resizeHeight: event.target.value })} />
                    </label>
                    {item.targetMime === 'image/jpeg' ? (
                      <label className="field">
                        <span className="field-label">JPEG背景色</span>
                        <input type="color" value={item.bgColor} disabled={item.status === 'processing'} onChange={(event) => updateItem(item.id, { bgColor: event.target.value })} />
                      </label>
                    ) : null}
                  </div>
                  <div className="batch-item-actions">
                    {done ? (
                      <button type="button" className="btn btn--primary btn--sm" onClick={() => downloadOne(item)}>
                        <Download size={14} aria-hidden="true" />ダウンロード
                      </button>
                    ) : null}
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => reprocess(item.id)} disabled={processing || item.status === 'processing'}>
                      <RefreshCw size={14} aria-hidden="true" />再処理
                    </button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => removeItem(item.id)} disabled={item.status === 'processing'} aria-label={`${item.file.name}を削除`}>
                      <Trash2 size={14} aria-hidden="true" />削除
                    </button>
                  </div>
                  {item.error ? <ErrorBanner message={item.error} /> : null}
                  {done && item.result ? (
                    <p className="tool-note">
                      出力: {item.width || '元の'} × {item.height || '元の'}px・{IMAGE_FORMAT_LABELS[item.targetMime]}・{formatBytes(item.result.size)}
                    </p>
                  ) : null}
                </div>
              </details>
            );
          })}
        </div>
      ) : null}

      <div className="option-panel">
        <div className="options-grid">
          <div className="field">
            <span className="field-label">新規ファイルの既定の出力形式</span>
            <SegmentedControl
              options={formatOptions.map((option) => ({ value: option.value, label: option.label }))}
              value={defaults.targetMime}
              onChange={(value) => setDefaults((prev) => ({ ...prev, targetMime: value as ImageMime }))}
              ariaLabel="既定の変換先の形式"
            />
            {!avifSupported ? <p className="field-hint">このブラウザはAVIF書き出しに対応していないため、AVIFは選択肢から外しています。</p> : null}
          </div>
          <div className="field">
            <div className="field-head">
              <label htmlFor="batch-quality" className="field-label">既定の画質</label>
              <span className="field-value">{defaults.quality}%</span>
            </div>
            <input id="batch-quality" type="range" className="range" min={10} max={100} step={1} value={defaults.quality} onChange={(event) => setDefaults((prev) => ({ ...prev, quality: Number(event.target.value) }))} />
            <p className="field-hint">各ファイルの詳細設定から個別に変更できます。</p>
          </div>
        </div>
      </div>

      <RunBar
        onRun={run}
        onReset={clearAll}
        onCancel={cancel}
        runLabel="一括変換"
        loading={processing}
        disabled={items.length === 0}
      />

      {failedCount > 0 && !processing ? (
        <button type="button" className="btn btn--secondary" onClick={retryFailed}>
          失敗・キャンセルした {failedCount} 件を再処理
        </button>
      ) : null}

      <OutputPanel
        title="一括変換結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={doneCount === 0} onClick={downloadZip}>
            <Download size={15} aria-hidden="true" />完了分をZIPでダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card"><Spinner label="画像を一括変換しています…" /></div>
        ) : items.length === 0 ? (
          <Placeholder icon={Layers} title="一括変換結果がここに表示されます" description="画像を追加し、「一括変換」を押してください。" />
        ) : (
          <p className="tool-note">
            完了 {doneCount} 件 / 全 {items.length} 件。各ファイルの設定を変更した場合は、個別の「再処理」または一括変換を実行してください。
          </p>
        )}
      </OutputPanel>

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
