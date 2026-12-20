import { ChevronLeft, ChevronRight, Eye, FileText, RotateCw, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { validatePdfFile } from '../lib/pdf';
import { usePdfJsDocument } from '../hooks/usePdfJsDocument';
import { PdfFitPage, PdfThumb } from './PdfViewer';
import { ErrorBanner, Spinner } from './ui';

/* -------------------------------------------------------------------------- */
/* PDF dropzone                                                              */
/* -------------------------------------------------------------------------- */

interface PdfDropzoneProps {
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  onRejected?: (message: string) => void;
  title?: string;
  subtitle?: string;
  hint?: string;
  disabled?: boolean;
}

export function PdfDropzone({
  multiple = false,
  onFiles,
  onRejected,
  title = 'PDFファイルをドラッグ＆ドロップ',
  subtitle,
  hint,
  disabled = false,
}: PdfDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);

  const acceptFiles = (list: FileList | File[] | null) => {
    if (!list) return;
    const files = Array.from(list);
    if (files.length === 0) return;
    const accepted: File[] = [];
    let rejection: string | null = null;
    for (const file of files) {
      const issue = validatePdfFile(file);
      if (issue) {
        rejection = `${file.name}: ${issue}`;
        continue;
      }
      accepted.push(file);
      if (!multiple) break;
    }
    if (rejection) onRejected?.(rejection);
    if (accepted.length > 0) onFiles(accepted);
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (disabled) return;
    dragDepth.current += 1;
    if (event.dataTransfer.types.includes('Files')) setDragging(true);
  };
  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
  };
  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };
  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (disabled) return;
    acceptFiles(event.dataTransfer.files);
  };

  return (
    <div
      className={`file-drop ${dragging ? 'is-dragging' : ''}`.trim()}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple={multiple}
        className="file-input"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          acceptFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <button type="button" className="dropzone-trigger" onClick={() => inputRef.current?.click()} disabled={disabled}>
        <span className="dropzone-icon" aria-hidden="true">
          <FileText size={24} />
        </span>
        <span className="dropzone-title">{title}</span>
        <span className="dropzone-subtitle">{subtitle ?? (multiple ? 'またはクリックして複数ファイルを選択' : 'またはクリックしてファイルを選択')}</span>
        <span className="dropzone-hint">{hint ?? (multiple ? 'PDF ／ 複数選択可 ／ 1ファイル150MBまで' : 'PDF ／ 1ファイル ／ 150MBまで')}</span>
      </button>
      {dragging ? (
        <div className="drop-overlay" aria-hidden="true">
          <Upload size={26} />
          <span>ここにドロップして読み込む</span>
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Result / comparison previews                                               */
/* -------------------------------------------------------------------------- */

interface PdfBytesPreviewProps {
  bytes: Uint8Array | null;
  className?: string;
}

export function PdfBytesPreview({ bytes, className = '' }: PdfBytesPreviewProps) {
  const { doc, loading, error } = usePdfJsDocument(bytes);
  const [pageState, setPageState] = useState<{ bytes: Uint8Array; page: number } | null>(null);
  const pageNumber = pageState && pageState.bytes === bytes ? pageState.page : 1;
  const setPageNumber = (page: number) => setPageState({ bytes: bytes ?? new Uint8Array(), page });

  if (!bytes) return null;
  if (loading) {
    return (
      <div className="processing-card">
        <Spinner label="プレビューを読み込んでいます…" />
      </div>
    );
  }
  if (error) return <ErrorBanner message={error} />;
  if (!doc) return null;
  const current = Math.min(pageNumber, doc.numPages);
  return (
    <div className={`pdf-bytes-preview ${className}`.trim()}>
      <div className="pdf-mini-nav">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPageNumber(Math.max(1, current - 1))} disabled={current <= 1} aria-label="前のページ">
          <ChevronLeft size={15} aria-hidden="true" />
        </button>
        <span className="pdf-mini-nav-label">
          ページ {current} / {doc.numPages}
        </span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPageNumber(Math.min(doc.numPages, current + 1))} disabled={current >= doc.numPages} aria-label="次のページ">
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
      <PdfFitPage doc={doc} pageNumber={current} />
    </div>
  );
}

interface PdfComparePreviewProps {
  beforeBytes: Uint8Array | null;
  afterBytes: Uint8Array | null;
  beforeLabel?: string;
  afterLabel?: string;
  pageNumber?: number;
  afterNote?: string;
}

export function PdfComparePreview({
  beforeBytes,
  afterBytes,
  beforeLabel = '編集前',
  afterLabel = '編集後',
  pageNumber = 1,
  afterNote,
}: PdfComparePreviewProps) {
  const before = usePdfJsDocument(beforeBytes);
  const after = usePdfJsDocument(afterBytes);
  const [pageState, setPageState] = useState<{ afterBytes: Uint8Array | null; base: number; page: number } | null>(null);
  const page =
    pageState && pageState.afterBytes === afterBytes && pageState.base === pageNumber ? pageState.page : pageNumber;
  const setPage = (next: number) => setPageState({ afterBytes, base: pageNumber, page: next });

  const afterCurrent = after.doc ? Math.min(Math.max(1, page), after.doc.numPages) : 1;
  const beforeCurrent = before.doc ? Math.min(Math.max(1, afterCurrent), before.doc.numPages) : 1;
  const totalPages = after.doc?.numPages ?? before.doc?.numPages ?? 0;

  return (
    <div className="pdf-compare-wrap">
      {totalPages > 1 ? (
        <div className="pdf-mini-nav">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPage(Math.max(1, afterCurrent - 1))} disabled={afterCurrent <= 1} aria-label="比較プレビューの前のページ">
            <ChevronLeft size={15} aria-hidden="true" />
          </button>
          <span className="pdf-mini-nav-label">
            ページ {afterCurrent} / {totalPages}
          </span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPage(Math.min(totalPages, afterCurrent + 1))} disabled={afterCurrent >= totalPages} aria-label="比較プレビューの次のページ">
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <div className="pdf-compare-grid">
        <figure className="pdf-compare-card">
          <figcaption className="pdf-compare-caption">
            <span className="pdf-compare-label">{beforeLabel}</span>
            {before.doc ? <span className="pdf-compare-meta">{beforeCurrent} / {before.doc.numPages} ページ</span> : null}
          </figcaption>
          {before.loading ? (
            <div className="processing-card"><Spinner label="読み込んでいます…" /></div>
          ) : before.error ? (
            <ErrorBanner message={before.error} />
          ) : before.doc && beforeBytes ? (
            <PdfFitPage doc={before.doc} pageNumber={beforeCurrent} />
          ) : (
            <div className="pdf-compare-empty">PDFを選択するとプレビューが表示されます。</div>
          )}
        </figure>
        <figure className="pdf-compare-card">
          <figcaption className="pdf-compare-caption">
            <span className="pdf-compare-label pdf-compare-label--after">{afterLabel}</span>
            {afterNote ? <span className="pdf-compare-meta">{afterNote}</span> : null}
          </figcaption>
          {after.loading ? (
            <div className="processing-card"><Spinner label="読み込んでいます…" /></div>
          ) : after.error ? (
            <ErrorBanner message={after.error} />
          ) : after.doc && afterBytes ? (
            <PdfFitPage doc={after.doc} pageNumber={afterCurrent} />
          ) : (
            <div className="pdf-compare-empty">実行すると編集後のプレビューが表示されます。</div>
          )}
        </figure>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Page thumbnail grid with selection / reorder / rotate / delete             */
/* -------------------------------------------------------------------------- */

export interface PdfGridItem {
  id: string;
  doc: PDFDocumentProxy | null;
  /** 元PDF内の1始まりのページ番号 */
  pageNumber: number;
  rotationDelta?: number;
  label: string;
  sublabel?: string;
}

interface PdfPageGridProps {
  items: PdfGridItem[];
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  selectAriaLabel?: string;
  reorderable?: boolean;
  onMove?: (fromIndex: number, toIndex: number) => void;
  onDelete?: (id: string) => void;
  onRotate?: (id: string) => void;
  onView?: (id: string) => void;
  rotateAriaLabel?: string;
  deleteAriaLabel?: string;
  tone?: (item: PdfGridItem) => 'default' | 'selected' | 'danger';
}

export function PdfPageGrid({
  items,
  selectedIds,
  onToggleSelect,
  selectAriaLabel = 'ページを選択',
  reorderable = false,
  onMove,
  onDelete,
  onRotate,
  onView,
  rotateAriaLabel = 'ページを回転',
  deleteAriaLabel = 'ページを削除',
  tone,
}: PdfPageGridProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const PAGE_BATCH = 48;
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH);
  const sentinelRef = useRef<HTMLButtonElement>(null);

  // ページ数が多いPDFでも一度に大量のカードを描画しないよう、少しずつ表示する
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((count) => Math.min(items.length, count + PAGE_BATCH));
        }
      },
      { rootMargin: '240px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [items.length]);

  if (items.length === 0) {
    return <p className="tool-note">ページがありません。</p>;
  }

  const shownItems = items.slice(0, visibleCount);

  return (
    <div className="pdf-page-grid" role="list">
      {shownItems.map((item, index) => {
        const selected = selectedIds?.has(item.id) ?? false;
        const cardTone = tone?.(item) ?? 'default';
        const highlighted = selected || cardTone === 'selected';
        return (
          <div
            key={item.id}
            role="listitem"
            className={`pdf-page-card ${highlighted ? 'is-selected' : ''} ${cardTone === 'danger' && selected ? 'is-danger' : ''} ${dropIndex === index && dragIndex !== null && dragIndex !== index ? 'is-drop-target' : ''}`.trim()}
            draggable={reorderable && Boolean(onMove)}
            onDragStart={(event) => {
              if (!reorderable) return;
              setDragIndex(index);
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', String(index));
            }}
            onDragOver={(event) => {
              if (!reorderable || dragIndex === null) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              setDropIndex(index);
            }}
            onDrop={(event) => {
              if (!reorderable || dragIndex === null) return;
              event.preventDefault();
              if (dragIndex !== index) onMove?.(dragIndex, index);
              setDragIndex(null);
              setDropIndex(null);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setDropIndex(null);
            }}
          >
            <button
              type="button"
              className={`pdf-thumb-button ${selected ? 'is-selected' : ''}`.trim()}
              onClick={() => onToggleSelect?.(item.id)}
              disabled={!onToggleSelect}
              aria-pressed={onToggleSelect ? selected : undefined}
              aria-label={`${item.label} ${selectAriaLabel}`}
            >
              {item.doc ? (
                <PdfThumb doc={item.doc} pageNumber={item.pageNumber} rotationDelta={item.rotationDelta ?? 0} />
              ) : (
                <span className="pdf-thumb-skeleton" aria-hidden="true" />
              )}
              {onToggleSelect ? <span className={`pdf-select-dot ${selected ? 'is-on' : ''}`.trim()} aria-hidden="true" /> : null}
            </button>
            <div className="pdf-page-card-meta">
              <span className="pdf-page-card-label">{item.label}</span>
              {item.sublabel ? <span className="pdf-page-card-sub">{item.sublabel}</span> : null}
            </div>
            {(reorderable && onMove) || onRotate || onDelete || onView ? (
              <div className="pdf-page-card-actions">
                {onView ? (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => onView(item.id)} aria-label={`${item.label}を表示`} title="ページを表示">
                    <Eye size={14} aria-hidden="true" />
                  </button>
                ) : null}
                {reorderable && onMove ? (
                  <>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => onMove(index, index - 1)} disabled={index === 0} aria-label={`${item.label}を前へ移動`} title="前へ移動">
                      <ChevronLeft size={14} aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => onMove(index, index + 1)} disabled={index === items.length - 1} aria-label={`${item.label}を後ろへ移動`} title="後ろへ移動">
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </>
                ) : null}
                {onRotate ? (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => onRotate(item.id)} aria-label={`${rotateAriaLabel}: ${item.label}`} title={rotateAriaLabel}>
                    <RotateCw size={14} aria-hidden="true" />
                  </button>
                ) : null}
                {onDelete ? (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => onDelete(item.id)} aria-label={`${deleteAriaLabel}: ${item.label}`} title={deleteAriaLabel}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
      {items.length > shownItems.length ? (
        <div className="pdf-page-grid-more">
          <button
            ref={sentinelRef}
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setVisibleCount((count) => Math.min(items.length, count + PAGE_BATCH))}
          >
            さらに表示（残り {items.length - shownItems.length} ページ）
          </button>
        </div>
      ) : null}
    </div>
  );
}
