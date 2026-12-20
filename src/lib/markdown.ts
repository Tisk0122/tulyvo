import DOMPurify from 'dompurify';
import { marked } from 'marked';

let hookRegistered = false;

function registerHook(): void {
  if (hookRegistered) return;
  hookRegistered = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.hasAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
}

export function renderMarkdown(source: string): string {
  registerHook();
  const raw = marked.parse(source, { async: false, gfm: true, breaks: true }) as string;
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'select', 'textarea', 'option', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['style'],
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildMarkdownHtmlDocument(title: string, sanitizedBody: string): string {
  const safeTitle = escapeHtml(title.trim() || 'Markdown document');
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; background: #ffffff; color: #1f2328; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Noto Sans JP", sans-serif; line-height: 1.8; }
  main { max-width: 820px; margin: 0 auto; padding: 48px 24px 72px; }
  h1, h2, h3, h4 { line-height: 1.35; margin: 1.8em 0 0.6em; font-weight: 700; }
  h1 { font-size: 2rem; margin-top: 0; } h2 { font-size: 1.5rem; border-bottom: 1px solid #e5e7eb; padding-bottom: 0.3em; }
  p, ul, ol, blockquote, pre, table { margin: 0 0 1.1em; }
  a { color: #2f54eb; } code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em; background: #f3f4f6; padding: 0.15em 0.35em; border-radius: 4px; }
  pre { background: #f6f8fa; padding: 16px; border-radius: 8px; overflow: auto; } pre code { background: transparent; padding: 0; }
  blockquote { margin-left: 0; padding-left: 1em; border-left: 3px solid #d0d7de; color: #57606a; }
  table { border-collapse: collapse; width: 100%; display: block; overflow-x: auto; } th, td { border: 1px solid #d0d7de; padding: 8px 12px; text-align: left; } th { background: #f6f8fa; }
  img { max-width: 100%; height: auto; } hr { border: 0; border-top: 1px solid #d0d7de; margin: 2em 0; }
  @media print { main { max-width: none; padding: 0; } }
</style>
</head>
<body>
<main>
${sanitizedBody}
</main>
</body>
</html>
`;
}
