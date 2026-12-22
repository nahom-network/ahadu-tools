import { useRef, useState } from 'react';
import { AlertCircle, Camera, ExternalLink, Upload } from 'lucide-react';
import jsQR from 'jsqr';
import { CopyButton } from '../components/CopyButton';

export default function QrReaderTool() {
  const [preview, setPreview] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setError('');
    setResult('');
    setPreview(URL.createObjectURL(file));
    setBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Canvas is unavailable in this browser.');
      context.drawImage(bitmap, 0, 0, width, height);
      const imageData = context.getImageData(0, 0, width, height);
      const decoded = jsQR(imageData.data, width, height, { inversionAttempts: 'attemptBoth' });
      if (!decoded || !decoded.data) {
        throw new Error('No QR code found. Try a sharper photo or crop closer to the code.');
      }
      setResult(decoded.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read that image.');
    } finally {
      setBusy(false);
    }
  }

  const isUrl = /^https?:\/\//i.test(result);

  return (
    <div className="tool-pad">
      <div
        className="qr-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
      >
        <input
          ref={inputRef}
          id="qr-file"
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />
        {preview ? (
          <img className="qr-reader-preview" src={preview} alt="Uploaded QR image preview" />
        ) : (
          <div className="qr-drop-art" aria-hidden="true">
            <span className="qr-reader-icon">
              <Camera size={34} />
            </span>
            <span>Drop a QR photo here</span>
          </div>
        )}
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <Upload size={16} aria-hidden="true" /> {busy ? 'Scanning…' : preview ? 'Choose another image' : 'Choose an image'}
        </button>
        <p className="field-hint">PNG, JPG, WebP, or a screenshot. Images are scanned locally and never uploaded.</p>
      </div>

      {error && (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="util-card util-card--accent">
          <div className="util-card-head">
            <strong>Decoded content</strong>
            <div className="inline-actions">
              <CopyButton text={result} label="Copy text" className="btn btn--sm btn--outline" />
              {isUrl && (
                <a className="btn btn--sm btn--dark" href={result} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} aria-hidden="true" /> Open link
                </a>
              )}
            </div>
          </div>
          <pre id="qr-reader-result" className="code-block code-block--wrap">
            <code>{result}</code>
          </pre>
        </div>
      )}
      <p className="tool-privacy-line">Scanning uses the pure-JavaScript jsQR decoder in this tab — your images stay on-device.</p>
    </div>
  );
}
