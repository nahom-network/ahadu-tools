import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Copy, Shuffle, Sparkles } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { useToast } from '../context/ToastContext';
import { clamp, copyText } from '../lib/format';
import {
  HARMONY_MODES,
  contrastRatio,
  harmonyColors,
  hexToRgb,
  hslToHex,
  hslToRgb,
  normalizeHex,
  readableTextColor,
  rgbToHsl,
} from '../lib/color';
import type { HarmonyMode } from '../lib/color';

const WHEEL_SIZE = 600;
const WHEEL_RADIUS_RATIO = 0.46;

function drawWheel(canvas: HTMLCanvasElement, lightness: number) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const size = canvas.width;
  const image = context.createImageData(size, size);
  const data = image.data;
  const center = size / 2;
  const radius = size * WHEEL_RADIUS_RATIO;
  const rSquared = radius * radius;

  // Lookup table: hue (0–359 integer) × saturation (0–100 integer) → RGB.
  const lut = new Uint8ClampedArray(360 * 101 * 3);
  for (let hue = 0; hue < 360; hue += 1) {
    for (let sat = 0; sat <= 100; sat += 1) {
      const rgb = hslToRgb({ h: hue, s: sat, l: lightness });
      const offset = (hue * 101 + sat) * 3;
      lut[offset] = Math.round(rgb.r);
      lut[offset + 1] = Math.round(rgb.g);
      lut[offset + 2] = Math.round(rgb.b);
    }
  }

  for (let y = 0; y < size; y += 1) {
    const dy = y + 0.5 - center;
    for (let x = 0; x < size; x += 1) {
      const dx = x + 0.5 - center;
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared > rSquared) continue;
      const distance = Math.sqrt(distanceSquared);
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const hue = Math.round((angle + 360) % 360) % 360;
      const sat = Math.round(Math.min(1, distance / radius) * 100);
      const source = (hue * 101 + sat) * 3;
      const target = (y * size + x) * 4;
      data[target] = lut[source];
      data[target + 1] = lut[source + 1];
      data[target + 2] = lut[source + 2];
      data[target + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
}

function drawOverlay(canvas: HTMLCanvasElement, baseHex: string, mode: HarmonyMode) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const size = canvas.width;
  const center = size / 2;
  const radius = size * WHEEL_RADIUS_RATIO;
  context.clearRect(0, 0, size, size);

  const colors = harmonyColors(baseHex, mode);
  const point = (hex: string) => {
    const { h, s } = rgbToHsl(hexToRgb(hex));
    const angle = (h * Math.PI) / 180;
    const distance = (s / 100) * radius;
    return { x: center + Math.cos(angle) * distance, y: center + Math.sin(angle) * distance };
  };
  const base = colors.find((item) => item.key === 'base')!;
  const basePoint = point(base.hex);

  if (mode !== 'monochromatic') {
    for (const item of colors) {
      if (item.key === 'base') continue;
      const target = point(item.hex);
      context.save();
      context.setLineDash([9, 9]);
      context.lineCap = 'round';
      context.strokeStyle = 'rgba(19, 38, 31, 0.5)';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(basePoint.x, basePoint.y);
      context.lineTo(target.x, target.y);
      context.stroke();
      context.strokeStyle = 'rgba(255, 254, 248, 0.9)';
      context.lineWidth = 2;
      context.stroke();
      context.restore();
    }
  }

  const drawMarker = (target: { x: number; y: number }, hex: string, primary: boolean) => {
    const outer = primary ? 18 : 13;
    context.beginPath();
    context.arc(target.x, target.y, outer, 0, Math.PI * 2);
    context.fillStyle = '#FFFEF8';
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = '#13261F';
    context.stroke();
    context.beginPath();
    context.arc(target.x, target.y, primary ? 12 : 8.5, 0, Math.PI * 2);
    context.fillStyle = hex;
    context.fill();
    context.lineWidth = 1.5;
    context.strokeStyle = 'rgba(19, 38, 31, 0.55)';
    context.stroke();
  };

  if (mode !== 'monochromatic') {
    for (const item of colors) {
      if (item.key === 'base') continue;
      drawMarker(point(item.hex), item.hex, false);
    }
  }
  drawMarker(basePoint, base.hex, true);
}

function randomHex(): string {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const r = 34 + (bytes[0] % 204);
  const g = 34 + (bytes[1] % 204);
  const b = 34 + (bytes[2] % 204);
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

export default function ColorWheelTool() {
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const paramColor = searchParams.get('color');
  const startingHex = normalizeHex(paramColor ?? '') ?? '#FF5B2F';
  const wheelRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef(false);
  const [base, setBase] = useState(startingHex);
  const [baseText, setBaseText] = useState(startingHex);
  const [mode, setMode] = useState<HarmonyMode>('triadic');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const fromCamera = normalizeHex(paramColor ?? '');
    if (!fromCamera) return;
    setBase(fromCamera);
    setBaseText(fromCamera);
  }, [paramColor]);

  const hsl = useMemo(() => rgbToHsl(hexToRgb(base)), [base]);
  const colors = useMemo(() => harmonyColors(base, mode), [base, mode]);
  const activeMode = HARMONY_MODES.find((item) => item.value === mode) ?? HARMONY_MODES[0];

  useEffect(() => {
    const canvas = wheelRef.current;
    if (canvas) drawWheel(canvas, hsl.l);
  }, [hsl.l]);

  useEffect(() => {
    const canvas = overlayRef.current;
    if (canvas) drawOverlay(canvas, base, mode);
  }, [base, mode]);

  function applyHex(hex: string, syncText = true) {
    setBase(hex);
    if (syncText) setBaseText(hex);
  }

  function pickFromPointer(clientX: number, clientY: number) {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    const dx = nx - 0.5;
    const dy = ny - 0.5;
    const maxRadius = 0.5 * (WHEEL_RADIUS_RATIO / 0.5);
    const distance = Math.hypot(dx, dy);
    const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const sat = distance < 0.008 ? 0 : clamp((distance / maxRadius) * 100, 0, 100);
    applyHex(hslToHex({ h: hue, s: sat, l: hsl.l }));
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingRef.current = true;
    pickFromPointer(event.clientX, event.clientY);
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!draggingRef.current) return;
    pickFromPointer(event.clientX, event.clientY);
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function handleWheelKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    const step = event.shiftKey ? 10 : 2;
    let nextHue = hsl.h;
    let nextSat = hsl.s;
    if (event.key === 'ArrowLeft') nextHue -= step;
    else if (event.key === 'ArrowRight') nextHue += step;
    else if (event.key === 'ArrowUp') nextSat += step;
    else if (event.key === 'ArrowDown') nextSat -= step;
    else return;
    event.preventDefault();
    applyHex(
      hslToHex({
        h: ((nextHue % 360) + 360) % 360,
        s: clamp(nextSat, 0, 100),
        l: hsl.l,
      }),
    );
  }

  async function copySwatch(hex: string, key: string) {
    const ok = await copyText(hex);
    if (!ok) {
      notify('Clipboard is blocked here');
      return;
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1400);
    notify(`${hex} copied`);
  }

  const css = useMemo(() => {
    const lines = [':root {', `  --wheel-base: ${base};`];
    for (const item of colors) {
      if (item.key === 'base') continue;
      lines.push(`  --wheel-${item.key}: ${item.hex};`);
    }
    lines.push('}');
    return lines.join('\n');
  }, [base, colors]);

  const hslSummary = `H ${Math.round(hsl.h)}° · S ${Math.round(hsl.s)}% · L ${Math.round(hsl.l)}%`;

  return (
    <div className="tool-pad">
      <div className="wheel-layout">
        <section className="wheel-card" aria-label="Interactive colour wheel">
          <div className="wheel-stage">
            <canvas ref={wheelRef} className="wheel-canvas" width={WHEEL_SIZE} height={WHEEL_SIZE} aria-hidden="true" />
            <canvas
              ref={overlayRef}
              className="wheel-overlay"
              width={WHEEL_SIZE}
              height={WHEEL_SIZE}
              tabIndex={0}
              role="slider"
              aria-label="Colour wheel hue and saturation"
              aria-valuemin={0}
              aria-valuemax={360}
              aria-valuenow={Math.round(hsl.h)}
              aria-valuetext={`Hue ${Math.round(hsl.h)} degrees, saturation ${Math.round(hsl.s)} percent`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onKeyDown={handleWheelKeyDown}
            />
          </div>
          <p className="wheel-hint">Click or drag anywhere on the wheel to pick a hue and saturation. Arrow keys nudge it too.</p>

          <div className="wheel-picker-row">
            <div className="wheel-color-pick">
              <span className="field-label">Base colour</span>
              <div className="color-field color-field--lg">
                <input
                  type="color"
                  aria-label="Pick a base colour"
                  value={base}
                  onChange={(event) => applyHex(event.target.value.toUpperCase())}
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
                    if (normalized) applyHex(normalized);
                    else setBaseText(base);
                  }}
                />
              </div>
            </div>
            <button type="button" className="btn btn--dark btn--sm" onClick={() => applyHex(randomHex())}>
              <Shuffle size={15} aria-hidden="true" /> Surprise me
            </button>
          </div>

          <div className="field wheel-lightness">
            <div className="field-label">
              <label htmlFor="wheel-lightness">Lightness</label>
              <span className="mono muted">{Math.round(hsl.l)}%</span>
            </div>
            <input
              id="wheel-lightness"
              type="range"
              className="range"
              min={4}
              max={96}
              step={1}
              value={Math.round(hsl.l)}
              style={{ ['--fill' as string]: `${((clamp(hsl.l, 4, 96) - 4) / 92) * 100}%` }}
              onChange={(event) => applyHex(hslToHex({ h: hsl.h, s: hsl.s, l: Number(event.target.value) }))}
            />
            <span className="field-hint">The wheel repaints at the current lightness so every swatch stays true to the picker.</span>
          </div>

          <div className="wheel-readout" aria-live="polite">
            <span className="tag tag--lime">
              <Sparkles size={12} aria-hidden="true" /> {activeMode.label}
            </span>
            <strong>{base}</strong>
            <span>{hslSummary}</span>
          </div>
        </section>

        <section className="wheel-results" aria-label="Compatible colours">
          <div className="field">
            <span className="field-label" id="harmony-label">
              Colour theory harmony
            </span>
            <div className="harmony-modes" role="group" aria-labelledby="harmony-label">
              {HARMONY_MODES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={mode === item.value ? 'is-active' : ''}
                  aria-pressed={mode === item.value}
                  title={item.hint}
                  onClick={() => setMode(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <span className="field-hint">{activeMode.hint}</span>
          </div>

          <div className="harmony-grid" aria-live="polite">
            {colors.map((item) => {
              const fg = readableTextColor(item.hex);
              const onLight = contrastRatio(item.hex, '#FFFEF8');
              const onDark = contrastRatio(item.hex, '#13261F');
              const bestText = onLight >= onDark ? '#FFFEF8' : '#13261F';
              const bestRatio = Math.max(onLight, onDark);
              const level = bestRatio >= 7 ? 'AAA' : bestRatio >= 4.5 ? 'AA' : bestRatio >= 3 ? 'AA Large' : 'Low';
              return (
                <div className="harmony-card" key={item.key}>
                  <button
                    type="button"
                    className="harmony-swatch"
                    style={{ background: item.hex, color: fg }}
                    onClick={() => applyHex(item.hex)}
                    title={`Use ${item.hex} as the base colour`}
                  >
                    <span className="swatch-role">{item.role}</span>
                    <span className="harmony-swatch-hex">{item.hex}</span>
                    <span className="harmony-swatch-hint">
                      {item.key === 'base' ? 'Current base' : 'Tap to rotate the wheel'}
                    </span>
                  </button>
                  <div className="harmony-card-foot">
                    <span
                      className="harmony-contrast"
                      style={{ background: bestText, color: item.hex }}
                      title={`Best text colour is ${bestText} at ${bestRatio.toFixed(1)}:1`}
                    >
                      {level} · {bestRatio.toFixed(1)}:1
                    </span>
                    <button
                      type="button"
                      className="icon-btn icon-btn--plain harmony-copy"
                      aria-label={`Copy ${item.hex}`}
                      title={`Copy ${item.hex}`}
                      onClick={() => copySwatch(item.hex, item.key)}
                    >
                      {copiedKey === item.key ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="css-export">
        <div className="css-export-head">
          <div>
            <span className="tag tag--lime">
              <Sparkles size={12} aria-hidden="true" /> Ready to paste
            </span>
            <h3>CSS custom properties</h3>
          </div>
          <CopyButton text={css} label="Copy CSS" copiedLabel="CSS copied" className="btn btn--primary btn--sm" toastMessage="Colour-wheel CSS copied" />
        </div>
        <pre className="css-code" tabIndex={0}>
          <code>{css}</code>
        </pre>
      </div>

      <p className="tool-privacy-line">Colour-wheel maths runs locally in this tab. Nothing is uploaded.</p>
    </div>
  );
}
