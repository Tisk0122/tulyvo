import { Copy, Download, Image as ImageIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useCopy } from '../hooks/useCopy';
import { downloadBlob } from '../lib/download';
import { INPUT_IMAGE_ACCEPT, validateImageFile } from '../lib/image';

export default function ImageBase64Tool() {
  const [mode, setMode] = useState<'encode' | 'decode'>('encode');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dataUri, setDataUri] = useState('');
  const [decodedSrc, setDecodedSrc] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { notify } = useToast();
  const copy = useCopy();

  const handleFile = (selected: FileList | null) => {
    const f = selected?.[0];
    if (!f) return;
    const err = validateImageFile(f);
    if (err) { setError(err); return; }
    setFile(f); setError(null); setDataUri(''); setDecodedSrc(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      setPreviewUrl(result);
      setDataUri(result);
    };
    reader.readAsDataURL(f);
  };

  const decode = () => {
    const value = dataUri.trim();
    if (!value) { setError('Base64またはData URIを入力してください。'); return; }
    let src = value;
    if (!src.startsWith('data:')) src = `data:image/png;base64,${src}`;
    setDecodedSrc(src);
    setError(null);
  };

  const handleDownload = () => {
    if (!decodedSrc) return;
    fetch(decodedSrc).then((r) => r.blob()).then((blob) => {
      downloadBlob(blob, 'decoded-image.png');
      notify('画像のダウンロードを開始しました', 'success');
    });
  };

  return (
    <div className="tool-stack">
      <div className="field">
        <span className="field-label">モード</span>
        <SegmentedControl options={[{ value: 'encode', label: '画像→Base64' }, { value: 'decode', label: 'Base64→画像' }]} value={mode} onChange={(v) => { setMode(v as typeof mode); setError(null); }} ariaLabel="モード" />
      </div>

      {mode === 'encode' ? (
        <>
          <div className="file-drop">
            <input ref={inputRef} type="file" accept={INPUT_IMAGE_ACCEPT} className="file-input" tabIndex={-1} onChange={(e) => handleFile(e.target.files)} />
            <button type="button" className="dropzone-trigger" onClick={() => inputRef.current?.click()}>
              <span className="dropzone-icon" aria-hidden="true"><ImageIcon size={24} /></span>
              <span className="dropzone-title">Base64に変換したい画像をドラッグ＆ドロップ</span>
              <span className="dropzone-subtitle">またはクリックしてファイルを選択</span>
              <span className="dropzone-hint">JPEG・PNG・WebPなど ／ 30MBまで</span>
            </button>
          </div>
          {file ? <p className="tool-note">{file.name}</p> : null}
          {previewUrl ? <img src={previewUrl} alt="プレビュー" style={{ maxWidth: '100%', borderRadius: '12px' }} /> : null}
          <OutputPanel title="Base64 / Data URI" actions={<button type="button" className="btn btn--primary btn--sm" disabled={!dataUri} onClick={() => copy(dataUri, 'Data URIをコピーしました')}><Copy size={15} />コピー</button>}>
            <textarea className="textarea" rows={6} value={dataUri} readOnly spellCheck={false} />
          </OutputPanel>
        </>
      ) : (
        <>
          <div className="field">
            <label htmlFor="base64-input" className="field-label">Base64またはData URI</label>
            <textarea id="base64-input" className="textarea" rows={6} value={dataUri} onChange={(e) => setDataUri(e.target.value)} spellCheck={false} />
          </div>
          <RunBar onRun={decode} onReset={() => { setDataUri(''); setDecodedSrc(null); setError(null); }} runLabel="デコードする" loading={false} />
          {error ? <ErrorBanner message={error} /> : null}
          <OutputPanel title="画像プレビュー" actions={<button type="button" className="btn btn--primary btn--sm" disabled={!decodedSrc} onClick={handleDownload}><Download size={15} />ダウンロード</button>}>
            {decodedSrc ? <img src={decodedSrc} alt="デコード結果" style={{ maxWidth: '100%', borderRadius: '12px' }} /> : <Placeholder icon={ImageIcon} title="画像がここに表示されます" description="Base64またはData URIを入力し、「デコードする」を押してください。" />}
          </OutputPanel>
        </>
      )}
      <p className="tool-note">処理はブラウザ内で完結します。</p>
    </div>
  );
}
