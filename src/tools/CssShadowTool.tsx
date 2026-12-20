import { useState } from 'react';
import {
  CopyButton,
  OutputPanel,
  CustomColorPicker,
  Textarea,
  CustomCheckbox,
  NumberInput,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';

export default function CssShadowTool() {
  const [x, setX] = useState(4);
  const [y, setY] = useState(4);
  const [blur, setBlur] = useState(12);
  const [spread, setSpread] = useState(0);
  const [color, setColor] = useState('#000000');
  const [opacity, setOpacity] = useState(25);
  const [inset, setInset] = useState(false);
  const copy = useCopy();

  const alpha = (opacity / 100).toFixed(2);
  const shadow = `${inset ? 'inset ' : ''}${x}px ${y}px ${blur}px ${spread}px ${color}${alpha}`;
  const css = `box-shadow: ${shadow};`;

  return (
    <div className="tool-stack">
      <div className="options-grid">
        <div className="field"><label className="field-label">X</label><NumberInput value={x} onChange={(next) => setX(Number(next))} /></div>
        <div className="field"><label className="field-label">Y</label><NumberInput value={y} onChange={(next) => setY(Number(next))} /></div>
        <div className="field"><label className="field-label">Blur</label><NumberInput value={blur} onChange={(next) => setBlur(Number(next))} /></div>
        <div className="field"><label className="field-label">Spread</label><NumberInput value={spread} onChange={(next) => setSpread(Number(next))} /></div>
        <div className="field"><label className="field-label">色</label><CustomColorPicker value={color} onChange={(next) => setColor(next)} /></div>
        <div className="field"><label className="field-label">透明度</label><NumberInput min={0} max={100} value={opacity} onChange={(next) => setOpacity(Number(next))} /></div>
      </div>
      <label className="icon-size-option"><CustomCheckbox checked={inset} onChange={(next) => setInset(next)} /> inset</label>
      <div className="shadow-preview" style={{ boxShadow: shadow, width: 120, height: 120, margin: '1rem auto', background: '#fff', borderRadius: 8 }} />
      <OutputPanel title="CSS" actions={<CopyButton text={css} onCopy={copy} label="コピー" message="CSSをコピーしました" disabled={false} />}>
        <Textarea rows={3} value={css} />
      </OutputPanel>
    </div>
  );
}