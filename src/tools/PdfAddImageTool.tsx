import { Download, ImagePlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PdfComparePreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, RunBar, SegmentedControl, SelectField, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { usePdfTextSupport } from '../hooks/usePdfTextSupport';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import {
  addImageToPdf,
  blobToBytes,
  encodeOverlayImage,
  inspectPdf,
  PDF_POSITIONS,
  type PdfInfo,
  type PdfPosition,
} from '../lib/pdf';
import { parsePageSelection } from '../lib/pdfRanges';

interface EditResult {
  blob: Blob;
  bytes: Uint8Array;
  info: PdfInfo;
}

interface LogoState {
  bytes: Uint8Array;
  width: number;
  height: number;
  url: string;
  name: string;
}

export default function PdfAddImageTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [logo, setLogo] = useState<LogoState | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [position, setPosition] = useState<PdfPosition>('center');
  const [widthPercent, setWidthPercent] = useState(30);
  const [opacity, setOpacity] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [scope, setScope] = useState<'all' | 'custom'>('all');
  const [rangeInput, setRangeInput] = useState('1');
  const [caption, setCaption] = useState('');
  const [captionFontSize, setCaptionFontSize] = useState('12');
  const [captionColor, setCaptionColor] = useState('#000000');
  const [captionOpacity, setCaptionOpacity] = useState(100);
  const [processing, setProcessing] = useState(false);
  const captionSupport = usePdfTextSupport(caption);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<EditResult | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const { notify } = useToast();

  useEffect(
    () => () => {
      if (logo) URL.revokeObjectURL(logo.url);
    },
    [logo],
  );

  const handleFiles = async (files: File[]) => {
    setRunError(null);
    setResult(null);
    await load(files[0]);
  };

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return;
    setLogoError(null);
    try {
      if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp|tiff?|svg|avif|heic|heif|ico)$/i.test(file.name)) {
        throw new Error('ロゴには画像ファイルを選択してください。');
      }
      const encoded = await encodeOverlayImage(file);
      if (logo) URL.revokeObjectURL(logo.url);
      const url = URL.createObjectURL(new Blob([encoded.bytes as unknown as BlobPart], { type: 'image/png' }));
      setLogo({ bytes: encoded.bytes, width: encoded.width, height: encoded.height, url, name: file.name });
      setResult(null);
    } catch (caught) {
      setLogoError(caught instanceof Error ? caught.message : 'ロゴ画像を読み込めませんでした。');
    }
  };

  const reset = () => {
    clear();
    if (logo) URL.revokeObjectURL(logo.url);
    setLogo(null);
    setLogoError(null);
    setPosition('center');
    setWidthPercent(30);
    setOpacity(100);
    setRotation(0);
    setScope('all');
    setRangeInput('1');
    setCaption('');
    setCaptionFontSize('12');
    setCaptionColor('#000000');
    setCaptionOpacity(100);
    setRunError(null);
    setResult(null);
  };

  const run = async () => {
    if (!pdf) {
      setRunError('PDFファイルを選択してください。');
      return;
    }
    if (!logo) {
      setRunError('追加する画像・ロゴを選択してください。');
      return;
    }
    setProcessing(true);
    setRunError(null);
    setResult(null);
    try {
      const pages = scope === 'all' ? 'all' : parsePageSelection(rangeInput, pdf.info.pageCount).map((index) => index + 1);
      const captionText = caption.trim();
      const captionSize = Number(captionFontSize);
      if (captionText) {
        if (captionSupport.issue) throw new Error(captionSupport.issue);
        if (!Number.isFinite(captionSize) || captionSize < 4 || captionSize > 200) {
          throw new Error('説明テキストのフォントサイズは4〜200で指定してください。');
        }
      }
      const blob = await addImageToPdf(pdf.bytes, {
        imageBytes: logo.bytes,
        mime: 'image/png',
        pages,
        position,
        widthPercent,
        opacity: opacity / 100,
        rotation,
        margin: 28,
        caption: captionText || undefined,
        captionFontSize: captionSize,
        captionColorHex: captionColor,
        captionOpacity: captionOpacity / 100,
      });
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'image.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify('画像を追加しました', 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : '画像を追加できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-image.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="画像・ロゴを追加したいPDFをドラッグ＆ドロップ"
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
        <span className="field-label">追加する画像・ロゴ</span>
        <div className="pdf-logo-picker">
          {logo ? <img src={logo.url} alt="ロゴのプレビュー" className="pdf-logo-thumb" /> : null}
          <label className="btn btn--secondary btn--sm">
            <ImagePlus size={15} aria-hidden="true" />
            {logo ? '画像を変更' : '画像を選択'}
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => {
                const next = event.target.files?.[0];
                event.target.value = '';
                void handleLogoFile(next);
              }}
            />
          </label>
          {logo ? (
            <span className="field-hint">
              {logo.name}・{logo.width} × {logo.height}px
            </span>
          ) : null}
          {logo ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                URL.revokeObjectURL(logo.url);
                setLogo(null);
                setResult(null);
              }}
            >
              外す
            </button>
          ) : null}
        </div>
        <p className="field-hint">PNG・JPEG・WebPなどに対応しています。透過を保つためPNGに変換して埋め込みます。</p>
        {logoError ? <p className="field-hint field-hint--error">{logoError}</p> : null}
      </div>

      <div className="field">
        <label htmlFor="pdf-image-caption" className="field-label">
          説明テキスト（任意）
        </label>
        <textarea
          id="pdf-image-caption"
          className="textarea"
          rows={2}
          value={caption}
          disabled={processing}
          placeholder="例: 図1. ロゴの説明"
          onChange={(event) => {
            setCaption(event.target.value);
            setResult(null);
          }}
        />
        <p className="field-hint">
          画像の下に説明テキストを配置します。日本語・全角記号は日本語フォント（Noto Sans JP）を読み込んでPDFに埋め込みます（PDFには使った文字だけのサブセットを埋め込みます）。
          {captionSupport.checking ? ' フォントでの対応を確認しています…' : ''}
        </p>
        {captionSupport.issue ? (
          <p className="field-hint field-hint--error" role="alert">
            {captionSupport.issue}
          </p>
        ) : null}
      </div>

      <div className="options-grid">
        <div className="field">
          <label htmlFor="pdf-image-caption-size" className="field-label">
            説明テキストのサイズ（4〜200）
          </label>
          <input
            id="pdf-image-caption-size"
            type="number"
            className="input"
            min={4}
            max={200}
            step={1}
            value={captionFontSize}
            disabled={processing}
            onChange={(event) => {
              setCaptionFontSize(event.target.value);
              setResult(null);
            }}
          />
        </div>
        <div className="field">
          <span className="field-label">説明テキストの色</span>
          <div className="pdf-color-row">
            <input
              type="color"
              value={captionColor}
              disabled={processing}
              aria-label="説明テキストの色"
              onChange={(event) => {
                setCaptionColor(event.target.value);
                setResult(null);
              }}
            />
            <span className="pdf-color-value">{captionColor.toUpperCase()}</span>
          </div>
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="pdf-image-caption-opacity" className="field-label">
              説明テキストの透明度
            </label>
            <span className="field-value">{captionOpacity}%</span>
          </div>
          <input
            id="pdf-image-caption-opacity"
            type="range"
            className="range"
            min={0}
            max={100}
            step={1}
            value={captionOpacity}
            disabled={processing}
            onChange={(event) => {
              setCaptionOpacity(Number(event.target.value));
              setResult(null);
            }}
          />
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
          <div className="field-head">
            <label htmlFor="pdf-image-width" className="field-label">
              画像サイズ（ページ幅に対する割合）
            </label>
            <span className="field-value">{widthPercent}%</span>
          </div>
          <input
            id="pdf-image-width"
            type="range"
            className="range"
            min={5}
            max={100}
            step={1}
            value={widthPercent}
            disabled={processing}
            onChange={(event) => {
              setWidthPercent(Number(event.target.value));
              setResult(null);
            }}
          />
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="pdf-image-opacity" className="field-label">
              透明度
            </label>
            <span className="field-value">{opacity}%</span>
          </div>
          <input
            id="pdf-image-opacity"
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
            <label htmlFor="pdf-image-rotation" className="field-label">
              回転
            </label>
            <span className="field-value">{rotation}°</span>
          </div>
          <input
            id="pdf-image-rotation"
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
            <label htmlFor="pdf-image-pages" className="field-label">
              ページ指定（例: 1-3,5）
            </label>
            <input
              id="pdf-image-pages"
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

      <RunBar onRun={() => void run()} onReset={reset} runLabel="画像を追加" loading={processing} disabled={!pdf || loading || !logo || Boolean(captionSupport.issue)} />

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
            <Spinner label="画像を追加しています…" />
          </div>
        ) : (
          <PdfComparePreview
            beforeBytes={pdf?.bytes ?? null}
            afterBytes={result?.bytes ?? null}
            afterLabel="画像追加後"
            afterNote={result ? `${formatBytes(result.blob.size)}` : undefined}
          />
        )}
      </OutputPanel>

      <p className="tool-note">PDFと画像はサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
