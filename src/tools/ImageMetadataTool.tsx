import { Download, FileImage, Image as ImageIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import {
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  SegmentedControl,
} from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useRunHotkey } from '../hooks/useHotkeys';
import { useImageFile } from '../hooks/useImageFile';
import { downloadBlob } from '../lib/download';
import { formatBytes } from '../lib/format';
import {
  INPUT_IMAGE_ACCEPT,
  detectImageType,
  extensionForMime,
  isSupportedImageType,
  renderImage,
  validateImageFile,
  type ImageMime,
} from '../lib/image';

const STRUCTURAL_KEYS = new Set([
  'ImageWidth',
  'ImageHeight',
  'BitDepth',
  'ColorType',
  'Compression',
  'Filter',
  'Interlace',
]);

function meaningfulMetadata(data: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!data) return null;
  const entries = Object.entries(data).filter(([key]) => !STRUCTURAL_KEYS.has(key));
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

export default function ImageMetadataTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [exif, setExif] = useState<Record<string, unknown> | null>(null);
  const [exifError, setExifError] = useState<string | null>(null);
  const [outputFormat, setOutputFormat] = useState<'original' | 'png' | 'jpeg' | 'webp'>('png');
  const [result, setResult] = useState<{ blob: Blob; mime: ImageMime } | null>(null);
  const [resultExif, setResultExif] = useState<Record<string, unknown> | null | undefined>(undefined);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const runRef = useRef(0);
  const { notify } = useToast();

  const inputMime = file && isSupportedImageType(file.type) ? file.type : null;
  const outputMime: ImageMime | null =
    outputFormat === 'original' ? inputMime : outputFormat === 'jpeg' ? 'image/jpeg' : outputFormat === 'webp' ? 'image/webp' : 'image/png';
  const working = busy || processing;
  const error = loadError ?? exifError ?? runError;

  const handleFile = (next: File) => {
    runRef.current += 1;
    setProcessing(false);
    setLoadError(null);
    setExif(null);
    setExifError(null);
    setResult(null);
    setResultExif(undefined);
    setRunError(null);
    void selectFile(next);
    void (async () => {
      try {
        const exifr = await import('exifr');
        const data = await exifr.parse(next);
        setExif(meaningfulMetadata(data as Record<string, unknown> | null));
      } catch {
        setExifError('EXIF情報を読み取れませんでした。');
      }
    })();
  };

  const run = async () => {
    if (!file || !meta || !outputMime || working) return;
    const decoded = getDecoded();
    if (!decoded) {
      setRunError('画像を読み込めませんでした。');
      return;
    }
    runRef.current += 1;
    const runId = runRef.current;
    setProcessing(true);
    setRunError(null);
    try {
      const blob = await renderImage(decoded.source, meta.width, meta.height, outputMime, 0.92);
      if (runRef.current !== runId) return;
      setResult({ blob, mime: outputMime });
      try {
        const exifr = await import('exifr');
        const checked = await exifr.parse(await blob.arrayBuffer());
        if (runRef.current !== runId) return;
        setResultExif(meaningfulMetadata(checked as Record<string, unknown> | null));
      } catch {
        if (runRef.current !== runId) return;
        setResultExif(null);
      }
      notify('メタデータを削除した画像を生成しました', 'success');
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : 'メタデータの削除に失敗しました。');
      setResult(null);
      setResultExif(undefined);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const reset = () => {
    runRef.current += 1;
    setProcessing(false);
    clearFile();
    setExif(null);
    setExifError(null);
    setOutputFormat('png');
    setResult(null);
    setResultExif(undefined);
    setRunError(null);
  };

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(result.blob, `${file.name.replace(/\.[^.]+$/, '')}-no-metadata.${extensionForMime(result.mime)}`);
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
        title="メタデータを確認したい画像をドラッグ＆ドロップ"
        subtitle="またはクリックしてファイルを選択"
        hint="JPEG・PNG・WebP・AVIF・GIF・BMP・TIFF・HEIC・SVG・ICO ／ 30MBまで"
        previewUrl={previewUrl}
        busy={working}
        busyLabel="画像を読み込んでいます…"
      />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel title="画像メタデータ">
        {!file ? (
          <Placeholder icon={FileImage} title="メタデータがここに表示されます" description="画像を選択してください。" />
        ) : (
          <div className="stack-sm">
            <div className="parsed-meta-row">
              <span className="parsed-meta-label">ファイル名</span>
              <span className="parsed-meta-value">{file.name}</span>
            </div>
            <div className="parsed-meta-row">
              <span className="parsed-meta-label">MIMEタイプ</span>
              <span className="parsed-meta-value">{detectImageType(file)}</span>
            </div>
            <div className="parsed-meta-row">
              <span className="parsed-meta-label">ファイルサイズ</span>
              <span className="parsed-meta-value">{formatBytes(file.size)}</span>
            </div>
            {meta ? (
              <>
                <div className="parsed-meta-row">
                  <span className="parsed-meta-label">幅</span>
                  <span className="parsed-meta-value">{meta.width}px</span>
                </div>
                <div className="parsed-meta-row">
                  <span className="parsed-meta-label">高さ</span>
                  <span className="parsed-meta-value">{meta.height}px</span>
                </div>
              </>
            ) : null}
            <div className="parsed-meta-row">
              <span className="parsed-meta-label">EXIF</span>
              <span className="parsed-meta-value">{exif ? 'あり' : exifError ? '読取不可' : 'なし/未検出'}</span>
            </div>
            <div className="parsed-meta-row">
              <span className="parsed-meta-label">GPS情報</span>
              <span className="parsed-meta-value">
                {exif && (exif.latitude !== undefined || exif.longitude !== undefined)
                  ? `あり（緯度 ${String(exif.latitude ?? '不明')} / 経度 ${String(exif.longitude ?? '不明')}）`
                  : exif ? 'なし' : '未検出'}
              </span>
            </div>
            {exif ? <pre className="code-block">{JSON.stringify(exif, null, 2)}</pre> : null}
            <p className="field-hint">
              このツールの削除処理は画像を再エンコードするため、EXIFとGPSを含むすべてのメタデータが失われます。EXIFを保持したままGPSだけを削除する機能は未対応です。
            </p>

            <div className="field">
              <span className="field-label">出力形式（メタデータ削除後）</span>
              <SegmentedControl
                options={[
                  { value: 'png', label: 'PNG' },
                  { value: 'jpeg', label: 'JPEG' },
                  { value: 'webp', label: 'WebP' },
                  { value: 'original', label: '元の形式' },
                ]}
                value={outputFormat}
                onChange={(value) => {
                  setOutputFormat(value as typeof outputFormat);
                  runRef.current += 1;
                  setResult(null);
                }}
                ariaLabel="出力形式"
              />
            </div>
            <RunBar onRun={run} onReset={reset} runLabel="メタデータを削除して保存" loading={processing} disabled={!file || !meta || busy} />
          </div>
        )}
      </OutputPanel>

      {result ? (
        <OutputPanel title="削除後のファイル">
          <div className="stack-sm">
            <p className="tool-note">
              メタデータを削除した画像を生成しました（{formatBytes(result.blob.size)}）。
            </p>
            <div className="parsed-meta-row">
              <span className="parsed-meta-label">削除後のメタデータ再確認</span>
              <span className="parsed-meta-value">
                {resultExif === undefined
                  ? '確認中…'
                  : resultExif && Object.keys(resultExif).length > 0
                    ? 'メタデータが残っています'
                    : 'メタデータなし'}
              </span>
            </div>
            {resultExif && Object.keys(resultExif).length > 0 ? <pre className="code-block">{JSON.stringify(resultExif, null, 2)}</pre> : null}
            <button type="button" className="btn btn--primary btn--sm" onClick={handleDownload}>
              <Download size={15} aria-hidden="true" />
              ダウンロード
            </button>
          </div>
        </OutputPanel>
      ) : null}

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
