import { useState } from 'react';
import {
  CopyButton,
  CustomColorPicker,
  CustomSelect,
  NumberInput,
  OutputPanel,
  RunBar,
  Textarea,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';

type GradientType = 'linear' | 'radial' | 'conic';

export default function CssGradientTool() {
  const [type, setType] = useState<GradientType>('linear');
  const [angle, setAngle] = useState(90);
  const [colors, setColors] = useState(['#4f46e5', '#ec4899']);
  const [stops, setStops] = useState([0, 100]);
  const copy = useCopy();

  const updateColor = (index: number, value: string) => {
    setColors((prev) => prev.map((c, i) => (i === index ? value : c)));
  };
  const updateStop = (index: number, value: number) => {
    setStops((prev) => prev.map((s, i) => (i === index ? value : s)));
  };
  const addStop = () => {
    setColors((prev) => [...prev, '#22c55e']);
    setStops((prev) => [...prev, 100]);
  };
  const removeStop = (index: number) => {
    if (colors.length <= 2) return;
    setColors((prev) => prev.filter((_, i) => i !== index));
    setStops((prev) => prev.filter((_, i) => i !== index));
  };

  const gradient = colors.map((c, i) => `${c} ${stops[i]}%`).join(', ');
  const css =
    type === 'linear'
      ? `linear-gradient(${angle}deg, ${gradient})`
      : type === 'radial'
        ? `radial-gradient(circle, ${gradient})`
        : `conic-gradient(from ${angle}deg, ${gradient})`;

  return (
    <div className="tool-stack">
      <div className="option-bar">
        <div className="option-bar-item">
          <span className="field-label">種類</span>
          <CustomSelect<GradientType> value={type} onChange={setType} options={[{ value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }, { value: 'conic', label: 'Conic' }]} />
        </div>
        <div className="field">
          <label className="field-label">角度</label>
          <NumberInput value={angle} onChange={(next) => setAngle(Number(next))} />
        </div>
      </div>
      <div className="field">
        <span className="field-label">カラーストップ</span>
        {colors.map((color, index) => (
          <div key={index} className="option-bar">
            <CustomColorPicker value={color} onChange={(next) => updateColor(index, next)} />
            <NumberInput value={stops[index]} min={0} max={100} onChange={(next) => updateStop(index, Number(next))} />
            <span>%</span>
            <button className="btn btn--secondary btn--sm" onClick={() => removeStop(index)} disabled={colors.length <= 2}>削除</button>
          </div>
        ))}
        <button className="btn btn--secondary btn--sm" onClick={addStop}>追加</button>
      </div>
      <div className="gradient-preview" style={{ background: css, height: 120, borderRadius: 8 }} />
      <RunBar onRun={() => {}} onReset={() => { setColors(['#4f46e5', '#ec4899']); setStops([0, 100]); }} runLabel="更新済み" />
      <OutputPanel title="CSS" actions={<CopyButton text={`background: ${css};`} onCopy={copy} label="コピー" message="CSSをコピーしました" disabled={false} />}>
        <Textarea value={`background: ${css};`} onChange={() => {}} rows={4} />
      </OutputPanel>
    </div>
  );
}