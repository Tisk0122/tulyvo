import { Download, FileMinus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PdfComparePreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, RunBar, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { blobToBytes, extractPdfPages, inspectPdf, type PdfInfo } from '../lib/pdf';
import { formatPageSelection, parsePageSelection, selectionForMode } from '../lib/pdfRanges';

interface RemoveResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
  removedCount: number;
}

export default function PdfRemovePagesTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [input, setInput] = useState('1');
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<RemoveResult | null>(null);
  const { notify } = useToast();

  const total = pdf?.info.pageCount ?? 0;
  const inputError = useMemo(() => {
    if (!pdf || input.trim() === '') return null;
    try {
      parsePageSelection(input, pdf.info.pageCount);
      return null;
    } catch (caught) {
      return caught instanceof Error ? caught.message : 'ページ指定が正しくありません。';
    }
  }, [input, pdf]);

  const remainingCount = useMemo(() => {
    if (!pdf || inputError || input.trim() === '') return total;
    try {
      return total - parsePageSelection(input, pdf.info.pageCount).length;
    } catch {
      return total;
    }
  }, [input, pdf, inputError, total]);

  const handleFiles = async (files: File[]) => {
    setInput('1');
    setRunError(null);
    setResult(null);
    await load(files[0]);
  };

  const applyValues = (value: string) => {
    setInput(value);
    setResult(null);
    setRunError(null);
  };

  const reset = () => {
    clear();
    setInput('1');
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
      const pageCount = pdf.info.pageCount;
      const removed = new Set(parsePageSelection(input, pageCount));
      if (removed.size === 0) throw new Error('不要なページを1つ以上指定してください。');
      const keep = Array.from({ length: pageCount }, (_, index) => index).filter((index) => !removed.has(index));
      if (keep.length === 0) throw new Error('すべてのページは削除できません。1ページ以上残してください。');
      const blob = await extractPdfPages(pdf.bytes, keep);
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'removed.pdf', size: blob.size });
      setResult({ blob, bytes, info, removedCount: removed.size });
      notify(`${removed.size}ページを削除しました`, 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : '不要なページを削除できませんでした。');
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

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="不要なページを削除したいPDFをドラッグ＆ドロップ"
        disabled={processing || loading}
      />

      {pdf ? (
        <div className="pdf-file-summary">
          <strong>{pdf.file.name}</strong>
          <span>{total}ページ</span>
          <span className="pdf-file-summary-meta">{formatBytes(pdf.file.size)}</span>
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="pdf-remove-pages-input" className="field-label">
          削除する不要なページ（例: 1-3,5）
        </label>
        <input
          id="pdf-remove-pages-input"
          className="input input--mono"
          value={input}
          disabled={processing}
          placeholder="1-3,5"
          onChange={(event) => applyValues(event.target.value)}
        />
        {inputError ? (
          <p className="field-hint field-hint--error">{inputError}</p>
        ) : (
          <p className="field-hint">ページ番号は1から始まります。削除後は {remainingCount} ページになります。</p>
        )}
        <div className="pdf-range-row" style={{ marginTop: 4 }}>
          <button
            type="button"
            className="chip-btn"
            disabled={!pdf || processing}
            onClick={() => pdf && applyValues(formatPageSelection(selectionForMode('odd', pdf.info.pageCount)))}
          >
            奇数ページ
          </button>
          <button
            type="button"
            className="chip-btn"
            disabled={!pdf || processing}
            onClick={() => pdf && applyValues(formatPageSelection(selectionForMode('even', pdf.info.pageCount)))}
          >
            偶数ページ
          </button>
          <button type="button" className="chip-btn" disabled={processing} onClick={() => applyValues('')}>
            クリア
          </button>
        </div>
      </div>

      <div className="pdf-result-note">
        削除したページの内容は新しいPDFに含まれません。元のPDFは変更されないため、必要に応じて元のファイルを保管してください。
      </div>

      <RunBar onRun={() => void run()} onReset={reset} runLabel="不要なページを削除" loading={processing} disabled={!pdf || loading || input.trim() === ''} />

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
            <Spinner label="不要なページを削除しています…" />
          </div>
        ) : result ? (
          <div className="stack-sm">
            <div className="pdf-stat-grid">
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">削除したページ数</span>
                <span className="pdf-stat-value">{result.removedCount}ページ</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">残ったページ数</span>
                <span className="pdf-stat-value">{result.info.pageCount}ページ</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">ファイルサイズ</span>
                <span className="pdf-stat-value">{formatBytes(result.blob.size)}</span>
              </div>
            </div>
            <PdfComparePreview
              beforeBytes={pdf?.bytes ?? null}
              afterBytes={result.bytes}
              beforeLabel="削除前"
              afterLabel="削除後"
              afterNote={`${result.info.pageCount}ページ・${formatBytes(result.blob.size)}`}
            />
          </div>
        ) : (
          <div className="pdf-compare-empty">
            <span>
              <FileMinus size={15} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
              PDFを選択し、不要なページを指定して削除すると、結果がここに表示されます。
            </span>
          </div>
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
