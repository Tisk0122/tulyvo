import { Download, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import {
  CopyButton,
  CustomSelect,
  OutputPanel,
  RunBar,
  Textarea,
  NumberInput,
} from '../components/ui';
import { useCopy } from '../hooks/useCopy';
import { downloadText } from '../lib/download';

type Unit = 'px' | '%';

interface Corner {
  h: number;
  v: number;
  linked: boolean;
}

const PRESETS = [
  { name: '標準', values: [8, 8, 8, 8, 8, 8, 8, 8] },
  { name: '丸', values: [9999, 9999, 9999, 9999, 9999, 9999, 9999, 9999] },
  { name: 'ピル', values: [9999, 9999, 9999, 9999, 50, 50, 50, 50] },
  { name: '葉っぱ', values: [0, 50, 0, 50, 0, 50, 0, 50] },
];

export default function CssBorderRadiusTool() {
  const [unit, setUnit] = useState<Unit>('px');
  const [corners, setCorners] = useState<Corner[]>([
    { h: 16, v: 16, linked: true },
    { h: 16, v: 16, linked: true },
    { h: 16, v: 16, linked: true },
    { h: 16, v: 16, linked: true },
  ]);
  const copy = useCopy();

  const updateCorner = (index: number, field: 'h' | 'v', value: number) => {
    setCorners((prev) => prev.map((corner, i) => {
      if (i !== index) return corner;
      const next = { ...corner, [field]: value };
      if (corner.linked) next.v = next.h;
      return next;
    }));
  };

  const toggleCornerLink = (index: number) => {
    setCorners((prev) => prev.map((corner, i) => (i === index ? { ...corner, linked: !corner.linked } : corner)));
  };

  const applyAll = (value: number) => {
    setCorners(corners.map((corner) => ({ ...corner, h: value, v: value })));
  };

  const loadPreset = (values: number[]) => {
    setCorners(values.reduce<Corner[]>((acc, value, index) => {
      if (index % 2 === 0) acc.push({ h: value, v: values[index + 1], linked: value === values[index + 1] });
      return acc;
    }, []));
  };

  const reset = () => {
    setCorners([
      { h: 16, v: 16, linked: true },
      { h: 16, v: 16, linked: true },
      { h: 16, v: 16, linked: true },
      { h: 16, v: 16, linked: true },
    ]);
    setUnit('px');
  };

  const suffix = unit;
  const hValues = corners.map((c) => `${c.h}${suffix}`).join(' ');
  const vValues = corners.map((c) => `${c.v}${suffix}`).join(' ');
  const isElliptical = corners.some((c) => c.h !== c.v);
  const css = isElliptical
    ? `border-radius: ${hValues} / ${vValues};`
    : `border-radius: ${hValues};`;

  const style: React.CSSProperties = {
    borderTopLeftRadius: `${corners[0].h}${suffix} ${corners[0].v}${suffix}`,
    borderTopRightRadius: `${corners[1].h}${suffix} ${corners[1].v}${suffix}`,
    borderBottomRightRadius: `${corners[2].h}${suffix} ${corners[2].v}${suffix}`,
    borderBottomLeftRadius: `${corners[3].h}${suffix} ${corners[3].v}${suffix}`,
  };

  return (
    <div className="tool-stack">
      <div className="option-bar">
        <div className="field">
          <span className="field-label">単位</span>
          <CustomSelect<Unit> value={unit} onChange={setUnit} options={[{ value: 'px', label: 'px' }, { value: '%', label: '%' }]} />
        </div>
        <div className="field">
          <label className="field-label">全角を一括変更</label>
          <NumberInput value={corners[0].h} onChange={(next) => applyAll(Number(next))} />
        </div>
      </div>
      <div className="options-grid">
        {corners.map((corner, index) => {
          const labels = ['左上', '右上', '右下', '左下'];
          return (
            <div className="field" key={index}>
              <span className="field-label">{labels[index]}</span>
              <div className="option-bar">
                <NumberInput value={corner.h} onChange={(next) => updateCorner(index, 'h', Number(next))} />
                <NumberInput value={corner.v} onChange={(next) => updateCorner(index, 'v', Number(next))} disabled={corner.linked} />
                <button className="btn btn--secondary btn--sm" onClick={() => toggleCornerLink(index)}>
                  {corner.linked ? 'リンク中' : '解除中'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="option-bar">
        {PRESETS.map((preset) => (
          <button key={preset.name} className="btn btn--secondary btn--sm" onClick={() => loadPreset(preset.values)}>
            {preset.name}
          </button>
        ))}
        <button className="btn btn--secondary btn--sm" onClick={reset}>
          <RotateCcw size={14} /> リセット
        </button>
      </div>
      <div className="border-radius-preview" style={{ ...style, width: 200, height: 120, background: '#4f46e5', margin: '1rem auto' }} />
      <RunBar onRun={() => {}} onReset={reset} runLabel="更新済み" />
      <OutputPanel title="CSS" actions={<><CopyButton text={css} onCopy={copy} label="コピー" message="CSSをコピーしました" disabled={false} /><button className="btn btn--secondary btn--sm" onClick={() => downloadText(css, 'border-radius.css')}><Download size={15} />保存</button></>}>
        <Textarea rows={3} value={css} />
      </OutputPanel>
      <p className="tool-note">楕円形の角丸は「水平 / 垂直」の形式で出力します。pxと%は混在させないでください。</p>
    </div>
  );
}