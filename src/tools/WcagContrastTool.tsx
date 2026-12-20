
import { useMemo, useState } from 'react';
import { Button, OutputPanel, RunBar } from '../components/ui';
import { useCopy } from '../hooks/useCopy';

function hexToRgb(hex: string) {
  const normalized = hex.replace('#', '');
  const value = normalized.length === 3 ? normalized.split('').map((c) => c + c).join('') : normalized;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return { r, g, b };
}

function luminance(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  const transform = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * transform(r) + 0.7152 * transform(g) + 0.0722 * transform(b);
}

export default function WcagContrastTool() {
  const [fg, setFg] = useState('#111111');
  const [bg, setBg] = useState('#FFFFFF');
  const copy = useCopy();

  const ratio = useMemo(() => {
    const l1 = luminance(fg);
    const l2 = luminance(bg);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }, [fg, bg]);

  const level = (threshold: number) => ratio >= threshold;

  return (
    <div className="tool-stack">
      <div className="color-layout">
        <div className="color-preview-column">
          <div className="color-swatch" style={{ backgroundColor: bg, color: fg, minHeight: '180px' }}>
            <span className="color-swatch-kicker">プレビュー</span>
            <span className="color-swatch-hex" style={{ fontSize: '1.4rem' }}>サンプルテキスト Sample Text</span>
            <span className="color-swatch-sub">コントラスト比 {ratio.toFixed(2)}:1</span>
          </div>
        </div>
        <div className="color-controls">
          <div className="field">
            <label htmlFor="wcag-fg" className="field-label">文字色</label>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <input id="wcag-fg" type="color" className="color-native" value={fg} onChange={(e) => setFg(e.target.value)} />
              <input type="text" className="input input--mono" value={fg} onChange={(e) => setFg(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="wcag-bg" className="field-label">背景色</label>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <input id="wcag-bg" type="color" className="color-native" value={bg} onChange={(e) => setBg(e.target.value)} />
              <input type="text" className="input input--mono" value={bg} onChange={(e) => setBg(e.target.value)} />
            </div>
          </div>
        </div>
      </div>
      <RunBar live onReset={() => { setFg('#111111'); setBg('#FFFFFF'); }} />
      <OutputPanel title="WCAG判定" actions={<Button size="sm" variant="secondary" onClick={() => copy(`${ratio.toFixed(2)}:1`, 'コントラスト比をコピーしました')}>コピー</Button>}>
        <div className="stack-sm">
          <div className="parsed-meta-row"><span className="parsed-meta-label">コントラスト比</span><span className="parsed-meta-value">{ratio.toFixed(2)}:1</span></div>
          <div className="parsed-meta-row"><span className="parsed-meta-label">AA 通常テキスト (4.5:1)</span><span className="parsed-meta-value">{level(4.5) ? '適合' : '不適合'}</span></div>
          <div className="parsed-meta-row"><span className="parsed-meta-label">AA 大きなテキスト (3:1)</span><span className="parsed-meta-value">{level(3) ? '適合' : '不適合'}</span></div>
          <div className="parsed-meta-row"><span className="parsed-meta-label">AAA 通常テキスト (7:1)</span><span className="parsed-meta-value">{level(7) ? '適合' : '不適合'}</span></div>
          <div className="parsed-meta-row"><span className="parsed-meta-label">AAA 大きなテキスト (4.5:1)</span><span className="parsed-meta-value">{level(4.5) ? '適合' : '不適合'}</span></div>
        </div>
      </OutputPanel>
      <p className="tool-note">コントラスト比はWCAG 2.1の相対輝度に基づいて計算します。</p>
    </div>
  );
}
