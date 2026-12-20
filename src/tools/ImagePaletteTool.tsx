import { Copy, Image as ImageIcon, Palette } from 'lucide-react';
import { useState } from 'react';
import { FileDropzone } from '../components/FileDropzone';
import { ErrorBanner, OutputPanel, Placeholder } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useImageFile } from '../hooks/useImageFile';
import { INPUT_IMAGE_ACCEPT, validateImageFile } from '../lib/image';
import { useCopy } from '../hooks/useCopy';

interface ColorItem { hex: string; count: number; }

export default function ImagePaletteTool() {
  const { file, busy, loadError, setLoadError, selectFile, clearFile } = useImageFile();
  const [colors, setColors] = useState<ColorItem[]>([]);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { notify } = useToast();
  const copy = useCopy();

  const handleFile = (next: File) => {
    setLoadError(null);
    setError(null);
    setColors([]);
    void selectFile(next);
    void (async () => {
      setProcessing(true);
      try {
        // re-decode independently
        const { decodeImageFile } = await import('../lib/image');
        const d = await decodeImageFile(next);
        const canvas = document.createElement('canvas');
        canvas.width = d.width;
        canvas.height = d.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('描画できません。');
        ctx.drawImage(d.source, 0, 0);
        d.close();
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const map = new Map<string, number>();
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const r = data[i] >> 3;
          const g = data[i + 1] >> 3;
          const b = data[i + 2] >> 3;
          const key = `${r},${g},${b}`;
          map.set(key, (map.get(key) ?? 0) + 1);
        }
        const sorted = [...map.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(([key, count]) => {
            const [r, g, b] = key.split(',').map((v) => (Number(v) << 3) + 4);
            const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
            return { hex, count };
          });
        setColors(sorted);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'カラーを抽出できませんでした。');
      } finally {
        setProcessing(false);
      }
    })();
  };

  const reset = () => {
    clearFile();
    setColors([]);
    setError(null);
  };

  const copyAll = async () => {
    const text = colors.map((c) => c.hex).join('\n');
    const ok = await copy(text, 'カラーパレットをコピーしました');
    if (ok) notify('カラーパレットをコピーしました', 'success');
  };

  return (
    <div className="tool-stack">
      <FileDropzone file={file} onFile={handleFile} onClear={reset} onError={(m) => { setLoadError(null); setError(m); }} validate={validateImageFile} accept={INPUT_IMAGE_ACCEPT} icon={ImageIcon} title="カラーを抽出したい画像をドラッグ＆ドロップ" subtitle="またはクリックしてファイルを選択" hint="JPEG・PNG・WebPなど ／ 30MBまで" previewUrl={null} busy={busy || processing} busyLabel="画像を読み込んでいます…" />
      {loadError ? <ErrorBanner message={loadError} /> : null}
      {error ? <ErrorBanner message={error} /> : null}
      <OutputPanel title="抽出カラー" actions={<button type="button" className="btn btn--primary btn--sm" disabled={colors.length === 0} onClick={copyAll}><Copy size={15} />すべてコピー</button>}>
        {processing ? <div className="processing-card"><span>カラーを抽出しています…</span></div> : colors.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '10px' }}>
            {colors.map((color) => (
              <div key={color.hex} style={{ border: '1px solid var(--line)', borderRadius: '12px', overflow: 'hidden', background: 'var(--surface)' }}>
                <div style={{ height: '64px', backgroundColor: color.hex }} />
                <div style={{ padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{color.hex}</span>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={async () => { const ok = await copy(color.hex, 'HEXをコピーしました'); if (ok) notify('HEXをコピーしました', 'success'); }}>
                    <Copy size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : <Placeholder icon={Palette} title="カラーがここに表示されます" description="画像を選択してください。" />}
      </OutputPanel>
      <p className="tool-note">画像はサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
