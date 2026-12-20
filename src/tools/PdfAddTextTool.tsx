import { Download } from 'lucide-react';
import { useState } from 'react';
import { PdfComparePreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, RunBar, SegmentedControl, SelectField, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { usePdfTextSupport } from '../hooks/usePdfTextSupport';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { addTextToPdf, blobToBytes, inspectPdf, PDF_POSITIONS, type PdfInfo, type PdfPosition } from '../lib/pdf';
import { parsePageSelection } from '../lib/pdfRanges';

interface EditResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

export default function PdfAddTextTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [text, setText] = useState('Hello Tulyvo');
  const [position, setPosition] = useState<PdfPosition>('center');
  const [fontSize, setFontSize] = useState('24');
  const [color, setColor] = useState('#000000');
  const [opacity, setOpacity] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [scope, setScope] = useState<'all' | 'custom'>('all');
  const [rangeInput, setRangeInput] = useState('1');
  const [wrapToPage, setWrapToPage] = useState(true);
  const [processing, setProcessing] = useState(false);
  const textSupport = usePdfTextSupport(text);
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
    setText('Hello Tulyvo');
    setPosition('center');
    setFontSize('24');
    setColor('#000000');
    setOpacity(100);
    setRotation(0);
    setScope('all');
    setRangeInput('1');
    setWrapToPage(true);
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
      if (!text.trim()) throw new Error('追加するテキストを入力してください。');
      const size = Number(fontSize);
      if (!Number.isFinite(size) || size < 4 || size > 300) throw new Error('フォントサイズは4〜300で指定してください。');
      const pages = scope === 'all' ? 'all' : parsePageSelection(rangeInput, pdf.info.pageCount).map((index) => index + 1);
      const blob = await addTextToPdf(pdf.bytes, {
        text,
        pages,
        position,
        fontSize: size,
        colorHex: color,
        opacity: opacity / 100,
        rotation,
        margin: 28,
        wrapToPage,
      });
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'text.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify('テキストを追加しました', 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'テキストを追加できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-text.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="テキストを追加したいPDFをドラッグ＆ドロップ"
        disabled={processing || loading}
      />

      {pdf ? (
        <div className="pdf-file-summary">
          <strong>{pdf.file.name}</strong>
          <span>{pdf.info.pageCount}ページ</span>
          <span className="pdf-file-summary-meta">{formatBytes(pdf.file.size)}</span>
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="pdf-text-content" className="field-label">
          追加するテキスト
        </label>
        <textarea
          id="pdf-text-content"
          className="textarea"
          rows={3}
          value={text}
          disabled={processing}
          placeholder="例: サンプルテキスト"
          onChange={(event) => {
            setText(event.target.value);
            setResult(null);
          }}
        />
        <p className="field-hint">
          改行を入れると複数行で配置します。
          {textSupport.usesJapaneseFont
            ? '日本語や全角記号は日本語フォント（Noto Sans JP）を読み込んでPDFに埋め込みます（PDFには使った文字だけのサブセットを埋め込みます）。'
            : '英数字・記号は標準フォントを使用します。日本語や全角記号を入力するとNoto Sans JPを使用します。'}
          {textSupport.checking ? ' フォントでの対応を確認しています…' : ''}
        </p>
        {textSupport.issue ? (
          <p className="field-hint field-hint--error" role="alert">
            {textSupport.issue}
          </p>
        ) : null}
      </div>

      <div className="options-grid">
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
          <label htmlFor="pdf-text-size" className="field-label">
            フォントサイズ（4〜300）
          </label>
          <input
            id="pdf-text-size"
            type="number"
            className="input"
            min={4}
            max={300}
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
              aria-label="テキストの色"
              onChange={(event) => {
                setColor(event.target.value);
                setResult(null);
              }}
            />
            <span className="pdf-color-value">{color.toUpperCase()}</span>
          </div>
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="pdf-text-opacity" className="field-label">
              透明度
            </label>
            <span className="field-value">{opacity}%</span>
          </div>
          <input
            id="pdf-text-opacity"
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
            <label htmlFor="pdf-text-rotation" className="field-label">
              回転
            </label>
            <span className="field-value">{rotation}°</span>
          </div>
          <input
            id="pdf-text-rotation"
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
          <span className="field-label">折り返し</span>
          <label className="icon-size-option">
            <input
              type="checkbox"
              checked={wrapToPage}
              disabled={processing}
              onChange={(event) => {
                setWrapToPage(event.target.checked);
                setResult(null);
              }}
            />
            ページ幅に合わせて自動で折り返す
          </label>
          <p className="field-hint">長い行は余白の内側に収まるよう折り返します。オフの場合は1行が収まらないとき文字を縮小します。</p>
        </div>
        <div className="field">
          <span className="field-label">適用するページ</span>
          <SegmentedControl
            options={[
              { value: 'all', label: 'すべて' },
              { value: 'custom', label: 'ページ指定' },
            ]}
            value={scope}
            onChange={(value) => {
              setScope(value as typeof scope);
              setResult(null);
            }}
            ariaLabel="適用するページ"
          />
        </div>
        {scope === 'custom' ? (
          <div className="field">
            <label htmlFor="pdf-text-pages" className="field-label">
              ページ指定（例: 1-3,5）
            </label>
            <input
              id="pdf-text-pages"
              className="input input--mono"
              value={rangeInput}
              disabled={processing}
              placeholder="1-3,5"
              onChange={(event) => {
                setRangeInput(event.target.value);
                setResult(null);
              }}
            />
          </div>
        ) : null}
      </div>

      <RunBar onRun={() => void run()} onReset={reset} runLabel="テキストを追加" loading={processing} disabled={!pdf || loading || Boolean(textSupport.issue)} />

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
            <Spinner label="テキストを追加しています…" />
          </div>
        ) : (
          <PdfComparePreview
            beforeBytes={pdf?.bytes ?? null}
            afterBytes={result?.bytes ?? null}
            afterLabel="テキスト追加後"
            afterNote={result ? `${formatBytes(result.blob.size)}` : undefined}
          />
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
