import { ArrowDownUp, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PdfBytesPreview, PdfDropzone, PdfPageGrid, type PdfGridItem } from '../components/PdfToolParts';
import { usePdfJsDocument } from '../hooks/usePdfJsDocument';
import {
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  Spinner,
} from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { assemblePdf, blobToBytes, inspectPdf, type PdfInfo } from '../lib/pdf';

interface ReorderResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

export default function PdfReorderTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const { doc } = usePdfJsDocument(pdf?.bytes ?? null);
  const [order, setOrder] = useState<number[]>([]);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<ReorderResult | null>(null);
  const { notify } = useToast();

  const handleFiles = async (files: File[]) => {
    setRunError(null);
    setResult(null);
    setOrder([]);
    const loaded = await load(files[0]);
    if (loaded) {
      setOrder(Array.from({ length: loaded.info.pageCount }, (_, index) => index));
    }
  };

  const gridItems: PdfGridItem[] = useMemo(() => {
    if (!pdf) return [];
    return order.map((sourceIndex, position) => ({
      id: `order-${sourceIndex}`,
      doc,
      pageNumber: sourceIndex + 1,
      label: `${position + 1}ページ目`,
      sublabel: sourceIndex !== position ? `元の${sourceIndex + 1}ページ` : undefined,
    }));
  }, [order, doc, pdf]);

  const move = (from: number, to: number) => {
    setOrder((prev) => {
      if (to < 0 || to >= prev.length || from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setResult(null);
  };

  const reset = () => {
    clear();
    setOrder([]);
    setRunError(null);
    setResult(null);
  };

  const isOriginalOrder = order.every((value, index) => value === index);

  const run = async () => {
    if (!pdf || order.length === 0) {
      setRunError('PDFファイルを選択してください。');
      return;
    }
    setProcessing(true);
    setRunError(null);
    setResult(null);
    try {
      const blob = await assemblePdf(order.map((sourceIndex) => ({ bytes: pdf.bytes, sourceIndex })));
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'reordered.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify('ページを並び替えてPDFを作成しました', 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'ページを並び替えできませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-reordered.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="ページを並び替えたいPDFをドラッグ＆ドロップ"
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
          <div className="pdf-range-row">
            <button type="button" className="chip-btn" onClick={() => { setOrder((prev) => [...prev].reverse()); setResult(null); }} disabled={processing}>
              逆順にする
            </button>
            <button type="button" className="chip-btn" onClick={() => { setOrder(Array.from({ length: pdf.info.pageCount }, (_, index) => index)); setResult(null); }} disabled={processing || isOriginalOrder}>
              元の順序に戻す
            </button>
            <span className="field-meta">{isOriginalOrder ? '元の順序のままです' : '並び替え済み'}</span>
          </div>
          <div className="pdf-studio-side-head">
            <span className="pdf-studio-side-title">ページの並び順</span>
            <span className="field-hint">カードをドラッグ＆ドロップするか、←→ボタンで順序を変更します。</span>
          </div>
          <PdfPageGrid items={gridItems} reorderable onMove={move} />
        </>
      ) : null}

      <RunBar onRun={() => void run()} onReset={reset} runLabel="この順序で保存" loading={processing} disabled={!pdf || loading || order.length === 0} />

      {loadError || runError ? <ErrorBanner message={loadError ?? runError ?? ''} /> : null}

      <OutputPanel
        title="並び替え結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={download}>
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="PDFを作成しています…" />
          </div>
        ) : result ? (
          <div className="stack-sm">
            <p className="tool-note">並び替えたPDFをダウンロードできます（{result.info.pageCount}ページ・{formatBytes(result.blob.size)}）。</p>
            <PdfBytesPreview bytes={result.bytes} />
          </div>
        ) : (
          <Placeholder icon={ArrowDownUp} title="並び替え結果がここに表示されます" description="PDFを選択し、ページの順序を変更して「この順序で保存」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
