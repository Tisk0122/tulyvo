import { Download, Image as ImageIcon, Layers } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import {
  CustomCheckbox,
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
import { downloadBlob } from '../lib/download';
import { INPUT_IMAGE_ACCEPT, encodeMultiSizeIco, renderImage, validateImageFile } from '../lib/image';
import JSZip from 'jszip';

const ALL_SIZES = [16, 32, 48, 64, 128, 180, 192, 256, 512];

const PRESETS: { value: string; label: string; sizes: number[] }[] = [
  { value: 'standard', label: '基本セット', sizes: [16, 32, 48] },
  { value: 'apple', label: 'Apple Touch', sizes: [180] },
  { value: 'android', label: 'Android Chrome', sizes: [192, 512] },
  { value: 'all', label: 'すべて', sizes: ALL_SIZES },
];

function buildHeadHtml(): string {
  return [
    '<link rel="icon" href="/favicon.ico" sizes="any">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
  ].join('\n');
}

function buildManifest(): string {
  return JSON.stringify(
    {
      name: 'My App',
      short_name: 'App',
      icons: [
        { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
      ],
      theme_color: '#ffffff',
      background_color: '#ffffff',
      display: 'standalone',
    },
    null,
    2,
  );
}

export default function FaviconTool() {
  const { file, previewUrl, meta, busy, loadError, setLoadError, selectFile, clearFile, getDecoded } = useImageFile();
  const [preset, setPreset] = useState('all');
  const [selectedSizes, setSelectedSizes] = useState<number[]>(ALL_SIZES);
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [icoSummary, setIcoSummary] = useState<string>('');
  const [generatedSizes, setGeneratedSizes] = useState<number[]>([]);
  const runRef = useRef(0);
  const { notify } = useToast();
  const resultRef = useRef<Blob | null>(null);

  const working = busy || processing;
  const error = loadError ?? runError;
  const icoSizes = useMemo(() => {
    const candidates = selectedSizes.filter((size) => size <= 256);
    return candidates.length > 0 ? candidates : [16, 32, 48];
  }, [selectedSizes]);

  const handleFile = (next: File) => {
    runRef.current += 1;
    setProcessing(false);
    setLoadError(null);
    setRunError(null);
    setReady(false);
    setIcoSummary('');
    resultRef.current = null;
    void selectFile(next);
  };

  const toggleSize = (size: number) => {
    setSelectedSizes((prev) => (prev.includes(size) ? prev.filter((entry) => entry !== size) : [...prev, size].sort((a, b) => a - b)));
    setPreset('custom');
    setReady(false);
    resultRef.current = null;
  };

  const applyPreset = (value: string) => {
    setPreset(value);
    const preset = PRESETS.find((entry) => entry.value === value);
    if (preset) setSelectedSizes(preset.sizes);
    setReady(false);
    resultRef.current = null;
  };

  const run = async () => {
    if (!file || !meta || working) return;
    if (selectedSizes.length === 0) {
      setRunError('出力するサイズを1つ以上選択してください。');
      return;
    }
    const decoded = getDecoded();
    if (!decoded) {
      setRunError('画像を読み込めませんでした。');
      return;
    }
    runRef.current += 1;
    const runId = runRef.current;
    setProcessing(true);
    setRunError(null);
    setReady(false);
    try {
      const zip = new JSZip();
      const pngBySize = new Map<number, Blob>();
      const sizesToRender = Array.from(new Set([...selectedSizes, 180, 192, 512])).sort((a, b) => a - b);
      for (const size of sizesToRender) {
        const blob = await renderImage(decoded.source, size, size, 'image/png', 1);
        pngBySize.set(size, blob);
      }
      for (const size of selectedSizes) {
        const blob = pngBySize.get(size);
        if (blob) zip.file(`favicon-${size}x${size}.png`, blob);
      }
      const icoEntries = icoSizes.map((size) => ({ size, blob: pngBySize.get(size)! }));
      const icoBlob = await encodeMultiSizeIco(icoEntries);
      zip.file('favicon.ico', icoBlob);
      zip.file('favicon.png', pngBySize.get(32) ?? pngBySize.get(selectedSizes[0])!);
      zip.file('apple-touch-icon.png', pngBySize.get(180)!);
      zip.file('android-chrome-192x192.png', pngBySize.get(192)!);
      zip.file('android-chrome-512x512.png', pngBySize.get(512)!);
      zip.file('site.webmanifest', buildManifest());
      zip.file('head.html', buildHeadHtml());
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      resultRef.current = zipBlob;
      if (runRef.current !== runId) return;
      const icoHeader = new DataView(await icoBlob.slice(0, 6).arrayBuffer());
      const icoCount = icoHeader.getUint16(4, true);
      setIcoSummary(`favicon.ico に ${icoCount} サイズ（${icoSizes.join(', ')}px）を格納`);
      setGeneratedSizes([...selectedSizes]);
      setReady(true);
      notify('ファビコンを生成しました', 'success');
    } catch (caught) {
      if (runRef.current !== runId) return;
      setRunError(caught instanceof Error ? caught.message : 'ファビコンの生成に失敗しました。');
      setReady(false);
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  useRunHotkey(run, Boolean(file) && Boolean(meta) && !working);

  const reset = () => {
    runRef.current += 1;
    setProcessing(false);
    clearFile();
    setRunError(null);
    setReady(false);
    setIcoSummary('');
    setGeneratedSizes([]);
    resultRef.current = null;
  };

  const handleDownload = () => {
    if (!resultRef.current) return;
    downloadBlob(resultRef.current, 'favicon-pack.zip');
  };

  return (
    <div className="tool-stack">
      <FileDropzone
        file={file}
        onFile={handleFile}
        onClear={reset}
        onError={(message) => { setLoadError(null); setRunError(message); }}
        validate={validateImageFile}
        accept={INPUT_IMAGE_ACCEPT}
        icon={ImageIcon}
        title="ファビコンにしたい画像をドラッグ＆ドロップ"
        subtitle="またはクリックしてファイルを選択"
        hint="JPEG・PNG・WebP・AVIFなど ／ 30MBまで"
        previewUrl={previewUrl}
        busy={working}
        busyLabel="画像を読み込んでいます…"
      />

      <div className="options-grid">
        <div className="field">
          <span className="field-label">用途別セット</span>
          <SegmentedControl
            options={PRESETS.map((entry) => ({ value: entry.value, label: entry.label }))}
            value={preset}
            onChange={applyPreset}
            ariaLabel="用途別セット"
          />
        </div>
        <div className="field">
          <span className="field-label">PNG出力サイズ（複数選択可）</span>
          <div className="icon-size-grid">
            {ALL_SIZES.map((size) => (
              <label key={size} className={`icon-size-option ${selectedSizes.includes(size) ? 'is-selected' : ''}`}>
                <CustomCheckbox checked={selectedSizes.includes(size)} onChange={() => toggleSize(size)} label={`${size}×${size}`} />
              </label>
            ))}
          </div>
        </div>
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="生成する" loading={processing} disabled={!file || !meta || busy || selectedSizes.length === 0} />

      {error ? <ErrorBanner message={error} /> : null}

      <OutputPanel
        title="ファビコン生成結果"
        actions={<button type="button" className="btn btn--primary btn--sm" disabled={!ready} onClick={handleDownload}><Download size={15} aria-hidden="true" />ZIPをダウンロード</button>}
      >
        {processing ? (
          <div className="processing-card"><Spinner label="ファビコンを生成しています…" /></div>
        ) : ready ? (
          <div className="stack-sm">
            <p className="tool-note">{generatedSizes.length}種類のPNGと用途別セットをZIPにまとめました。{meta ? `${meta.width} × ${meta.height}px の元画像から作成しています。` : ''}</p>
            <p className="tool-note">{icoSummary}</p>
            <p className="tool-note">同梱ファイル: favicon.ico / favicon.png / apple-touch-icon.png / android-chrome-192x192.png / android-chrome-512x512.png / site.webmanifest / head.html</p>
            <pre className="code-block">{buildHeadHtml()}</pre>
          </div>
        ) : (
          <Placeholder icon={Layers} title="ファビコンがここに表示されます" description="サイズを選択し、「生成する」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
