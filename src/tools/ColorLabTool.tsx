import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Copy, Shuffle, Sparkles } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { useToast } from '../context/ToastContext';
import { clamp, copyText } from '../lib/format';
import {
  hexToRgb,
  hslToHex,
  normalizeHex,
  readableTextColor,
  rgbToHsl,
} from '../lib/color';

interface Swatch {
  role: string;
  name: string;
  hex: string;
}

function buildPalette(baseHex: string): { harmony: Swatch[]; ramp: Array<{ step: number; hex: string }> } {
  const hsl = rgbToHsl(hexToRgb(baseHex));
  const { h, s, l } = hsl;

  const harmony: Swatch[] = [
    { role: 'Base', name: 'base', hex: baseHex },
    {
      role: 'Deep',
      name: 'deep',
      hex: hslToHex({ h: (h + 8) % 360, s: clamp(s * 0.92 + 4, 18, 100), l: clamp(l - 24, 14, 52) }),
    },
    {
      role: 'Warm',
      name: 'warm',
      hex: hslToHex({ h: (h + 328) % 360, s: clamp(s + 10, 34, 96), l: clamp(l + 11, 42, 76) }),
    },
    {
      role: 'Opposite',
      name: 'opposite',
      hex: hslToHex({ h: (h + 180) % 360, s: clamp(s * 0.82, 30, 92), l: clamp(l + 2, 34, 66) }),
    },
    {
      role: 'Glow',
      name: 'glow',
      hex: hslToHex({ h: (h + 42) % 360, s: clamp(s * 0.82, 42, 98), l: clamp(l + 26, 66, 87) }),
    },
  ];

  const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
  const ramp = steps.map((step, index) => {
    const l = 96 - index * 9.3;
    const sat = clamp(s * (index === 0 || index === steps.length - 1 ? 0.45 : 0.85), 8, 100);
    return { step, hex: hslToHex({ h, s: sat, l }) };
  });

  return { harmony, ramp };
}

function randomHex(): string {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  // Avoid near-white and pitch-black colours so the palette always has character.
  const r = 32 + (bytes[0] % 208);
  const g = 32 + (bytes[1] % 208);
  const b = 32 + (bytes[2] % 208);
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

export default function ColorLabTool() {
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const paramColor = searchParams.get('color');
  const startingHex = normalizeHex(paramColor ?? '') ?? '#FF5B2F';
  const [base, setBase] = useState(startingHex);
  const [baseText, setBaseText] = useState(startingHex);
  const [copiedSwatch, setCopiedSwatch] = useState<string | null>(null);

  const palette = useMemo(() => buildPalette(base), [base]);

  useEffect(() => {
    const fromCamera = normalizeHex(paramColor ?? '');
    if (!fromCamera) return;
    setBase(fromCamera);
    setBaseText(fromCamera);
  }, [paramColor]);

  function applyBase(hex: string) {
    setBase(hex);
    setBaseText(hex);
  }

  function surprise() {
    applyBase(randomHex());
  }

  async function copySwatch(hex: string) {
    const ok = await copyText(hex);
    if (!ok) {
      notify('Clipboard is blocked here');
      return;
    }
    setCopiedSwatch(hex);
    window.setTimeout(() => setCopiedSwatch((current) => (current === hex ? null : current)), 1400);
    notify(`${hex} copied`);
  }

  const css = useMemo(() => {
    const lines = [':root {', `  --color-base: ${base};`];
    for (const swatch of palette.harmony.slice(1)) {
      lines.push(`  --color-${swatch.name}: ${swatch.hex};`);
    }
    lines.push('');
    for (const item of palette.ramp) {
      lines.push(`  --color-${item.step}: ${item.hex};`);
    }
    lines.push('}');
    return lines.join('\n');
  }, [base, palette]);

  return (
    <div className="tool-pad">
      <div className="color-base-bar">
        <div className="color-base-pick">
          <span className="field-label">Start with a colour</span>
          <div className="color-field color-field--lg">
            <input
              type="color"
              aria-label="Pick a base colour"
              value={base}
              onChange={(event) => applyBase(event.target.value.toUpperCase())}
            />
            <input
              type="text"
              aria-label="Base colour hex value"
              value={baseText}
              maxLength={7}
              spellCheck={false}
              onChange={(event) => {
                const value = event.target.value.toUpperCase();
                setBaseText(value);
                const normalized = normalizeHex(value);
                if (normalized) setBase(normalized);
              }}
              onBlur={() => {
                const normalized = normalizeHex(baseText);
                if (normalized) applyBase(normalized);
                else setBaseText(base);
              }}
            />
          </div>
        </div>
        <button type="button" className="btn btn--dark" onClick={surprise}>
          <Shuffle size={16} aria-hidden="true" /> Surprise me
        </button>
      </div>

      <div className="palette-grid" aria-label="Five-colour palette">
        {palette.harmony.map((swatch) => {
          const fg = readableTextColor(swatch.hex);
          return (
            <button
              key={swatch.role}
              type="button"
              className="palette-swatch"
              style={{ background: swatch.hex, color: fg }}
              onClick={() => copySwatch(swatch.hex)}
              title={`Copy ${swatch.hex}`}
            >
              <span className="swatch-role">{swatch.role}</span>
              <span className="swatch-bottom">
                <strong>{swatch.hex}</strong>
                <span className="swatch-copy">
                  {copiedSwatch === swatch.hex ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="ramp-block">
        <div className="ramp-head">
          <h3>Tints &amp; shades</h3>
          <span className="mono muted">Click to copy</span>
        </div>
        <div className="tint-ramp">
          {palette.ramp.map((item) => {
            const fg = readableTextColor(item.hex);
            return (
              <button
                key={item.step}
                type="button"
                className="ramp-swatch"
                style={{ background: item.hex, color: fg }}
                onClick={() => copySwatch(item.hex)}
                title={`${item.step}: ${item.hex}`}
              >
                <span>{item.step}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="css-export">
        <div className="css-export-head">
          <div>
            <span className="tag tag--lime">
              <Sparkles size={12} aria-hidden="true" /> Ready to paste
            </span>
            <h3>CSS custom properties</h3>
          </div>
          <CopyButton text={css} label="Copy CSS" copiedLabel="CSS copied" className="btn btn--primary btn--sm" toastMessage="Palette CSS copied" />
        </div>
        <pre className="css-code" tabIndex={0}>
          <code>{css}</code>
        </pre>
      </div>

      <p className="tool-privacy-line">Built from your base colour with colour-wheel maths, right here in the tab.</p>
    </div>
  );
}
