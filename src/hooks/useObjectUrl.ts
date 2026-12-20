import { useEffect, useState } from 'react';

/** Blob や File から object URL を作り、不要になったら自動で解放する */
export function useObjectUrl(value: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!value) {
      // object URL は外部リソースのため、Blob の変化に合わせて state へ同期する
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUrl(null);
      return;
    }
    const nextUrl = URL.createObjectURL(value);
    setUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [value]);

  return url;
}
