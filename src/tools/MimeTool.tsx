import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { OutputPanel, Placeholder, SearchInput } from '../components/ui';

const MIME = [
  ['html', 'text/html'],
  ['css', 'text/css'],
  ['js', 'text/javascript'],
  ['json', 'application/json'],
  ['xml', 'application/xml'],
  ['txt', 'text/plain'],
  ['csv', 'text/csv'],
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['gif', 'image/gif'],
  ['webp', 'image/webp'],
  ['svg', 'image/svg+xml'],
  ['pdf', 'application/pdf'],
  ['zip', 'application/zip'],
  ['mp4', 'video/mp4'],
  ['mp3', 'audio/mpeg'],
  ['woff2', 'font/woff2'],
] as const;

export default function MimeTool() {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MIME;
    return MIME.filter(([ext, mime]) => ext.includes(q) || mime.toLowerCase().includes(q));
  }, [query]);

  return (
    <div className="tool-stack">
      <div className="field">
        <label className="field-label">検索</label>
        <SearchInput value={query} onChange={setQuery} placeholder="例: png, application/json" />
      </div>
      <OutputPanel title="MIMEタイプ">
        <div className="table-scroll">
          <table className="param-table">
            <thead><tr><th>拡張子</th><th>MIMEタイプ</th></tr></thead>
            <tbody>
              {filtered.map(([ext, mime]) => (
                <tr key={ext}><td><code>.{ext}</code></td><td><code>{mime}</code></td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 ? <Placeholder icon={Search} title="該当するMIMEタイプがありません" description="別のキーワードで検索してください。" compact /> : null}
      </OutputPanel>
    </div>
  );
}