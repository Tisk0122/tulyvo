export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

function clampChannel(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

export function normalizeHex(input: string): string | null {
  let value = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(value)) {
    value = value
      .split('')
      .map((character) => character + character)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return null;
  return `#${value.toUpperCase()}`;
}

export function hexToRgb(hex: string): RgbColor {
  const normalized = normalizeHex(hex);
  if (!normalized) throw new Error('HEXカラーは #RRGGBB の形式で入力してください。');
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbToHex(color: RgbColor): string {
  const toHex = (channel: number) => clampChannel(channel).toString(16).padStart(2, '0');
  return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`.toUpperCase();
}

export function rgbToHsl(color: RgbColor): HslColor {
  const r = clampChannel(color.r) / 255;
  const g = clampChannel(color.g) / 255;
  const b = clampChannel(color.b) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;

  if (max !== min) {
    const delta = max - min;
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    switch (max) {
      case r:
        hue = (g - b) / delta + (g < b ? 6 : 0);
        break;
      case g:
        hue = (b - r) / delta + 2;
        break;
      default:
        hue = (r - g) / delta + 4;
        break;
    }
    hue *= 60;
  }

  return {
    h: Math.round(hue) % 360,
    s: Math.round(saturation * 100),
    l: Math.round(lightness * 100),
  };
}

function hueToRgb(p: number, q: number, t: number): number {
  let value = t;
  if (value < 0) value += 1;
  if (value > 1) value -= 1;
  if (value < 1 / 6) return p + (q - p) * 6 * value;
  if (value < 1 / 2) return q;
  if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
  return p;
}

export function hslToRgb(color: HslColor): RgbColor {
  const h = (((color.h % 360) + 360) % 360) / 360;
  const s = Math.min(100, Math.max(0, color.s)) / 100;
  const l = Math.min(100, Math.max(0, color.l)) / 100;

  if (s === 0) {
    const value = clampChannel(l * 255);
    return { r: value, g: value, b: value };
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  return {
    r: clampChannel(hueToRgb(p, q, h + 1 / 3) * 255),
    g: clampChannel(hueToRgb(p, q, h) * 255),
    b: clampChannel(hueToRgb(p, q, h - 1 / 3) * 255),
  };
}

export function hexToHsl(hex: string): HslColor {
  return rgbToHsl(hexToRgb(hex));
}

export function hslToHex(color: HslColor): string {
  return rgbToHex(hslToRgb(color));
}

export function rgbString(color: RgbColor): string {
  return `rgb(${clampChannel(color.r)}, ${clampChannel(color.g)}, ${clampChannel(color.b)})`;
}

export function hslString(color: HslColor): string {
  return `hsl(${Math.round(color.h)}, ${Math.round(color.s)}%, ${Math.round(color.l)}%)`;
}

export function getReadableTextColor(color: RgbColor): '#000000' | '#ffffff' {
  const toLinear = (channel: number) => {
    const value = clampChannel(channel) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b);
  // 黒と白のどちらがより高いコントラスト比になるかで選ぶ
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

export function getColorFormats(hex: string): {
  hex: string;
  rgb: RgbColor;
  hsl: HslColor;
  rgbText: string;
  hslText: string;
} {
  const normalized = normalizeHex(hex);
  if (!normalized) throw new Error('HEXカラーは #RRGGBB の形式で入力してください。');
  const rgb = hexToRgb(normalized);
  const hsl = rgbToHsl(rgb);
  return {
    hex: normalized,
    rgb,
    hsl,
    rgbText: rgbString(rgb),
    hslText: hslString(hsl),
  };
}
