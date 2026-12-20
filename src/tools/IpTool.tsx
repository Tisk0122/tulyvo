import { Network } from 'lucide-react';
import { useState } from 'react';
import { OutputPanel, Placeholder, RunBar, TextInput } from '../components/ui';

function isPrivateV4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts[0] === 10) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  return false;
}

function classify(ip: string): string[] {
  const info: string[] = [];
  if (ip === '127.0.0.1' || ip === '::1') info.push('ループバック');
  if (ip.startsWith('169.254.') || ip.startsWith('fe80')) info.push('リンクローカル');
  if (ip.includes(':')) {
    if (ip.toLowerCase().startsWith('fc') || ip.toLowerCase().startsWith('fd')) info.push('ユニークローカル (プライベート)');
    else info.push('グローバル (パブリックの可能性)');
  } else {
    info.push(isPrivateV4(ip) ? 'プライベート' : 'パブリック');
  }
  return info;
}

function validate(ip: string): { ok: boolean; type: string; error?: string } {
  if (ip.includes(':')) {
    try {
      // Use URL to validate IPv6
      new URL(`http://[${ip}]`);
      return { ok: true, type: 'IPv6' };
    } catch {
      return { ok: false, type: 'IPv6', error: 'IPv6の形式が正しくありません。' };
    }
  }
  const parts = ip.split('.');
  if (parts.length !== 4) return { ok: false, type: 'IPv4', error: 'IPv4は4オクテットで指定してください。' };
  if (!parts.every((p) => /^\d+$/.test(p) && Number(p) >= 0 && Number(p) <= 255)) {
    return { ok: false, type: 'IPv4', error: '各オクテットは0〜255の数値にしてください。' };
  }
  return { ok: true, type: 'IPv4' };
}

export default function IpTool() {
  const [input, setInput] = useState('');
  const [cidr, setCidr] = useState('');
  const [result, setResult] = useState<{ ip: string; type: string; info: string[]; cidr?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    const v = validate(input.trim());
    if (!v.ok) {
      setError(v.error ?? 'IPアドレスの形式が正しくありません。');
      setResult(null);
      return;
    }
    const info = classify(input.trim());
    let cidrInfo: string | undefined;
    if (cidr.trim()) {
      const [ip, prefix] = cidr.split('/');
      const vv = validate(ip);
      if (!vv.ok || !/^\d+$/.test(prefix)) {
        setError('CIDR表記が正しくありません。');
        setResult(null);
        return;
      }
      const max = ip.includes(':') ? 128 : 32;
      const p = Number(prefix);
      if (p < 0 || p > max) {
        setError(`プレフィックスは0〜${max}にしてください。`);
        setResult(null);
        return;
      }
      cidrInfo = `${ip}/${prefix} (プレフィックス ${prefix}/${max})`;
    }
    setResult({ ip: input.trim(), type: v.type, info, cidr: cidrInfo });
    setError(null);
  };

  return (
    <div className="tool-stack">
      <div className="field">
        <label className="field-label">IPアドレス</label>
        <TextInput value={input} onChange={setInput} placeholder="192.168.1.1 または 2001:db8::1" />
      </div>
      <div className="field">
        <label className="field-label">CIDR表記（任意）</label>
        <TextInput value={cidr} onChange={setCidr} placeholder="192.168.1.0/24" />
      </div>
      <RunBar onRun={run} onReset={() => { setInput(''); setCidr(''); setResult(null); setError(null); }} runLabel="確認する" />
      {error ? <div className="error-banner">{error}</div> : null}
      <OutputPanel title="結果">
        {result ? (
          <div className="parsed-result">
            <div className="parsed-meta-row"><span className="parsed-meta-label">IP</span><code className="parsed-meta-value">{result.ip}</code></div>
            <div className="parsed-meta-row"><span className="parsed-meta-label">種別</span><code className="parsed-meta-value">{result.type}</code></div>
            <div className="parsed-meta-row"><span className="parsed-meta-label">分類</span><code className="parsed-meta-value">{result.info.join(', ')}</code></div>
            {result.cidr ? <div className="parsed-meta-row"><span className="parsed-meta-label">CIDR</span><code className="parsed-meta-value">{result.cidr}</code></div> : null}
          </div>
        ) : (
          <Placeholder icon={Network} title="結果がここに表示されます" description="IPアドレスを入力してください。" />
        )}
      </OutputPanel>
    </div>
  );
}