import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { OutputPanel, Placeholder, SearchInput } from '../components/ui';

const STATUS = [
  [100, 'Continue', 'リクエストの継続を促す'],
  [101, 'Switching Protocols', 'プロトコル切り替え'],
  [200, 'OK', '成功'],
  [201, 'Created', '作成成功'],
  [204, 'No Content', '内容なし'],
  [301, 'Moved Permanently', '恒久的リダイレクト'],
  [302, 'Found', '一時的リダイレクト'],
  [304, 'Not Modified', '未更新'],
  [400, 'Bad Request', '不正なリクエスト'],
  [401, 'Unauthorized', '認証が必要'],
  [403, 'Forbidden', 'アクセス禁止'],
  [404, 'Not Found', '未検出'],
  [405, 'Method Not Allowed', 'メソッド不許可'],
  [408, 'Request Timeout', 'タイムアウト'],
  [409, 'Conflict', '競合'],
  [410, 'Gone', '消滅'],
  [413, 'Payload Too Large', 'ペイロード過大'],
  [415, 'Unsupported Media Type', '未対応メディアタイプ'],
  [422, 'Unprocessable Entity', '処理不能'],
  [429, 'Too Many Requests', 'リクエスト過多'],
  [500, 'Internal Server Error', 'サーバー内部エラー'],
  [502, 'Bad Gateway', '不正ゲートウェイ'],
  [503, 'Service Unavailable', 'サービス利用不可'],
  [504, 'Gateway Timeout', 'ゲートウェイタイムアウト'],
] as const;

export default function HttpStatusTool() {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return STATUS;
    return STATUS.filter(([code, name, desc]) => String(code).includes(q) || name.toLowerCase().includes(q) || desc.includes(q));
  }, [query]);

  return (
    <div className="tool-stack">
      <div className="field">
        <label className="field-label">検索</label>
        <SearchInput value={query} onChange={setQuery} placeholder="例: 404, Not Found, 認証" />
      </div>
      <OutputPanel title="ステータスコード">
        <div className="table-scroll">
          <table className="param-table">
            <thead><tr><th>コード</th><th>名前</th><th>説明</th></tr></thead>
            <tbody>
              {filtered.map(([code, name, desc]) => (
                <tr key={code}><td><code>{code}</code></td><td>{name}</td><td>{desc}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 ? <Placeholder icon={Search} title="該当するコードがありません" description="別のキーワードで検索してください。" compact /> : null}
      </OutputPanel>
    </div>
  );
}