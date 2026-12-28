import { useEffect, useMemo, useState } from 'react';
import { Pipette } from 'lucide-react';
import { CopyButton } from './CopyButton';
import { useDraftState } from '../hooks/useDraftState';
import {
  contrastGrade,
  contrastRatio,
  deltaE,
  hexToRgb,
  normalizeHex,
  readableTextColor,
  relativeLuminance,
} from '../lib/color';

const DEFAULT_REFERENCE = '#FFFFFF';

const REFERENCE_PRESETS = [
  { label: 'White', hex: '#FFFFFF' },
  { label: 'Black', hex: '#000000' },
  { label: 'Paper', hex: '#FFFEF8' },
  { label: 'Ink', hex: '#13261F' },
] as const;

interface ColorComparerProps {
  sampledHex: string | null;
  savedSwatches: string[];
}

function signed(value: number): string {
  return `${value > 0 ? '+' : ''}${value}`;
}

function describeDifference(difference: number): string {
  if (difference < 1) return 'almost identical';
  if (difference < 5) return 'very close';
  if (difference < 15) return 'noticeably different';
  if (difference < 35) return 'distinct';
  return 'far apart';
}

function gradeClass(grade: ReturnType<typeof contrastGrade>): string {
  if (grade === 'AAA') return 'aaa';
  if (grade === 'AA') return 'aa';
  if (grade === 'AA Large') return 'large';
  return 'low';
}

export function ColorComparer({ sampledHex, savedSwatches }: ColorComparerProps) {
  const [storedReference, setStoredReference] = useDraftState<string>('color-camera:reference', DEFAULT_REFERENCE);
  const referenceHex = normalizeHex(storedReference) ?? DEFAULT_REFERENCE;
  const [referenceText, setReferenceText] = useState(referenceHex);

  useEffect(() => {
    setReferenceText(normalizeHex(storedReference) ?? DEFAULT_REFERENCE);
  }, [storedReference]);

  function applyReference(value: string) {
    const normalized = normalizeHex(value);
    if (!normalized) return;
    setReferenceText(normalized);
    setStoredReference(normalized);
  }

  const referenceRgb = hexToRgb(referenceHex);
  const sampledRgb = sampledHex ? hexToRgb(sampledHex) : null;
  const comparison = useMemo(() => {
    if (!sampledHex || !sampledRgb) return null;
    const ratio = contrastRatio(sampledHex, referenceHex);
    const grade = contrastGrade(ratio);
    const difference = deltaE(sampledHex, referenceHex);
    const differenceNote = describeDifference(difference);
    const sampledLuminance = relativeLuminance(sampledHex);
    const referenceLuminance = relativeLuminance(referenceHex);
    const lighter = sampledLuminance >= referenceLuminance ? sampledHex : referenceHex;
    const darker = sampledLuminance >= referenceLuminance ? referenceHex : sampledHex;
    const pairing =
      ratio >= 3
        ? `Use ${darker} text on ${lighter} background`
        : 'Low contrast — try a lighter or darker reference';
    const deltas = {
      r: sampledRgb.r - referenceRgb.r,
      g: sampledRgb.g - referenceRgb.g,
      b: sampledRgb.b - referenceRgb.b,
    };
    const summary = [
      'Colour comparison',
      `Sampled: ${sampledHex}`,
      `Reference: ${referenceHex}`,
      `Contrast: ${ratio.toFixed(2)}:1 (${grade})`,
      `Colour difference (ΔE): ${difference.toFixed(1)} (${differenceNote})`,
      `Suggested pairing: ${pairing}`,
    ].join('\n');
    return {
      ratio,
      grade,
      difference,
      differenceNote,
      pairing,
      deltas,
      summary,
    };
  }, [referenceHex, referenceRgb.b, referenceRgb.g, referenceRgb.r, sampledHex, sampledRgb]);

  return (
    <section className="color-cam-compare" aria-labelledby="color-cam-compare-title">
      <div className="color-cam-compare-head">
        <div>
          <h3 id="color-cam-compare-title">Compare colours</h3>
          <span className="mono muted">Contrast, WCAG rating, and perceptual difference</span>
        </div>
        {comparison && (
          <CopyButton
            text={comparison.summary}
            label="Copy comparison"
            copiedLabel="Comparison copied"
            className="btn btn--outline btn--sm"
            toastMessage="Colour comparison copied"
          />
        )}
      </div>

      <div className="color-cam-compare-grid">
        <div className="color-cam-compare-slot">
          <span className="color-cam-compare-label">Sampled</span>
          <div
            className={`color-cam-compare-swatch${sampledHex ? '' : ' is-empty'}`}
            style={sampledHex ? { background: sampledHex, color: readableTextColor(sampledHex) } : undefined}
          >
            <strong>{sampledHex ?? '—'}</strong>
            <span>{sampledRgb ? `RGB ${sampledRgb.r}, ${sampledRgb.g}, ${sampledRgb.b}` : 'Pick a colour first'}</span>
          </div>
        </div>

        <div className="color-cam-compare-slot">
          <div className="color-cam-compare-label-row">
            <label htmlFor="color-camera-reference" className="color-cam-compare-label">
              Reference
            </label>
            <div className="color-field color-cam-ref-field">
              <input
                type="color"
                aria-label="Pick reference colour"
                value={referenceHex}
                onChange={(event) => applyReference(event.target.value)}
              />
              <input
                id="color-camera-reference"
                type="text"
                aria-label="Reference colour hex value"
                value={referenceText}
                maxLength={7}
                spellCheck={false}
                onChange={(event) => {
                  const value = event.target.value.toUpperCase();
                  setReferenceText(value);
                  const normalized = normalizeHex(value);
                  if (normalized) setStoredReference(normalized);
                }}
                onBlur={() => {
                  const normalized = normalizeHex(referenceText);
                  if (normalized) {
                    setReferenceText(normalized);
                    setStoredReference(normalized);
                  } else {
                    setReferenceText(referenceHex);
                  }
                }}
              />
            </div>
          </div>
          <div
            className="color-cam-compare-swatch color-cam-compare-swatch--reference"
            style={{ background: referenceHex, color: readableTextColor(referenceHex) }}
          >
            <strong>{referenceHex}</strong>
            <span>{`RGB ${referenceRgb.r}, ${referenceRgb.g}, ${referenceRgb.b}`}</span>
          </div>
        </div>
      </div>

      <div className="color-cam-ref-presets" role="group" aria-label="Reference colour presets">
        {REFERENCE_PRESETS.map((preset) => (
          <button
            key={preset.hex}
            type="button"
            className="color-cam-ref-preset"
            aria-pressed={referenceHex === preset.hex}
            aria-label={`Use ${preset.label} (${preset.hex}) as reference`}
            onClick={() => applyReference(preset.hex)}
          >
            {preset.label}
            <small>{preset.hex}</small>
          </button>
        ))}
        {savedSwatches.length > 0 && (
          <>
            <span className="color-cam-ref-divider" aria-hidden="true" />
            {savedSwatches.slice(0, 8).map((hex) => (
              <button
                key={hex}
                type="button"
                className="color-cam-ref-preset color-cam-ref-preset--saved"
                aria-pressed={referenceHex === hex}
                aria-label={`Use saved swatch ${hex} as reference`}
                onClick={() => applyReference(hex)}
              >
                <span className="color-cam-ref-dot" style={{ background: hex }} aria-hidden="true" />
                {hex}
              </button>
            ))}
          </>
        )}
      </div>

      {comparison ? (
        <div className="color-cam-compare-results">
          <div className="color-cam-contrast-card">
            <span className="field-label">Contrast ratio</span>
            <strong className="color-cam-contrast-ratio">{comparison.ratio.toFixed(2)}:1</strong>
            <span className={`color-cam-grade color-cam-grade--${gradeClass(comparison.grade)}`}>
              {comparison.grade}
            </span>
          </div>
          <div className="color-cam-compare-facts">
            <div className="color-cam-fact">
              <span>Text pairing</span>
              <strong className="color-cam-pairing">{comparison.pairing}</strong>
            </div>
            <div className="color-cam-fact">
              <span>Colour difference (ΔE)</span>
              <strong className="color-cam-difference">
                {comparison.difference.toFixed(1)} <small>{comparison.differenceNote}</small>
              </strong>
            </div>
            <div className="color-cam-fact">
              <span>Channel shift · sampled − reference</span>
              <strong className="color-cam-channel-shift">
                R {signed(comparison.deltas.r)} · G {signed(comparison.deltas.g)} · B {signed(comparison.deltas.b)}
              </strong>
            </div>
          </div>
        </div>
      ) : (
        <div className="util-empty">
          <Pipette size={16} aria-hidden="true" /> Sample a colour to compare it with the reference.
        </div>
      )}
    </section>
  );
}
