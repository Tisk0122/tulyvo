import { Copy, Download, FileCode } from 'lucide-react';
import { useRef, useState } from 'react';
import { ErrorBanner, OutputPanel, Placeholder, RunBar } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { downloadBlob } from '../lib/download';
import { formatBytes } from '../lib/format';

function optimizeSvg(input: string): string {
  let output = input;
  output = output.replace(/<!--[\s\S]*?-->/g, '');
  output = output.replace(/>\s+</g, '><');
  output = output.replace(/\s{2,}/g, ' ');
  output = output.replace(/\s+(=)/g, '=');
  output = output.replace(/(=)\s+/g, '=');
  return output.trim();
}

export default function SvgOptimizeTool() {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { notify } = useToast();

  const run = () => {
    if (!input.trim()) {
      setRunError('SVGを入力または選択してください。');
      return;
    }
    setProcessing(true);
    setRunError(null);
    try {
      const optimized = optimizeSvg(input);
      if (!optimized.includes('<svg')) {
        throw new Error('有効なSVGではありません。');
      }
      setResult(optimized);
      notify('SVGを最適化しました', 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'SVGの最適化に失敗しました。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const reset = () => {
    setInput('');
    setResult(null);
    setRunError(null);
  };

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setInput(String(reader.result ?? ''));
      setResult(null);
      setRunError(null);
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const handleDownload = () => {
    if (!result) return;
    downloadBlob(new Blob([result], { type: 'image/svg+xml' }), 'optimized.svg');
  };

  const handleCopy = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result);
    notify('最適化したSVGをコピーしました', 'success');
  };

  const reduction =
    input && result ? ((input.length - result.length) / input.length) * 100 : 0;

  return (
    <div className="tool-stack">
      <div className="field">
        <label htmlFor="svg-input" className="field-label">
          SVGコード
        </label>
        <textarea
          id="svg-input"
          className="textarea"
          rows={12}
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setResult(null);
            setRunError(null);
          }}
          placeholder="<svg ...>...</svg>"
        />
        <div className="field-actions">
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => fileRef.current?.click()}>
            <FileCode size={15} aria-hidden="true" />
            SVGファイルを選択
          </button>
          <input ref={fileRef} type="file" accept="image/svg+xml,.svg" className="file-input" tabIndex={-1} onChange={handleFile} />
        </div>
      </div>

      <RunBar onRun={run} onReset={reset} runLabel="最適化する" loading={processing} disabled={!input.trim()} />

      {runError ? <ErrorBanner message={runError} /> : null}

      <OutputPanel
        title="最適化結果"
        actions={
          <div className="output-actions">
            <button type="button" className="btn btn--secondary btn--sm" disabled={!result} onClick={handleCopy}>
              <Copy size={15} aria-hidden="true" />
              コピー
            </button>
            <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}>
              <Download size={15} aria-hidden="true" />
              ダウンロード
            </button>
          </div>
        }
      >
        {result ? (
          <div className="stack-sm">
            <p className="tool-note">
              {formatBytes(input.length)} → {formatBytes(result.length)}（{reduction > 0 ? `${reduction.toFixed(1)}%削減` : '変化なし'}）
            </p>
            <pre className="code-block">{result}</pre>
          </div>
        ) : (
          <Placeholder icon={FileCode} title="最適化結果がここに表示されます" description="SVGを入力または選択し、「最適化する」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">処理はこの端末のブラウザ内で行われます。</p>
    </div>
  );
}
