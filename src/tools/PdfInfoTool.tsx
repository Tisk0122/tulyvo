import { FileText } from 'lucide-react';
import { useMemo } from 'react';
import { PdfDropzone } from '../components/PdfToolParts';
import { ErrorBanner, OutputPanel, Placeholder, Spinner } from '../components/ui';
import { usePdfFile } from '../hooks/usePdfFile';
import { formatBytes } from '../lib/format';
import { MM_TO_PT } from '../lib/pdf';

export default function PdfInfoTool() {
  const { pdf, loading, error: loadError, setError: setLoadError, load } = usePdfFile();

  const sizeSummary = useMemo(() => {
    if (!pdf) return [];
    const counts = new Map<string, { label: string; count: number; sample: string }>();
    pdf.info.pages.forEach((page) => {
      const key = `${page.sizeLabel}:${Math.round(page.width)}x${Math.round(page.height)}`;
      const existing = counts.get(key);
      if (existing) existing.count += 1;
      else {
        counts.set(key, {
          label: page.sizeLabel,
          count: 1,
          sample: `${page.width.toFixed(1)} × ${page.height.toFixed(1)} pt`,
        });
      }
    });
    return Array.from(counts.values());
  }, [pdf]);

  return (
    <div className="tool-stack">
      <PdfDropzone
        onFiles={(files) => void load(files[0])}
        onRejected={(message) => setLoadError(message)}
        title="ファイル情報を確認したいPDFをドラッグ＆ドロップ"
        disabled={loading}
      />

      {loading ? (
        <div className="processing-card">
          <Spinner label="PDFを読み込んでいます…" />
        </div>
      ) : null}

      {loadError ? <ErrorBanner message={loadError} /> : null}

      {pdf ? (
        <>
          <div className="pdf-file-summary">
            <strong>{pdf.file.name}</strong>
            <span>{formatBytes(pdf.file.size)}</span>
            <span className="pdf-file-summary-meta">{pdf.info.pageCount}ページ</span>
          </div>

          <OutputPanel title="ファイル情報">
            <div className="pdf-meta-list">
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">ファイル名</span>
                <span className="pdf-meta-value">{pdf.file.name}</span>
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">ファイルサイズ</span>
                <span className="pdf-meta-value">{formatBytes(pdf.info.fileSize)}（{pdf.info.fileSize.toLocaleString('ja-JP')} バイト）</span>
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">ページ数</span>
                <span className="pdf-meta-value">{pdf.info.pageCount}ページ</span>
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">PDFバージョン</span>
                <span className="pdf-meta-value">{pdf.info.pdfVersion}（ヘッダー: %PDF-{pdf.info.pdfVersion}）</span>
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">暗号化・パスワード保護</span>
                <span className="pdf-meta-value">なし（読み込み・処理が可能です）</span>
              </div>
              <div className="pdf-meta-item">
                <span className="pdf-meta-key">ファイル形式</span>
                <span className="pdf-meta-value">PDF（Portable Document Format）</span>
              </div>
            </div>
            <p className="field-hint">暗号化・パスワード保護されたPDFには対応していません。読み込むとエラーが表示されます。</p>
          </OutputPanel>

          <OutputPanel title="ページサイズの構成">
            {sizeSummary.length > 0 ? (
              <div className="pdf-stat-grid">
                {sizeSummary.map((entry) => (
                  <div key={`${entry.label}-${entry.sample}`} className="pdf-stat-card">
                    <span className="pdf-stat-label">{entry.label}</span>
                    <span className="pdf-stat-value">{entry.count}ページ</span>
                    <span className="field-hint">{entry.sample}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </OutputPanel>

          <OutputPanel title="ページごとの情報">
            <div className="pdf-page-list">
              {pdf.info.pages.map((page) => (
                <div key={page.pageNumber} className="pdf-page-list-row">
                  <strong>ページ {page.pageNumber}</strong>
                  <span>
                    幅 {(page.width / MM_TO_PT).toFixed(1)}mm（{page.width.toFixed(1)}pt） ／ 高さ {(page.height / MM_TO_PT).toFixed(1)}mm（{page.height.toFixed(1)}pt） ／ {page.sizeLabel}
                    {page.rotation ? ` ／ 回転 ${page.rotation}°` : ''}
                  </span>
                </div>
              ))}
            </div>
          </OutputPanel>
        </>
      ) : null}

      {!pdf && !loading ? (
        <OutputPanel title="ファイル情報">
          <Placeholder icon={FileText} title="PDFのファイル情報がここに表示されます" description="PDFを選択すると、ファイルサイズ・ページ数・PDFバージョン・ページサイズを確認できます。" />
        </OutputPanel>
      ) : null}

      <p className="tool-note">PDFはサーバーに送信されず、この端末のブラウザ内で処理されます。</p>
    </div>
  );
}
