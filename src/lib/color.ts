export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

export function normalizeHex(input: string): string | null {
  let value = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(value)) {
    value = value
      .split('')
      .map((char) => char + char)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return null;
  return `#${value.toUpperCase()}`;
}

export function hexToRgb(hex: string): RGB {
  const normalized = normalizeHex(hex) ?? '#000000';
  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const part = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase();
}

export function averageRgbPatch(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  patchSize: number,
): RGB | null {
  if (width <= 0 || height <= 0 || pixels.length < width * height * 4) return null;
  const size = Math.max(1, Math.round(patchSize));
  const centerX = Math.min(width - 1, Math.max(0, Math.round(x)));
  const centerY = Math.min(height - 1, Math.max(0, Math.round(y)));
  const startX = Math.max(0, centerX - Math.floor(size / 2));
  const endX = Math.min(width - 1, startX + size - 1);
  const startY = Math.max(0, centerY - Math.floor(size / 2));
  const endY = Math.min(height - 1, startY + size - 1);
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let py = startY; py <= endY; py += 1) {
    for (let px = startX; px <= endX; px += 1) {
      const offset = (py * width + px) * 4;
      r += pixels[offset];
      g += pixels[offset + 1];
      b += pixels[offset + 2];
      count += 1;
    }
  }
  if (count === 0) return null;
  return { r: Math.round(r / count), g: Math.round(g / count), b: Math.round(b / count) };
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === rn) h = ((gn - bn) / delta) % 6;
    else if (max === gn) h = (bn - rn) / delta + 2;
    else h = (rn - gn) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return { h, s: s * 100, l: l * 100 };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.min(100, Math.max(0, s)) / 100;
  const light = Math.min(100, Math.max(0, l)) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hue < 60) [rp, gp, bp] = [c, x, 0];
  else if (hue < 120) [rp, gp, bp] = [x, c, 0];
  else if (hue < 180) [rp, gp, bp] = [0, c, x];
  else if (hue < 240) [rp, gp, bp] = [0, x, c];
  else if (hue < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return { r: (rp + m) * 255, g: (gp + m) * 255, b: (bp + m) * 255 };
}

export function hslToHex(hsl: HSL): string {
  return rgbToHex(hslToRgb(hsl));
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (value: number) => {
    const srgb = value / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export type ContrastGrade = 'AAA' | 'AA' | 'AA Large' | 'Low';

export function contrastGrade(ratio: number): ContrastGrade {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA Large';
  return 'Low';
}

export interface Lab {
  l: number;
  a: number;
  b: number;
}

export function rgbToLab({ r, g, b }: RGB): Lab {
  const linear = (value: number) => {
    const srgb = value / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  const red = linear(r);
  const green = linear(g);
  const blue = linear(b);
  const x = (0.4124564 * red + 0.3575761 * green + 0.1804375 * blue) / 0.95047;
  const y = 0.2126729 * red + 0.7151522 * green + 0.072175 * blue;
  const z = (0.0193339 * red + 0.119192 * green + 0.9503041 * blue) / 1.08883;
  const pivot = (value: number) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116);
  const fx = pivot(x);
  const fy = pivot(y);
  const fz = pivot(z);
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

/** CIE76 perceptual colour difference between two hex colours. 0 = identical. */
export function deltaE(a: string, b: string): number {
  const first = rgbToLab(hexToRgb(a));
  const second = rgbToLab(hexToRgb(b));
  return Math.hypot(first.l - second.l, first.a - second.a, first.b - second.b);
}

export function readableTextColor(hex: string): string {
  return relativeLuminance(hex) > 0.42 ? '#13261F' : '#FFFEF8';
}

export type HarmonyMode = 'complementary' | 'analogous' | 'triadic' | 'split' | 'tetradic' | 'monochromatic';

export interface HarmonyColor {
  key: string;
  role: string;
  hex: string;
  hsl: HSL;
  delta: number;
}

export interface HarmonyModeInfo {
  value: HarmonyMode;
  label: string;
  hint: string;
}

export const HARMONY_MODES: HarmonyModeInfo[] = [
  { value: 'complementary', label: 'Complementary', hint: 'Two colours directly opposite on the wheel — maximum contrast.' },
  { value: 'analogous', label: 'Analogous', hint: 'Neighbours on the wheel — calm, cohesive palettes.' },
  { value: 'triadic', label: 'Triadic', hint: 'Three colours evenly spaced 120° apart — vivid and balanced.' },
  { value: 'split', label: 'Split-complementary', hint: 'The opposite hue split into its two neighbours — contrast with less tension.' },
  { value: 'tetradic', label: 'Tetradic', hint: 'Four colours around the wheel — rich palettes for accents.' },
  { value: 'monochromatic', label: 'Monochromatic', hint: 'One hue in a range of tint and shade values.' },
];

function wrapHue(hue: number): number {
  return ((hue % 360) + 360) % 360;
}

function ensureHsl(hsl: HSL): HSL {
  return {
    h: wrapHue(hsl.h),
    s: Math.min(100, Math.max(0, hsl.s)),
    l: Math.min(100, Math.max(0, hsl.l)),
  };
}

export function harmonyColors(baseHex: string, mode: HarmonyMode): HarmonyColor[] {
  const normalized = normalizeHex(baseHex) ?? '#000000';
  const base = rgbToHsl(hexToRgb(normalized));
  const make = (key: string, role: string, hsl: HSL, delta = 0): HarmonyColor => {
    const safe = ensureHsl(hsl);
    return { key, role, hex: hslToHex(safe), hsl: safe, delta };
  };
  const baseColor = make('base', 'Base', base, 0);

  switch (mode) {
    case 'complementary':
      return [baseColor, make('complement', 'Complement +180°', { ...base, h: base.h + 180 }, 180)];
    case 'analogous':
      return [
        make('analogous-left', 'Analogous −30°', { ...base, h: base.h - 30 }, -30),
        baseColor,
        make('analogous-right', 'Analogous +30°', { ...base, h: base.h + 30 }, 30),
      ];
    case 'triadic':
      return [
        baseColor,
        make('triad-1', 'Triad +120°', { ...base, h: base.h + 120 }, 120),
        make('triad-2', 'Triad +240°', { ...base, h: base.h + 240 }, 240),
      ];
    case 'split':
      return [
        baseColor,
        make('split-1', 'Split +150°', { ...base, h: base.h + 150 }, 150),
        make('split-2', 'Split +210°', { ...base, h: base.h + 210 }, 210),
      ];
    case 'tetradic':
      return [
        baseColor,
        make('square-1', 'Square +90°', { ...base, h: base.h + 90 }, 90),
        make('square-2', 'Complement +180°', { ...base, h: base.h + 180 }, 180),
        make('square-3', 'Square +270°', { ...base, h: base.h + 270 }, 270),
      ];
    case 'monochromatic':
      return [
        make('mono-tint', 'Tint +22%', { h: base.h, s: base.s * 0.85, l: Math.min(95, base.l + 22) }, 0),
        baseColor,
        make('mono-soft', 'Shade −14%', { h: base.h, s: base.s * 0.95, l: Math.max(8, base.l - 14) }, 0),
        make('mono-deep', 'Shade −28%', { h: base.h, s: base.s * 0.9, l: Math.max(6, base.l - 28) }, 0),
      ];
  }
}
