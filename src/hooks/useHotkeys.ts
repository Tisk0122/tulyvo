import { useEffect, useRef } from 'react';

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform);

/** Ctrl / ⌘ + Enter で実行するショートカット */
export function useRunHotkey(onRun: (() => void) | undefined, enabled = true): void {
  const callbackRef = useRef(onRun);

  useEffect(() => {
    callbackRef.current = onRun;
  }, [onRun]);

  useEffect(() => {
    if (!enabled) return;
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        callbackRef.current?.();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [enabled]);
}
