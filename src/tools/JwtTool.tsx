import { KeyRound, Download } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  ErrorBanner,
  OutputPanel,
  Placeholder,
  RunBar,
  Textarea,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { downloadText } from '../lib/download';

function decodeBase64Url(value: string): string {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function formatDate(value: unknown): string {
  if (typeof value !== 'number') return '';
  return new Date(value * 1000).toLocaleString('ja-JP');
}

export default function JwtTool() {
  const [input, setInput] = useState('');
  const [header, setHeader] = useState('');
  const [payload, setPayload] = useState('');
  const [error, setError] = useState<string | null>(null);
  const copy = useCopy();

  const run = () => {
    try {
      const parts = input.trim().split('.');
      if (parts.length < 2) throw new Error('JWTは「ヘッダー.ペイロード.署名」の3部分で構成されます。');
      const decodedHeader = JSON.parse(decodeBase64Url(parts[0]));
      const decodedPayload = JSON.parse(decodeBase64Url(parts[1]));
      setHeader(JSON.stringify(decodedHeader, null, 2));
      let payloadText = JSON.stringify(decodedPayload, null, 2);
      const exp = (decodedPayload as Record<string, unknown>).exp;
      const iat = (decodedPayload as Record<string, unknown>).iat;
      const nbf = (decodedPayload as Record<string, unknown>).nbf;
      const notes: string[] = [];
      if (typeof exp === 'number') notes.push(`有効期限 (exp): ${formatDate(exp)}${Date.now() / 1000 > exp ? '（期限切れ）' : ''}`);
      if (typeof iat === 'number') notes.push(`発行日時 (iat): ${formatDate(iat)}`);
      if (typeof nbf === 'number') notes.push(`有効開始 (nbf): ${formatDate(nbf)}`);
      if (notes.length) payloadText += `\n\n// ${notes.join('\n// ')}`;
      setPayload(payloadText);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'JWTをデコードできませんでした。');
      setHeader('');
      setPayload('');
    }
  };

  return (
    <div className="tool-stack">
      <div className="field">
        <label className="field-label">JWT</label>
        <Textarea rows={5} value={input} onChange={(next) => setInput(next)} spellCheck={false} />
      </div>
      <p className="tool-note">署名の検証は行いません。トークンの内容を確認する用途にのみ使用してください。秘密鍵やアクセストークンを不用意に共有しないでください。</p>
      <RunBar onRun={run} onReset={() => { setInput(''); setHeader(''); setPayload(''); setError(null); }} runLabel="デコードする" />
      {error ? <ErrorBanner message={error} /> : null}
      <div className="options-grid">
        <OutputPanel title="Header" actions={<CopyButton text={header} onCopy={copy} label="コピー" message="Headerをコピーしました" disabled={!header} />}>
          {header ? <pre className="code-output">{header}</pre> : <Placeholder icon={KeyRound} title="Headerがここに表示されます" description="JWTを入力してデコードしてください。" />}
        </OutputPanel>
        <OutputPanel title="Payload" actions={<><CopyButton text={payload} onCopy={copy} label="コピー" message="Payloadをコピーしました" disabled={!payload} /><button className="btn btn--secondary btn--sm" disabled={!payload} onClick={() => payload && downloadText(payload, 'jwt-payload.txt')}><Download size={15} />保存</button></>}>
          {payload ? <pre className="code-output">{payload}</pre> : <Placeholder icon={KeyRound} title="Payloadがここに表示されます" description="JWTを入力してデコードしてください。" />}
        </OutputPanel>
      </div>
    </div>
  );
}