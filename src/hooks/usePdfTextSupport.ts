import { useEffect, useMemo, useState } from 'react';
import {
  checkTextSupportWithJapaneseFont,
  hasNonStandardChars,
  validateOverlayTextSupport,
} from '../lib/pdfFont';

export interface PdfTextSupport {
  /** 標準フォントではなく日本語フォント（Noto Sans JP）を使うか */
  usesJapaneseFont: boolean;
  /** 描画できない文字の案内。問題なければ null */
  issue: string | null;
  /** フォントでの対応確認中か */
  checking: boolean;
}

/** テキスト入力中に、日本語フォントでの対応状況を先に案内する。 */
export function usePdfTextSupport(text: string): PdfTextSupport {
  const syncIssue = useMemo(() => validateOverlayTextSupport(text), [text]);
  const usesJapaneseFont = useMemo(() => hasNonStandardChars(text), [text]);
  const [checked, setChecked] = useState<{ text: string; issue: string | null } | null>(null);

  useEffect(() => {
    if (!usesJapaneseFont || syncIssue || !text.trim()) return undefined;
    let active = true;
    const timer = window.setTimeout(() => {
      checkTextSupportWithJapaneseFont(text)
        .then((issue) => {
          if (active) setChecked({ text, issue });
        })
        .catch((caught: unknown) => {
          if (active) {
            setChecked({ text, issue: caught instanceof Error ? caught.message : '文字の対応を確認できませんでした。' });
          }
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [text, usesJapaneseFont, syncIssue]);

  const asyncIssue = checked && checked.text === text ? checked.issue : null;
  const checking = usesJapaneseFont && !syncIssue && text.trim().length > 0 && (!checked || checked.text !== text);
  return { usesJapaneseFont, issue: syncIssue ?? asyncIssue, checking };
}
