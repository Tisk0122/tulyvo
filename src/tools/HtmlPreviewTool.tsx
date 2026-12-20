import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CopyButton, OutputPanel, RunBar, Textarea } from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { downloadText } from '../lib/download';
import DOMPurify from 'dompurify';

export default function HtmlPreviewTool() {
  const [html, setHtml] = useState('<h1>Hello Tulyvo</h1>\n<p>HTML preview</p>');
  const [css, setCss] = useState('body { font-family: sans-serif; padding: 1rem; }');
  const copy = useCopy();

  const srcdoc = useMemo(() => {
    const cleanHtml = DOMPurify.sanitize(html, { WHOLE_DOCUMENT: false });
    return `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${cleanHtml}</body></html>`;
  }, [html, css]);

  const downloadHtml = () => {
    downloadText(srcdoc, 'preview.html', 'text/html;charset=utf-8');
  };

  return (
    <div className="tool-stack">
      <div className="options-grid">
        <div className="field">
          <label className="field-label">HTML</label>
          <Textarea rows={12} value={html} onChange={(next) => setHtml(next)} spellCheck={false} />
        </div>
        <div className="field">
          <label className="field-label">CSS</label>
          <Textarea rows={12} value={css} onChange={(next) => setCss(next)} spellCheck={false} />
        </div>
      </div>
      <RunBar onRun={() => {}} onReset={() => { setHtml(''); setCss(''); }} runLabel="プレビュー更新" />
      <OutputPanel title="プレビュー" actions={<><CopyButton text={html} onCopy={copy} label="HTMLをコピー" message="HTMLをコピーしました" disabled={!html} /><button className="btn btn--secondary btn--sm" onClick={downloadHtml}><Download size={15} />HTMLを保存</button></>}>
        <iframe title="HTML preview" sandbox="" srcDoc={srcdoc} className="html-preview-frame" />
      </OutputPanel>
      <p className="tool-note">iframe の sandbox を有効にし、スクリプトの実行を無効化しています。DOMPurify で HTML をサニタイズしています。</p>
    </div>
  );
}