import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Image as ImageIcon, LoaderCircle, Sparkles } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useDraftState } from '../hooks/useDraftState';
import {
  DOODLE_DEFAULTS,
  DOODLE_FONTS,
  DOODLE_NOISE_STYLES,
  renderDoodleQr,
} from '../lib/doodleQr';
import type { DoodleFontId, DoodleNoiseStyle, DoodleOptions } from '../lib/doodleQr';
import { cx, downloadBlob } from '../lib/format';

type StatusKind = 'working' | 'ok' | 'warn' | 'error';

interface StatusState {
  kind: StatusKind;
  text: string;
}

function sanitizeOptions(value: DoodleOptions): DoodleOptions {
  const source = value && typeof value === 'object' ? value : DOODLE_DEFAULTS;
  const font = DOODLE_FONTS.some((item) => item.id === source.font) ? source.font : DOODLE_DEFAULTS.font;
  const noise = DOODLE_NOISE_STYLES.some((item) => item.id === source.noise)
    ? source.noise
    : DOODLE_DEFAULTS.noise;
  const hex = (input: unknown, fallback: string) =>
    typeof input === 'string' && /^#[0-9a-f]{6}$/i.test(input) ? input.toUpperCase() : fallback;
  return {
    url: typeof source.url === 'string' ? source.url : DOODLE_DEFAULTS.url,
    text: typeof source.text === 'string' ? source.text : DOODLE_DEFAULTS.text,
    font,
    noise,
    ink: hex(source.ink, DOODLE_DEFAULTS.ink),
    deco: hex(source.deco, DOODLE_DEFAULTS.deco),
    paper: hex(source.paper, DOODLE_DEFAULTS.paper),
  };
}

export default function DoodleQrTool() {
  const { notify } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runIdRef = useRef(0);
  const [rawOptions, setRawOptions, draftMeta] = useDraftState<DoodleOptions>('doodle-qr', DOODLE_DEFAULTS);
  const [redrawNonce, setRedrawNonce] = useState(0);
  const [status, setStatus] = useState<StatusState>({
    kind: 'working',
    text: 'Doodling your QR code…',
  });
  const [ready, setReady] = useState(false);
  const [meta, setMeta] = useState<{ width: number; height: number; version: number } | null>(null);

  const options = useMemo(() => sanitizeOptions(rawOptions), [rawOptions]);
  const { url, text, font, noise, ink, deco, paper } = options;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    setReady(false);
    setStatus({ kind: 'working', text: 'Doodling your QR code…' });
    const timer = window.setTimeout(() => {
      void renderDoodleQr(canvas, options)
        .then((result) => {
          if (runIdRef.current !== runId) return;
          if (!result.ok) {
            setReady(false);
            setMeta(null);
            setStatus({ kind: 'error', text: result.message });
            return;
          }
          setReady(true);
          setMeta({ width: result.width, height: result.height, version: result.version });
          setStatus(
            result.scanned
              ? { kind: 'ok', text: 'Scans correctly' }
              : {
                  kind: 'warn',
                  text: 'Didn’t scan. Try darker ink, lighter paper, or tap Doodle it.',
                },
          );
        })
        .catch(() => {
          if (runIdRef.current !== runId) return;
          setReady(false);
          setMeta(null);
          setStatus({ kind: 'error', text: 'The doodle could not be generated.' });
        });
    }, 160);
    return () => {
      window.clearTimeout(timer);
      if (runIdRef.current === runId) runIdRef.current += 1;
    };
  }, [url, text, font, noise, ink, deco, paper, redrawNonce, options]);

  function update<K extends keyof DoodleOptions>(key: K, value: DoodleOptions[K]) {
    setRawOptions((previous) => ({ ...sanitizeOptions(previous), [key]: value }));
  }

  async function savePng() {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      notify('PNG export failed');
      return;
    }
    downloadBlob(blob, 'ahadu-doodle-qr.png');
    notify('Doodle QR PNG downloaded');
  }

  const working = status.kind === 'working';

  return (
    <div className="tool-pad">
      <div className="media-grid doodle-grid">
        <div className="doodle-preview-wrap">
          <div className="doodle-preview" style={{ background: paper }}>
            <canvas
              ref={canvasRef}
              aria-label={`Doodle QR code preview for ${url || 'your link'}`}
            />
            {working && (
              <div className="doodle-preview-busy" role="status">
                <LoaderCircle size={24} className="spin" aria-hidden="true" />
                <span>Doodling…</span>
              </div>
            )}
          </div>

          <div
            className={cx(
              'doodle-status',
              status.kind === 'ok' && 'is-ok',
              status.kind === 'warn' && 'is-warn',
              status.kind === 'error' && 'is-error',
            )}
            role="status"
            aria-live="polite"
          >
            {status.kind === 'working' && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
            {status.kind === 'ok' && <CheckCircle2 size={16} aria-hidden="true" />}
            {status.kind === 'warn' && <AlertTriangle size={16} aria-hidden="true" />}
            {status.kind === 'error' && <AlertCircle size={16} aria-hidden="true" />}
            <span>{status.text}</span>
          </div>

          <div className="qr-downloads">
            <button type="button" className="btn btn--primary" onClick={() => void savePng()} disabled={!ready}>
              <ImageIcon size={16} aria-hidden="true" /> Save PNG
            </button>
          </div>
          {meta && (
            <p className="doodle-meta">
              QR v{meta.version} · {meta.width} × {meta.height}px · high error correction
            </p>
          )}
        </div>

        <div className="doodle-controls">
          <div className="field">
            <label className="field-label" htmlFor="doodle-url">
              Link the QR opens
            </label>
            <input
              id="doodle-url"
              className="input"
              value={url}
              onChange={(event) => update('url', event.target.value)}
              placeholder="https://example.com"
              spellCheck={false}
              autoComplete="off"
              inputMode="url"
            />
          </div>

          <div className="field">
            <div className="field-label">
              <label htmlFor="doodle-text">Words to doodle</label>
              <span className="mono muted">{text.trim().length} chars</span>
            </div>
            <textarea
              id="doodle-text"
              className="textarea doodle-textarea"
              rows={3}
              value={text}
              onChange={(event) => update('text', event.target.value)}
              placeholder="Write a little note to hide inside the code"
            />
          </div>

          <div className="form-grid">
            <div className="field">
              <label className="field-label" htmlFor="doodle-font">
                Handwriting font
              </label>
              <select
                id="doodle-font"
                className="select"
                value={font}
                onChange={(event) => update('font', event.target.value as DoodleFontId)}
              >
                {DOODLE_FONTS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="doodle-noise">
                Noise style
              </label>
              <select
                id="doodle-noise"
                className="select"
                value={noise}
                onChange={(event) => update('noise', event.target.value as DoodleNoiseStyle)}
              >
                {DOODLE_NOISE_STYLES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="doodle-colors">
            <div className="doodle-color-card">
              <label htmlFor="doodle-ink">Letter ink</label>
              <input
                id="doodle-ink"
                type="color"
                value={ink}
                onChange={(event) => update('ink', event.target.value.toUpperCase())}
              />
              <span className="mono">{ink}</span>
            </div>
            <div className="doodle-color-card">
              <label htmlFor="doodle-deco">Noise colour</label>
              <input
                id="doodle-deco"
                type="color"
                value={deco}
                onChange={(event) => update('deco', event.target.value.toUpperCase())}
              />
              <span className="mono">{deco}</span>
            </div>
            <div className="doodle-color-card">
              <label htmlFor="doodle-paper">Paper</label>
              <input
                id="doodle-paper"
                type="color"
                value={paper}
                onChange={(event) => update('paper', event.target.value.toUpperCase())}
              />
              <span className="mono">{paper}</span>
            </div>
          </div>

          <div className="doodle-actions">
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => setRedrawNonce((value) => value + 1)}
              disabled={working}
            >
              <Sparkles size={16} aria-hidden="true" /> Doodle it
            </button>
            <p className="field-hint">
              Each doodle reshuffles the letter wobble and decoration until the result sits neatly over the QR
              modules and still scans.
            </p>
          </div>

          {draftMeta.hydrated && draftMeta.savedAt && (
            <p className="doodle-draft-note">
              Draft saved in this browser · {new Date(draftMeta.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
          )}
        </div>
      </div>
      <p className="tool-privacy-line">
        Letters and noise are drawn locally on Canvas with the qrcode and jsQR libraries. Your link, words, and PNG
        never leave this tab.
      </p>
    </div>
  );
}
