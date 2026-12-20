import { Download, Image as ImageIcon, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import { ImagePreviewCard } from '../components/ImagePreviewCard';
import {
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
  Spinner,
} from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useRunHotkey } from '../hooks/useHotkeys';
import { useImageFile } from '../hooks/useImageFile';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import {
  IMAGE_FORMAT_LABELS,
  IMAGE_MIME_TYPES,
  INPUT_IMAGE_ACCEPT,
  defaultTargetMime,
  detectImageType,
  extensionForMime,
  isSupportedImageType,
  renderImage,
  supportsImageEncode,
  validateImageFile,
  type ImageMime,
} from '../lib/image';

const FORMAT_OPTIONS = IMAGE_MIME_TYPES.map((mime) => ({
  value: mime,
  label: IMAGE_FORMAT_LABELS[mime],
}));

interface ConvertResult {
  blob: Blob;
}

function qualityHint(mime: ImageMime): string {
  if (mime === 'image/png' || mime === 'image/bmp' || mime === 'image/tiff' || mime === 'image/x-icon' || mime === 'image/gif') {
    if (mime === 'image/tiff') return 'TIFFは非圧縮のRGBA画像として書き出します。';
    if (mime === 'image/x-icon') return 'ICOはPNG埋め込みの単一サイズです。複数サイズはファビコン生成ツールをご利用ください。';
    if (mime === 'image/gif') return 'この形式は可逆または固定品質のため、画質の指定はありません。アニメーションGIFをGIFに変換する場合は元ファイルを保持します。';
    return 'この形式は可逆または固定品質のため、画質の指定はありません。';
  }
  if (mime === 'image/jpeg') return 'JPEGには透明部分がないため、透明な部分は白で塗りつぶされます。';
  if (mime === 'image/webp') return 'WebPは透過情報を保ったまま扱える軽量な形式です。';
  return 'AVIFは高圧縮の次世代形式です。';
}

export default function ImageConvertTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [targetMime, setTargetMime] = useState<ImageMime | null>(null);
  const [quality, setQuality] = useState(90);
  const [avifSupported, setAvifSupported] = useState(true);
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const runRef = useRef(0);
  const { notify } = useToast();
  const resultUrl = useObjectUrl(result?.blob ?? null);

  useEffect(() => {
    let active = true;
    void supportsImageEncode('image/avif').then((supported) => { if (active) setAvifSupported(supported); });
    return () => { active = false; };
  }, []);

  const formatOptions = avifSupported ? FORMAT_OPTIONS : FORMAT_OPTIONS.filter((option) => option.value !== 'image/avif');
  const inputType = file ? detectImageType(file) : null;
  const inputMime = inputType && isSupportedImageType(inputType) ? (inputType as ImageMime) : null;
  const requestedMime: ImageMime = targetMime ?? (inputMime ? defaultTargetMime(inputMime) : 'image/png');
  const effectiveMime: ImageMime = !avifSupported && requestedMime === 'image/avif' ? 'image/png' : requestedMime;
  const isLossy = ['image/jpeg', 'image/webp', 'image/avif'].includes(effectiveMime);
  const working = busy || processing;
  const error = loadError ?? runError;

  const invalidateRun = () => {
    runRef.current += 1;
    setProcessing(false);
  };

  const handleFile = (next: File) => {
    invalidateRun();
    setLoadError(null);
    setRunError(null);
    setResult(null);
    setTargetMime(null);
    setQuality(90);
    void selectFile(next);
  };

  const run = async () => {
    if (!file || working) return;
    if (inputMime === 'image/gif' && effectiveMime === 'image/gif') {
      setResult({ blob: file });
      notify('アニメーション情報を保持したままGIFを保存しました', 'success');
      return;
    }
    const decoded = getDecoded();
    if (!decoded || !meta) {
      setRunError('画像を読み込めませんでした。もう一度ファイルを選択してください。');
      return;
    }

    runRef.current += 1;
    const runId = runRef.current;
    setProcessing(true);
    setRunError(null);
    try {
      const blob = await renderImage(decoded.source, meta.width, meta.height, effectiveMime, quality / 100);
      if (runRef.current !== runId) return;
      setResult({ blob });
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : '画像を変換できませんでした。');
      setResult(null);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const reset = () => {
    invalidateRun();
    clearFile();
    setTargetMime(null);
    setQuality(90);
    setResult(null);
    setRunError(null);
  };

  const changeMime = (next: ImageMime) => {
    invalidateRun();
    setTargetMime(next);
    setResult(null);
    setRunError(null);
  };

  const changeQuality = (next: number) => {
    invalidateRun();
    setQuality(next);
    setResult(null);
    setRunError(null);
  };

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(result.blob, `${stripExtension(file.name)}-converted.${extensionForMime(effectiveMime)}`);
    notify('画像のダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <FileDropzone
        file={file}
        onFile={handleFile}
        onClear={reset}
        onError={(message) => {
          setLoadError(null);
          setRunError(message);
        }}
        validate={validateImageFile}
        accept={INPUT_IMAGE_ACCEPT}
        icon={ImageIcon}
        title="変換したい画像をドラッグ＆ドロップ"
        subtitle="またはクリックしてファイルを選択"
        hint="JPEG・PNG・WebP・AVIF・GIF・BMP・TIFF・HEIC・SVG・ICO ／ 30MBまで"
        previewUrl={previewUrl}
        busy={working}
        busyLabel="画像を読み込んでいます…"
      />

      <div className="options-grid">
        <div className="field">
          <span className="field-label">変換先の形式</span>
          <SegmentedControl
            options={formatOptions}
            value={effectiveMime}
            onChange={changeMime}
            ariaLabel="変換先の形式"
          />
          <p className="field-hint">{qualityHint(effectiveMime)}</p>
          {!avifSupported ? <p className="field-hint">このブラウザはAVIF形式への書き出しに対応していないため、AVIFは選択肢から外しています。</p> : null}
        </div>

        {isLossy ? (
          <div className="field">
            <div className="field-head">
              <label htmlFor="convert-quality" className="field-label">
                画質
              </label>
              <span className="field-value">{quality}%</span>
            </div>
            <input
              id="convert-quality"
              type="range"
              className="range"
              min={10}
              max={100}
              step={1}
              value={quality}
              disabled={processing}
              onChange={(event) => changeQuality(Number(event.target.value))}
              aria-valuetext={`${quality}%`}
            />
            <p className="field-hint">数値を下げるほどファイルサイズは小さくなりますが、画質は粗くなります。</p>
          </div>
        ) : (
          <div className="option-placeholder">
            <span className="field-label">画質</span>
            <p className="field-hint">PNGは可逆圧縮のため、画質の指定はありません。</p>
          </div>
        )}
      </div>

      <RunBar
        onRun={run}
        onReset={reset}
        runLabel="変換する"
        loading={processing}
        disabled={!file || busy}
      />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="変換結果"
        actions={
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={!result}
            onClick={handleDownload}
          >
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="画像を変換しています…" />
          </div>
        ) : result && file && meta ? (
          <>
            <div className="image-compare">
              <ImagePreviewCard
                label="変換前"
                src={previewUrl}
                alt="変換前の画像"
                meta={`${inputType ?? '元画像'}・${meta.width} × ${meta.height}px・${formatBytes(file.size)}`}
              />
              <ImagePreviewCard
                label="変換後"
                src={resultUrl}
                alt="変換後の画像"
                meta={`${IMAGE_FORMAT_LABELS[effectiveMime]}・${meta.width} × ${meta.height}px・${formatBytes(result.blob.size)}`}
                badge={`${inputType ?? '元画像'} → ${IMAGE_FORMAT_LABELS[effectiveMime]}`}
                badgeTone="accent"
              />
            </div>
            <p className="tool-note">
              変換後のファイルサイズは {formatBytes(result.blob.size)} です（元のサイズ: {formatBytes(file.size)}）。形式によってはサイズが大きくなることがあります。結果を確認してからダウンロードしてください。
            </p>
          </>
        ) : (
          <Placeholder
            icon={RefreshCw}
            title="変換結果がここに表示されます"
            description="画像を選択し、変換先の形式を選んで「変換する」を押してください。"
          />
        )}
      </OutputPanel>

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
