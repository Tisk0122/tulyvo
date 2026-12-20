import { Download, ImagePlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PdfComparePreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, RunBar, SegmentedControl, SelectField, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { usePdfTextSupport } from '../hooks/usePdfTextSupport';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import {
  addImageToPdf,
  addTextToPdf,
  blobToBytes,
  encodeOverlayImage,
  inspectPdf,
  PDF_POSITIONS,
  type PdfInfo,
  type PdfPosition,
} from '../lib/pdf';
import { parsePageSelection } from '../lib/pdfRanges';

interface WatermarkResult {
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

export default function PdfWatermarkTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [mode, setMode] = useState<'text' | 'logo'>('text');
  const [text, setText] = useState('CONFIDENTIAL');
  const [fontSize, setFontSize] = useState('48');
  const [color, setColor] = useState('#808080');
  const [widthPercent, setWidthPercent] = useState(30);
  const [opacity, setOpacity] = useState(30);
  const [rotation, setRotation] = useState(-30);
  const [position, setPosition] = useState<PdfPosition>('center');
  const [scope, setScope] = useState<'all' | 'custom'>('all');
  const [rangeInput, setRangeInput] = useState('1');
  const textSupport = usePdfTextSupport(text);
  const [logo, setLogo] = useState<LogoState | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<WatermarkResult | null>(null);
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
    setMode('text');
    setText('CONFIDENTIAL');
    setFontSize('48');
    setColor('#808080');
    setWidthPercent(30);
    setOpacity(30);
    setRotation(-30);
    setPosition('center');
    setScope('all');
    setRangeInput('1');
    if (logo) URL.revokeObjectURL(logo.url);
    setLogo(null);
    setLogoError(null);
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
      const pages = scope === 'all' ? 'all' : parsePageSelection(rangeInput, pdf.info.pageCount).map((index) => index + 1);
      let blob: Blob;
      if (mode === 'text') {
        if (!text.trim()) throw new Error('ウォーターマークのテキストを入力してください。');
        const size = Number(fontSize);
        if (!Number.isFinite(size) || size < 4 || size > 300) throw new Error('フォントサイズは4〜300で指定してください。');
        blob = await addTextToPdf(pdf.bytes, {
          text,
          pages,
          position,
          fontSize: size,
          colorHex: color,
          opacity: opacity / 100,
          rotation,
          margin: 28,
        });
      } else {
        if (!logo) throw new Error('ウォーターマークに使うロゴ画像を選択してください。');
        blob = await addImageToPdf(pdf.bytes, {
          imageBytes: logo.bytes,
          mime: 'image/png',
          pages,
          position,
          widthPercent,
          opacity: opacity / 100,
          rotation,
          margin: 28,
        });
      }
      const bytes = await blobToBytes(blob);
      const info = await inspectPdf(bytes, { name: 'watermarked.pdf', size: blob.size });
      setResult({ blob, bytes, info });
      notify('ウォーターマークを追加しました', 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'ウォーターマークを追加できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-watermarked.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="ウォーターマークを追加したいPDFをドラッグ＆ドロップ"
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
        <span className="field-label">ウォーターマークの種類</span>
        <SegmentedControl
          options={[
            { value: 'text', label: 'テキスト' },
            { value: 'logo', label: 'ロゴ画像' },
          ]}
          value={mode}
          onChange={(value) => {
            setMode(value as typeof mode);
            setResult(null);
          }}
          ariaLabel="ウォーターマークの種類"
        />
      </div>

      {mode === 'text' ? (
        <div className="options-grid">
          <div className="field">
            <label htmlFor="pdf-wm-text" className="field-label">
              テキスト
            </label>
            <input
              id="pdf-wm-text"
              type="text"
              className="input"
              value={text}
              disabled={processing}
              onChange={(event) => {
                setText(event.target.value);
                setResult(null);
              }}
            />
            <p className="field-hint">
              日本語・全角記号は日本語フォント（Noto Sans JP）を読み込んでPDFに埋め込みます（PDFには使った文字だけのサブセットを埋め込みます）。英数字・記号は標準フォントを使用します。長いテキストはページ幅に合わせて折り返します。
              {textSupport.checking ? ' フォントでの対応を確認しています…' : ''}
            </p>
            {textSupport.issue ? (
              <p className="field-hint field-hint--error" role="alert">
                {textSupport.issue}
              </p>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="pdf-wm-size" className="field-label">
              フォントサイズ（4〜300）
            </label>
            <input
              id="pdf-wm-size"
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
                aria-label="ウォーターマークの文字色"
                onChange={(event) => {
                  setColor(event.target.value);
                  setResult(null);
                }}
              />
              <span className="pdf-color-value">{color.toUpperCase()}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="field">
          <span className="field-label">ロゴ画像</span>
          <div className="pdf-logo-picker">
            {logo ? <img src={logo.url} alt="ロゴのプレビュー" className="pdf-logo-thumb" /> : null}
            <label className="btn btn--secondary btn--sm">
              <ImagePlus size={15} aria-hidden="true" />
              {logo ? '画像を変更' : 'ロゴを選択'}
              <input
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
          </div>
          {logoError ? <p className="field-hint field-hint--error">{logoError}</p> : null}
        </div>
      )}

      <div className="options-grid">
        {mode === 'logo' ? (
          <div className="field">
            <div className="field-head">
              <label htmlFor="pdf-wm-width" className="field-label">
                ロゴサイズ（ページ幅に対する割合）
              </label>
              <span className="field-value">{widthPercent}%</span>
            </div>
            <input
              id="pdf-wm-width"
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
        ) : null}
        <div className="field">
          <div className="field-head">
            <label htmlFor="pdf-wm-opacity" className="field-label">
              透明度
            </label>
            <span className="field-value">{opacity}%</span>
          </div>
          <input
            id="pdf-wm-opacity"
            type="range"
            className="range"
            min={5}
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
            <label htmlFor="pdf-wm-rotation" className="field-label">
              回転
            </label>
            <span className="field-value">{rotation}°</span>
          </div>
          <input
            id="pdf-wm-rotation"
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
          <span className="field-label">適用するページ</span>
          <SegmentedControl
            options={[
              { value: 'all', label: '全ページ' },
              { value: 'custom', label: '指定ページ' },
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
            <label htmlFor="pdf-wm-pages" className="field-label">
              ページ指定（例: 1,3-5）
            </label>
            <input
              id="pdf-wm-pages"
              className="input input--mono"
              value={rangeInput}
              disabled={processing}
              placeholder="1,3-5"
              onChange={(event) => {
                setRangeInput(event.target.value);
                setResult(null);
              }}
            />
          </div>
        ) : null}
      </div>

      <RunBar onRun={() => void run()} onReset={reset} runLabel="ウォーターマークを追加" loading={processing} disabled={!pdf || loading || (mode === 'text' && Boolean(textSupport.issue))} />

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
            <Spinner label="ウォーターマークを追加しています…" />
          </div>
        ) : (
          <PdfComparePreview
            beforeBytes={pdf?.bytes ?? null}
            afterBytes={result?.bytes ?? null}
            afterLabel="ウォーターマーク追加後"
            afterNote={result ? `${formatBytes(result.blob.size)}` : undefined}
          />
        )}
      </OutputPanel>

      <p className="tool-note">PDFと画像はサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
