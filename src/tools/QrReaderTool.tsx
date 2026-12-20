import { Image as ImageIcon, QrCode, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { ErrorBanner, OutputPanel, Placeholder, RunBar } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useCopy } from '../hooks/useCopy';
import { INPUT_IMAGE_ACCEPT, validateImageFile } from '../lib/image';

export default function QrReaderTool() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { notify } = useToast();
  const copy = useCopy();

  const handleFile = (selected: FileList | null) => {
    const f = selected?.[0];
    if (!f) return;
    const err = validateImageFile(f);
    if (err) { setError(err); return; }
    setFile(f); setError(null); setResult(null);
  };

  const run = async () => {
    if (!file) { setError('画像を選択してください。'); return; }
    setProcessing(true); setError(null); setResult(null);
    try {
      const jsQR = (await import('jsqr')).default;
      const img = new Image();
      const url = URL.createObjectURL(file);
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('画像を読み込めませんでした。'));
        img.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('描画できません。');
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      if (!code) throw new Error('QRコードを検出できませんでした。');
      setResult(code.data);
      notify('QRコードを読み取りました', 'success');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'QRコードを読み取れませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="tool-stack">
      <div className="file-drop">
        <input ref={inputRef} type="file" accept={INPUT_IMAGE_ACCEPT} className="file-input" tabIndex={-1} onChange={(e) => handleFile(e.target.files)} />
        <button type="button" className="dropzone-trigger" onClick={() => inputRef.current?.click()}>
          <span className="dropzone-icon" aria-hidden="true"><Upload size={24} /></span>
          <span className="dropzone-title">QRコードを含む画像をドラッグ＆ドロップ</span>
          <span className="dropzone-subtitle">またはクリックしてファイルを選択</span>
          <span className="dropzone-hint">JPEG・PNGなど ／ 30MBまで</span>
        </button>
      </div>
      {file ? <p className="tool-note">{file.name}</p> : null}
      <RunBar onRun={run} onReset={() => { setFile(null); setResult(null); setError(null); }} runLabel="読み取る" loading={processing} disabled={!file} />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="読み取り結果" actions={<button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={() => result && copy(result, '読み取り結果をコピーしました')}><QrCode size={15} />コピー</button>}>
        {processing ? <div className="processing-card"><span>QRコードを読み取っています…</span></div> : result ? <pre className="code-block">{result}</pre> : <Placeholder icon={ImageIcon} title="読み取り結果がここに表示されます" description="QRコードを含む画像を選択し、「読み取る」を押してください。" />}
      </OutputPanel>
      <p className="tool-note">処理はブラウザ内で完結します。</p>
    </div>
  );
}
