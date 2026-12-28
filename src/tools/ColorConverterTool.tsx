import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, Camera, Pipette } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { parseColorInput } from '../lib/calcTools';

function initialColor(value: string | null): string {
  const parsed = value ? parseColorInput(value) : null;
  return parsed?.hex ?? '#FF5B2F';
}

export default function ColorConverterTool() {
  const [searchParams] = useSearchParams();
  const paramColor = searchParams.get('color');
  const [input, setInput] = useState(() => initialColor(paramColor));
  const parsed = useMemo(() => parseColorInput(input), [input]);

  useEffect(() => {
    if (!paramColor) return;
    const fromCamera = initialColor(paramColor);
    if (parseColorInput(paramColor)) setInput(fromCamera);
  }, [paramColor]);

  const rows = parsed
    ? [
        { label: 'HEX', value: parsed.hex },
        { label: 'RGB', value: parsed.cssRgb },
        { label: 'HSL', value: parsed.cssHsl },
        { label: 'HSV', value: `hsv(${parsed.hsv.h}, ${parsed.hsv.s}%, ${parsed.hsv.v}%)` },
        { label: 'CMYK', value: `cmyk(${parsed.cmyk.c}%, ${parsed.cmyk.m}%, ${parsed.cmyk.y}%, ${parsed.cmyk.k}%)` },
        { label: 'RGB channels', value: `${parsed.rgb.r}, ${parsed.rgb.g}, ${parsed.rgb.b}` },
      ]
    : [];

  return (
    <div className="tool-pad">
      <div className="color-convert-top">
        <div
          className="color-convert-swatch"
          style={{ background: parsed?.hex ?? '#e7ebe0' }}
          aria-hidden="true"
        />
        <div className="color-convert-input">
          <label htmlFor="color-convert-input" className="field-label">
            Enter HEX, RGB, or HSL
          </label>
          <div className="color-field color-field--lg">
            <input
              type="color"
              aria-label="Pick a colour"
              value={parsed?.hex ?? '#FF5B2F'}
              onChange={(event) => setInput(event.target.value.toUpperCase())}
            />
            <input
              id="color-convert-input"
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="#FF5B2F or rgb(255, 91, 47) or hsl(14, 100%, 59%)"
              spellCheck={false}
            />
          </div>
          {!parsed && input.trim() && <p className="field-hint text-danger">Try #FF5B2F, rgb(255, 91, 47), or hsl(14, 100%, 59%).</p>}
        </div>
        <div className="inline-actions color-convert-actions">
          <button type="button" className="btn btn--outline" onClick={() => parsed && setInput(parsed.cssHsl)} disabled={!parsed}>
            <ArrowLeftRight size={15} aria-hidden="true" /> Hex → HSL
          </button>
          <Link to="/tools/color-camera" className="btn btn--outline">
            <Camera size={15} aria-hidden="true" /> Pick with camera
          </Link>
        </div>
      </div>

      {parsed ? (
        <div className="result-grid">
          {rows.map((row) => (
            <div className="result-row" key={row.label}>
              <span className="result-label">{row.label}</span>
              <code>{row.value}</code>
              <CopyButton text={row.value} iconOnly label={`Copy ${row.label}`} className="btn btn--sm btn--outline" />
            </div>
          ))}
        </div>
      ) : (
        <div className="util-empty">
          <Pipette size={16} aria-hidden="true" /> Pick a colour or type a CSS colour value above.
        </div>
      )}

      {parsed && (
        <div className="color-ramp-preview" aria-label="Tints and shades preview">
          {[90, 75, 60, 45, 30, 15].map((lightness) => {
            const hex = parseColorInput(`hsl(${parsed.hsl.h}, ${parsed.hsl.s}%, ${lightness}%)`)?.hex;
            if (!hex) return null;
            return (
              <button
                type="button"
                key={lightness}
                className="ramp-swatch"
                style={{ background: hex, color: lightness > 55 ? '#13261f' : '#fffef8' }}
                onClick={() => setInput(hex)}
                title={`Click to use ${hex}`}
              >
                <span>{hex}</span>
              </button>
            );
          })}
        </div>
      )}
      <p className="tool-privacy-line">Conversions use exact sRGB formulas and stay in the tab.</p>
    </div>
  );
}
