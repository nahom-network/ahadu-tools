import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Image as ImageIcon,
  LoaderCircle,
  RefreshCw,
  X,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useDraftState } from '../hooks/useDraftState';
import {
  DOODLE_DEFAULTS as CLASSIC_DEFAULTS,
  DOODLE_FONTS,
  DOODLE_NOISE_STYLES,
  renderClassicDoodleQr,
} from '../lib/doodleQrClassic';
import type {
  DoodleFontId,
  DoodleNoiseStyle,
  DoodleOptions as ClassicDoodleOptions,
} from '../lib/doodleQrClassic';
import {
  DOODLE_CROWDED_MESSAGE,
  DOODLE_LINK_ERRORS,
  DOODLE_MAX_TEXT,
  DOODLE_PNG_SIZE,
  buildDoodleSvg,
  doodleFileName,
  parseDoodleLink,
  renderDoodlePng,
  verifyDoodleArt,
} from '../lib/doodleQr';
import type { DoodleArt, DoodleWorkerRequest, DoodleWorkerResponse } from '../lib/doodleQr';
import { cx, downloadBlob } from '../lib/format';

type DoodleMode = 'classic' | 'emoji';
type StatusKind = 'working' | 'ok' | 'warn' | 'error';

interface StatusState {
  kind: StatusKind;
  text: string;
}

interface DoodleSettings {
  mode: DoodleMode;
  url: string;
  text: string;
  font: DoodleFontId;
  noise: DoodleNoiseStyle;
  ink: string;
  deco: string;
  paper: string;
  seed: number;
}

const INITIAL_SETTINGS: DoodleSettings = {
  mode: 'classic',
  url: CLASSIC_DEFAULTS.url,
  text: CLASSIC_DEFAULTS.text,
  font: CLASSIC_DEFAULTS.font,
  noise: CLASSIC_DEFAULTS.noise,
  ink: CLASSIC_DEFAULTS.ink,
  deco: CLASSIC_DEFAULTS.deco,
  paper: CLASSIC_DEFAULTS.paper,
  seed: 0,
};

const HEX = /^#[0-9a-f]{6}$/i;

function sanitizeSettings(value: DoodleSettings): DoodleSettings {
  const source = value && typeof value === 'object' ? value : INITIAL_SETTINGS;
  const hex = (input: unknown, fallback: string) =>
    typeof input === 'string' && HEX.test(input) ? input.toUpperCase() : fallback;
  const font = DOODLE_FONTS.some((item) => item.id === source.font) ? source.font : INITIAL_SETTINGS.font;
  const noise = DOODLE_NOISE_STYLES.some((item) => item.id === source.noise)
    ? source.noise
    : INITIAL_SETTINGS.noise;
  const seed = Number.isFinite(source.seed) ? Math.abs(Math.trunc(source.seed)) % 100000 : 0;
  return {
    mode: source.mode === 'emoji' ? 'emoji' : 'classic',
    url: typeof source.url === 'string' ? source.url : INITIAL_SETTINGS.url,
    text: typeof source.text === 'string' ? source.text.slice(0, DOODLE_MAX_TEXT) : INITIAL_SETTINGS.text,
    font,
    noise,
    ink: hex(source.ink, INITIAL_SETTINGS.ink),
    deco: hex(source.deco, INITIAL_SETTINGS.deco),
    paper: hex(source.paper, INITIAL_SETTINGS.paper),
    seed,
  };
}

function sameRequest(a: DoodleWorkerRequest, b: DoodleWorkerRequest | null): boolean {
  return Boolean(b && a.content === b.content && a.seed === b.seed && a.text === b.text);
}

export default function DoodleQrTool() {
  const { notify } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);
  const classicRunRef = useRef(0);
  const workerRef = useRef<Worker | null>(null);
  const latestRequestRef = useRef<DoodleWorkerRequest | null>(null);

  const [rawSettings, setRawSettings, draftMeta] = useDraftState<DoodleSettings>('doodle-qr', INITIAL_SETTINGS);
  const [classicReady, setClassicReady] = useState(false);
  const [classicMeta, setClassicMeta] = useState<{ width: number; height: number; version: number } | null>(null);
  const [art, setArt] = useState<DoodleArt | null>(null);
  const [resultOptions, setResultOptions] = useState<DoodleWorkerRequest | null>(null);
  const [crowded, setCrowded] = useState(false);
  const [savingPng, setSavingPng] = useState(false);
  const [status, setStatus] = useState<StatusState>({
    kind: 'working',
    text: 'Preparing your doodle…',
  });

  const settings = useMemo(() => sanitizeSettings(rawSettings), [rawSettings]);
  const { mode, url, text, font, noise, ink, deco, paper, seed } = settings;
  const trimmedText = text.trim();
  const parsed = useMemo(() => parseDoodleLink(url), [url]);
  const link = mode === 'emoji' ? parsed.link : undefined;
  const currentRequest = useMemo<DoodleWorkerRequest | null>(
    () => (link ? { content: link.content, seed, text: trimmedText } : null),
    [link, seed, trimmedText],
  );
  const linkError =
    mode === 'emoji' && parsed.error && parsed.error !== 'empty'
      ? DOODLE_LINK_ERRORS[parsed.error]
      : undefined;

  // ------------------------------------------------------------ classic canvas

  useEffect(() => {
    if (mode !== 'classic') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const runId = classicRunRef.current + 1;
    classicRunRef.current = runId;
    setClassicReady(false);
    setStatus({ kind: 'working', text: 'Doodling your QR code…' });
    const timer = window.setTimeout(() => {
      const options: ClassicDoodleOptions = { url, text, font, noise, ink, deco, paper };
      void renderClassicDoodleQr(canvas, options)
        .then((result) => {
          if (classicRunRef.current !== runId) return;
          if (!result.ok) {
            setClassicReady(false);
            setClassicMeta(null);
            setStatus({ kind: 'error', text: result.message });
            return;
          }
          setClassicReady(true);
          setClassicMeta({ width: result.width, height: result.height, version: result.version });
          setStatus(
            result.scanned
              ? { kind: 'ok', text: 'Scans correctly' }
              : {
                  kind: 'warn',
                  text: 'Didn’t scan. Try darker ink, lighter paper, or shorter words.',
                },
          );
        })
        .catch(() => {
          if (classicRunRef.current !== runId) return;
          setClassicReady(false);
          setClassicMeta(null);
          setStatus({ kind: 'error', text: 'The doodle could not be generated.' });
        });
    }, 160);
    return () => {
      window.clearTimeout(timer);
      if (classicRunRef.current === runId) classicRunRef.current += 1;
    };
  }, [mode, url, text, font, noise, ink, deco, paper]);

  // ------------------------------------------------------------ emoji worker

  useEffect(() => {
    if (mode !== 'emoji') return;
    let worker: Worker;
    try {
      worker = new Worker(new URL('../workers/doodleClone.worker.js', import.meta.url), {
        type: 'module',
      });
    } catch {
      setStatus({ kind: 'error', text: 'The doodle engine could not start in this browser.' });
      return;
    }
    workerRef.current = worker;
    worker.addEventListener('message', (event: MessageEvent<DoodleWorkerResponse>) => {
      const data = event.data;
      if (!sameRequest(data.options, latestRequestRef.current)) return;
      setResultOptions(data.options);
      if (data.art) {
        setArt(data.art);
        setCrowded(false);
        setStatus({ kind: 'working', text: 'Checking that it scans…' });
      } else {
        setArt(null);
        setCrowded(true);
        setStatus({ kind: 'error', text: DOODLE_CROWDED_MESSAGE });
      }
    });
    worker.addEventListener('error', () => {
      if (workerRef.current !== worker) return;
      setStatus({ kind: 'error', text: 'The doodle engine could not start in this browser.' });
    });
    return () => {
      if (workerRef.current === worker) workerRef.current = null;
      worker.terminate();
    };
  }, [mode]);

  useEffect(() => {
    if (mode !== 'emoji') return;
    if (!link) {
      latestRequestRef.current = null;
      setArt(null);
      setResultOptions(null);
      setCrowded(false);
      const message = DOODLE_LINK_ERRORS[parsed.error ?? 'empty'];
      setStatus({
        kind: parsed.error === 'empty' ? 'warn' : 'error',
        text: parsed.error === 'empty' ? 'Add a link to draw a doodle QR.' : message,
      });
      return;
    }
    const request: DoodleWorkerRequest = { content: link.content, seed, text: trimmedText };
    latestRequestRef.current = request;
    setCrowded(false);
    setArt(null);
    setStatus({ kind: 'working', text: 'Drawing your QR code…' });
    workerRef.current?.postMessage(request);
  }, [mode, link, parsed.error, seed, trimmedText]);

  const hasArt = Boolean(
    mode === 'emoji' &&
      art &&
      link &&
      currentRequest &&
      resultOptions &&
      sameRequest(resultOptions, currentRequest) &&
      !crowded,
  );

  useEffect(() => {
    if (mode !== 'emoji' || !hasArt || !art || !link) return;
    let cancelled = false;
    setStatus({ kind: 'working', text: 'Checking that it scans…' });
    void verifyDoodleArt(art, link.content, ink, paper).then((scanned) => {
      if (cancelled) return;
      setStatus(
        scanned
          ? { kind: 'ok', text: 'Scans correctly' }
          : {
              kind: 'warn',
              text: 'Didn’t scan. Try a shorter link, fewer words, or darker ink on light paper.',
            },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [mode, hasArt, art, link, ink, paper]);

  function update<K extends keyof DoodleSettings>(key: K, value: DoodleSettings[K]) {
    setRawSettings((previous) => ({ ...sanitizeSettings(previous), [key]: value }));
  }

  function clearUrl() {
    update('url', '');
    urlInputRef.current?.focus();
  }

  function drawAgain() {
    update('seed', (seed + 1) % 100000);
  }

  async function saveClassicPng() {
    const canvas = canvasRef.current;
    if (!canvas || !classicReady || mode !== 'classic') return;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      notify('PNG export failed');
      return;
    }
    downloadBlob(blob, 'ahadu-doodle-qr.png');
    notify('Doodle QR PNG downloaded');
  }

  async function saveEmojiPng() {
    if (!art || !link || savingPng) return;
    setSavingPng(true);
    try {
      const blob = await renderDoodlePng(art, ink, paper);
      if (!blob) {
        notify('PNG export failed');
        return;
      }
      downloadBlob(blob, doodleFileName(link.host, 'png'));
      notify('Doodle QR PNG downloaded');
    } finally {
      setSavingPng(false);
    }
  }

  function saveEmojiSvg() {
    if (!art || !link) return;
    const svg = buildDoodleSvg(art, DOODLE_PNG_SIZE, ink, paper);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), doodleFileName(link.host, 'svg'));
    notify('Doodle QR SVG downloaded');
  }

  const working = status.kind === 'working';
  const previewMessage =
    mode === 'classic'
      ? status.text
      : !link
        ? DOODLE_LINK_ERRORS[parsed.error ?? 'empty']
        : crowded
          ? DOODLE_CROWDED_MESSAGE
          : working
            ? status.text
            : '';
  const emojiVersion = art ? Math.round((art.size - 17) / 4) : null;

  return (
    <div className="tool-pad">
      <div className="media-grid doodle-grid">
        <div className="doodle-preview-wrap">
          <div className="doodle-preview" style={{ background: paper }}>
            {mode === 'classic' ? (
              <canvas ref={canvasRef} aria-label={`Doodle QR code preview for ${url || 'your link'}`} />
            ) : hasArt && art ? (
              <svg
                className="doodle-art"
                xmlns="http://www.w3.org/2000/svg"
                viewBox={`-4 -4 ${art.size + 8} ${art.size + 8}`}
                role="img"
                aria-label={`Doodle QR code for ${link?.host ?? 'your link'} that says: ${trimmedText}`}
              >
                <rect x="-4" y="-4" width={art.size + 8} height={art.size + 8} fill={paper} />
                {art.paths.map((path, index) =>
                  path.width !== undefined ? (
                    <path
                      key={index}
                      d={path.d}
                      fill="none"
                      stroke={ink}
                      strokeWidth={path.width}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : (
                    <path
                      key={index}
                      d={path.d}
                      fill={path.paper === true ? paper : ink}
                      fillRule={path.hole === true ? 'evenodd' : undefined}
                      transform={path.at}
                    />
                  ),
                )}
              </svg>
            ) : null}

            {mode === 'classic' && !classicReady && !working && (
              <div className="doodle-preview-empty">{previewMessage}</div>
            )}
            {mode === 'emoji' && !hasArt && !working && (
              <div className="doodle-preview-empty">{previewMessage}</div>
            )}
            {working && (
              <div className="doodle-preview-busy" role="status">
                <LoaderCircle size={24} className="spin" aria-hidden="true" />
                <span>
                  {mode === 'classic' ? 'Doodling…' : hasArt ? 'Checking…' : 'Drawing…'}
                </span>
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
            {mode === 'classic' ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => void saveClassicPng()}
                disabled={!classicReady}
              >
                <ImageIcon size={16} aria-hidden="true" /> Save PNG
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => void saveEmojiPng()}
                  disabled={!hasArt || savingPng}
                >
                  <ImageIcon size={16} aria-hidden="true" /> {savingPng ? 'Saving…' : 'Save PNG'}
                </button>
                <button type="button" className="btn btn--outline" onClick={saveEmojiSvg} disabled={!hasArt}>
                  Save SVG
                </button>
              </>
            )}
          </div>
          {mode === 'classic' && classicMeta && (
            <p className="doodle-meta">
              QR v{classicMeta.version} · {classicMeta.width} × {classicMeta.height}px · high error correction
            </p>
          )}
          {mode === 'emoji' && hasArt && emojiVersion !== null && (
            <p className="doodle-meta">
              Hand-drawn QR v{emojiVersion} · {art?.paths.length} vector pieces · seed {seed}
            </p>
          )}
        </div>

        <div className="doodle-controls">
          <div className="field">
            <label className="field-label" htmlFor="doodle-style">
              Doodle style
            </label>
            <select
              id="doodle-style"
              className="select"
              value={mode}
              onChange={(event) => update('mode', event.target.value as DoodleMode)}
            >
              <option value="classic">Classic letter doodle</option>
              <option value="emoji">Handwriting + emoji stickers</option>
            </select>
            <span className="field-hint">
              Switch between the canvas letter doodle and the hand-drawn emoji-fill engine.
            </span>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="doodle-url">
              Link the QR opens
            </label>
            <div className="doodle-url-row">
              <input
                ref={urlInputRef}
                id="doodle-url"
                className="input"
                value={url}
                onChange={(event) => update('url', event.target.value)}
                placeholder="https://example.com"
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="none"
                inputMode="url"
              />
              <button
                type="button"
                className="doodle-clear"
                aria-label="Clear link"
                onClick={clearUrl}
                disabled={!url}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <span className="field-hint">
              {mode === 'emoji'
                ? 'Shorter links leave more room for neat handwriting.'
                : 'The link is encoded at high error correction, leaving space for your words.'}
            </span>
            {linkError && (
              <span className="field-hint text-danger" id="doodle-url-error" role="alert">
                {linkError}
              </span>
            )}
          </div>

          <div className="field">
            <div className="field-label">
              <label htmlFor="doodle-text">{mode === 'emoji' ? 'Your words' : 'Words to doodle'}</label>
              <span className="mono muted">
                {text.length}/{DOODLE_MAX_TEXT}
              </span>
            </div>
            <textarea
              id="doodle-text"
              className="textarea doodle-textarea"
              rows={3}
              maxLength={DOODLE_MAX_TEXT}
              value={text}
              onChange={(event) => update('text', event.target.value)}
              placeholder={mode === 'emoji' ? 'Write anything' : 'Write a little note to hide inside the code'}
              spellCheck={false}
            />
            <span className="field-hint">
              {mode === 'emoji'
                ? 'It gets written by hand inside the code, and little emoji stickers fill the rest.'
                : 'Short notes are centred and enlarged; longer notes shrink automatically to fill the QR.'}
            </span>
            {mode === 'emoji' && crowded && (
              <span className="field-hint text-danger" id="doodle-text-error" role="alert">
                {DOODLE_CROWDED_MESSAGE}
              </span>
            )}
          </div>

          {mode === 'classic' ? (
            <>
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

              <p className="field-hint doodle-hint">
                Same link, words, font, and noise always produce the same doodle. Everything is drawn locally in this
                tab.
              </p>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn--outline doodle-redraw"
                onClick={drawAgain}
                disabled={!link || crowded}
              >
                <RefreshCw size={16} aria-hidden="true" /> Draw it again
              </button>

              <div className="doodle-colors doodle-colors--two">
                <div className="doodle-color-card">
                  <label htmlFor="doodle-ink">Ink</label>
                  <input
                    id="doodle-ink"
                    type="color"
                    value={ink}
                    onChange={(event) => update('ink', event.target.value.toUpperCase())}
                  />
                  <span className="mono">{ink}</span>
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

              <p className="field-hint doodle-hint">
                Same link, words, colours, and seed always give the same doodle. Tap Draw it again to reshuffle the
                handwriting and stickers.
              </p>
            </>
          )}

          {draftMeta.hydrated && draftMeta.savedAt && (
            <p className="doodle-draft-note">
              Draft saved in this browser ·{' '}
              {new Date(draftMeta.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
          )}
        </div>
      </div>
      <p className="tool-privacy-line">
        {mode === 'classic'
          ? 'Letters and noise are drawn locally on Canvas with the qrcode and jsQR libraries. Your link, words, and PNG never leave this tab.'
          : 'Hand-drawn letter strokes, emoji stickers, and the QR matrix are generated locally by a standalone Web Worker. A local jsQR check verifies the result — your link, words, and exports never leave this tab.'}
      </p>
    </div>
  );
}
