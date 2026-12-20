import { Download, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { PdfDropzone } from '../components/PdfToolParts';
import {
  CustomCheckbox,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  Spinner,
} from '../components/ui';
import { useToast } from '../context/ToastContext';
import { usePdfFile } from '../hooks/usePdfFile';
import { downloadBlob } from '../lib/download';
import { formatBytes, stripExtension } from '../lib/format';
import {
  blobToBytes,
  formatPdfDate,
  inspectPdf,
  PDF_METADATA_FIELDS,
  removePdfMetadata,
  type PdfInfo,
  type PdfMetadataField,
} from '../lib/pdf';

interface RemoveResult {
  blob: Blob;
  bytes: Uint8Array;
  before: PdfInfo;
  after: PdfInfo;
  fields: PdfMetadataField[];
}

const ALL_FIELDS = PDF_METADATA_FIELDS.map((entry) => entry.value);

function fieldValue(info: PdfInfo, field: 'title' | 'author' | 'subject' | 'keywords' | 'creator' | 'producer' | 'dates'): string {
  if (field === 'dates') {
    const created = info.creationDate ? formatPdfDate(info.creationDate) : '';
    const modified = info.modificationDate ? formatPdfDate(info.modificationDate) : '';
    if (!created && !modified) return '';
    return `作成: ${created || '未設定'} ／ 更新: ${modified || '未設定'}`;
  }
  return info[field];
}

export default function PdfRemoveMetadataTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load, clear } = usePdfFile();
  const [selected, setSelected] = useState<Set<PdfMetadataField>>(new Set(ALL_FIELDS));
  const [processing, setProcessing] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<RemoveResult | null>(null);
  const { notify } = useToast();

  const handleFiles = async (files: File[]) => {
    setRunError(null);
    setResult(null);
    await load(files[0]);
  };

  const toggleField = (field: PdfMetadataField) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(field)) next.delete(field);
      else next.add(field);
      return next;
    });
    setResult(null);
  };

  const reset = () => {
    clear();
    setSelected(new Set(ALL_FIELDS));
    setRunError(null);
    setResult(null);
  };

  const run = async () => {
    if (!pdf) {
      setRunError('PDFファイルを選択してください。');
      return;
    }
    if (selected.size === 0) {
      setRunError('削除するメタデータの項目を1つ以上選択してください。');
      return;
    }
    setProcessing(true);
    setRunError(null);
    setResult(null);
    try {
      const fields = PDF_METADATA_FIELDS.map((entry) => entry.value).filter((field) => selected.has(field));
      const blob = await removePdfMetadata(pdf.bytes, fields);
      const bytes = await blobToBytes(blob);
      const after = await inspectPdf(bytes, { name: `${stripExtension(pdf.file.name)}-no-metadata.pdf`, size: blob.size });
      setResult({ blob, bytes, before: pdf.info, after, fields });
      notify('PDFのメタデータを削除しました', 'success');
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'メタデータを削除できませんでした。');
      setResult(null);
    } finally {
      setProcessing(false);
    }
  };

  const download = () => {
    if (!result || !pdf) return;
    downloadBlob(result.blob, `${stripExtension(pdf.file.name)}-no-metadata.pdf`);
    notify('PDFのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void handleFiles(files)}
        onRejected={(message) => setLoadError(message)}
        title="メタデータを削除したいPDFをドラッグ＆ドロップ"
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
        <span className="field-label">削除するメタデータ（削除可能な項目）</span>
        <div className="pdf-check-grid">
          {PDF_METADATA_FIELDS.map((entry) => (
            <label key={entry.value} className={`icon-size-option ${selected.has(entry.value) ? 'is-selected' : ''}`.trim()}>
              <CustomCheckbox checked={selected.has(entry.value)} disabled={processing} onChange={() => toggleField(entry.value)} label={entry.label} />
            </label>
          ))}
        </div>
        <div className="pdf-range-row" style={{ marginTop: 4 }}>
          <button type="button" className="chip-btn" onClick={() => { setSelected(new Set(ALL_FIELDS)); setResult(null); }} disabled={processing}>
            すべて選択
          </button>
          <button type="button" className="chip-btn" onClick={() => { setSelected(new Set()); setResult(null); }} disabled={processing}>
            すべて解除
          </button>
        </div>
        <p className="field-hint">
          削除できるのは、タイトル・作成者・件名・キーワード・作成ソフト・PDF作成エンジン・作成日時/更新日時と、XMPメタデータです。
          ページ数・ページサイズ・PDFバージョンは文書の構造に必要な情報のため削除できません。
        </p>
      </div>

      <RunBar onRun={() => void run()} onReset={reset} runLabel="メタデータを削除" loading={processing} disabled={!pdf || loading || selected.size === 0} />

      {loadError || runError ? <ErrorBanner message={loadError ?? runError ?? ''} /> : null}

      <OutputPanel
        title="削除結果の確認"
        actions={
          <button type="button" className="btn btn--primary btn--sm" disabled={!result} onClick={download}>
            <Download size={15} aria-hidden="true" />
            ダウンロード
          </button>
        }
      >
        {processing ? (
          <div className="processing-card">
            <Spinner label="メタデータを削除しています…" />
          </div>
        ) : result ? (
          <div className="stack-sm">
            <p className="tool-note">
              削除後のPDFを読み込み直して確認した内容です。ファイルサイズ: {formatBytes(result.before.fileSize)} → {formatBytes(result.blob.size)}。
            </p>
            <div className="pdf-meta-list">
              {PDF_METADATA_FIELDS.map((entry) => {
                const wasSelected = result.fields.includes(entry.value);
                const before = fieldValue(result.before, entry.value);
                const after = fieldValue(result.after, entry.value);
                return (
                  <div key={entry.value} className={`pdf-meta-item ${wasSelected ? 'pdf-meta-item--wide' : ''}`.trim()}>
                    <span className="pdf-meta-key">
                      {entry.label}
                      {wasSelected ? '（削除済み）' : '（保持）'}
                    </span>
                    <span className="pdf-meta-value">
                      削除前: {before || '未設定'}
                      <br />
                      削除後: {after || '未設定'}
                    </span>
                  </div>
                );
              })}
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">ページ数（削除不可）</span>
                <span className="pdf-meta-value">{result.after.pageCount}ページ</span>
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">PDFバージョン（削除不可）</span>
                <span className="pdf-meta-value">{result.after.pdfVersion}</span>
              </div>
            </div>
            <div className="pdf-result-note">
              削除後のファイルで、選択した項目が「未設定」になっていることを確認しました。ページ数とPDFバージョンは保持されています。
            </div>
          </div>
        ) : (
          <Placeholder icon={ShieldOff} title="削除結果がここに表示されます" description="PDFを選択し、削除する項目を選んで「メタデータを削除」を押してください。" />
        )}
      </OutputPanel>

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。処理に失敗しても元のPDFは変更されません。</p>
    </div>
  );
}
