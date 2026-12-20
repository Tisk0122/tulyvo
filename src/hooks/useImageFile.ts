import { useCallback, useEffect, useRef, useState } from 'react';
import { decodeImageFile, type DecodedImage } from '../lib/image';
import { useObjectUrl } from './useObjectUrl';

export interface ImageDimensions {
  width: number;
  height: number;
}

/**
 * 画像ファイルの選択・デコード・プレビュー URL・後始末をまとめて扱う。
 * デコード済みの画像は ref に保持し、ファイル変更やアンマウント時に解放する。
 */
export function useImageFile() {
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<ImageDimensions | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const decodedRef = useRef<DecodedImage | null>(null);
  const requestRef = useRef(0);
  const previewUrl = useObjectUrl(file);

  const closeDecoded = useCallback(() => {
    decodedRef.current?.close();
    decodedRef.current = null;
  }, []);

  const clearFile = useCallback(() => {
    requestRef.current += 1;
    closeDecoded();
    setFile(null);
    setMeta(null);
    setBusy(false);
    setLoadError(null);
  }, [closeDecoded]);

  const selectFile = useCallback(
    async (next: File) => {
      requestRef.current += 1;
      const requestId = requestRef.current;
      closeDecoded();
      setFile(next);
      setMeta(null);
      setLoadError(null);
      setBusy(true);

      try {
        const decoded = await decodeImageFile(next);
        if (requestRef.current !== requestId) {
          decoded.close();
          return;
        }
        decodedRef.current = decoded;
        setMeta({ width: decoded.width, height: decoded.height });
      } catch (caught) {
        if (requestRef.current === requestId) {
          setLoadError(caught instanceof Error ? caught.message : '画像を読み込めませんでした。');
          setFile(null);
          setMeta(null);
        }
      } finally {
        if (requestRef.current === requestId) setBusy(false);
      }
    },
    [closeDecoded],
  );

  useEffect(
    () => () => {
      requestRef.current += 1;
      decodedRef.current?.close();
      decodedRef.current = null;
    },
    [],
  );

  const getDecoded = useCallback(() => decodedRef.current, []);

  return {
    file,
    previewUrl,
    meta,
    busy,
    loadError,
    setLoadError,
    selectFile,
    clearFile,
    getDecoded,
  };
}
