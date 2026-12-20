import { Download, FileMinus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PdfBytesPreview, PdfDropzone, PdfPageGrid, type PdfGridItem } from '../components/PdfToolParts';
import { usePdfJsDocument } from '../hooks/usePdfJsDocument';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { blobToBytes, extractPdfPages, inspectPdf, type PdfInfo } from '../lib/pdf';
import { formatPageSelection, parsePageSelection } from '../lib/pdfRanges';

interface DeleteResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

export default function PdfDeletePagesTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const { doc } = usePdfJsDocument(pdf?.bytes ?? null);
  const [input, setInput] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [inputError, setInputError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<DeleteResult | null>(null);
  const { notify } = useToast();

  const pageId = (index: number) => `page-${index + 1}`;

  const gridItems: PdfGridItem[] = useMemo(() => {
    if (!pdf) return [];
    return Array.from({ length: pdf.info.pageCount }, (_, index) => ({
      id: pageId(index),
      doc,
      pageNumber: index + 1,
      label: `ページ ${index + 1}`,
    }));
  }, [pdf, doc]);

  const applyInput = (value: string, total: number) => {
    setInput(value);
    setResult(null);
    if (value.trim() === '') {
      setSelectedIds(new Set());
      setInputError(null);
      return;
    }
    try {
      const indices = parsePageSelection(value, total);
      setSelectedIds(new Set(indices.map(pageId)));
      setInputError(null);
    } catch (caught) {
      setSelectedIds(new Set());
      setInputError(caught instanceof Error ? caught.message : 'ページ指定が正しくありません。');
    }
  };

  const toggleSelect = (id: string) => {
    if (!pdf) return;
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
    const indices = Array.from(next)
      .map((entry) => Number(entry.replace('page-', '')) - 1)
      .filter((index) => Number.isInteger(index) && index >= 0 && index < pdf.info.pageCount);
    setInput(formatPageSelection(indices));
    setInputError(null);
    setResult(null);
  };

  const handleFiles = async (files: File[]) => {
    setInput('');
    setSelectedIds(new Set());
    setInputError(null);
    setRunError(null);
    setResult(null);
    await load(files[0]);
  };

  const reset = () => {
    clear();
    setInput('');
    setSelectedIds(new Set());
    setInputError(null);
    setRunError(null);
    setResult(null);
  };

  const run = async () => {
    if (!pdf) {
      setRunError('PDFファイルを選択してください。');
      return;
    }
    setProcessing(true);
    setRunError(null);
    setResult(null);
    try {
      const total = pdf.info.pageCount;
      const toDelete = new Set(input.trim() !== '' ? parsePageSelection(input, total) : Array.from(selectedIds).map((entry) => Number(entry.replace('page-', '')) - 1));
      if (toDelete.size === 0) throw new Error('削除するページを1つ以上選択してください。');
      const keep = Array.from({ length: total }, (_, index) => index).filter((index) => !toDelete.has(index));
      if (keep.length === 0) throw new Error('すべてのページは削除できません。1ページ以上残してください。');
      const blob = await extractPdfPages(pdf.bytes, keep);
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'deleted.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify(`${toDelete.size}ページを削除しました`, 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'ページを削除できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-pages-removed.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  const selectedCount = selectedIds.size;
  const remaining = pdf ? Math.max(0, pdf.info.pageCount - selectedCount) : 0;

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="ページを削除したいPDFをドラッグ＆ドロップ"
        disabled={processing || loading}
      />

      {pdf ? (
        <div className="pdf-file-summary">
          <strong>{pdf.file.name}</strong>
          <span>{pdf.info.pageCount}ページ</span>
          <span className="pdf-file-summary-meta">{formatBytes(pdf.file.size)}</span>
        </div>
      ) : null}

      {pdf ? (
        <>
          <div className="field">
            <label htmlFor="pdf-delete-input" className="field-label">
              削除するページ（例: 1-3,5）
            </label>
            <input
              id="pdf-delete-input"
              className="input input--mono"
              value={input}
              disabled={processing}
              placeholder="1-3,5"
              onChange={(event) => applyInput(event.target.value, pdf.info.pageCount)}
            />
            {inputError ? <p className="field-hint field-hint--error">{inputError}</p> : <p className="field-hint">下のページ一覧をクリックして、削除するページを選択することもできます。</p>}
          </div>

          <div className="pdf-range-row">
            <span className="field-meta">削除 {selectedCount}ページ ／ 残り {remaining}ページ</span>
          </div>

          <div className="pdf-studio-side-head">
            <span className="pdf-studio-side-title">ページ一覧</span>
            <span className="field-hint">クリックしたページが削除対象になります。</span>
          </div>
          <PdfPageGrid
            items={gridItems}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            selectAriaLabel="を削除対象にする"
            tone={(item) => (selectedIds.has(item.id) ? 'danger' : 'default')}
          />
        </>
      ) : null}

      <RunBar onRun={() => void run()} onReset={reset} runLabel="ページを削除" loading={processing} disabled={!pdf || loading || (selectedCount === 0 && input.trim() === '')} />

      {loadError || runError ? <ErrorBanner message={loadError ?? runError ?? ''} /> : null}

      <OutputPanel
        title="削除結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={download}>
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="ページを削除しています…" />
          </div>
        ) : result ? (
          <div className="stack-sm">
            <div className="pdf-stat-grid">
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">残ったページ数</span>
                <span className="pdf-stat-value">{result.info.pageCount}ページ</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">ファイルサイズ</span>
                <span className="pdf-stat-value">{formatBytes(result.blob.size)}</span>
              </div>
            </div>
            <PdfBytesPreview bytes={result.bytes} />
          </div>
        ) : (
          <Placeholder icon={FileMinus} title="削除結果がここに表示されます" description="PDFを選択し、削除するページを指定して「ページを削除」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
