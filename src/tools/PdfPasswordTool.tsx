import { useRef, useState } from 'react';
import { AlertCircle, Download, LockKeyhole, Upload } from 'lucide-react';
import { PDFDocument } from 'pdf-lib-encrypt';
import { downloadBlob, sanitizeFilename } from '../lib/format';
import { useToast } from '../context/ToastContext';

export default function PdfPasswordTool() {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(false);
  const [allowModifying, setAllowModifying] = useState(false);
  const [allowAnnotating, setAllowAnnotating] = useState(false);
  const [allowForms, setAllowForms] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [output, setOutput] = useState<{ bytes: Uint8Array; name: string; source: string } | null>(null);

  async function protect() {
    if (!file) {
      setError('Choose a PDF first.');
      return;
    }
    if (!userPassword) {
      setError('Enter a password to open the PDF.');
      return;
    }
    setBusy(true);
    setError('');
    setOutput(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(bytes, { updateMetadata: false });
      await doc.encrypt({
        userPassword,
        ownerPassword: ownerPassword || userPassword,
        pdfVersion: '1.5',
        permissions: {
          printing: allowPrinting,
          copying: allowCopying,
          modifying: allowModifying,
          annotating: allowAnnotating,
          fillingForms: allowForms,
          contentAccessibility: true,
          documentAssembly: allowModifying,
        },
      });
      const saved = await doc.save({ useObjectStreams: false });
      setOutput({
        bytes: saved,
        name: `${sanitizeFilename(file.name, 'document')}-protected.pdf`,
        source: file.name,
      });
      notify('PDF encrypted — keep the password safe');
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not encrypt that PDF.';
      setError(
        /encrypt/i.test(message)
          ? 'This PDF is already encrypted or unsupported. Remove its existing protection first.'
          : message,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tool-pad">
      <div className="qr-drop pdf-file-drop">
        <input
          ref={inputRef}
          id="pdf-password-file"
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setOutput(null);
            setError('');
          }}
        />
        <span className="qr-reader-icon">
          <LockKeyhole size={32} aria-hidden="true" />
        </span>
        <strong>{file ? file.name : 'PDF password protector'}</strong>
        <span className="field-hint">Encrypt a PDF with a user password and optional owner restrictions.</span>
        <button type="button" className="btn btn--primary" onClick={() => inputRef.current?.click()}>
          <Upload size={15} aria-hidden="true" /> {file ? 'Choose another PDF' : 'Choose a PDF'}
        </button>
      </div>

      <div className="form-grid">
        <div className="field">
          <label htmlFor="pdf-user-password" className="field-label">Open password (required)</label>
          <input
            id="pdf-user-password"
            className="input"
            type="password"
            value={userPassword}
            onChange={(event) => setUserPassword(event.target.value)}
            autoComplete="new-password"
          />
        </div>
        <div className="field">
          <label htmlFor="pdf-owner-password" className="field-label">Owner password (optional)</label>
          <input
            id="pdf-owner-password"
            className="input"
            type="password"
            value={ownerPassword}
            onChange={(event) => setOwnerPassword(event.target.value)}
            placeholder="Defaults to the open password"
            autoComplete="new-password"
          />
        </div>
      </div>

      <div className="util-card">
        <div className="util-card-head">
          <strong>Reader permissions</strong>
          <span className="mono muted">AES encryption</span>
        </div>
        <div className="permission-grid">
          <label className="check"><input type="checkbox" checked={allowPrinting} onChange={(event) => setAllowPrinting(event.target.checked)} /> Allow printing</label>
          <label className="check"><input type="checkbox" checked={allowCopying} onChange={(event) => setAllowCopying(event.target.checked)} /> Allow copying text</label>
          <label className="check"><input type="checkbox" checked={allowModifying} onChange={(event) => setAllowModifying(event.target.checked)} /> Allow editing pages</label>
          <label className="check"><input type="checkbox" checked={allowAnnotating} onChange={(event) => setAllowAnnotating(event.target.checked)} /> Allow annotations</label>
          <label className="check"><input type="checkbox" checked={allowForms} onChange={(event) => setAllowForms(event.target.checked)} /> Allow form filling</label>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="inline-actions">
        <button type="button" className="btn btn--primary" disabled={busy || !file || !userPassword} onClick={protect}>
          <LockKeyhole size={15} aria-hidden="true" /> {busy ? 'Encrypting…' : 'Protect PDF'}
        </button>
      </div>

      {output && (
        <div className="util-card util-card--accent">
          <div className="util-card-head">
            <strong>Protected PDF ready</strong>
            <span className="tag tag--lime">Encrypted</span>
          </div>
          <p className="field-hint">
            {output.source} is now encrypted. Passwords are only used in this tab and are never stored or transmitted.
          </p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              downloadBlob(new Blob([output.bytes.slice().buffer], { type: 'application/pdf' }), output.name);
              notify('Protected PDF downloaded');
            }}
          >
            <Download size={15} aria-hidden="true" /> Download protected PDF
          </button>
        </div>
      )}
      <p className="tool-privacy-line">Encryption runs locally in the browser. There is no password recovery — store your password safely.</p>
    </div>
  );
}
