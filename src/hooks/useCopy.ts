import { useCallback } from 'react';
import { useToast } from '../context/ToastContext';
import { copyToClipboard } from '../lib/clipboard';

/** クリップボードへコピーし、成否を通知する */
export function useCopy(): (text: string, successMessage?: string) => Promise<boolean> {
  const { notify } = useToast();

  return useCallback(
    async (text: string, successMessage = 'コピーしました') => {
      try {
        await copyToClipboard(text);
        notify(successMessage, 'success');
        return true;
      } catch (error) {
        notify(error instanceof Error ? error.message : 'コピーできませんでした。', 'error');
        return false;
      }
    },
    [notify],
  );
}
