import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Wifi } from 'lucide-react';
import QRCode from 'qrcode';
import { downloadBlob } from '../lib/format';
import { buildWifiPayload } from '../lib/wifi';

export default function WifiQrTool() {
  const [ssid, setSsid] = useState('Ahadu Guest');
  const [password, setPassword] = useState('brew-a-strong-one');
  const [security, setSecurity] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [hidden, setHidden] = useState(false);
  const [pngUrl, setPngUrl] = useState('');
  const [svg, setSvg] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const payload = useMemo(() => buildWifiPayload({ ssid, password, security, hidden }), [ssid, password, security, hidden]);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      if (!ssid.trim()) {
        setPngUrl('');
        setSvg('');
        return;
      }
      try {
        const url = await QRCode.toDataURL(payload, { width: 520, margin: 2, errorCorrectionLevel: 'M' });
        const svgText = await QRCode.toString(payload, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
        if (!cancelled) {
          setPngUrl(url);
          setSvg(svgText);
          const canvas = canvasRef.current;
          if (canvas) await QRCode.toCanvas(canvas, payload, { width: 320, margin: 2, errorCorrectionLevel: 'M' });
        }
      } catch {
        if (!cancelled) setPngUrl('');
      }
    }
    void render();
    return () => {
      cancelled = true;
    };
  }, [payload, ssid]);

  function downloadPng() {
    if (!pngUrl) return;
    const anchor = document.createElement('a');
    anchor.href = pngUrl;
    anchor.download = 'wifi-qr.png';
    anchor.click();
  }

  return (
    <div className="tool-pad">
      <div className="media-grid qr-grid">
        <div className="qr-preview-wrap">
          <div className="qr-preview">
            {pngUrl ? <img src={pngUrl} alt={`Wi-Fi QR code for ${ssid}`} /> : <div className="qr-preview-empty">Enter a network name to generate the Wi-Fi QR code.</div>}
          </div>
          <div className="qr-downloads">
            <button type="button" className="btn btn--primary btn--sm" disabled={!pngUrl} onClick={downloadPng}>
              <Download size={14} aria-hidden="true" /> PNG
            </button>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              disabled={!svg}
              onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'wifi-qr.svg')}
            >
              <Download size={14} aria-hidden="true" /> SVG
            </button>
          </div>
          <canvas ref={canvasRef} className="sr-only" aria-hidden="true" />
        </div>

        <div className="qr-controls">
          <div className="field">
            <label htmlFor="wifi-ssid" className="field-label">
              Network name (SSID)
            </label>
            <input id="wifi-ssid" className="input" value={ssid} onChange={(event) => setSsid(event.target.value)} placeholder="My Wi-Fi" />
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="wifi-security" className="field-label">
                Security
              </label>
              <select
                id="wifi-security"
                className="select"
                value={security}
                onChange={(event) => setSecurity(event.target.value as 'WPA' | 'WEP' | 'nopass')}
              >
                <option value="WPA">WPA / WPA2 / WPA3</option>
                <option value="WEP">WEP (legacy)</option>
                <option value="nopass">Open — no password</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="wifi-password" className="field-label">
                Password
              </label>
              <input
                id="wifi-password"
                className="input"
                type="text"
                value={password}
                disabled={security === 'nopass'}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Network password"
                spellCheck={false}
              />
            </div>
          </div>
          <label className="check">
            <input type="checkbox" checked={hidden} onChange={(event) => setHidden(event.target.checked)} />
            Hidden network
          </label>
          <div className="util-card">
            <div className="util-card-head">
              <strong>
                <Wifi size={15} aria-hidden="true" /> QR payload
              </strong>
            </div>
            <code className="wifi-payload">{payload}</code>
          </div>
          <p className="field-hint">
            Phone cameras recognise this format directly. Special characters in names and passwords are escaped automatically.
          </p>
        </div>
      </div>
    </div>
  );
}
