import { Download, FileText, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfDropzone, PdfPageGrid, PdfBytesPreview, type PdfGridItem } from '../components/PdfToolParts';
import {
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  Spinner,
} from '../components/ui';
import { useToast } from '../context/ToastContext';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import {
  assemblePdf,
  blobToBytes,
  destroyPdfJsDocument,
  inspectPdf,
  openPdfFile,
  openPdfJsDocument,
  validatePdfFile,
  type PdfInfo,
} from '../lib/pdf';

interface SourceFile {
  id: string;
  file: File;
  bytes: Uint8Array;
  numPages: number;
  doc: PDFDocumentProxy | null;
}

interface MergePage {
  id: string;
  fileId: string;
  /** 1始まりの元ページ番号 */
  pageNumber: number;
}

interface MergeResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

export default function PdfMergeTool() {
  const [sources, setSources] = useState<SourceFile[]>([]);
  const [pages, setPages] = useState<MergePage[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MergeResult | null>(null);
  const docsRef = useRef<Map<string, PDFDocumentProxy>>(new Map());
  const { notify } = useToast();

  useEffect(
    () => () => {
      docsRef.current.forEach((doc) => destroyPdfJsDocument(doc));
      docsRef.current.clear();
    },
    [],
  );

  const addFiles = async (files: File[]) => {
    setLoadingFiles(true);
    setError(null);
    setResult(null);
    try {
      for (const file of files) {
        const issue = validatePdfFile(file);
        if (issue) {
          setError(`${file.name}: ${issue}`);
          continue;
        }
        let loaded: Awaited<ReturnType<typeof openPdfFile>>;
        try {
          loaded = await openPdfFile(file);
        } catch (caught) {
          setError(`${file.name}: ${caught instanceof Error ? caught.message : 'PDFを読み込めませんでした。'}`);
          continue;
        }
        let jsDoc: PDFDocumentProxy | null = null;
        try {
          jsDoc = await openPdfJsDocument(loaded.bytes);
        } catch {
          jsDoc = null;
        }
        const fileId = `${Date.now()}-${Math.random()}`;
        if (jsDoc) docsRef.current.set(fileId, jsDoc);
        setSources((prev) => [...prev, { id: fileId, file, bytes: loaded.bytes, numPages: loaded.info.pageCount, doc: jsDoc }]);
        setPages((prev) => [
          ...prev,
          ...Array.from({ length: loaded.info.pageCount }, (_, index) => ({
            id: `${fileId}-p${index + 1}`,
            fileId,
            pageNumber: index + 1,
          })),
        ]);
      }
    } finally {
      setLoadingFiles(false);
    }
  };

  const removeSource = (id: string) => {
    const doc = docsRef.current.get(id);
    if (doc) {
      destroyPdfJsDocument(doc);
      docsRef.current.delete(id);
    }
    setSources((prev) => prev.filter((source) => source.id !== id));
    setPages((prev) => prev.filter((page) => page.fileId !== id));
    setResult(null);
  };

  const moveSource = (fileId: string, direction: -1 | 1) => {
    const index = sources.findIndex((source) => source.id === fileId);
    const swapIndex = index + direction;
    if (index < 0 || swapIndex < 0 || swapIndex >= sources.length) return;
    const nextSources = [...sources];
    [nextSources[index], nextSources[swapIndex]] = [nextSources[swapIndex], nextSources[index]];
    setSources(nextSources);
    setPages((prev) => {
      const blocks = new Map<string, MergePage[]>();
      nextSources.forEach((source) => blocks.set(source.id, []));
      prev.forEach((page) => blocks.get(page.fileId)?.push(page));
      return nextSources.flatMap((source) => blocks.get(source.id) ?? []);
    });
    setResult(null);
  };

  const movePage = (from: number, to: number) => {
    setPages((prev) => {
      if (to < 0 || to >= prev.length || from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setResult(null);
  };

  const removePage = (pageId: string) => {
    setPages((prev) => prev.filter((page) => page.id !== pageId));
    setResult(null);
  };

  const sourceMap = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources]);

  const gridItems: PdfGridItem[] = useMemo(
    () =>
      pages.map((page) => {
        const source = sourceMap.get(page.fileId);
        return {
          id: page.id,
          doc: source?.doc ?? null,
          pageNumber: page.pageNumber,
          label: `${page.pageNumber}ページ`,
          sublabel: source?.file.name ?? '',
        };
      }),
    [pages, sourceMap],
  );

  const totalSize = sources.reduce((sum, source) => sum + source.file.size, 0);

  const clearAll = () => {
    docsRef.current.forEach((doc) => destroyPdfJsDocument(doc));
    docsRef.current.clear();
    setSources([]);
    setPages([]);
    setResult(null);
    setError(null);
  };

  const run = async () => {
    if (pages.length === 0) {
      setError('結合するページがありません。PDFを追加してください。');
      return;
    }
    setProcessing(true);
    setError(null);
    setResult(null);
    try {
      const refs = pages.map((page) => {
        const source = sourceMap.get(page.fileId);
        if (!source) throw new Error('元のPDFが見つかりません。ファイルを追加し直してください。');
        return { bytes: source.bytes, sourceIndex: page.pageNumber - 1 };
      });
      const blob = await assemblePdf(refs);
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'merged.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify(`${info.pageCount}ページのPDFを結合しました`, 'success');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'PDFを結合できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!result || !sources[0]) return;
    downloadBlob(result.blob, `${stripExtension(sources[0].file.name)}-merged.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        multiple
        onFiles={(files) => void addFiles(files)}
        onRejected={(message) => setError(message)}
        title="結合したいPDFファイルをドラッグ＆ドロップ"
        disabled={processing || loadingFiles}
      />

      {loadingFiles ? (
        <div className="processing-card">
          <Spinner label="PDFを読み込んでいます…" />
        </div>
      ) : null}

      {sources.length > 0 ? (
        <div className="stack-sm">
          <div className="pdf-file-summary">
            <strong>ファイル {sources.length}件</strong>
            <span>合計 {formatBytes(totalSize)}</span>
            <span className="pdf-file-summary-meta">結合後 {pages.length}ページ</span>
          </div>
          <div className="file-list">
            {sources.map((source, index) => (
              <div key={source.id} className="file-list-item">
                <FileText size={16} aria-hidden="true" />
                <span className="file-list-name">
                  {index + 1}. {source.file.name}
                </span>
                <span className="file-list-meta">
                  {source.numPages}ページ・{formatBytes(source.file.size)}
                </span>
                <span className="pdf-file-actions">
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => moveSource(source.id, -1)} disabled={index === 0 || processing} aria-label={`${source.file.name}を前へ`} title="ファイルを前へ">
                    ↑
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => moveSource(source.id, 1)} disabled={index === sources.length - 1 || processing} aria-label={`${source.file.name}を後ろへ`} title="ファイルを後ろへ">
                    ↓
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => removeSource(source.id)} disabled={processing} aria-label={`${source.file.name}を削除`} title="ファイルを削除">
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {pages.length > 0 ? (
        <div className="stack-sm">
          <div className="pdf-studio-side-head">
            <span className="pdf-studio-side-title">ページの順序（{pages.length}ページ）</span>
            <span className="field-hint">ドラッグ＆ドロップ、または矢印ボタンで順序を変更できます。ページ単位で削除もできます。</span>
          </div>
          <PdfPageGrid items={gridItems} reorderable onMove={movePage} onDelete={removePage} deleteAriaLabel="ページを削除" />
        </div>
      ) : null}

      <RunBar onRun={() => void run()} onReset={clearAll} runLabel="結合する" loading={processing} disabled={pages.length === 0 || loadingFiles} />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="結合結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}>
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="PDFを結合しています…" />
          </div>
        ) : result ? (
          <div className="stack-sm">
            <div className="pdf-stat-grid">
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">結合後のページ数</span>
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
          <Placeholder icon={FileText} title="結合結果がここに表示されます" description="PDFを追加し、ページを並び替えてから「結合する」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
