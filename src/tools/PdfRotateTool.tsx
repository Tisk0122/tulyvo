import { Download } from 'lucide-react';
import { useState } from 'react';
import { PdfComparePreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { blobToBytes, rotatePdfPages, type PdfInfo } from '../lib/pdf';
import { selectionForMode, type PageSelectionMode } from '../lib/pdfRanges';

interface RotateResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

export default function PdfRotateTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [angle, setAngle] = useState<'90' | '180' | '270'>('90');
  const [scope, setScope] = useState<PageSelectionMode>('all');
  const [customInput, setCustomInput] = useState('1');
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<RotateResult | null>(null);
  const { notify } = useToast();

  const handleFiles = async (files: File[]) => {
    setRunError(null);
    setResult(null);
    await load(files[0]);
  };

  const reset = () => {
    clear();
    setAngle('90');
    setScope('all');
    setCustomInput('1');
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
      const indices = selectionForMode(scope, pdf.info.pageCount, customInput);
      if (indices.length === 0) throw new Error('回転するページがありません。');
      const blob = await rotatePdfPages(pdf.bytes, indices, Number(angle));
      const bytes = await blobToBytes(blob);
      setResult({
        blob,
        bytes,
        info: { ...pdf.info, fileSize: blob.size, fileName: `${stripExtension(pdf.file.name)}-rotated.pdf` },
      });
      notify(`${indices.length}ページを回転しました`, 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'PDFを回転できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-rotated.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="回転したいPDFをドラッグ＆ドロップ"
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
          <span className="field-label">回転角度（右回り）</span>
          <SegmentedControl
            options={[
              { value: '90', label: '90°' },
              { value: '180', label: '180°' },
              { value: '270', label: '270°' },
            ]}
            value={angle}
            onChange={(value) => {
              setAngle(value as typeof angle);
              setResult(null);
            }}
            ariaLabel="回転角度"
          />
        </div>
        <div className="field">
          <span className="field-label">対象ページ</span>
          <SegmentedControl
            options={[
              { value: 'all', label: 'すべて' },
              { value: 'odd', label: '奇数' },
              { value: 'even', label: '偶数' },
              { value: 'custom', label: 'ページ指定' },
            ]}
            value={scope}
            onChange={(value) => {
              setScope(value as PageSelectionMode);
              setResult(null);
            }}
            ariaLabel="対象ページ"
          />
        </div>
        {scope === 'custom' ? (
          <div className="field">
            <label htmlFor="pdf-rotate-pages" className="field-label">
              回転するページ（例: 1-3,5）
            </label>
            <input
              id="pdf-rotate-pages"
              className="input input--mono"
              value={customInput}
              disabled={processing}
              placeholder="1-3,5"
              onChange={(event) => {
                setCustomInput(event.target.value);
                setResult(null);
              }}
            />
            <p className="field-hint">ページ番号は1から始まります。カンマ区切りで指定してください。</p>
          </div>
        ) : null}
      </div>

      <RunBar onRun={() => void run()} onReset={reset} runLabel="回転する" loading={processing} disabled={!pdf || loading} />

      {loadError || runError ? <ErrorBanner message={loadError ?? runError ?? ''} /> : null}

      <OutputPanel
        title="回転結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={download}>
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="PDFを回転しています…" />
          </div>
        ) : (
          <PdfComparePreview
            beforeBytes={pdf?.bytes ?? null}
            afterBytes={result?.bytes ?? null}
            afterLabel="回転後"
            afterNote={result ? `${formatBytes(result.blob.size)}` : undefined}
          />
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
