import { Download, Image as ImageIcon, ImageDown, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { downloadBlob } from '../lib/download';
import { formatBytes, formatPercent, stripExtension } from '../lib/format';
import {
  IMAGE_FORMAT_LABELS,
  IMAGE_MIME_TYPES,
  INPUT_IMAGE_ACCEPT,
  decodeImageFile,
  extensionForMime,
  renderImage,
  supportsImageEncode,
  validateImageFile,
  type ImageMime,
} from '../lib/image';
import JSZip from 'jszip';

type CompressMode = 'quality' | 'size' | 'balance';
type Status = 'pending' | 'processing' | 'done' | 'error' | 'cancelled';

interface CompressItem {
  id: string;
  file: File;
  status: Status;
  result: Blob | null;
  error: string | null;
  quality: number;
  targetAchieved: boolean | null;
}

const FORMAT_OPTIONS = IMAGE_MIME_TYPES.map((mime) => ({ value: mime, label: IMAGE_FORMAT_LABELS[mime] }));
const LOSSY = new Set<ImageMime>(['image/jpeg', 'image/webp', 'image/avif']);

export default function ImageBatchCompressTool() {
  const [items, setItems] = useState<CompressItem[]>([]);
  const [targetMime, setTargetMime] = useState<ImageMime>('image/webp');
  const [mode, setMode] = useState<CompressMode>('balance');
  const [quality, setQuality] = useState(80);
  const [targetKb, setTargetKb] = useState('');
  const [avifSupported, setAvifSupported] = useState(true);
  const [processing, setProcessing] = useState(false);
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
    const next: CompressItem[] = [];
    for (const file of Array.from(selected)) {
      const issue = validateImageFile(file);
      if (issue) {
        setError(`${file.name}: ${issue}`);
        continue;
      }
      next.push({ id: `${file.name}-${file.size}-${Math.random()}`, file, status: 'pending', result: null, error: null, quality: quality / 100, targetAchieved: null });
    }
    setError(null);
    setItems((prev) => [...prev, ...next]);
  };

  const clearAll = () => {
    cancelRef.current = true;
    setItems([]);
    setError(null);
  };

  const processItem = async (item: CompressItem) => {
    setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, status: 'processing', error: null, result: null } : entry)));
    let decoded: Awaited<ReturnType<typeof decodeImageFile>> | null = null;
    try {
      if (cancelRef.current) {
        setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, status: 'cancelled' } : entry)));
        return;
      }
      decoded = await decodeImageFile(item.file);
      const targetBytes = targetKb.trim() === '' ? null : Math.round(Number(targetKb) * 1024);
      const lossy = LOSSY.has(targetMime);
      let chosenQuality = quality / 100;
      let blob: Blob;
      let achieved: boolean | null = null;
      const render = (q: number) => renderImage(decoded!.source, decoded!.width, decoded!.height, targetMime, q);
      if (!lossy || targetBytes === null || mode === 'quality') {
        blob = await render(lossy ? chosenQuality : 1);
      } else {
        let low = 0.05;
        let high = mode === 'size' ? 0.85 : 0.95;
        let best: { blob: Blob; quality: number } | null = null;
        for (let i = 0; i < 8; i += 1) {
          if (cancelRef.current) break;
          const mid = (low + high) / 2;
          const candidate = await render(mid);
          if (candidate.size <= targetBytes) {
            best = { blob: candidate, quality: mid };
            low = mid;
          } else {
            high = mid;
          }
          if (cancelRef.current) break;
        }
        if (!best) {
          chosenQuality = 0.05;
          best = { blob: await render(chosenQuality), quality: chosenQuality };
        }
        blob = best.blob;
        chosenQuality = best.quality;
        achieved = blob.size <= targetBytes;
      }
      if (cancelRef.current) {
        setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, status: 'cancelled' } : entry)));
        return;
      }
      setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, status: 'done', result: blob, quality: chosenQuality, targetAchieved: achieved } : entry)));
    } catch (caught) {
      setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, status: 'error', error: caught instanceof Error ? caught.message : '圧縮できませんでした。' } : entry)));
    } finally {
      decoded?.close();
    }
  };

  const runQueue = async (queue: CompressItem[]) => {
    if (queue.length === 0) return;
    if (targetKb.trim() !== '' && (!Number.isFinite(Number(targetKb)) || Number(targetKb) < 1)) {
      setError('目標ファイルサイズは1KB以上の数値で指定してください。');
      return;
    }
    cancelRef.current = false;
    setProcessing(true);
    setError(null);
    for (const item of queue) {
      if (cancelRef.current) break;
      await processItem(item);
    }
    setProcessing(false);
    notify(cancelRef.current ? '一括圧縮をキャンセルしました' : '一括圧縮が完了しました', cancelRef.current ? 'info' : 'success');
  };

  const run = () => void runQueue(items.filter((item) => item.status !== 'done' && item.status !== 'processing'));
  const retryFailed = () => void runQueue(items.filter((item) => item.status === 'error' || item.status === 'cancelled'));

  const downloadZip = async () => {
    const done = items.filter((item) => item.result);
    if (done.length === 0) return;
    const zip = new JSZip();
    done.forEach((item) => {
      if (item.result) zip.file(`${stripExtension(item.file.name)}-compressed.${extensionForMime(targetMime)}`, item.result);
    });
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'compressed-images.zip');
    notify('ZIPのダウンロードを開始しました', 'success');
  };

  const doneCount = items.filter((item) => item.status === 'done').length;
  const failedCount = items.filter((item) => item.status === 'error' || item.status === 'cancelled').length;

  return (
    <div className="tool-stack">
      <div
        className={`file-drop ${dragging ? 'is-dragging' : ''}`}
        onDragEnter={(event) => { event.preventDefault(); if (event.dataTransfer.types.includes('Files')) setDragging(true); }}
        onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files); }}
      >
        <input ref={inputRef} type="file" accept={INPUT_IMAGE_ACCEPT} multiple className="file-input" tabIndex={-1} aria-hidden="true" onChange={(event) => { addFiles(event.target.files); event.target.value = ''; }} />
        <button type="button" className="dropzone-trigger" onClick={() => inputRef.current?.click()}>
          <span className="dropzone-icon" aria-hidden="true"><ImageDown size={24} /></span>
          <span className="dropzone-title">一括圧縮したい画像をドラッグ＆ドロップ</span>
          <span className="dropzone-subtitle">またはクリックして複数ファイルを選択</span>
          <span className="dropzone-hint">複数選択可 ／ 1ファイル30MBまで</span>
        </button>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      {items.length > 0 ? (
        <div className="file-list">
          {items.map((item) => {
            const done = item.status === 'done' && item.result;
            const ratio = done && item.result ? ((item.file.size - item.result.size) / item.file.size) * 100 : 0;
            return (
              <div key={item.id} className="file-list-item">
                <ImageIcon size={16} aria-hidden="true" />
                <span className="file-list-name">{item.file.name}</span>
                <span className="file-list-meta">
                  {formatBytes(item.file.size)}
                  {done && item.result ? ` → ${formatBytes(item.result.size)}（${ratio >= 0 ? formatPercent(ratio) + '削減' : formatPercent(Math.abs(ratio)) + '増加'}）` : ''}
                </span>
                <span className={`batch-status batch-status--${item.status}`}>
                  {item.status === 'processing' ? '処理中…' : item.status === 'done' ? '完了' : item.status === 'error' ? 'エラー' : item.status === 'cancelled' ? 'キャンセル' : '待機'}
                </span>
                {done && item.result ? (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => downloadBlob(item.result!, `${stripExtension(item.file.name)}-compressed.${extensionForMime(targetMime)}`)} aria-label="ダウンロード">
                    <Download size={14} aria-hidden="true" />
                  </button>
                ) : null}
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setItems((prev) => prev.filter((entry) => entry.id !== item.id))} disabled={item.status === 'processing'} aria-label={`${item.file.name}を削除`}>
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="options-grid">
        <div className="field">
          <span className="field-label">出力形式</span>
          <SegmentedControl options={formatOptions} value={targetMime} onChange={(value) => setTargetMime(value as ImageMime)} ariaLabel="出力形式" />
          {!avifSupported ? <p className="field-hint">このブラウザはAVIF書き出しに対応していないため、AVIFは選択肢から外しています。</p> : null}
        </div>
        <div className="field">
          <span className="field-label">圧縮モード</span>
          <SegmentedControl
            options={[{ value: 'quality', label: '画質優先' }, { value: 'balance', label: 'バランス' }, { value: 'size', label: 'サイズ優先' }]}
            value={mode}
            onChange={(value) => setMode(value as CompressMode)}
            ariaLabel="圧縮モード"
          />
        </div>
        {mode === 'quality' ? (
          <div className="field">
            <div className="field-head">
              <label htmlFor="batch-compress-quality" className="field-label">画質</label>
              <span className="field-value">{quality}%</span>
            </div>
            <input id="batch-compress-quality" type="range" className="range" min={10} max={100} step={1} value={quality} onChange={(event) => setQuality(Number(event.target.value))} />
          </div>
        ) : (
          <div className="field">
            <div className="field-head">
              <label htmlFor="batch-compress-target" className="field-label">目標ファイルサイズ</label>
              <span className="field-value">KB</span>
            </div>
            <input id="batch-compress-target" type="number" className="input" min={1} step={1} placeholder="例: 200" value={targetKb} onChange={(event) => setTargetKb(event.target.value)} />
            <p className="field-hint">全ファイルに同じ目標サイズを適用します。達成できない場合も結果に表示します。</p>
          </div>
        )}
      </div>

      <RunBar onRun={run} onReset={clearAll} onCancel={() => { cancelRef.current = true; }} runLabel="一括圧縮" loading={processing} disabled={items.length === 0} />

      {failedCount > 0 && !processing ? (
        <button type="button" className="btn btn--secondary" onClick={retryFailed}>失敗・キャンセルした {failedCount} 件を再処理</button>
      ) : null}

      <OutputPanel
        title="一括圧縮結果"
        actions={<button type="button" className="btn btn--primary btn--sm" disabled={doneCount === 0} onClick={downloadZip}><Download size={15} aria-hidden="true" />完了分をZIPでダウンロード</button>}
      >
        {processing ? (
          <div className="processing-card"><Spinner label="画像を一括圧縮しています…" /></div>
        ) : items.length === 0 ? (
          <Placeholder icon={ImageDown} title="一括圧縮結果がここに表示されます" description="画像を追加し、「一括圧縮」を押してください。" />
        ) : (
          <div className="stack-sm">
            <p className="tool-note">完了 {doneCount} 件 / 全 {items.length} 件。</p>
            {items.filter((item) => item.status === 'error').map((item) => <ErrorBanner key={item.id} message={`${item.file.name}: ${item.error}`} />)}
            {items.filter((item) => item.status === 'done' && item.result).map((item) => (
              <div key={item.id} className="parsed-meta-row">
                <span className="parsed-meta-label">{item.file.name}</span>
                <span className="parsed-meta-value">
                  {formatBytes(item.file.size)} → {formatBytes(item.result!.size)}・画質 {Math.round(item.quality * 100)}%
                  {item.targetAchieved === false ? '・目標未達' : item.targetAchieved === true ? '・目標達成' : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </OutputPanel>

      <p className="tool-note">元画像は上書きされません。画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
