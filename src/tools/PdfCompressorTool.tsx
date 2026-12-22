import { useRef, useState } from 'react';
import { AlertCircle, Download, FileArchive, Upload } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { downloadBlob, formatBytes, sanitizeFilename } from '../lib/format';
import { useToast } from '../context/ToastContext';

export default function PdfCompressorTool() {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [stripMetadata, setStripMetadata] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ bytes: Uint8Array; before: number; after: number; pages: number; name: string } | null>(null);

  async function compress(selected: File) {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const bytes = new Uint8Array(await selected.arrayBuffer());
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
      if (stripMetadata) {
        doc.setTitle('');
        doc.setAuthor('');
        doc.setSubject('');
        doc.setKeywords([]);
        doc.setCreator('');
        doc.setProducer('');
      }
      const saved = await doc.save({ useObjectStreams: true, addDefaultPage: false });
      if (saved.length >= selected.size * 1.02) {
        // If object streams made it slightly larger, keep the smaller original.
        setResult({
          bytes,
          before: selected.size,
          after: bytes.length,
          pages: doc.getPageCount(),
          name: `${sanitizeFilename(selected.name, 'document')}-compact.pdf`,
        });
        notify('This PDF is already tightly packed — kept the original bytes');
      } else {
        setResult({
          bytes: saved,
          before: selected.size,
          after: saved.length,
          pages: doc.getPageCount(),
          name: `${sanitizeFilename(selected.name, 'document')}-compact.pdf`,
        });
        notify('PDF re-packed and optimised');
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not optimise that PDF.');
    } finally {
      setBusy(false);
    }
  }

  function handleFile(selected: File | null) {
    setFile(selected);
    setResult(null);
    setError('');
    if (selected) void compress(selected);
  }

  const saving = result ? Math.max(0, ((result.before - result.after) / result.before) * 100) : 0;

  return (
    <div className="tool-pad">
      <div
        className="qr-drop pdf-file-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          handleFile(event.dataTransfer.files?.[0] ?? null);
        }}
      >
        <input
          ref={inputRef}
          id="pdf-compress-file"
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(event) => handleFile(event.target.files?.[0] ?? null)}
        />
        <span className="qr-reader-icon">
          <FileArchive size={32} aria-hidden="true" />
        </span>
        <strong>{file ? file.name : 'Drop a PDF to shrink it'}</strong>
        <span className="field-hint">{file ? formatBytes(file.size) : 'The file is re-packed locally — nothing is uploaded.'}</span>
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <Upload size={15} aria-hidden="true" /> {busy ? 'Optimising…' : file ? 'Choose another PDF' : 'Choose a PDF'}
        </button>
      </div>

      <label className="check">
        <input type="checkbox" checked={stripMetadata} onChange={(event) => setStripMetadata(event.target.checked)} />
        Remove title, author, and producer metadata
      </label>

      {error && (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="util-card util-card--accent">
          <div className="util-card-head">
            <strong>Optimised PDF ready</strong>
            <span className="tag tag--lime">{result.pages} page{result.pages === 1 ? '' : 's'}</span>
          </div>
          <div className="stat-grid">
            <div className="stat-card">
              <strong>{formatBytes(result.before)}</strong>
              <span>Before</span>
            </div>
            <div className="stat-card">
              <strong>{formatBytes(result.after)}</strong>
              <span>After</span>
            </div>
            <div className="stat-card stat-card--accent">
              <strong>{saving.toFixed(1)}%</strong>
              <span>Saved</span>
            </div>
          </div>
          <p className="field-hint">
            Object streams compact the PDF’s structure and metadata is stripped. Already-compressed page images and fonts are preserved as-is.
          </p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              downloadBlob(new Blob([result.bytes.slice().buffer], { type: 'application/pdf' }), result.name);
              notify('Optimised PDF downloaded');
            }}
          >
            <Download size={15} aria-hidden="true" /> Download optimised PDF
          </button>
        </div>
      )}
      <p className="tool-privacy-line">Re-packing uses pdf-lib with compressed object streams in the browser tab.</p>
    </div>
  );
}
