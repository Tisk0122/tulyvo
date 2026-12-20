import { Download, Hash } from 'lucide-react';
import { useState } from 'react';
import { PdfComparePreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, RunBar, SelectField, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { addPageNumbers, blobToBytes, inspectPdf, PDF_POSITIONS, type PdfInfo, type PdfPosition } from '../lib/pdf';

interface EditResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

const FORMAT_OPTIONS = [
  { value: 'plain', label: '1（番号のみ）' },
  { value: 'total', label: '1 / 10（総ページ数付き）' },
  { value: 'page', label: 'Page 1' },
  { value: 'page-total', label: 'Page 1 of 10' },
  { value: 'dash', label: '- 1 -' },
  { value: 'japanese', label: 'ページ 1（日本語）' },
  { value: 'japanese-total', label: 'ページ 1 / 10（日本語・総ページ数付き）' },
] as const;

type NumberFormat = (typeof FORMAT_OPTIONS)[number]['value'];

export default function PdfPageNumberTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [start, setStart] = useState('1');
  const [position, setPosition] = useState<PdfPosition>('bottom-center');
  const [fontSize, setFontSize] = useState('12');
  const [color, setColor] = useState('#000000');
  const [format, setFormat] = useState<NumberFormat>('plain');
  const [skipFirst, setSkipFirst] = useState(false);
  const [opacity, setOpacity] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<EditResult | null>(null);
  const { notify } = useToast();

  const handleFiles = async (files: File[]) => {
    setRunError(null);
    setResult(null);
    await load(files[0]);
  };

  const reset = () => {
    clear();
    setStart('1');
    setPosition('bottom-center');
    setFontSize('12');
    setColor('#000000');
    setFormat('plain');
    setSkipFirst(false);
    setOpacity(100);
    setRotation(0);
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
      const startNumber = Number(start);
      if (!Number.isInteger(startNumber) || startNumber < 0) throw new Error('開始番号は0以上の整数で指定してください。');
      const size = Number(fontSize);
      if (!Number.isFinite(size) || size < 4 || size > 200) throw new Error('フォントサイズは4〜200で指定してください。');
      const blob = await addPageNumbers(pdf.bytes, {
        start: startNumber,
        position,
        fontSize: size,
        colorHex: color,
        format,
        skipFirst,
        margin: 28,
        opacity: opacity / 100,
        rotation,
      });
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'numbered.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify('ページ番号を追加しました', 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'ページ番号を追加できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-numbered.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="ページ番号を追加したいPDFをドラッグ＆ドロップ"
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
          <label htmlFor="pdf-number-start" className="field-label">
            開始番号
          </label>
          <input
            id="pdf-number-start"
            type="number"
            className="input"
            min={0}
            step={1}
            value={start}
            disabled={processing}
            onChange={(event) => {
              setStart(event.target.value);
              setResult(null);
            }}
          />
          <p className="field-hint">最初の番号を指定します。表紙を除外した場合、2ページ目からこの番号が付きます。</p>
        </div>
        <SelectField
          label="位置"
          value={position}
          disabled={processing}
          onChange={(event) => {
            setPosition(event.target.value as PdfPosition);
            setResult(null);
          }}
        >
          {PDF_POSITIONS.map((entry) => (
            <option key={entry.value} value={entry.value}>
              {entry.label}
            </option>
          ))}
        </SelectField>
        <div className="field">
          <label htmlFor="pdf-number-size" className="field-label">
            フォントサイズ（4〜200）
          </label>
          <input
            id="pdf-number-size"
            type="number"
            className="input"
            min={4}
            max={200}
            step={1}
            value={fontSize}
            disabled={processing}
            onChange={(event) => {
              setFontSize(event.target.value);
              setResult(null);
            }}
          />
        </div>
        <div className="field">
          <span className="field-label">文字色</span>
          <div className="pdf-color-row">
            <input
              type="color"
              value={color}
              disabled={processing}
              aria-label="ページ番号の文字色"
              onChange={(event) => {
                setColor(event.target.value);
                setResult(null);
              }}
            />
            <span className="pdf-color-value">{color.toUpperCase()}</span>
          </div>
        </div>
        <SelectField
          label="表示形式"
          value={format}
          disabled={processing}
          onChange={(event) => {
            setFormat(event.target.value as NumberFormat);
            setResult(null);
          }}
        >
          {FORMAT_OPTIONS.map((entry) => (
            <option key={entry.value} value={entry.value}>
              {entry.label}
            </option>
          ))}
        </SelectField>
        <p className="field-hint">
          「ページ 1」形式は日本語フォント（Noto Sans JP）をPDFに埋め込みます（PDFには使った文字だけのサブセットを埋め込みます）。英数字の形式は標準フォントを使用します。
        </p>
        <div className="field">
          <div className="field-head">
            <label htmlFor="pdf-number-opacity" className="field-label">
              透明度
            </label>
            <span className="field-value">{opacity}%</span>
          </div>
          <input
            id="pdf-number-opacity"
            type="range"
            className="range"
            min={0}
            max={100}
            step={1}
            value={opacity}
            disabled={processing}
            onChange={(event) => {
              setOpacity(Number(event.target.value));
              setResult(null);
            }}
          />
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="pdf-number-rotation" className="field-label">
              回転
            </label>
            <span className="field-value">{rotation}°</span>
          </div>
          <input
            id="pdf-number-rotation"
            type="range"
            className="range"
            min={-180}
            max={180}
            step={1}
            value={rotation}
            disabled={processing}
            onChange={(event) => {
              setRotation(Number(event.target.value));
              setResult(null);
            }}
          />
        </div>
        <div className="field">
          <span className="field-label">表紙の扱い</span>
          <label className="icon-size-option">
            <input
              type="checkbox"
              checked={skipFirst}
              disabled={processing}
              onChange={(event) => {
                setSkipFirst(event.target.checked);
                setResult(null);
              }}
            />
            表紙（1ページ目）を番号対象から除外
          </label>
        </div>
      </div>

      <RunBar onRun={() => void run()} onReset={reset} runLabel="ページ番号を追加" loading={processing} disabled={!pdf || loading} />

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
            <Spinner label="ページ番号を追加しています…" />
          </div>
        ) : (
          <div className="stack-sm">
            <PdfComparePreview
              beforeBytes={pdf?.bytes ?? null}
              afterBytes={result?.bytes ?? null}
              afterLabel="ページ番号追加後"
              afterNote={result ? `${formatBytes(result.blob.size)}` : undefined}
            />
            {!pdf ? (
              <p className="tool-note">
                <Hash size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
                PDFを選択すると、番号を追加した結果をここで確認できます。
              </p>
            ) : null}
          </div>
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
