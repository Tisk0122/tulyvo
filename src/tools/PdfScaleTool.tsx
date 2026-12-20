import { Download, Maximize2 } from 'lucide-react';
import { useState } from 'react';
import { PdfComparePreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { blobToBytes, inspectPdf, scalePdfPages, type PdfInfo } from '../lib/pdf';

interface ScaleResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

const PRESETS = [50, 75, 100, 125, 150, 200];

export default function PdfScaleTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [scalePercent, setScalePercent] = useState('100');
  const [resizePage, setResizePage] = useState<'resize' | 'fixed'>('resize');
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<ScaleResult | null>(null);
  const { notify } = useToast();

  const handleFiles = async (files: File[]) => {
    setRunError(null);
    setResult(null);
    await load(files[0]);
  };

  const reset = () => {
    clear();
    setScalePercent('100');
    setResizePage('resize');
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
      const percent = Number(scalePercent);
      if (!Number.isFinite(percent) || percent < 10 || percent > 400) throw new Error('拡大・縮小率は10〜400%で指定してください。');
      const blob = await scalePdfPages(pdf.bytes, percent, resizePage === 'resize');
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'scaled.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify(`ページを${percent}%に拡大・縮小しました`, 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'ページを拡大・縮小できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-scaled.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="ページを拡大・縮小したいPDFをドラッグ＆ドロップ"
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
          <div className="field-head">
            <label htmlFor="pdf-scale-percent" className="field-label">
              拡大・縮小率（10〜400%）
            </label>
            <span className="field-value">{scalePercent}%</span>
          </div>
          <input
            id="pdf-scale-percent"
            type="number"
            className="input"
            min={10}
            max={400}
            step={1}
            value={scalePercent}
            disabled={processing}
            onChange={(event) => {
              setScalePercent(event.target.value);
              setResult(null);
            }}
          />
          <div className="pdf-range-row" style={{ marginTop: 8 }}>
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`chip-btn ${scalePercent === String(preset) ? 'is-active' : ''}`.trim()}
                onClick={() => {
                  setScalePercent(String(preset));
                  setResult(null);
                }}
                disabled={processing}
              >
                {preset}%
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label">ページサイズの扱い</span>
          <SegmentedControl
            options={[
              { value: 'resize', label: 'ページサイズも拡大・縮小' },
              { value: 'fixed', label: '用紙サイズはそのまま' },
            ]}
            value={resizePage}
            onChange={(value) => {
              setResizePage(value as typeof resizePage);
              setResult(null);
            }}
            ariaLabel="ページサイズの扱い"
          />
          <p className="field-hint">
            「ページサイズも拡大・縮小」は内容とページの大きさを一緒に変更します。「用紙サイズはそのまま」は内容だけを中央基準で拡大・縮小します。拡大した内容がページからはみ出した部分は表示されません。
          </p>
        </div>
      </div>

      <RunBar onRun={() => void run()} onReset={reset} runLabel="拡大・縮小する" loading={processing} disabled={!pdf || loading} />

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
            <Spinner label="ページを拡大・縮小しています…" />
          </div>
        ) : (
          <div className="stack-sm">
            <PdfComparePreview
              beforeBytes={pdf?.bytes ?? null}
              afterBytes={result?.bytes ?? null}
              afterLabel="拡大・縮小後"
              afterNote={result ? `${result.info.pageCount}ページ・${formatBytes(result.blob.size)}` : undefined}
            />
            {!pdf ? (
              <p className="tool-note">
                <Maximize2 size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
                PDFを選択すると、拡大・縮小後のページをここで確認できます。
              </p>
            ) : null}
          </div>
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
