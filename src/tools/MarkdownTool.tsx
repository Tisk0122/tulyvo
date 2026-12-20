import { Code2, Download, FileText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, CopyButton, OutputPanel, Placeholder, RunBar } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { useToast } from '../context/ToastContext';
import { downloadText } from '../lib/download';
import { buildMarkdownHtmlDocument, renderMarkdown } from '../lib/markdown';

const PLACEHOLDER = `# 見出し

Markdownを入力すると、ここにプレビューが表示されます。

- リスト
- **太字** や *斜体*
- [リンク](https://example.com)

\`\`\`
コードブロックにも対応しています
\`\`\``;

function extractTitle(source: string): string {
  const match = source.match(/^\s*#\s+(.+)$/m);
  return match ? match[1].replace(/[*_`~]/g, '').trim() : 'Markdown document';
}

export default function MarkdownTool() {
  const [source, setSource] = useState('');
  const copy = useCopy();
  const { notify } = useToast();

  const html = useMemo(() => (source.trim() ? renderMarkdown(source) : ''), [source]);
  const lineCount = source ? source.split(/\r\n|\r|\n/).length : 0;

  const reset = () => setSource('');

  const saveHtml = () => {
    if (!source.trim()) return;
    const documentHtml = buildMarkdownHtmlDocument(extractTitle(source), html);
    downloadText(documentHtml, 'document.html', 'text/html;charset=utf-8');
    notify('HTMLのダウンロードを開始しました', 'success');
  };

  return (
    <div className="tool-stack">
      <div className="markdown-split">
        <div className="markdown-pane">
          <div className="pane-head">
            <label htmlFor="markdown-input" className="field-label">
              Markdown
            </label>
            <span className="pane-meta">入力</span>
          </div>
          <textarea
            id="markdown-input"
            className="textarea textarea--mono markdown-editor"
            rows={18}
            placeholder={PLACEHOLDER}
            value={source}
            onChange={(event) => setSource(event.target.value)}
            spellCheck={false}
          />
        </div>

        <div className="markdown-pane">
          <div className="pane-head">
            <span className="field-label">プレビュー</span>
            <span className="pane-meta">リアルタイム表示</span>
          </div>
          <div className="markdown-preview">
            {source.trim() ? (
              <div className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <Placeholder
                icon={FileText}
                title="プレビューはまだ空です"
                description="左のエディターにMarkdownを入力すると、ここにリアルタイムで表示されます。"
              />
            )}
          </div>
        </div>
      </div>

      <RunBar live onReset={reset} />

      <OutputPanel
        title="HTML出力"
        actions={
          <>
            <CopyButton
              text={source}
              onCopy={copy}
              label="Markdownをコピー"
              message="Markdownをコピーしました"
              disabled={!source}
            />
            <CopyButton
              text={html}
              onCopy={copy}
              label="HTMLをコピー"
              message="HTMLをコピーしました"
              disabled={!source.trim()}
            />
            <Button size="sm" variant="primary" onClick={saveHtml} disabled={!source.trim()}>
              <Download size={15} aria-hidden="true" />
              HTMLを保存
            </Button>
          </>
        }
      >
        {source.trim() ? (
          <textarea
            readOnly
            className="textarea textarea--mono"
            rows={7}
            value={html}
            aria-label="変換されたHTML"
          />
        ) : (
          <Placeholder
            icon={Code2}
            title="HTMLがここに表示されます"
            description="入力したMarkdownをHTMLに変換した結果です。コピーやファイル保存ができます。"
          />
        )}
      </OutputPanel>

      <div className="tool-footnote-row">
        <span>入力: {lineCount.toLocaleString('ja-JP')}行</span>
        <span>プレビューは安全なHTMLに変換して表示しています</span>
      </div>
    </div>
  );
}
