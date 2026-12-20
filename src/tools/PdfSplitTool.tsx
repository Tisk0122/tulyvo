import { Download, FileText, Scissors } from 'lucide-react';
import { useState } from 'react';
import { PdfBytesPreview, PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, Placeholder, RunBar, SegmentedControl, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import { extractPdfPages } from '../lib/pdf';
import { formatPageSelection, parsePageRanges, parsePageSelection } from '../lib/pdfRanges';

type SplitMode = 'range' | 'extract' | 'keep' | 'odd' | 'even' | 'each';

interface SplitOutput {
  name: string;
  blob: Blob;
  bytes: Uint8Array;
  pageCount: number;
  pageLabel: string;
}

export default function PdfSplitTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [mode, setMode] = useState<SplitMode>('range');
  const [input, setInput] = useState('1-1');
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [outputs, setOutputs] = useState<SplitOutput[]>([]);
  const [progress, setProgress] = useState<string>('');
  const { notify } = useToast();

  const clearResult = () => {
    setOutputs([]);
    setRunError(null);
  };

  const handleFiles = async (files: File[]) => {
    clearResult();
    setInput('1-1');
    await load(files[0]);
  };

  const reset = () => {
    clear();
    setMode('range');
    setInput('1-1');
    clearResult();
    setProgress('');
  };

  const run = async () => {
    if (!pdf) {
      setRunError('PDFファイルを選択してください。');
      return;
    }
    setProcessing(true);
    setRunError(null);
    setOutputs([]);
    setProgress('');
    try {
      const total = pdf.info.pageCount;
      const base = stripExtension(pdf.file.name);
      const results: SplitOutput[] = [];
      const makeOutput = async (indices: number[], name: string, pageLabel: string) => {
        const blob = await extractPdfPages(pdf.bytes, indices);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        results.push({ name, blob, bytes, pageCount: indices.length, pageLabel });
      };

      if (mode === 'range') {
        const parts = parsePageRanges(input, total);
        for (let index = 0; index < parts.length; index += 1) {
          const part = parts[index];
          setProgress(`${index + 1} / ${parts.length} 個のPDFを作成中…`);
          await makeOutput(part.indices, `${base}-${part.label}.pdf`, `ページ ${part.label}`);
        }
      } else if (mode === 'extract' || mode === 'keep') {
        const indices = parsePageSelection(input, total);
        const suffix = mode === 'keep' ? 'kept' : 'extracted';
        await makeOutput(indices, `${base}-${suffix}.pdf`, `ページ ${formatPageSelection(indices)}`);
      } else if (mode === 'odd' || mode === 'even') {
        const indices = Array.from({ length: total }, (_, index) => index).filter((index) =>
          mode === 'odd' ? (index + 1) % 2 === 1 : (index + 1) % 2 === 0,
        );
        if (indices.length === 0) throw new Error(mode === 'odd' ? '奇数ページがありません。' : '偶数ページがありません。');
        await makeOutput(indices, `${base}-${mode}.pdf`, `ページ ${formatPageSelection(indices)}`);
      } else {
        for (let index = 0; index < total; index += 1) {
          setProgress(`${index + 1} / ${total} ページを分割中…`);
          await makeOutput([index], `${base}-page-${index + 1}.pdf`, `ページ ${index + 1}`);
        }
      }
      setOutputs(results);
      setProgress('');
      notify(results.length > 1 ? `${results.length}個のPDFに分割しました` : 'PDFを分割しました', 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'PDFを分割できませんでした。');
      setOutputs([]);
    } finally {
      setProcessing(false);
    }
  };

  const downloadZip = async () => {
    if (outputs.length === 0) return;
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    const used = new Map<string, number>();
    outputs.forEach((output) => {
      const count = used.get(output.name) ?? 0;
      used.set(output.name, count + 1);
      const name = count === 0 ? output.name : `${output.name.replace(/\.pdf$/i, '')}-${count + 1}.pdf`;
      zip.file(name, output.blob);
    });
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, `${pdf ? stripExtension(pdf.file.name) : 'split'}-split.zip`);
    notify('ZIPのダウンロードを開始しました', 'success');
  };

  const downloadOne = (output: SplitOutput) => {
    downloadBlob(output.blob, output.name);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  const modeLabels: Record<SplitMode, string> = {
    range: '範囲ごとに分割',
    extract: 'ページを抽出',
    keep: '指定ページを残す',
    odd: '奇数ページ',
    even: '偶数ページ',
    each: '1ページごと',
  };

  const needsInput = mode === 'range' || mode === 'extract' || mode === 'keep';
  const inputLabel = mode === 'range' ? '分割するページ範囲（例: 1-3,5,7-8）' : mode === 'keep' ? '残すページ（例: 1,3-5）' : '抽出するページ（例: 1-3,5）';
  const inputPlaceholder = mode === 'range' ? '1-3,5,7-8' : '1-3,5';
  const primaryOutput = outputs.length === 1 ? outputs[0] : null;

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="分割・抽出したいPDFをドラッグ＆ドロップ"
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
        <span className="field-label">分割・抽出の方法</span>
        <SegmentedControl
          options={(Object.keys(modeLabels) as SplitMode[]).map((value) => ({ value, label: modeLabels[value] }))}
          value={mode}
          onChange={(value) => {
            setMode(value);
            clearResult();
          }}
          ariaLabel="分割・抽出の方法"
        />
        <p className="field-hint">
          {mode === 'range' && 'カンマ区切りの範囲ごとに、別々のPDFファイルを作成します。'}
          {mode === 'extract' && '指定したページ番号・範囲をまとめて1つのPDFに抽出します。'}
          {mode === 'keep' && '指定したページだけを残し、それ以外のページを削除したPDFを作成します。'}
          {mode === 'odd' && '奇数ページ（1, 3, 5…）だけを抽出して1つのPDFにします。'}
          {mode === 'even' && '偶数ページ（2, 4, 6…）だけを抽出して1つのPDFにします。'}
          {mode === 'each' && 'すべてのページを1ページずつ別のPDFに分割します。ページ数が多い場合は時間がかかります。'}
        </p>
      </div>

      {needsInput ? (
        <div className="field">
          <label htmlFor="pdf-split-input" className="field-label">
            {inputLabel}
          </label>
          <input
            id="pdf-split-input"
            className="input input--mono"
            value={input}
            disabled={processing}
            placeholder={inputPlaceholder}
            onChange={(event) => {
              setInput(event.target.value);
              clearResult();
            }}
          />
          <p className="field-hint">ページ番号は1から始まります。「1-3,5」のようにカンマ区切りで指定してください。</p>
        </div>
      ) : null}

      <RunBar onRun={() => void run()} onReset={reset} runLabel="分割する" loading={processing} disabled={!pdf || loading} />

      {loadError || runError ? <ErrorBanner message={loadError ?? runError ?? ''} /> : null}

      <OutputPanel
        title="分割結果"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={outputs.length === 0} onClick={() => (primaryOutput ? downloadOne(primaryOutput) : void downloadZip())}>
            <Download size={15} aria-hidden="true" />
            {outputs.length > 1 ? 'ZIPで一括ダウンロード' : 'ダウンロード'}
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label={progress || 'PDFを分割しています…'} />
          </div>
        ) : outputs.length > 0 ? (
          <div className="stack-sm">
            <p className="tool-note">
              {outputs.length === 1 ? '作成したPDFをダウンロードできます。' : `${outputs.length}個のPDFを作成しました。個別にダウンロードするか、ZIPで一括ダウンロードできます。`}
            </p>
            {primaryOutput ? <PdfBytesPreview bytes={primaryOutput.bytes} /> : null}
            <div className="file-list">
              {outputs.map((output, index) => (
                <div key={`${output.name}-${index}`} className="file-list-item">
                  <FileText size={16} aria-hidden="true" />
                  <span className="file-list-name">{output.name}</span>
                  <span className="file-list-meta">
                    {output.pageLabel}・{output.pageCount}ページ・{formatBytes(output.blob.size)}
                  </span>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => downloadOne(output)} aria-label={`${output.name}をダウンロード`}>
                    <Download size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <Placeholder icon={Scissors} title="分割結果がここに表示されます" description="PDFを選択し、分割方法を指定して「分割する」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
