import { Download, FileOutput } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PdfBytesPreview, PdfDropzone, PdfPageGrid, type PdfGridItem } from '../components/PdfToolParts';
import { usePdfJsDocument } from '../hooks/usePdfJsDocument';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { blobToBytes, extractPdfPages, inspectPdf, type PdfInfo } from '../lib/pdf';
import { formatPageSelection, parsePageSelection, selectionForMode } from '../lib/pdfRanges';

interface ExtractResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

export default function PdfExtractTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const { doc } = usePdfJsDocument(pdf?.bytes ?? null);
  const [input, setInput] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [inputError, setInputError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractResult | null>(null);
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

  const selectPreset = (mode: 'all' | 'odd' | 'even' | 'clear') => {
    if (!pdf) return;
    if (mode === 'clear') {
      setInput('');
      setSelectedIds(new Set());
      setInputError(null);
      setResult(null);
      return;
    }
    const indices = selectionForMode(mode, pdf.info.pageCount);
    setSelectedIds(new Set(indices.map(pageId)));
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
      let indices: number[];
      if (input.trim() !== '') {
        indices = parsePageSelection(input, total);
      } else {
        indices = Array.from(selectedIds)
          .map((entry) => Number(entry.replace('page-', '')) - 1)
          .sort((a, b) => a - b);
      }
      if (indices.length === 0) throw new Error('抽出するページを1つ以上選択してください。');
      const blob = await extractPdfPages(pdf.bytes, indices);
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'extracted.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify(`${indices.length}ページを抽出しました`, 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'ページを抽出できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-extracted.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  const selectedCount = selectedIds.size;

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="ページを抽出したいPDFをドラッグ＆ドロップ"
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
            <label htmlFor="pdf-extract-input" className="field-label">
              抽出するページ（例: 1-3,5）
            </label>
            <input
              id="pdf-extract-input"
              className="input input--mono"
              value={input}
              disabled={processing}
              placeholder="1-3,5"
              onChange={(event) => applyInput(event.target.value, pdf.info.pageCount)}
            />
            {inputError ? <p className="field-hint field-hint--error">{inputError}</p> : <p className="field-hint">下のページ一覧をクリックして選択することもできます。ページ番号は1から始まります。</p>}
          </div>

          <div className="pdf-range-row">
            <button type="button" className="chip-btn" onClick={() => selectPreset('all')} disabled={processing}>すべて選択</button>
            <button type="button" className="chip-btn" onClick={() => selectPreset('odd')} disabled={processing}>奇数ページ</button>
            <button type="button" className="chip-btn" onClick={() => selectPreset('even')} disabled={processing}>偶数ページ</button>
            <button type="button" className="chip-btn" onClick={() => selectPreset('clear')} disabled={processing}>選択解除</button>
            <span className="field-meta">{selectedCount} / {pdf.info.pageCount} ページを選択</span>
          </div>

          <div className="pdf-studio-side-head">
            <span className="pdf-studio-side-title">ページ一覧</span>
            <span className="field-hint">クリックで抽出するページを選択・解除します。</span>
          </div>
          <PdfPageGrid
            items={gridItems}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            selectAriaLabel="を抽出対象にする"
          />
        </>
      ) : null}

      <RunBar onRun={() => void run()} onReset={reset} runLabel="抽出する" loading={processing} disabled={!pdf || loading || selectedCount === 0 && input.trim() === ''} />

      {loadError || runError ? <ErrorBanner message={loadError ?? runError ?? ''} /> : null}

      <OutputPanel
        title="抽出結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={download}>
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="ページを抽出しています…" />
          </div>
        ) : result && pdf ? (
          <div className="stack-sm">
            <div className="pdf-stat-grid">
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">抽出したページ数</span>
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
          <Placeholder icon={FileOutput} title="抽出結果がここに表示されます" description="PDFを選択し、抽出するページを指定して「抽出する」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
