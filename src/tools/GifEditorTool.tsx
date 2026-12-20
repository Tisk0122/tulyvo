import { ArrowDown, ArrowUp, Copy, Download, Film, Play, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { decodeGifAnimation, encodeGifAnimation, type GifFrameData } from '../lib/gif';

interface EditableFrame extends GifFrameData {
  id: string;
}

function makePreview(frame: GifFrameData): string {
  const canvas = document.createElement('canvas');
  canvas.width = frame.imageData.width;
  canvas.height = frame.imageData.height;
  const context = canvas.getContext('2d');
  if (!context) return '';
  context.putImageData(frame.imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

export default function GifEditorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [sourceWidth, setSourceWidth] = useState(0);
  const [sourceHeight, setSourceHeight] = useState(0);
  const [frames, setFrames] = useState<EditableFrame[]>([]);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [loopMode, setLoopMode] = useState<'infinite' | 'count'>('infinite');
  const [loopCount, setLoopCount] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [processing, setProcessing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const runRef = useRef(0);
  const { notify } = useToast();

  const previews = useMemo(() => frames.map(makePreview), [frames]);
  const resultUrl = useMemo(() => (result ? URL.createObjectURL(result) : null), [result]);
  useEffect(() => () => { if (resultUrl) URL.revokeObjectURL(resultUrl); }, [resultUrl]);

  const handleFile = async (next: File) => {
    runRef.current += 1;
    setError(null);
    setResult(null);
    setFile(next);
    setLoading(true);
    setFrames([]);
    try {
      const decoded = await decodeGifAnimation(next);
      setSourceWidth(decoded.width);
      setSourceHeight(decoded.height);
      setWidth(decoded.width);
      setHeight(decoded.height);
      setLoopMode(decoded.loop === null ? 'infinite' : 'count');
      setLoopCount(decoded.loop ?? 0);
      setFrames(decoded.frames.map((frame, index) => ({ ...frame, id: `${index}-${Math.random()}` })));
      setSpeed(1);
      notify(`${decoded.frames.length}フレームのGIFを読み込みました`, 'success');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'GIFを読み込めませんでした。');
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    runRef.current += 1;
    setFile(null);
    setFrames([]);
    setWidth(0);
    setHeight(0);
    setSourceWidth(0);
    setSourceHeight(0);
    setLoopMode('infinite');
    setLoopCount(0);
    setSpeed(1);
    setResult(null);
    setError(null);
  };

  const updateFrame = (id: string, patch: Partial<EditableFrame>) => {
    runRef.current += 1;
    setResult(null);
    setFrames((prev) => prev.map((frame) => (frame.id === id ? { ...frame, ...patch } : frame)));
  };

  const removeFrame = (id: string) => {
    if (frames.length <= 1) {
      setError('フレームは1つ以上必要です。');
      return;
    }
    runRef.current += 1;
    setResult(null);
    setFrames((prev) => prev.filter((frame) => frame.id !== id));
  };

  const duplicateFrame = (id: string) => {
    runRef.current += 1;
    setResult(null);
    setFrames((prev) => {
      const index = prev.findIndex((frame) => frame.id === id);
      if (index < 0) return prev;
      const copy: EditableFrame = { ...prev[index], id: `${Date.now()}-${Math.random()}` };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const moveFrame = (id: string, direction: -1 | 1) => {
    runRef.current += 1;
    setResult(null);
    setFrames((prev) => {
      const index = prev.findIndex((frame) => frame.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const run = async () => {
    if (!file || frames.length === 0 || loading) return;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 16384 || height > 16384) {
      setError('幅と高さは1〜16384pxの整数で指定してください。');
      return;
    }
    runRef.current += 1;
    const runId = runRef.current;
    setProcessing(true);
    setError(null);
    setResult(null);
    try {
      const blob = await encodeGifAnimation(frames, {
        width,
        height,
        loop: loopMode === 'infinite' ? null : Math.max(0, Math.round(loopCount)),
        speed,
      });
      if (runRef.current !== runId) return;
      setResult(blob);
      notify('アニメーションGIFを生成しました', 'success');
    } catch (caught) {
      if (runRef.current !== runId) return;
      setError(caught instanceof Error ? caught.message : 'GIFの生成に失敗しました。');
    } finally {
      if (runRef.current === runId) setProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!file || !result) return;
    downloadBlob(result, `${stripExtension(file.name)}-edited.gif`);
  };

  return (
    <div className="tool-stack">
      <div className={`file-drop ${file ? 'has-file' : ''}`}>
        <input
          ref={inputRef}
          type="file"
          accept="image/gif,.gif"
          className="file-input"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const next = event.target.files?.[0];
            event.target.value = '';
            if (next) void handleFile(next);
          }}
        />
        {file ? (
          <div className="file-card">
            <span className="file-thumb file-thumb--icon" aria-hidden="true"><Film size={22} /></span>
            <div className="file-info">
              <p className="file-name">{file.name}</p>
              <p className="file-meta">
                {formatBytes(file.size)}・{sourceWidth} × {sourceHeight}px・{frames.length}フレーム
              </p>
              {loading ? <span className="file-busy"><Spinner label="GIFを解析しています…" /></span> : null}
            </div>
            <div className="file-actions">
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => inputRef.current?.click()} disabled={loading || processing}>変更</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={reset} disabled={loading || processing} aria-label="GIFを外す"><Trash2 size={15} /></button>
            </div>
          </div>
        ) : (
          <button type="button" className="dropzone-trigger" onClick={() => inputRef.current?.click()}>
            <span className="dropzone-icon" aria-hidden="true"><Upload size={24} /></span>
            <span className="dropzone-title">編集したいアニメーションGIFをドラッグ＆ドロップ</span>
            <span className="dropzone-subtitle">またはクリックしてファイルを選択</span>
            <span className="dropzone-hint">GIFのみ ／ 30MBまで</span>
          </button>
        )}
      </div>

      <p className="tool-note">
        このツールはフレームを解析してGIFを再生成します。元ファイルをそのまま保持したい場合は、画像形式変換のGIF→GIF変換を使用してください。
      </p>

      {error ? <ErrorBanner message={error} /> : null}

      {frames.length > 0 ? (
        <>
          <div className="options-grid">
            <div className="field">
              <div className="field-head">
                <label htmlFor="gif-width" className="field-label">幅</label>
                <span className="field-value">{width}px</span>
              </div>
              <input id="gif-width" type="number" className="input" min={1} max={16384} value={width} onChange={(event) => { setWidth(Number(event.target.value)); runRef.current += 1; setResult(null); }} />
            </div>
            <div className="field">
              <div className="field-head">
                <label htmlFor="gif-height" className="field-label">高さ</label>
                <span className="field-value">{height}px</span>
              </div>
              <input id="gif-height" type="number" className="input" min={1} max={16384} value={height} onChange={(event) => { setHeight(Number(event.target.value)); runRef.current += 1; setResult(null); }} />
            </div>
            <div className="field">
              <div className="field-head">
                <label htmlFor="gif-speed" className="field-label">再生速度</label>
                <span className="field-value">{speed.toFixed(2)}×</span>
              </div>
              <input id="gif-speed" type="range" className="range" min={0.25} max={4} step={0.05} value={speed} onChange={(event) => { setSpeed(Number(event.target.value)); runRef.current += 1; setResult(null); }} />
            </div>
            <div className="field">
              <div className="field-head">
                <label htmlFor="gif-loop-count" className="field-label">ループ回数</label>
              </div>
              <SegmentedControl
                options={[{ value: 'infinite', label: '無限' }, { value: 'count', label: '回数指定' }]}
                value={loopMode}
                onChange={(value) => { setLoopMode(value as typeof loopMode); runRef.current += 1; setResult(null); }}
                ariaLabel="ループ設定"
              />
              {loopMode === 'count' ? (
                <input id="gif-loop-count" type="number" className="input" min={0} max={65535} value={loopCount} onChange={(event) => { setLoopCount(Number(event.target.value)); runRef.current += 1; setResult(null); }} />
              ) : null}
            </div>
          </div>

          <OutputPanel title={`フレーム一覧（${frames.length}）`}>
            <div className="gif-frame-grid">
              {frames.map((frame, index) => (
                <div key={frame.id} className="gif-frame-card">
                  <div className="gif-frame-thumb">
                    <img src={previews[index]} alt={`フレーム ${index + 1}`} />
                    <span className="gif-frame-index">{index + 1}</span>
                  </div>
                  <div className="gif-frame-actions">
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => moveFrame(frame.id, -1)} disabled={index === 0} aria-label="前へ移動"><ArrowUp size={14} /></button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => moveFrame(frame.id, 1)} disabled={index === frames.length - 1} aria-label="後へ移動"><ArrowDown size={14} /></button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => duplicateFrame(frame.id)} aria-label="複製"><Copy size={14} /></button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => removeFrame(frame.id)} aria-label="削除"><Trash2 size={14} /></button>
                  </div>
                  <label className="gif-frame-delay">
                    <span>表示時間</span>
                    <input
                      type="number"
                      className="input"
                      min={20}
                      max={60000}
                      step={10}
                      value={frame.delay}
                      onChange={(event) => updateFrame(frame.id, { delay: Math.max(20, Number(event.target.value) || 20) })}
                    />
                    <span>ms</span>
                  </label>
                </div>
              ))}
            </div>
          </OutputPanel>

          <RunBar onRun={run} onReset={reset} runLabel="GIFを再生成" loading={processing} disabled={loading || frames.length === 0} />

          <OutputPanel
            title="出力前プレビュー"
            actions={<button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={handleDownload}><Download size={15} aria-hidden="true" />GIFをダウンロード</button>}
          >
            {processing ? (
              <div className="processing-card"><Spinner label="アニメーションGIFを生成しています…" /></div>
            ) : resultUrl && result ? (
              <div className="stack-sm">
                <div className="preview-stage gif-preview-stage"><img src={resultUrl} alt="生成したアニメーションGIFのプレビュー" className="preview-image" /></div>
                <p className="tool-note">幅 {width}px・高さ {height}px・{frames.length}フレーム・{formatBytes(result.size)}</p>
              </div>
            ) : (
              <Placeholder icon={Play} title="生成したGIFのプレビューがここに表示されます" description="設定を確認し、「GIFを再生成」を押してください。" />
            )}
          </OutputPanel>
        </>
      ) : null}

      <p className="tool-note">GIFはサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
