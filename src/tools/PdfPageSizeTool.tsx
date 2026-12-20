import { Download, FileCog } from 'lucide-react';
import { useState } from 'react';
import { PdfComparePreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { adjustPdfPageLayout, blobToBytes, inspectPdf, type PageLayoutOptions, type PdfInfo } from '../lib/pdf';

type Target = PageLayoutOptions['target'];
type Orientation = PageLayoutOptions['orientation'];

interface LayoutResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

export default function PdfPageSizeTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [target, setTarget] = useState<Target>('keep');
  const [orientation, setOrientation] = useState<Orientation>('auto');
  const [marginMm, setMarginMm] = useState('10');
  const [customWidth, setCustomWidth] = useState('210');
  const [customHeight, setCustomHeight] = useState('297');
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<LayoutResult | null>(null);
  const { notify } = useToast();

  const handleFiles = async (files: File[]) => {
    setRunError(null);
    setResult(null);
    await load(files[0]);
  };

  const reset = () => {
    clear();
    setTarget('keep');
    setOrientation('auto');
    setMarginMm('10');
    setCustomWidth('210');
    setCustomHeight('297');
    setRunError(null);
    setResult(null);
  };

  const run = async () => {
    if (!pdf) {
      setRunError('PDFファイルを選択してください。');
      return;
    }
    setProcessing(true);
    setRunError(null);
    setResult(null);
    try {
      const margin = Number(marginMm);
      if (!Number.isFinite(margin) || margin < 0 || margin > 200) throw new Error('余白は0〜200mmの数値で指定してください。');
      const blob = await adjustPdfPageLayout(pdf.bytes, {
        target,
        orientation,
        marginMm: margin,
        customWidthMm: Number(customWidth),
        customHeightMm: Number(customHeight),
      });
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'layout.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify('ページサイズ・余白を調整しました', 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'ページサイズを調整できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-layout.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="余白・ページサイズを調整したいPDFをドラッグ＆ドロップ"
        disabled={processing || loading}
      />

      {pdf ? (
        <div className="pdf-file-summary">
          <strong>{pdf.file.name}</strong>
          <span>{pdf.info.pageCount}ページ</span>
          <span className="pdf-file-summary-meta">{formatBytes(pdf.file.size)}</span>
        </div>
      ) : null}

      <div className="options-grid">
        <div className="field">
          <span className="field-label">調整する内容</span>
          <SegmentedControl
            options={[
              { value: 'keep', label: '余白のみ' },
              { value: 'a4', label: 'A4' },
              { value: 'letter', label: 'Letter' },
              { value: 'custom', label: 'カスタム' },
            ]}
            value={target}
            onChange={(value) => {
              setTarget(value as Target);
              setResult(null);
            }}
            ariaLabel="調整する内容"
          />
          <p className="field-hint">
            「余白のみ」は元のページサイズを保ったまま余白を追加します。A4・Letter・カスタムでは、内容全体が収まるように縮小・配置します。
          </p>
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="pdf-layout-margin" className="field-label">
              余白
            </label>
            <span className="field-value">mm</span>
          </div>
          <input
            id="pdf-layout-margin"
            type="number"
            className="input"
            min={0}
            max={200}
            step={1}
            value={marginMm}
            disabled={processing}
            onChange={(event) => {
              setMarginMm(event.target.value);
              setResult(null);
            }}
          />
          <p className="field-hint">上下左右に同じ余白を追加します（0〜200mm）。</p>
        </div>
        {target !== 'keep' ? (
          <div className="field">
            <span className="field-label">用紙の向き</span>
            <SegmentedControl
              options={[
                { value: 'auto', label: '自動' },
                { value: 'portrait', label: '縦' },
                { value: 'landscape', label: '横' },
              ]}
              value={orientation}
              onChange={(value) => {
                setOrientation(value as Orientation);
                setResult(null);
              }}
              ariaLabel="用紙の向き"
            />
            <p className="field-hint">「自動」では元のページの向きに合わせます。</p>
          </div>
        ) : null}
        {target === 'custom' ? (
          <>
            <div className="field">
              <div className="field-head">
                <label htmlFor="pdf-layout-width" className="field-label">
                  用紙の幅
                </label>
                <span className="field-value">mm</span>
              </div>
              <input
                id="pdf-layout-width"
                type="number"
                className="input"
                min={10}
                max={2000}
                step={1}
                value={customWidth}
                disabled={processing}
                onChange={(event) => {
                  setCustomWidth(event.target.value);
                  setResult(null);
                }}
              />
            </div>
            <div className="field">
              <div className="field-head">
                <label htmlFor="pdf-layout-height" className="field-label">
                  用紙の高さ
                </label>
                <span className="field-value">mm</span>
              </div>
              <input
                id="pdf-layout-height"
                type="number"
                className="input"
                min={10}
                max={2000}
                step={1}
                value={customHeight}
                disabled={processing}
                onChange={(event) => {
                  setCustomHeight(event.target.value);
                  setResult(null);
                }}
              />
            </div>
          </>
        ) : null}
      </div>

      <p className="tool-note">ページの内容はベクター形式のまま配置し直します。注釈・フォームなど一部の要素は保持されない場合があります。</p>

      <RunBar onRun={() => void run()} onReset={reset} runLabel="ページを調整" loading={processing} disabled={!pdf || loading} />

      {loadError || runError ? <ErrorBanner message={loadError ?? runError ?? ''} /> : null}

      <OutputPanel
        title="編集前後のプレビュー"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={download}>
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="ページサイズ・余白を調整しています…" />
          </div>
        ) : (
          <div className="stack-sm">
            <PdfComparePreview
              beforeBytes={pdf?.bytes ?? null}
              afterBytes={result?.bytes ?? null}
              afterLabel="調整後"
              afterNote={result ? `${result.info.pageCount}ページ・${formatBytes(result.blob.size)}` : undefined}
            />
            {!pdf ? (
              <p className="tool-note">
                <FileCog size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
                PDFを選択すると、調整後のページをここで確認できます。
              </p>
            ) : null}
          </div>
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
