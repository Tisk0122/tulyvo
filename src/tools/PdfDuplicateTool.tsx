import { CopyPlus, Download } from 'lucide-react';
import { useState } from 'react';
import { PdfBytesPreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { assemblePdf, blobToBytes, inspectPdf, type PdfInfo } from '../lib/pdf';
import { parsePageSelection } from '../lib/pdfRanges';

type InsertMode = 'end' | 'start' | 'after';

interface DuplicateResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

export default function PdfDuplicateTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [pagesInput, setPagesInput] = useState('1');
  const [insertMode, setInsertMode] = useState<InsertMode>('end');
  const [afterPage, setAfterPage] = useState('1');
  const [copies, setCopies] = useState('1');
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<DuplicateResult | null>(null);
  const { notify } = useToast();

  const handleFiles = async (files: File[]) => {
    setPagesInput('1');
    setAfterPage('1');
    setCopies('1');
    setRunError(null);
    setResult(null);
    await load(files[0]);
  };

  const reset = () => {
    clear();
    setPagesInput('1');
    setInsertMode('end');
    setAfterPage('1');
    setCopies('1');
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
      const selected = parsePageSelection(pagesInput, total);
      if (selected.length === 0) throw new Error('複製するページを1つ以上指定してください。');
      const copyCount = Number(copies);
      if (!Number.isInteger(copyCount) || copyCount < 1 || copyCount > 20) {
        throw new Error('複製するセット数は1〜20の整数で指定してください。');
      }
      let order: number[] = Array.from({ length: total }, (_, index) => index);
      if (insertMode === 'after') {
        const afterNumber = Number(afterPage);
        if (!Number.isInteger(afterNumber) || afterNumber < 1 || afterNumber > total) {
          throw new Error(`挿入先のページは1〜${total}で指定してください。`);
        }
        const insertAt = afterNumber;
        const duplicates: number[] = [];
        for (let i = 0; i < copyCount; i += 1) duplicates.push(...selected);
        order = [...order.slice(0, insertAt), ...duplicates, ...order.slice(insertAt)];
      } else {
        const duplicates: number[] = [];
        for (let i = 0; i < copyCount; i += 1) duplicates.push(...selected);
        order = insertMode === 'start' ? [...duplicates, ...order] : [...order, ...duplicates];
      }
      if (order.length > 5000) throw new Error('複製後のページ数が多すぎます（5000ページを超えます）。ページ数または複製数を減らしてください。');
      const blob = await assemblePdf(order.map((sourceIndex) => ({ bytes: pdf.bytes, sourceIndex })));
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'duplicated.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify(`ページを複製して${info.pageCount}ページのPDFを作成しました`, 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'ページを複製できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-duplicated.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="ページを複製したいPDFをドラッグ＆ドロップ"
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
        <div className="field">
          <label htmlFor="pdf-dup-pages" className="field-label">
            複製するページ（例: 1,3-4）
          </label>
          <input
            id="pdf-dup-pages"
            className="input input--mono"
            value={pagesInput}
            disabled={processing}
            placeholder="1,3-4"
            onChange={(event) => {
              setPagesInput(event.target.value);
              setResult(null);
            }}
          />
          <p className="field-hint">ページ番号は1から始まります。選択したページの組をまとめて複製します。</p>
        </div>
        <div className="field">
          <label htmlFor="pdf-dup-count" className="field-label">
            複製するセット数（1〜20）
          </label>
          <input
            id="pdf-dup-count"
            type="number"
            className="input"
            min={1}
            max={20}
            value={copies}
            disabled={processing}
            onChange={(event) => {
              setCopies(event.target.value);
              setResult(null);
            }}
          />
          <p className="field-hint">たとえば2ページを2セット複製すると、4ページ追加されます。</p>
        </div>
        <div className="field">
          <span className="field-label">挿入する位置</span>
          <SegmentedControl
            options={[
              { value: 'end', label: '末尾' },
              { value: 'start', label: '先頭' },
              { value: 'after', label: '指定ページの後ろ' },
            ]}
            value={insertMode}
            onChange={(value) => {
              setInsertMode(value as InsertMode);
              setResult(null);
            }}
            ariaLabel="挿入する位置"
          />
        </div>
        {insertMode === 'after' ? (
          <div className="field">
            <label htmlFor="pdf-dup-after" className="field-label">
              挿入先のページ番号
            </label>
            <input
              id="pdf-dup-after"
              type="number"
              className="input"
              min={1}
              max={pdf?.info.pageCount ?? 1}
              value={afterPage}
              disabled={processing}
              onChange={(event) => {
                setAfterPage(event.target.value);
                setResult(null);
              }}
            />
            <p className="field-hint">{pdf ? `1〜${pdf.info.pageCount}のページ番号を指定してください。` : 'PDFを選択すると範囲が表示されます。'}</p>
          </div>
        ) : null}
      </div>

      <RunBar onRun={() => void run()} onReset={reset} runLabel="複製する" loading={processing} disabled={!pdf || loading} />

      {loadError || runError ? <ErrorBanner message={loadError ?? runError ?? ''} /> : null}

      <OutputPanel
        title="複製結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={download}>
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="ページを複製しています…" />
          </div>
        ) : result ? (
          <div className="stack-sm">
            <div className="pdf-stat-grid">
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">元のページ数</span>
                <span className="pdf-stat-value">{pdf?.info.pageCount ?? '—'}ページ</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">複製後のページ数</span>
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
          <Placeholder icon={CopyPlus} title="複製結果がここに表示されます" description="PDFを選択し、複製するページと挿入位置を指定して「複製する」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
