import { Barcode, Copy, Download } from 'lucide-react';
import { useRef, useState } from 'react';
import { ErrorBanner, OutputPanel, Placeholder, RunBar } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { downloadBlob } from '../lib/download';

const FORMATS = [
  { value: 'code128', label: 'Code 128' },
  { value: 'ean13', label: 'EAN-13' },
  { value: 'upca', label: 'UPC-A' },
  { value: 'code39', label: 'Code 39' },
];

export default function BarcodeGenerateTool() {
  const [text, setText] = useState('123456789012');
  const [format, setFormat] = useState('code128');
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { notify } = useToast();

  const run = async () => {
    if (!text.trim()) { setError('バーコードにする文字列を入力してください。'); return; }
    setError(null);
    try {
      const bwipjs = await import('bwip-js');
      const canvas = canvasRef.current;
      if (!canvas) throw new Error('描画できません。');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (bwipjs as any).toCanvas(canvas, {
        bcid: format,
        text: text.trim(),
        scale: 3,
        height: 10,
        includetext: true,
        textxalign: 'center',
      });
      setGenerated(true);
      notify('バーコードを生成しました', 'success');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'バーコードを生成できませんでした。');
      setGenerated(false);
    }
  };

  const handleDownload = () => {
    if (!canvasRef.current || !generated) return;
    canvasRef.current.toBlob((blob) => {
      if (!blob) return;
      downloadBlob(blob, 'barcode.png');
      notify('画像のダウンロードを開始しました', 'success');
    });
  };

  const handleCopy = async () => {
    if (!canvasRef.current || !generated) return;
    canvasRef.current.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        notify('画像をコピーしました', 'success');
      } catch {
        notify('コピーできませんでした。', 'error');
      }
    });
  };

  return (
    <div className="tool-stack">
      <div className="field">
        <label htmlFor="barcode-text" className="field-label">文字列</label>
        <input id="barcode-text" className="input input--mono" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="field">
        <span className="field-label">形式</span>
        <select className="input" value={format} onChange={(e) => setFormat(e.target.value)}>
          {FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
      </div>
      <RunBar onRun={run} onReset={() => { setText(''); setGenerated(false); setError(null); }} runLabel="生成する" loading={false} />
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="バーコード" actions={<><button type="button" className="btn btn--primary btn--sm" disabled={!generated} onClick={handleDownload}><Download size={15} />ダウンロード</button><button type="button" className="btn btn--ghost btn--sm" disabled={!generated} onClick={handleCopy}><Copy size={15} />コピー</button></>}>
        {generated ? <canvas ref={canvasRef} style={{ maxWidth: '100%' }} /> : <Placeholder icon={Barcode} title="バーコードがここに表示されます" description="文字列を入力し、「生成する」を押してください。" />}
      </OutputPanel>
      <p className="tool-note">処理はブラウザ内で完結します。</p>
    </div>
  );
}
