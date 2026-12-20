import { useCallback, useRef, useState } from 'react';
import { openPdfFile, type PdfInfo } from '../lib/pdf';

export interface LoadedPdf {
  file: File;
  bytes: Uint8Array;
  info: PdfInfo;
}

export function usePdfFile() {
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async (file: File): Promise<LoadedPdf | null> => {
    requestRef.current += 1;
    const requestId = requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const { bytes, info } = await openPdfFile(file);
      if (requestRef.current !== requestId) return null;
      const loaded: LoadedPdf = { file, bytes, info };
      setPdf(loaded);
      return loaded;
    } catch (caught) {
      if (requestRef.current !== requestId) return null;
      setPdf(null);
      setError(caught instanceof Error ? caught.message : 'PDFを読み込めませんでした。');
      return null;
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, []);

  const clear = useCallback(() => {
    requestRef.current += 1;
    setPdf(null);
    setError(null);
    setLoading(false);
  }, []);

  return { pdf, loading, error, setError, load, clear };
}
