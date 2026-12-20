import { Download } from 'lucide-react';
import { useState } from 'react';
import { Button, CopyButton, OutputPanel, RunBar } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useCopy } from '../hooks/useCopy';
import {
  getColorFormats,
  getReadableTextColor,
  hslToHex,
  normalizeHex,
  rgbToHex,
  type HslColor,
  type RgbColor,
} from '../lib/color';
import { downloadText } from '../lib/download';
import { clamp } from '../lib/format';

const DEFAULT_HEX = '#2F54EB';
const HUE_GRADIENT = 'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)';

interface SliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  gradient: string;
  onChange: (value: number) => void;
}

function ColorSlider({ id, label, value, min, max, gradient, onChange }: SliderProps) {
  return (
    <div className="slider-row">
      <label htmlFor={id} className="slider-label">
        {label}
      </label>
      <input
        id={id}
        type="range"
        className="range range--track"
        min={min}
        max={max}
        step={1}
        value={value}
        style={{ background: gradient }}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <input
        type="number"
        className="input input--mono slider-number"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-label={`${label}の値`}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(clamp(Math.round(next), min, max));
        }}
      />
    </div>
  );
}

export default function ColorPickerTool() {
  const [hex, setHex] = useState(DEFAULT_HEX);
  const [hexInput, setHexInput] = useState(DEFAULT_HEX);
  const [hexError, setHexError] = useState<string | null>(null);
  const copy = useCopy();
  const { notify } = useToast();

  const formats = getColorFormats(hex);
  const { rgb, hsl } = formats;
  const readableText = getReadableTextColor(rgb);

  const applyHex = (nextHex: string) => {
    setHex(nextHex);
    setHexInput(nextHex);
    setHexError(null);
  };

  const handleHexInput = (raw: string) => {
    setHexInput(raw);
    if (raw.trim() === '') {
      setHexError('HEXカラーを入力してください。');
      return;
    }
    const normalized = normalizeHex(raw);
    if (normalized) {
      setHex(normalized);
      setHexError(null);
    } else {
      setHexError('HEXは #RRGGBB または #RGB の形式で入力してください。');
    }
  };

  const commitHexInput = () => {
    setHexInput(hex);
    setHexError(null);
  };

  const updateRgb = (patch: Partial<RgbColor>) => {
    applyHex(rgbToHex({ ...rgb, ...patch }));
  };

  const updateHsl = (patch: Partial<HslColor>) => {
    applyHex(hslToHex({ ...hsl, ...patch }));
  };

  const reset = () => {
    setHex(DEFAULT_HEX);
    setHexInput(DEFAULT_HEX);
    setHexError(null);
  };

  const handleDownload = () => {
    const json = JSON.stringify(
      {
        hex: formats.hex,
        rgb,
        hsl,
        css: {
          hex: formats.hex,
          rgb: formats.rgbText,
          hsl: formats.hslText,
        },
      },
      null,
      2,
    );
    downloadText(`${json}\n`, `color-${hex.slice(1)}.json`, 'application/json;charset=utf-8');
    notify('カラーコードのダウンロードを開始しました', 'success');
  };

  const cssVariable = `--color: ${formats.hex};`;

  return (
    <div className="tool-stack">
      <div className="color-layout">
        <div className="color-preview-column">
          <div className="color-swatch" style={{ backgroundColor: hex, color: readableText }}>
            <span className="color-swatch-kicker">選択中の色</span>
            <span className="color-swatch-hex">{formats.hex}</span>
            <span className="color-swatch-sub">{formats.rgbText}</span>
          </div>

          <div className="color-picker-row">
            <label htmlFor="color-native" className="color-native-field">
              <span className="field-label">カラーピッカー</span>
              <span className="color-native-control">
                <input
                  id="color-native"
                  type="color"
                  className="color-native"
                  value={hex.toLowerCase()}
                  onChange={(event) => applyHex(event.target.value.toUpperCase())}
                />
                <span className="field-hint">クリックして色を選択</span>
              </span>
            </label>
          </div>
        </div>

        <div className="color-controls">
          <div className="field">
            <label htmlFor="color-hex-input" className="field-label">
              HEX
            </label>
            <input
              id="color-hex-input"
              type="text"
              className="input input--mono"
              value={hexInput}
              onChange={(event) => handleHexInput(event.target.value)}
              onBlur={commitHexInput}
              maxLength={7}
              placeholder="#2F54EB"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(hexError)}
              aria-describedby="color-hex-hint"
            />
            <p id="color-hex-hint" className={`field-hint ${hexError ? 'field-hint--error' : ''}`.trim()} role={hexError ? 'alert' : undefined}>
              {hexError ?? '3桁または6桁の16進数で入力できます（例: #2F54EB、#25E）。'}
            </p>
          </div>

          <div className="slider-group">
            <div className="slider-group-head">
              <span className="field-label">RGB</span>
              <span className="slider-group-hint">0–255</span>
            </div>
            <ColorSlider
              id="color-r"
              label="R"
              value={rgb.r}
              min={0}
              max={255}
              gradient={`linear-gradient(to right, rgb(0, ${rgb.g}, ${rgb.b}), rgb(255, ${rgb.g}, ${rgb.b}))`}
              onChange={(value) => updateRgb({ r: value })}
            />
            <ColorSlider
              id="color-g"
              label="G"
              value={rgb.g}
              min={0}
              max={255}
              gradient={`linear-gradient(to right, rgb(${rgb.r}, 0, ${rgb.b}), rgb(${rgb.r}, 255, ${rgb.b}))`}
              onChange={(value) => updateRgb({ g: value })}
            />
            <ColorSlider
              id="color-b"
              label="B"
              value={rgb.b}
              min={0}
              max={255}
              gradient={`linear-gradient(to right, rgb(${rgb.r}, ${rgb.g}, 0), rgb(${rgb.r}, ${rgb.g}, 255))`}
              onChange={(value) => updateRgb({ b: value })}
            />
          </div>

          <div className="slider-group">
            <div className="slider-group-head">
              <span className="field-label">HSL</span>
              <span className="slider-group-hint">H 0–360° ／ S・L 0–100%</span>
            </div>
            <ColorSlider
              id="color-h"
              label="H"
              value={hsl.h}
              min={0}
              max={360}
              gradient={HUE_GRADIENT}
              onChange={(value) => updateHsl({ h: value })}
            />
            <ColorSlider
              id="color-s"
              label="S"
              value={hsl.s}
              min={0}
              max={100}
              gradient={`linear-gradient(to right, hsl(${hsl.h}, 0%, ${hsl.l}%), hsl(${hsl.h}, 100%, ${hsl.l}%))`}
              onChange={(value) => updateHsl({ s: value })}
            />
            <ColorSlider
              id="color-l"
              label="L"
              value={hsl.l}
              min={0}
              max={100}
              gradient={`linear-gradient(to right, hsl(${hsl.h}, ${hsl.s}%, 0%), hsl(${hsl.h}, ${hsl.s}%, 50%), hsl(${hsl.h}, ${hsl.s}%, 100%))`}
              onChange={(value) => updateHsl({ l: value })}
            />
          </div>
        </div>
      </div>

      <RunBar live onReset={reset} />

      <OutputPanel
        title="カラーコード"
        actions={
          <>
            <CopyButton
              text={cssVariable}
              onCopy={copy}
              label="CSSをコピー"
              message="CSS変数をコピーしました"
            />
            <Button size="sm" variant="secondary" onClick={handleDownload}>
              <Download size={15} aria-hidden="true" />
              JSONを保存
            </Button>
          </>
        }
      >
        <div className="color-code-list">
          <div className="color-code-row">
            <span className="color-code-label">HEX</span>
            <code className="color-code-value">{formats.hex}</code>
            <CopyButton
              text={formats.hex}
              onCopy={copy}
              label="HEXをコピー"
              message="HEXをコピーしました"
              iconOnly
              variant="secondary"
            />
          </div>
          <div className="color-code-row">
            <span className="color-code-label">RGB</span>
            <code className="color-code-value">{formats.rgbText}</code>
            <CopyButton
              text={formats.rgbText}
              onCopy={copy}
              label="RGBをコピー"
              message="RGBをコピーしました"
              iconOnly
              variant="secondary"
            />
          </div>
          <div className="color-code-row">
            <span className="color-code-label">HSL</span>
            <code className="color-code-value">{formats.hslText}</code>
            <CopyButton
              text={formats.hslText}
              onCopy={copy}
              label="HSLをコピー"
              message="HSLをコピーしました"
              iconOnly
              variant="secondary"
            />
          </div>
        </div>
        <div className="color-output-foot">
          <span className="color-output-swatch" style={{ backgroundColor: hex }} aria-hidden="true" />
          <span className="field-hint">CSSのカスタムプロパティとして使う場合は「{cssVariable}」の形でコピーできます。</span>
        </div>
      </OutputPanel>

      <p className="tool-note">
        色の変換はブラウザ内で計算しています。HEXは大文字の6桁（#RRGGBB）で表示します。
      </p>
    </div>
  );
}
