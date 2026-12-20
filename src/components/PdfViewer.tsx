import { ChevronLeft, ChevronRight, Maximize2, Minimize2, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { limitPdfRenderScale } from '../lib/pdf';
import { clampNumber, normalizeRotation } from '../lib/pdfRanges';
import { Spinner } from './ui';

interface PdfPageCanvasProps {
  doc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  rotationDelta?: number;
  className?: string;
  /** 表示上の拡大率。指定すると描画解像度と別にCSSサイズを合わせる（滑らかなズーム用） */
  cssScale?: number;
}

export function PdfPageCanvas({ doc, pageNumber, scale, rotationDelta = 0, className = '', cssScale }: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cssScaleRef = useRef(cssScale);
  const renderScaleRef = useRef(0);

  // 拡大率が変わったときは、再描画を待たずにCSSサイズだけ先に更新する
  useEffect(() => {
    cssScaleRef.current = cssScale;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (cssScale === undefined || renderScaleRef.current <= 0 || canvas.width <= 1) {
      if (cssScale === undefined) {
        canvas.style.width = '';
        canvas.style.height = '';
      }
      return;
    }
    const ratio = cssScale / renderScaleRef.current;
    canvas.style.width = `${Math.max(1, Math.round(canvas.width * ratio))}px`;
    canvas.style.height = `${Math.max(1, Math.round(canvas.height * ratio))}px`;
  }, [cssScale]);

  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    let page: PDFPageProxy | null = null;
    const run = async () => {
      try {
        page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const rotation = normalizeRotation((page.rotate ?? 0) + rotationDelta);
        const base = page.getViewport({ scale: 1, rotation });
        const safeScale = limitPdfRenderScale(base.width, base.height, scale);
        const viewport = page.getViewport({ scale: safeScale, rotation });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const width = Math.max(1, Math.floor(viewport.width));
        const height = Math.max(1, Math.floor(viewport.height));
        // オフスクリーンに描画してから差し替え、再描画中のちらつきを防ぐ
        const buffer = document.createElement('canvas');
        buffer.width = width;
        buffer.height = height;
        const context = buffer.getContext('2d');
        if (!context) return;
        const renderTask = page.render({ canvas: buffer, canvasContext: context, viewport });
        task = renderTask;
        await renderTask.promise;
        if (cancelled) return;
        canvas.width = width;
        canvas.height = height;
        const displayContext = canvas.getContext('2d');
        if (displayContext) displayContext.drawImage(buffer, 0, 0);
        buffer.width = 0;
        buffer.height = 0;
        renderScaleRef.current = safeScale;
        const currentCss = cssScaleRef.current;
        if (currentCss !== undefined) {
          const ratio = currentCss / safeScale;
          canvas.style.width = `${Math.max(1, Math.round(width * ratio))}px`;
          canvas.style.height = `${Math.max(1, Math.round(height * ratio))}px`;
        } else {
          canvas.style.width = '';
          canvas.style.height = '';
        }
      } catch (caught) {
        const name = caught && typeof caught === 'object' && 'name' in caught ? String((caught as { name?: string }).name) : '';
        if (!cancelled && name !== 'RenderingCancelledException') {
          // 描画に失敗したページは空白のままにする
        }
      } finally {
        try {
          page?.cleanup();
        } catch {
          // cleanup済みの場合は無視
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        // 既に終了している場合は無視
      }
    };
  }, [doc, pageNumber, scale, rotationDelta]);

  return <canvas ref={canvasRef} className={`pdf-canvas ${className}`.trim()} aria-label={`ページ ${pageNumber}`} />;
}

interface PdfFitPageProps {
  doc: PDFDocumentProxy | null;
  pageNumber: number;
  rotationDelta?: number;
  className?: string;
}

/** 親の幅に合わせて1ページを描画する（比較プレビュー用） */
export function PdfFitPage({ doc, pageNumber, rotationDelta = 0, className = '' }: PdfFitPageProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!doc) return undefined;
    let active = true;
    const update = async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (!active) return;
        const rotation = normalizeRotation((page.rotate ?? 0) + rotationDelta);
        const base = page.getViewport({ scale: 1, rotation });
        const width = wrapRef.current?.clientWidth || 320;
        setScale(Math.max(0.05, width / Math.max(1, base.width)));
      } catch {
        // ページが取得できない場合はスケールを変えない
      }
    };
    void update();
    const observer = new ResizeObserver(() => {
      void update();
    });
    if (wrapRef.current) observer.observe(wrapRef.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [doc, pageNumber, rotationDelta]);

  return (
    <div ref={wrapRef} className={`pdf-fit-page ${className}`.trim()}>
      {doc ? <PdfPageCanvas doc={doc} pageNumber={pageNumber} scale={scale} rotationDelta={rotationDelta} /> : <div className="pdf-canvas-empty" />}
    </div>
  );
}

interface PdfPagePreviewProps {
  doc: PDFDocumentProxy;
  numPages: number;
  pageNumber: number;
  /** 並び替え後の表示とは別に、PDF.jsから取得する元ページ番号（1始まり） */
  sourcePageNumber?: number;
  onPageChange: (page: number) => void;
  rotationDelta?: number;
  compact?: boolean;
}

export function PdfPagePreview({ doc, numPages, pageNumber, sourcePageNumber, onPageChange, rotationDelta = 0, compact = false }: PdfPagePreviewProps) {
  const docPageNumber = sourcePageNumber ?? pageNumber;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [zoomState, setZoomState] = useState<{ doc: PDFDocumentProxy; value: number } | null>(null);
  const zoom = zoomState && zoomState.doc === doc ? zoomState.value : 1;
  const setZoom = (updater: number | ((value: number) => number)) => {
    setZoomState((prev) => {
      const current = prev && prev.doc === doc ? prev.value : 1;
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { doc, value: next };
    });
  };
  const [fitScale, setFitScale] = useState(1);
  const [pageInputState, setPageInputState] = useState<{ pageNumber: number; value: string } | null>(null);
  const pageInput = pageInputState && pageInputState.pageNumber === pageNumber ? pageInputState.value : String(pageNumber);
  const setPageInput = (value: string) => setPageInputState({ pageNumber, value });
  const [inputErrorState, setInputErrorState] = useState<{ pageNumber: number; message: string } | null>(null);
  const inputError = inputErrorState && inputErrorState.pageNumber === pageNumber ? inputErrorState.message : null;
  const setInputError = (message: string | null) => setInputErrorState(message ? { pageNumber, message } : null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // ズーム操作後に少し待ってから描画解像度を更新する（操作中の引っかかりを減らす）
  const [settledZoomState, setSettledZoomState] = useState<{ doc: PDFDocumentProxy; value: number } | null>(null);
  const settledZoom = settledZoomState && settledZoomState.doc === doc ? settledZoomState.value : 1;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSettledZoomState({ doc, value: zoom });
    }, 140);
    return () => window.clearTimeout(timer);
  }, [doc, zoom]);

  // 表示中ページの幅から「幅に合わせる」倍率を計算する
  useEffect(() => {
    let active = true;
    const update = async () => {
      try {
        const page = await doc.getPage(docPageNumber);
        if (!active) return;
        const rotation = normalizeRotation((page.rotate ?? 0) + rotationDelta);
        const base = page.getViewport({ scale: 1, rotation });
        const width = stageRef.current?.clientWidth || 640;
        setFitScale(clampNumber(width / Math.max(1, base.width), 0.15, 3));
      } catch {
        // 取得できない場合は現在の倍率を維持
      }
    };
    void update();
    const observer = new ResizeObserver(() => {
      void update();
    });
    if (stageRef.current) observer.observe(stageRef.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [doc, docPageNumber, rotationDelta]);

  useEffect(() => {
    const handleChange = () => setIsFullscreen(document.fullscreenElement === wrapperRef.current);
    document.addEventListener('fullscreenchange', handleChange);
    return () => document.removeEventListener('fullscreenchange', handleChange);
  }, []);

  const goTo = useCallback(
    (page: number) => {
      const next = clampNumber(Math.round(page), 1, numPages);
      if (next !== pageNumber) onPageChange(next);
    },
    [numPages, onPageChange, pageNumber],
  );

  const submitPage = () => {
    const value = Number(pageInput.trim());
    if (!Number.isInteger(value) || value < 1 || value > numPages) {
      setInputError(`1〜${numPages}のページ番号を入力してください。`);
      return;
    }
    setInputError(null);
    goTo(value);
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement === wrapperRef.current) {
        await document.exitFullscreen();
      } else {
        await wrapperRef.current?.requestFullscreen();
      }
    } catch {
      // 全画面表示が許可されない環境では何もしない
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault();
      goTo(pageNumber - 1);
    } else if (event.key === 'ArrowRight' || event.key === 'PageDown') {
      event.preventDefault();
      goTo(pageNumber + 1);
    }
  };

  // 表示はCSS拡大率ですぐに反映し、描画解像度は少し遅れて追従させる
  const renderScale = Math.max(0.05, fitScale * settledZoom);
  const displayScale = Math.max(0.05, fitScale * zoom);

  return (
    <div ref={wrapperRef} className={`pdf-preview ${compact ? 'pdf-preview--compact' : ''}`.trim()} onKeyDown={handleKeyDown}>
      <div className="pdf-toolbar">
        <div className="pdf-toolbar-group">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => goTo(pageNumber - 1)} disabled={pageNumber <= 1} aria-label="前のページ" title="前のページ">
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <form
            className="pdf-page-jump"
            onSubmit={(event) => {
              event.preventDefault();
              submitPage();
            }}
          >
            <input
              className={`input pdf-page-input ${inputError ? 'is-invalid' : ''}`.trim()}
              value={pageInput}
              inputMode="numeric"
              aria-label="ページ番号"
              onChange={(event) => {
                setPageInput(event.target.value);
                setInputError(null);
              }}
              onBlur={() => {
                if (pageInput.trim() !== '' && !inputError) submitPage();
              }}
            />
            <span className="pdf-page-total">/ {numPages}</span>
          </form>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => goTo(pageNumber + 1)} disabled={pageNumber >= numPages} aria-label="次のページ" title="次のページ">
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="pdf-toolbar-group">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setZoom((value) => Math.max(0.5, Number((value - 0.25).toFixed(2))))} disabled={zoom <= 0.5} aria-label="縮小" title="縮小">
            <ZoomOut size={16} aria-hidden="true" />
          </button>
          <span className="pdf-zoom-value">{Math.round(zoom * 100)}%</span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setZoom((value) => Math.min(3, Number((value + 0.25).toFixed(2))))} disabled={zoom >= 3} aria-label="拡大" title="拡大">
            <ZoomIn size={16} aria-hidden="true" />
          </button>
          <input
            type="range"
            className="range pdf-zoom-range"
            min={50}
            max={300}
            step={10}
            value={Math.round(zoom * 100)}
            aria-label="拡大率"
            onChange={(event) => setZoom(Number(event.target.value) / 100)}
          />
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setZoom(1)}>
            幅に合わせる
          </button>
          {!compact ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void toggleFullscreen()} aria-label={isFullscreen ? '全画面表示を終了' : '全画面表示'} title={isFullscreen ? '全画面表示を終了' : '全画面表示'}>
              {isFullscreen ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
            </button>
          ) : null}
        </div>
      </div>
      {inputError ? (
        <p className="field-hint field-hint--error pdf-page-input-error" role="alert">
          {inputError}
        </p>
      ) : null}
      <div ref={stageRef} className="pdf-stage">
        <div className="pdf-canvas-wrap">
          <PdfPageCanvas
            doc={doc}
            pageNumber={docPageNumber}
            scale={renderScale}
            cssScale={displayScale}
            rotationDelta={rotationDelta}
          />
        </div>
      </div>
    </div>
  );
}

interface PdfThumbProps {
  doc: PDFDocumentProxy;
  pageNumber: number;
  rotationDelta?: number;
  className?: string;
}

/** 画面内に入ったときだけ描画する遅延サムネイル */
export function PdfThumb({ doc, pageNumber, rotationDelta = 0, className = '' }: PdfThumbProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return undefined;
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    let page: PDFPageProxy | null = null;
    const run = async () => {
      try {
        page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const rotation = normalizeRotation((page.rotate ?? 0) + rotationDelta);
        const base = page.getViewport({ scale: 1, rotation });
        const scale = Math.min(2, 190 / Math.max(1, base.width));
        const viewport = page.getViewport({ scale, rotation });
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const context = canvas.getContext('2d');
        if (!context) return;
        const renderTask = page.render({ canvas, canvasContext: context, viewport });
        task = renderTask;
        await renderTask.promise;
      } catch {
        // サムネイルを描画できない場合は空のままにする
      } finally {
        try {
          page?.cleanup();
        } catch {
          // 無視
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        // 無視
      }
    };
  }, [visible, doc, pageNumber, rotationDelta]);

  return (
    <div ref={wrapRef} className={`pdf-thumb ${className}`.trim()}>
      <canvas ref={canvasRef} aria-label={`ページ${pageNumber}のサムネイル`} />
      {!visible ? <span className="pdf-thumb-skeleton" aria-hidden="true" /> : null}
    </div>
  );
}

export function PdfPreviewLoading({ label = 'プレビューを読み込んでいます…' }: { label?: string }) {
  return (
    <div className="processing-card">
      <Spinner label={label} />
    </div>
  );
}
