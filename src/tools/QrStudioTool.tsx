import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, FileCode2, Image as ImageIcon, QrCode, Upload, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { contrastRatio, normalizeHex } from '../lib/color';
import { cx, downloadBlob } from '../lib/format';
import {
  QR_TEMPLATES,
  buildQrPayload,
  buildQrSvg,
  createQrMatrix,
  drawQrToCanvas,
} from '../lib/qr';
import type {
  QrContentFields,
  QrContentType,
  QrEcc,
  QrModuleStyle,
} from '../lib/qr';

const ECC_LEVELS: Array<{ value: QrEcc; label: string; hint: string }> = [
  { value: 'L', label: 'L', hint: 'Low · 7% recovery' },
  { value: 'M', label: 'M', hint: 'Medium · 15% recovery' },
  { value: 'Q', label: 'Q', hint: 'Quartile · 25% recovery' },
  { value: 'H', label: 'H', hint: 'High · 30% recovery' },
];

const CONTENT_TYPES: Array<{ value: QrContentType; label: string }> = [
  { value: 'link', label: 'Link' },
  { value: 'text', label: 'Text' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'email', label: 'Email' },
  { value: 'contact', label: 'Contact' },
];

const MODULE_STYLES: Array<{ value: QrModuleStyle; label: string }> = [
  { value: 'square', label: 'Square' },
  { value: 'rounded', label: 'Rounded' },
  { value: 'dots', label: 'Dots' },
];

const SIZES = [256, 512, 1024, 2048];

const INITIAL_FIELDS: QrContentFields = {
  link: 'https://ahadutools.pages.dev',
  text: '',
  wifiSsid: '',
  wifiPassword: '',
  wifiEncryption: 'WPA',
  wifiHidden: false,
  emailTo: '',
  emailSubject: '',
  emailBody: '',
  contactName: '',
  contactOrg: '',
  contactPhone: '',
  contactEmail: '',
  contactUrl: '',
};

function emptyPayloadMessage(type: QrContentType): string {
  if (type === 'wifi') return 'Enter the Wi-Fi network name (SSID) to encode.';
  if (type === 'email') return 'Enter the recipient email address to encode.';
  if (type === 'contact') return 'Add a name, organisation, phone, email, or website for the contact card.';
  if (type === 'text') return 'Type some text to encode.';
  return 'Type a link or message to encode.';
}

export default function QrStudioTool() {
  const { notify } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [contentType, setContentType] = useState<QrContentType>('link');
  const [fields, setFields] = useState<QrContentFields>(INITIAL_FIELDS);
  const [fg, setFg] = useState('#13261F');
  const [fgText, setFgText] = useState('#13261F');
  const [bg, setBg] = useState('#FFFEF8');
  const [bgText, setBgText] = useState('#FFFEF8');
  const [ecc, setEcc] = useState<QrEcc>('M');
  const [margin, setMargin] = useState(4);
  const [size, setSize] = useState(512);
  const [moduleStyle, setModuleStyle] = useState<QrModuleStyle>('square');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoName, setLogoName] = useState('');
  const [logoImage, setLogoImage] = useState<HTMLImageElement | null>(null);
  const [logoError, setLogoError] = useState('');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  const payload = useMemo(() => buildQrPayload(contentType, fields), [contentType, fields]);
  const contrast = useMemo(() => contrastRatio(fg, bg), [fg, bg]);

  const matrixState = useMemo(() => {
    if (!payload.trim()) return { matrix: null, error: emptyPayloadMessage(contentType) };
    if (payload.length > 1200) {
      return { matrix: null, error: 'Keep the encoded payload under 1,200 characters so the QR code stays easy to scan.' };
    }
    try {
      return { matrix: createQrMatrix(payload, ecc), error: '' };
    } catch (caught) {
      return { matrix: null, error: caught instanceof Error ? caught.message : 'The QR code could not be generated.' };
    }
  }, [payload, ecc, contentType]);

  useEffect(() => {
    setLogoImage(null);
    if (!logoDataUrl) return;
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (!cancelled) setLogoImage(image);
    };
    image.onerror = () => {
      if (cancelled) return;
      setLogoDataUrl(null);
      setLogoName('');
      setLogoError('That logo image could not be opened. Try a PNG, JPG, WebP, or SVG.');
    };
    image.src = logoDataUrl;
    return () => {
      cancelled = true;
    };
  }, [logoDataUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!matrixState.matrix) {
      setReady(false);
      setError(matrixState.error);
      return;
    }
    try {
      drawQrToCanvas(
        canvas,
        matrixState.matrix,
        { fg, bg, margin, size, style: moduleStyle },
        logoImage,
      );
      setReady(true);
      setError('');
    } catch (caught) {
      setReady(false);
      setError(caught instanceof Error ? caught.message : 'The QR code could not be generated.');
    }
  }, [matrixState, fg, bg, margin, size, moduleStyle, logoImage]);

  function updateField<K extends keyof QrContentFields>(key: K, value: QrContentFields[K]) {
    setFields((current) => ({ ...current, [key]: value }));
  }

  function applyColors(nextFg: string, nextBg: string) {
    setFg(nextFg.toUpperCase());
    setFgText(nextFg.toUpperCase());
    setBg(nextBg.toUpperCase());
    setBgText(nextBg.toUpperCase());
  }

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

  function handleLogoFiles(files: File[]) {
    const file = files[0];
    if (!file) return;
    setLogoError('');
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|svg)$/i.test(file.name)) {
      setLogoError('Choose an image file for the centre logo.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Keep the logo image under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      setLogoDataUrl(reader.result);
      setLogoName(file.name);
      setEcc('H');
      notify('Logo added — error correction set to H');
    };
    reader.onerror = () => setLogoError('That logo file could not be read.');
    reader.readAsDataURL(file);
  }

  function removeLogo() {
    setLogoDataUrl(null);
    setLogoName('');
    setLogoImage(null);
    setLogoError('');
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

  function downloadSvg() {
    if (!ready || !matrixState.matrix) return;
    try {
      const svg = buildQrSvg(
        matrixState.matrix,
        { fg, bg, margin, size, style: moduleStyle },
        logoDataUrl,
      );
      downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'ahadu-qr.svg');
      notify('QR code SVG downloaded');
    } catch {
      notify('SVG export failed');
    }
  }

  const activeTemplate = QR_TEMPLATES.find((template) => template.fg === fg && template.bg === bg)?.id ?? '';
  const tooLong = payload.length > 1200;

  return (
    <div className="tool-pad">
      <div className="media-grid qr-grid">
        <div className="qr-preview-wrap">
          <div className="qr-preview" style={{ background: bg }}>
            <canvas ref={canvasRef} aria-label={`QR code preview for ${payload.slice(0, 60) || 'your content'}`} />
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
            <span className="field-label" id="qr-content-type-label">
              What should it open?
            </span>
            <div className="qr-content-tabs" role="group" aria-labelledby="qr-content-type-label">
              {CONTENT_TYPES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={contentType === item.value}
                  onClick={() => setContentType(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {contentType === 'link' || contentType === 'text' ? (
            <div className="field">
              <div className="field-label">
                <label htmlFor="qr-text">{contentType === 'link' ? 'Link or message' : 'Text'}</label>
                <span className={cx('mono', payload.length > 1100 && 'text-danger')}>{payload.length}/1200</span>
              </div>
              <textarea
                id="qr-text"
                className="textarea qr-textarea"
                rows={3}
                value={contentType === 'link' ? fields.link : fields.text}
                onChange={(event) => updateField(contentType === 'link' ? 'link' : 'text', event.target.value)}
                placeholder={contentType === 'link' ? 'https://example.com or any short message' : 'Type any text to encode'}
                spellCheck={false}
              />
            </div>
          ) : contentType === 'wifi' ? (
            <div className="qr-form-fields">
              <div className="qr-form-grid">
                <div className="field">
                  <label className="field-label" htmlFor="qr-wifi-ssid">
                    Network name (SSID)
                  </label>
                  <input
                    id="qr-wifi-ssid"
                    className="input"
                    value={fields.wifiSsid}
                    onChange={(event) => updateField('wifiSsid', event.target.value)}
                    placeholder="Office-WiFi"
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="qr-wifi-password">
                    Password
                  </label>
                  <input
                    id="qr-wifi-password"
                    className="input"
                    value={fields.wifiPassword}
                    onChange={(event) => updateField('wifiPassword', event.target.value)}
                    placeholder={fields.wifiEncryption === 'nopass' ? 'No password' : 'Network password'}
                    disabled={fields.wifiEncryption === 'nopass'}
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="qr-form-grid">
                <div className="field">
                  <label className="field-label" htmlFor="qr-wifi-encryption">
                    Security
                  </label>
                  <select
                    id="qr-wifi-encryption"
                    className="select"
                    value={fields.wifiEncryption}
                    onChange={(event) => updateField('wifiEncryption', event.target.value as QrContentFields['wifiEncryption'])}
                  >
                    <option value="WPA">WPA / WPA2 / WPA3</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">Open (no password)</option>
                  </select>
                </div>
                <div className="field">
                  <span className="field-label">Network visibility</span>
                  <label className="check check--pill">
                    <input
                      type="checkbox"
                      checked={fields.wifiHidden}
                      onChange={(event) => updateField('wifiHidden', event.target.checked)}
                    />
                    Hidden network
                  </label>
                </div>
              </div>
            </div>
          ) : contentType === 'email' ? (
            <div className="qr-form-fields">
              <div className="qr-form-grid">
                <div className="field">
                  <label className="field-label" htmlFor="qr-email-to">
                    To
                  </label>
                  <input
                    id="qr-email-to"
                    className="input"
                    type="email"
                    value={fields.emailTo}
                    onChange={(event) => updateField('emailTo', event.target.value)}
                    placeholder="hello@example.com"
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="qr-email-subject">
                    Subject
                  </label>
                  <input
                    id="qr-email-subject"
                    className="input"
                    value={fields.emailSubject}
                    onChange={(event) => updateField('emailSubject', event.target.value)}
                    placeholder="Optional"
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="qr-email-body">
                  Message <span className="mono muted">optional</span>
                </label>
                <textarea
                  id="qr-email-body"
                  className="textarea"
                  rows={2}
                  value={fields.emailBody}
                  onChange={(event) => updateField('emailBody', event.target.value)}
                  placeholder="Pre-filled email body"
                />
              </div>
            </div>
          ) : (
            <div className="qr-form-fields">
              <div className="qr-form-grid">
                <div className="field">
                  <label className="field-label" htmlFor="qr-contact-name">
                    Full name
                  </label>
                  <input
                    id="qr-contact-name"
                    className="input"
                    value={fields.contactName}
                    onChange={(event) => updateField('contactName', event.target.value)}
                    placeholder="Selam Bekele"
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="qr-contact-org">
                    Organisation
                  </label>
                  <input
                    id="qr-contact-org"
                    className="input"
                    value={fields.contactOrg}
                    onChange={(event) => updateField('contactOrg', event.target.value)}
                    placeholder="Ahadu Tools"
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="qr-form-grid">
                <div className="field">
                  <label className="field-label" htmlFor="qr-contact-phone">
                    Phone
                  </label>
                  <input
                    id="qr-contact-phone"
                    className="input"
                    value={fields.contactPhone}
                    onChange={(event) => updateField('contactPhone', event.target.value)}
                    placeholder="+251 …"
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="qr-contact-email">
                    Email
                  </label>
                  <input
                    id="qr-contact-email"
                    className="input"
                    type="email"
                    value={fields.contactEmail}
                    onChange={(event) => updateField('contactEmail', event.target.value)}
                    placeholder="hello@example.com"
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="qr-contact-url">
                  Website
                </label>
                <input
                  id="qr-contact-url"
                  className="input"
                  value={fields.contactUrl}
                  onChange={(event) => updateField('contactUrl', event.target.value)}
                  placeholder="https://example.com"
                  autoComplete="off"
                />
              </div>
            </div>
          )}

          {payload.trim() && !tooLong && (
            <div className="field">
              <span className="field-label">
                Encoded payload <span className="mono muted">what the scanner reads</span>
              </span>
              <pre className="qr-payload-preview" tabIndex={0}>
                {payload}
              </pre>
            </div>
          )}

          <div className="field">
            <span className="field-label">
              Colour templates <span className="mono muted">click to apply</span>
            </span>
            <div className="qr-template-grid">
              {QR_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className="qr-template"
                  aria-pressed={activeTemplate === template.id}
                  onClick={() => applyColors(template.fg, template.bg)}
                >
                  <span
                    className="qr-template-swatch"
                    style={{ ['--sw-fg' as string]: template.fg, ['--sw-bg' as string]: template.bg }}
                    aria-hidden="true"
                  />
                  {template.name}
                </button>
              ))}
            </div>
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

          <div className="form-grid">
            <div className="field">
              <span className="field-label" id="qr-style-label">
                Module style
              </span>
              <div className="segmented" role="group" aria-labelledby="qr-style-label">
                {MODULE_STYLES.map((style) => (
                  <button
                    key={style.value}
                    type="button"
                    aria-pressed={moduleStyle === style.value}
                    onClick={() => setModuleStyle(style.value)}
                  >
                    {style.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">Centre logo</span>
              <div className="qr-logo-row">
                {logoDataUrl ? (
                  <img className="qr-logo-thumb" src={logoDataUrl} alt="" />
                ) : null}
                <label className="btn btn--outline btn--sm qr-logo-upload">
                  <Upload size={14} aria-hidden="true" /> {logoDataUrl ? 'Replace logo' : 'Add logo'}
                  <input
                    id="qr-logo-input"
                    type="file"
                    accept="image/*,.png,.jpg,.jpeg,.webp,.svg"
                    aria-label="Upload centre logo"
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      if (files.length) handleLogoFiles(files);
                      event.target.value = '';
                    }}
                  />
                </label>
                {logoDataUrl ? (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={removeLogo} title={logoName || 'Remove logo'}>
                    <X size={14} aria-hidden="true" /> Remove
                  </button>
                ) : null}
              </div>
              {logoError && (
                <span className="field-hint text-danger" role="alert">
                  {logoError}
                </span>
              )}
            </div>
          </div>

          {logoDataUrl && ecc !== 'H' && (
            <div className="alert alert--warn" role="status">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>A centre logo covers modules — switch to H error correction for the best scan reliability.</span>
            </div>
          )}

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

          {error && payload.trim() && !tooLong && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
        </div>
      </div>
      <p className="tool-privacy-line">Generated and styled in your browser while you type. The encoded content and logo never leave this page.</p>
    </div>
  );
}
