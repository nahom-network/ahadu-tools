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
  DOODLE_CROWDED_MESSAGE,
  DOODLE_DEFAULT_INK,
  DOODLE_DEFAULT_PAPER,
  DOODLE_DEFAULT_TEXT,
  DOODLE_DEFAULT_URL,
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

type StatusKind = 'working' | 'ok' | 'warn' | 'error';

interface StatusState {
  kind: StatusKind;
  text: string;
}

interface DoodleSettings {
  url: string;
  text: string;
  seed: number;
  ink: string;
  paper: string;
}

const INITIAL_SETTINGS: DoodleSettings = {
  url: DOODLE_DEFAULT_URL,
  text: DOODLE_DEFAULT_TEXT,
  seed: 0,
  ink: DOODLE_DEFAULT_INK,
  paper: DOODLE_DEFAULT_PAPER,
};

const HEX = /^#[0-9a-f]{6}$/i;

function sanitizeSettings(value: DoodleSettings): DoodleSettings {
  const source = value && typeof value === 'object' ? value : INITIAL_SETTINGS;
  const hex = (input: unknown, fallback: string) =>
    typeof input === 'string' && HEX.test(input) ? input.toUpperCase() : fallback;
  const seed = Number.isFinite(source.seed) ? Math.abs(Math.trunc(source.seed)) % 100000 : 0;
  return {
    url: typeof source.url === 'string' ? source.url : DOODLE_DEFAULT_URL,
    text: typeof source.text === 'string' ? source.text.slice(0, DOODLE_MAX_TEXT) : DOODLE_DEFAULT_TEXT,
    seed,
    ink: hex(source.ink, DOODLE_DEFAULT_INK),
    paper: hex(source.paper, DOODLE_DEFAULT_PAPER),
  };
}

function sameRequest(a: DoodleWorkerRequest, b: DoodleWorkerRequest | null): boolean {
  return Boolean(b && a.content === b.content && a.seed === b.seed && a.text === b.text);
}

export default function DoodleQrTool() {
  const { notify } = useToast();
  const urlInputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const latestRequestRef = useRef<DoodleWorkerRequest | null>(null);
  const [rawSettings, setRawSettings, draftMeta] = useDraftState<DoodleSettings>('doodle-qr', INITIAL_SETTINGS);
  const [art, setArt] = useState<DoodleArt | null>(null);
  const [resultOptions, setResultOptions] = useState<DoodleWorkerRequest | null>(null);
  const [crowded, setCrowded] = useState(false);
  const [savingPng, setSavingPng] = useState(false);
  const [status, setStatus] = useState<StatusState>({
    kind: 'working',
    text: 'Drawing your QR code…',
  });

  const settings = useMemo(() => sanitizeSettings(rawSettings), [rawSettings]);
  const { url, text, seed, ink, paper } = settings;
  const trimmedText = text.trim();
  const parsed = useMemo(() => parseDoodleLink(url), [url]);
  const link = parsed.link;
  const currentRequest = useMemo<DoodleWorkerRequest | null>(
    () => (link ? { content: link.content, seed, text: trimmedText } : null),
    [link, seed, trimmedText],
  );
  const linkError =
    parsed.error && parsed.error !== 'empty' ? DOODLE_LINK_ERRORS[parsed.error] : undefined;

  useEffect(() => {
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
      workerRef.current = null;
      worker.terminate();
    };
  }, []);

  useEffect(() => {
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
  }, [link, parsed.error, seed, trimmedText]);

  const hasArt = Boolean(
    art && link && currentRequest && resultOptions && sameRequest(resultOptions, currentRequest) && !crowded,
  );

  useEffect(() => {
    if (!hasArt || !art || !link) return;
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
  }, [hasArt, art, link, ink, paper]);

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

  async function savePng() {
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

  function saveSvg() {
    if (!art || !link) return;
    const svg = buildDoodleSvg(art, DOODLE_PNG_SIZE, ink, paper);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), doodleFileName(link.host, 'svg'));
    notify('Doodle QR SVG downloaded');
  }

  const working = status.kind === 'working';
  const previewMessage = !link
    ? DOODLE_LINK_ERRORS[parsed.error ?? 'empty']
    : crowded
      ? DOODLE_CROWDED_MESSAGE
      : working
        ? status.text
        : '';
  const version = art ? Math.round((art.size - 17) / 4) : null;

  return (
    <div className="tool-pad">
      <div className="media-grid doodle-grid">
        <div className="doodle-preview-wrap">
          <div className="doodle-preview" style={{ background: paper }}>
            {art && hasArt ? (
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
            ) : (
              !working && <div className="doodle-preview-empty">{previewMessage}</div>
            )}
            {working && (
              <div className="doodle-preview-busy" role="status">
                <LoaderCircle size={24} className="spin" aria-hidden="true" />
                <span>{working && !hasArt ? 'Drawing…' : 'Checking…'}</span>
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
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => void savePng()}
              disabled={!hasArt || savingPng}
            >
              <ImageIcon size={16} aria-hidden="true" /> {savingPng ? 'Saving…' : 'Save PNG'}
            </button>
            <button type="button" className="btn btn--outline" onClick={saveSvg} disabled={!hasArt}>
              Save SVG
            </button>
          </div>
          {art && hasArt && version !== null && (
            <p className="doodle-meta">
              Hand-drawn QR v{version} · {art.paths.length} vector pieces · seed {seed}
            </p>
          )}
        </div>

        <div className="doodle-controls">
          <div className="field">
            <div className="field-label">
              <label htmlFor="doodle-text">Your words</label>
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
              placeholder="Write anything"
              spellCheck={false}
            />
            <span className="field-hint">It gets written by hand inside the code, and little emoji stickers fill the rest.</span>
            {crowded && (
              <span className="field-hint text-danger" id="doodle-text-error" role="alert">
                {DOODLE_CROWDED_MESSAGE}
              </span>
            )}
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
            <span className="field-hint">Shorter links leave more room for neat handwriting.</span>
            {linkError && (
              <span className="field-hint text-danger" id="doodle-url-error" role="alert">
                {linkError}
              </span>
            )}
          </div>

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

          {draftMeta.hydrated && draftMeta.savedAt && (
            <p className="doodle-draft-note">
              Draft saved in this browser ·{' '}
              {new Date(draftMeta.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
          )}
        </div>
      </div>
      <p className="tool-privacy-line">
        Hand-drawn letter strokes, emoji stickers, and the QR matrix are generated locally by a Web Worker. A local
        jsQR check verifies the result before reporting that it scans — your link, words, and exports never leave this
        tab.
      </p>
    </div>
  );
}
