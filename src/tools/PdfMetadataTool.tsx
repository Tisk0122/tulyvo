import { FileText, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, Placeholder, Spinner } from '../components/ui';
import { usePdfFile } from '../hooks/usePdfFile';
import { formatBytes } from '../lib/format';
import { formatPdfDate, MM_TO_PT } from '../lib/pdf';

function SummaryValue({ value }: { value: string }) {
  return <span className={`pdf-meta-value ${value ? '' : 'is-empty'}`.trim()}>{value || '未設定'}</span>;
}

export default function PdfMetadataTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load } = usePdfFile();

  if (!pdf && !loading) {
    return (
      <div className="tool-stack">
        <PdfDropzone
          onFiles={(files) => void load(files[0])}
          onRejected={(message) => setLoadError(message)}
          title="メタデータを確認したいPDFをドラッグ＆ドロップ"
        />
        {loadError ? <ErrorBanner message={loadError} /> : null}
        <OutputPanel title="メタデータ">
          <Placeholder icon={Info} title="PDFのメタデータがここに表示されます" description="PDFを選択すると、タイトル・作成者・日時・ページ数などを確認できます。" />
        </OutputPanel>
        <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。暗号化・パスワード保護されたPDFは読み込めません。</p>
      </div>
    );
  }

  const info = pdf?.info;

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void load(files[0])}
        onRejected={(message) => setLoadError(message)}
        disabled={loading}
      />

      {loading ? (
        <div className="processing-card">
          <Spinner label="PDFを読み込んでいます…" />
        </div>
      ) : null}

      {loadError ? <ErrorBanner message={loadError} /> : null}

      {pdf && info ? (
        <>
          <div className="pdf-file-summary">
            <strong>{pdf.file.name}</strong>
            <span>{formatBytes(pdf.file.size)}</span>
            <span className="pdf-file-summary-meta">{info.pageCount}ページ・PDF {info.pdfVersion}</span>
          </div>

          <OutputPanel title="基本情報">
            <div className="pdf-stat-grid">
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">ページ数</span>
                <span className="pdf-stat-value">{info.pageCount}ページ</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">ファイルサイズ</span>
                <span className="pdf-stat-value">{formatBytes(info.fileSize)}</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">PDFバージョン</span>
                <span className="pdf-stat-value">{info.pdfVersion}</span>
              </div>
              <div className="pdf-stat-card">
                <span className="pdf-stat-label">暗号化</span>
                <span className="pdf-stat-value">なし（読み込み可）</span>
              </div>
            </div>
            <p className="field-hint">暗号化・パスワード保護されたPDFには対応していません。読み込むとエラーが表示されます。</p>
          </OutputPanel>

          <OutputPanel title="メタデータ">
            <div className="pdf-meta-list">
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">タイトル</span>
                <SummaryValue value={info.title} />
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">作成者</span>
                <SummaryValue value={info.author} />
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">作成日時</span>
                <SummaryValue value={info.creationDate ? formatPdfDate(info.creationDate) : ''} />
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">更新日時</span>
                <SummaryValue value={info.modificationDate ? formatPdfDate(info.modificationDate) : ''} />
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">件名（サブジェクト）</span>
                <SummaryValue value={info.subject} />
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">キーワード</span>
                <SummaryValue value={info.keywords} />
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">作成ソフト</span>
                <SummaryValue value={info.creator} />
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">PDF作成エンジン</span>
                <SummaryValue value={info.producer} />
              </div>
            </div>
            <p className="field-hint">
              メタデータを削除したい場合は <Link to="/tools/pdf-remove-metadata">PDFメタデータ削除</Link> ツールを使ってください。
            </p>
          </OutputPanel>

          <OutputPanel title="ページサイズ">
            <div className="pdf-page-list">
              {info.pages.map((page) => (
                <div key={page.pageNumber} className="pdf-page-list-row">
                  <strong>ページ {page.pageNumber}</strong>
                  <span>
                    {page.width.toFixed(1)} × {page.height.toFixed(1)} pt ／{' '}
                    {(page.width / MM_TO_PT).toFixed(1)} × {(page.height / MM_TO_PT).toFixed(1)} mm ／ {page.sizeLabel}
                    {page.rotation ? ` ／ 回転 ${page.rotation}°` : ''}
                  </span>
                </div>
              ))}
            </div>
          </OutputPanel>
        </>
      ) : null}

      {!pdf ? (
        <OutputPanel title="メタデータ">
          <Placeholder icon={FileText} title="PDFのメタデータがここに表示されます" description="PDFを選択してください。" />
        </OutputPanel>
      ) : null}

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
