import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, FileCode2, Image as ImageIcon, QrCode } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { contrastRatio, normalizeHex } from '../lib/color';
import { cx, downloadBlob } from '../lib/format';

type Ecc = 'L' | 'M' | 'Q' | 'H';

const ECC_LEVELS: Array<{ value: Ecc; label: string; hint: string }> = [
  { value: 'L', label: 'L', hint: 'Low · 7% recovery' },
  { value: 'M', label: 'M', hint: 'Medium · 15% recovery' },
  { value: 'Q', label: 'Q', hint: 'Quartile · 25% recovery' },
  { value: 'H', label: 'H', hint: 'High · 30% recovery' },
];

const SIZES = [256, 512, 1024];

export default function QrStudioTool() {
  const { notify } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [text, setText] = useState('https://ahadutools.pages.dev');
  const [fg, setFg] = useState('#13261F');
  const [fgText, setFgText] = useState('#13261F');
  const [bg, setBg] = useState('#FFFEF8');
  const [bgText, setBgText] = useState('#FFFEF8');
  const [ecc, setEcc] = useState<Ecc>('M');
  const [margin, setMargin] = useState(4);
  const [size, setSize] = useState(512);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  const contrast = useMemo(() => contrastRatio(fg, bg), [fg, bg]);
  const tooLong = text.length > 1200;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!text.trim()) {
      setReady(false);
      setError('Type a link or message to encode.');
      return;
    }
    if (tooLong) {
      setReady(false);
      setError('Keep it under 1,200 characters so the QR code stays easy to scan.');
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        await QRCode.toCanvas(canvas, text, {
          width: size,
          margin,
          errorCorrectionLevel: ecc,
          color: { dark: fg, light: bg },
        });
        if (cancelled) return;
        setReady(true);
        setError('');
      } catch (caught) {
        if (cancelled) return;
        setReady(false);
        setError(caught instanceof Error ? caught.message : 'The QR code could not be generated.');
      }
    }, 110);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [text, fg, bg, ecc, margin, size, tooLong]);

  function handleHexChange(value: string, which: 'fg' | 'bg') {
    if (which === 'fg') {
      setFgText(value.toUpperCase());
      const normalized = normalizeHex(value);
      if (normalized) setFg(normalized);
    } else {
      setBgText(value.toUpperCase());
      const normalized = normalizeHex(value);
      if (normalized) setBg(normalized);
    }
  }

  async function downloadPng() {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      notify('PNG export failed');
      return;
    }
    downloadBlob(blob, `ahadu-qr-${size}.png`);
    notify('QR code PNG downloaded');
  }

  async function downloadSvg() {
    if (!ready) return;
    try {
      const svg = await QRCode.toString(text, {
        type: 'svg',
        margin,
        errorCorrectionLevel: ecc,
        color: { dark: fg, light: bg },
      });
      downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'ahadu-qr.svg');
      notify('QR code SVG downloaded');
    } catch {
      notify('SVG export failed');
    }
  }

  return (
    <div className="tool-pad">
      <div className="media-grid qr-grid">
        <div className="qr-preview-wrap">
          <div className="qr-preview" style={{ background: bg }}>
            <canvas ref={canvasRef} aria-label={`QR code preview for ${text.slice(0, 60)}`} />
            {!ready && (
              <div className="qr-preview-empty">
                <QrCode size={38} aria-hidden="true" />
                <span>{error || 'Generating…'}</span>
              </div>
            )}
          </div>
          <div className="qr-downloads">
            <button type="button" className="btn btn--primary" onClick={downloadPng} disabled={!ready}>
              <ImageIcon size={16} aria-hidden="true" /> PNG · {size}px
            </button>
            <button type="button" className="btn btn--outline" onClick={downloadSvg} disabled={!ready}>
              <FileCode2 size={16} aria-hidden="true" /> SVG
            </button>
          </div>
        </div>

        <div className="qr-controls">
          <div className="field">
            <div className="field-label">
              <label htmlFor="qr-text">Link or message</label>
              <span className={cx('mono', text.length > 1100 && 'text-danger')}>{text.length}/1200</span>
            </div>
            <textarea
              id="qr-text"
              className="textarea qr-textarea"
              rows={3}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="https://example.com or any short message"
              spellCheck={false}
            />
          </div>

          <div className="form-grid">
            <div className="field">
              <span className="field-label">Foreground</span>
              <div className="color-field">
                <input
                  type="color"
                  aria-label="Foreground colour picker"
                  value={fg}
                  onChange={(event) => {
                    const value = event.target.value.toUpperCase();
                    setFg(value);
                    setFgText(value);
                  }}
                />
                <input
                  type="text"
                  aria-label="Foreground hex value"
                  value={fgText}
                  maxLength={7}
                  spellCheck={false}
                  onChange={(event) => handleHexChange(event.target.value, 'fg')}
                  onBlur={() => {
                    const normalized = normalizeHex(fgText);
                    if (normalized) {
                      setFgText(normalized);
                      setFg(normalized);
                    } else {
                      setFgText(fg);
                    }
                  }}
                />
              </div>
            </div>
            <div className="field">
              <span className="field-label">Background</span>
              <div className="color-field">
                <input
                  type="color"
                  aria-label="Background colour picker"
                  value={bg}
                  onChange={(event) => {
                    const value = event.target.value.toUpperCase();
                    setBg(value);
                    setBgText(value);
                  }}
                />
                <input
                  type="text"
                  aria-label="Background hex value"
                  value={bgText}
                  maxLength={7}
                  spellCheck={false}
                  onChange={(event) => handleHexChange(event.target.value, 'bg')}
                  onBlur={() => {
                    const normalized = normalizeHex(bgText);
                    if (normalized) {
                      setBgText(normalized);
                      setBg(normalized);
                    } else {
                      setBgText(bg);
                    }
                  }}
                />
              </div>
            </div>
          </div>

          {contrast < 3 && (
            <div className="alert alert--warn" role="status">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>
                Low contrast ({contrast.toFixed(1)}:1). Many phone cameras will struggle — aim for at least 4.5:1.
              </span>
            </div>
          )}

          <div className="form-grid">
            <div className="field">
              <span className="field-label" id="qr-ecc-label">
                Error correction
              </span>
              <div className="segmented" role="group" aria-labelledby="qr-ecc-label">
                {ECC_LEVELS.map((level) => (
                  <button
                    key={level.value}
                    type="button"
                    title={level.hint}
                    aria-pressed={ecc === level.value}
                    onClick={() => setEcc(level.value)}
                  >
                    {level.label}
                  </button>
                ))}
              </div>
              <span className="field-hint">{ECC_LEVELS.find((level) => level.value === ecc)?.hint} · higher levels add more dots</span>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="qr-size">
                PNG size
              </label>
              <select id="qr-size" className="select" value={size} onChange={(event) => setSize(Number(event.target.value))}>
                {SIZES.map((value) => (
                  <option key={value} value={value}>
                    {value} × {value} px
                  </option>
                ))}
              </select>
              <span className="field-hint">The SVG download is resolution-independent.</span>
            </div>
          </div>

          <div className="field">
            <div className="field-label">
              <label htmlFor="qr-margin">Quiet zone</label>
              <span className="mono muted">{margin} modules</span>
            </div>
            <input
              id="qr-margin"
              type="range"
              className="range"
              min={0}
              max={8}
              step={1}
              value={margin}
              style={{ ['--fill' as string]: `${(margin / 8) * 100}%` }}
              onChange={(event) => setMargin(Number(event.target.value))}
            />
            <span className="field-hint">Leave at least 2–4 modules of padding so scanners can find the code.</span>
          </div>

          {error && text.trim() && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
        </div>
      </div>
      <p className="tool-privacy-line">Generated in your browser while you type. The encoded text never leaves this page.</p>
    </div>
  );
}
