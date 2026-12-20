import { Download, Eye, EyeOff, RotateCcw, RotateCw, Save, SquareDashedMousePointer, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { PdfDropzone, PdfPageGrid, PdfBytesPreview, type PdfGridItem } from '../components/PdfToolParts';
import { PdfPagePreview, PdfPreviewLoading } from '../components/PdfViewer';
import { ErrorBanner, OutputPanel, RunBar, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { usePdfJsDocument } from '../hooks/usePdfJsDocument';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { assemblePdf, blobToBytes, inspectPdf, type PdfInfo } from '../lib/pdf';
import { normalizeRotation } from '../lib/pdfRanges';

interface EditorPage {
  id: string;
  sourceIndex: number;
  rotationDelta: number;
}

interface PreviewResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

export default function PdfPreviewTool() {
  const { pdf, loading: loadingFile, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const { doc: jsDoc, loading: loadingDoc, error: docError } = usePdfJsDocument(pdf?.bytes ?? null);
  const [order, setOrder] = useState<EditorPage[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [sideOpen, setSideOpen] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<PreviewResult | null>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const { notify } = useToast();

  const handleFiles = async (files: File[]) => {
    setRunError(null);
    setResult(null);
    setOrder([]);
    setCurrentId(null);
    setSelectedIds(new Set());
    const loaded = await load(files[0]);
    if (loaded) {
      const initial = Array.from({ length: loaded.info.pageCount }, (_, index) => ({
        id: `p-${index + 1}`,
        sourceIndex: index,
        rotationDelta: 0,
      }));
      setOrder(initial);
      setCurrentId(initial[0]?.id ?? null);
      setSelectedIds(new Set());
      setSideOpen(true);
    }
  };

  const totalSourcePages = pdf?.info.pageCount ?? 0;
  const edited = useMemo(() => {
    if (order.length !== totalSourcePages) return true;
    return order.some((page, index) => page.sourceIndex !== index || page.rotationDelta !== 0);
  }, [order, totalSourcePages]);

  const gridItems: PdfGridItem[] = useMemo(
    () =>
      order.map((page, index) => ({
        id: page.id,
        doc: jsDoc,
        pageNumber: page.sourceIndex + 1,
        rotationDelta: page.rotationDelta,
        label: `${index + 1}ページ目`,
        sublabel: page.sourceIndex !== index ? `元の${page.sourceIndex + 1}ページ` : undefined,
      })),
    [order, jsDoc],
  );

  const currentIndex = Math.max(0, order.findIndex((page) => page.id === currentId));
  const currentPage = order[currentIndex];

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set(order.map((page) => page.id)));
  const clearSelection = () => setSelectedIds(new Set());

  const rotateIds = (ids: Set<string>, delta: number) => {
    if (ids.size === 0) {
      setRunError('回転するページを選択してください。');
      return;
    }
    setOrder((prev) => prev.map((page) => (ids.has(page.id) ? { ...page, rotationDelta: normalizeRotation(page.rotationDelta + delta) } : page)));
    setResult(null);
    setRunError(null);
  };

  const deleteSelected = () => {
    if (selectedIds.size === 0) {
      setRunError('削除するページを選択してください。');
      return;
    }
    const remaining = order.filter((page) => !selectedIds.has(page.id));
    if (remaining.length === 0) {
      setRunError('すべてのページは削除できません。1ページ以上残してください。');
      return;
    }
    const removedCurrent = currentId ? selectedIds.has(currentId) : false;
    setOrder(remaining);
    setSelectedIds(new Set());
    setResult(null);
    setRunError(null);
    if (removedCurrent) setCurrentId(remaining[Math.min(currentIndex, remaining.length - 1)]?.id ?? null);
  };

  const movePage = (from: number, to: number) => {
    setOrder((prev) => {
      if (to < 0 || to >= prev.length || from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setResult(null);
  };

  const viewPage = (id: string) => {
    setCurrentId(id);
    if (!sideOpen) setSideOpen(true);
  };

  const reset = () => {
    clear();
    setOrder([]);
    setSelectedIds(new Set());
    setCurrentId(null);
    setSideOpen(true);
    setRunError(null);
    setResult(null);
  };

  const run = async () => {
    if (!pdf || order.length === 0) {
      setRunError('PDFファイルを選択してください。');
      return;
    }
    setProcessing(true);
    setRunError(null);
    setResult(null);
    try {
      const blob = await assemblePdf(
        order.map((page) => ({ bytes: pdf.bytes, sourceIndex: page.sourceIndex, rotationDelta: page.rotationDelta })),
      );
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'edited.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify('編集内容をPDFに反映しました', 'success');
      window.setTimeout(() => outputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 100);
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'PDFを編集できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-edited.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  const busy = loadingFile || loadingDoc;

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="プレビュー・編集したいPDFをドラッグ＆ドロップ"
        disabled={processing || busy}
      />

      {pdf ? (
        <div className="pdf-file-summary">
          <strong>{pdf.file.name}</strong>
          <span>{pdf.info.pageCount}ページ</span>
          <span className="pdf-file-summary-meta">{formatBytes(pdf.file.size)}</span>
          <span className="field-meta">{edited ? `編集中（現在 ${order.length}ページ）` : '未編集'}</span>
        </div>
      ) : null}

      {loadError || docError ? <ErrorBanner message={loadError ?? docError ?? ''} /> : null}

      {busy ? (
        <PdfPreviewLoading label="PDFを読み込んでいます…" />
      ) : pdf && jsDoc && currentPage ? (
        <>
          <div className={`pdf-studio ${sideOpen ? '' : 'is-side-collapsed'}`.trim()}>
            <div className="stack-sm">
              <PdfPagePreview
                doc={jsDoc}
                numPages={order.length}
                pageNumber={currentIndex + 1}
                sourcePageNumber={currentPage.sourceIndex + 1}
                rotationDelta={currentPage.rotationDelta}
                onPageChange={(page) => {
                  const next = order[page - 1];
                  if (next) setCurrentId(next.id);
                }}
              />
              <div className="pdf-studio-side-head">
                <span className="field-hint">
                  ページ {currentIndex + 1} / {order.length}
                  {currentPage.rotationDelta !== 0 ? `・右に${currentPage.rotationDelta}°回転` : ''}
                </span>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => setSideOpen((value) => !value)} aria-expanded={sideOpen}>
                  {sideOpen ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                  {sideOpen ? 'ページ一覧を隠す' : 'ページ一覧を表示'}
                </button>
              </div>
            </div>

            {sideOpen ? (
              <aside className="pdf-studio-side" aria-label="ページ一覧と編集">
                <div className="pdf-studio-side-head">
                  <span className="pdf-studio-side-title">ページ一覧（{order.length}）</span>
                  <span className="field-meta">選択 {selectedIds.size}ページ</span>
                </div>
                <div className="pdf-studio-side-tools">
                  <button type="button" className="chip-btn" onClick={selectAll}>すべて選択</button>
                  <button type="button" className="chip-btn" onClick={clearSelection} disabled={selectedIds.size === 0}>
                    <SquareDashedMousePointer size={13} aria-hidden="true" />
                    選択解除
                  </button>
                  <button type="button" className="chip-btn" onClick={() => rotateIds(selectedIds, 90)} disabled={selectedIds.size === 0}>
                    <RotateCw size={13} aria-hidden="true" />
                    右回転
                  </button>
                  <button type="button" className="chip-btn" onClick={() => rotateIds(selectedIds, 270)} disabled={selectedIds.size === 0}>
                    <RotateCcw size={13} aria-hidden="true" />
                    左回転
                  </button>
                  <button type="button" className="chip-btn" onClick={deleteSelected} disabled={selectedIds.size === 0}>
                    <Trash2 size={13} aria-hidden="true" />
                    削除
                  </button>
                </div>
                <PdfPageGrid
                  items={gridItems}
                  selectedIds={selectedIds}
                  onToggleSelect={toggleSelect}
                  selectAriaLabel="を選択"
                  reorderable
                  onMove={movePage}
                  onView={viewPage}
                  tone={(item) => (item.id === currentPage.id ? 'selected' : 'default')}
                />
                <p className="field-hint">カードをドラッグ＆ドロップすると並び替えられます。目アイコンでそのページを表示します。</p>
              </aside>
            ) : null}
          </div>

          <RunBar
            onRun={() => void run()}
            onReset={reset}
            runLabel="編集を適用してPDFを保存"
            loading={processing}
            disabled={order.length === 0}
          />
        </>
      ) : null}

      {runError ? <ErrorBanner message={runError} /> : null}

      <div ref={outputRef}>
        <OutputPanel
          title="編集結果"
          actions={
            <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={download}>
              <Download size={15} aria-hidden="true" />
              ダウンロード
            </button>
          }
        >
          {!pdf && !busy ? (
            <div className="pdf-compare-empty">PDFを選択すると、ここにページ一覧とプレビューが表示されます。</div>
          ) : processing ? (
            <div className="processing-card">
              <Spinner label="編集内容をPDFに反映しています…" />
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
              </div>
              <PdfBytesPreview bytes={result.bytes} />
            </div>
          ) : (
            <div className="pdf-compare-empty">
              <Save size={16} aria-hidden="true" style={{ marginRight: 6 }} />
              削除・回転・並び替えを反映するには「編集を適用してPDFを保存」を押してください。
            </div>
          )}
        </OutputPanel>
      </div>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。編集に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
