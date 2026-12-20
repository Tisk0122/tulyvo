import { useEffect, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { openPdfJsDocument } from '../lib/pdf';

export interface PdfJsDocumentState {
  doc: PDFDocumentProxy | null;
  loading: boolean;
  error: string | null;
}

export function usePdfJsDocument(bytes: Uint8Array | null): PdfJsDocumentState {
  const [state, setState] = useState<{
    bytes: Uint8Array;
    doc: PDFDocumentProxy | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!bytes) return undefined;
    let active = true;
    let loaded: PDFDocumentProxy | null = null;
    openPdfJsDocument(bytes)
      .then((next) => {
        if (!active) {
          void next.loadingTask.destroy();
          return;
        }
        loaded = next;
        setState({ bytes, doc: next, error: null });
      })
      .catch((caught) => {
        if (!active) return;
        setState({ bytes, doc: null, error: caught instanceof Error ? caught.message : 'PDFを読み込めませんでした。' });
      });
    return () => {
      active = false;
      if (loaded) void loaded.loadingTask.destroy();
    };
  }, [bytes]);

  if (!bytes) return { doc: null, loading: false, error: null };
  if (state && state.bytes === bytes) return { doc: state.doc, loading: false, error: state.error };
  return { doc: null, loading: true, error: null };
}
