import { Monitor } from 'lucide-react';
import { useState } from 'react';
import { OutputPanel, Placeholder, RunBar, Textarea } from '../components/ui';

function parseUA(ua: string) {
  const browser = /Edg\/([\d.]+)/.test(ua) ? 'Edge' : /Chrome\/([\d.]+)/.test(ua) ? 'Chrome' : /Firefox\/([\d.]+)/.test(ua) ? 'Firefox' : /Safari\/([\d.]+)/.test(ua) && !/Chrome/.test(ua) ? 'Safari' : '不明';
  const os = /Windows NT/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : '不明';
  const device = /Mobi|Android/.test(ua) ? 'モバイル' : /iPad|Tablet/.test(ua) ? 'タブレット' : 'デスクトップ';
  const versionMatch = ua.match(/(Chrome|Firefox|Safari|Edg)\/([\d.]+)/);
  return { browser, os, device, version: versionMatch ? versionMatch[2] : '不明' };
}

export default function UserAgentTool() {
  const [input, setInput] = useState(typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const [result, setResult] = useState<ReturnType<typeof parseUA> | null>(null);

  const run = () => setResult(parseUA(input));

  return (
    <div className="tool-stack">
      <div className="field">
        <label className="field-label">User-Agent</label>
        <Textarea rows={4} value={input} onChange={(next) => setInput(next)} />
      </div>
      <RunBar onRun={run} onReset={() => { setInput(''); setResult(null); }} runLabel="解析する" />
      <OutputPanel title="解析結果">
        {result ? (
          <div className="parsed-result">
            <div className="parsed-meta-row"><span className="parsed-meta-label">ブラウザ</span><code className="parsed-meta-value">{result.browser} {result.version}</code></div>
            <div className="parsed-meta-row"><span className="parsed-meta-label">OS</span><code className="parsed-meta-value">{result.os}</code></div>
            <div className="parsed-meta-row"><span className="parsed-meta-label">デバイス</span><code className="parsed-meta-value">{result.device}</code></div>
          </div>
        ) : (
          <Placeholder icon={Monitor} title="解析結果がここに表示されます" description="User-Agentを入力してください。" />
        )}
      </OutputPanel>
      <p className="tool-note">判定できない情報は「不明」と表示します。User-Agent は偽装可能なため、厳密な判定には使用しないでください。</p>
    </div>
  );
}