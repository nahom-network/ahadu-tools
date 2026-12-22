import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  FileStack,
  RotateCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { PDFDocument, degrees } from 'pdf-lib';
import { downloadBlob, sanitizeFilename } from '../lib/format';
import { useToast } from '../context/ToastContext';

interface PageEntry {
  id: number;
  sourceIndex: number;
  rotation: number;
  width: number;
  height: number;
}

export default function PdfPageOrganizerTool() {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const sourceRef = useRef<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [pages, setPages] = useState<PageEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [output, setOutput] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const nextId = useRef(1);

  async function loadFile(selected: File) {
    setBusy(true);
    setError('');
    setOutput(null);
    try {
      const bytes = new Uint8Array(await selected.arrayBuffer());
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
      if (doc.getPageCount() === 0) throw new Error('That PDF has no pages.');
      sourceRef.current = bytes;
      setFileName(selected.name);
      setPages(
        doc.getPages().map((page, index) => {
          const size = page.getSize();
          return {
            id: nextId.current++,
            sourceIndex: index,
            rotation: page.getRotation().angle % 360,
            width: size.width,
            height: size.height,
          };
        }),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not open that PDF.');
    } finally {
      setBusy(false);
    }
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= pages.length) return;
    setPages((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setOutput(null);
  }

  function rotate(index: number) {
    setPages((current) =>
      current.map((page, i) => (i === index ? { ...page, rotation: (page.rotation + 90) % 360 } : page)),
    );
    setOutput(null);
  }

  function duplicate(index: number) {
    setPages((current) => {
      const next = [...current];
      next.splice(index + 1, 0, { ...current[index], id: nextId.current++ });
      return next;
    });
    setOutput(null);
  }

  function remove(index: number) {
    setPages((current) => current.filter((_, i) => i !== index));
    setOutput(null);
  }

  async function apply() {
    if (!sourceRef.current || !pages.length) return;
    setBusy(true);
    setError('');
    try {
      const source = await PDFDocument.load(sourceRef.current, { ignoreEncryption: true, updateMetadata: false });
      const target = await PDFDocument.create();
      for (const entry of pages) {
        const [copied] = await target.copyPages(source, [entry.sourceIndex]);
        target.addPage(copied);
        const added = target.getPage(target.getPageCount() - 1);
        added.setRotation(degrees(entry.rotation));
      }
      const bytes = await target.save();
      setOutput({
        bytes,
        name: `${sanitizeFilename(fileName, 'document')}-organised.pdf`,
      });
      notify('Reordered PDF ready');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not rebuild that PDF.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tool-pad">
      <div className="qr-drop pdf-file-drop">
        <input
          ref={inputRef}
          id="pdf-organizer-file"
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(event) => {
            const selected = event.target.files?.[0];
            if (selected) void loadFile(selected);
          }}
        />
        <span className="qr-reader-icon">
          <FileStack size={32} aria-hidden="true" />
        </span>
        <strong>{fileName || 'PDF page organizer'}</strong>
        <span className="field-hint">Reorder, rotate, duplicate, or delete pages, then save a fresh copy.</span>
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <Upload size={15} aria-hidden="true" /> {fileName ? 'Open a different PDF' : 'Choose a PDF'}
        </button>
      </div>

      {error && (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {pages.length > 0 && (
        <>
          <div className="util-head">
            <span className="field-label">{pages.length} page{pages.length === 1 ? '' : 's'} in output</span>
            <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={apply}>
              {busy ? 'Building…' : 'Apply changes & create PDF'}
            </button>
          </div>
          <div className="page-organizer-grid">
            {pages.map((page, index) => (
              <div className="page-card" key={page.id}>
                <div className="page-card-sheet">
                  <span>{index + 1}</span>
                  <small>
                    {Math.round(page.width)} × {Math.round(page.height)}
                  </small>
                </div>
                <div className="page-card-meta">
                  <strong>Page {index + 1}</strong>
                  <span>Source {page.sourceIndex + 1}{page.rotation ? ` · ${page.rotation}°` : ''}</span>
                </div>
                <div className="page-card-actions">
                  <button type="button" className="icon-btn" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Move page ${index + 1} up`}>
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="icon-btn" onClick={() => move(index, 1)} disabled={index === pages.length - 1} aria-label={`Move page ${index + 1} down`}>
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="icon-btn" onClick={() => rotate(index)} aria-label={`Rotate page ${index + 1}`}>
                    <RotateCw size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="icon-btn" onClick={() => duplicate(index)} aria-label={`Duplicate page ${index + 1}`}>
                    <Copy size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="icon-btn" onClick={() => remove(index)} disabled={pages.length === 1} aria-label={`Delete page ${index + 1}`}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {output && (
        <div className="util-card util-card--accent">
          <div className="util-card-head">
            <strong>Organised PDF ready</strong>
            <span className="tag tag--lime">{pages.length} page{pages.length === 1 ? '' : 's'}</span>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              downloadBlob(new Blob([output.bytes.slice().buffer], { type: 'application/pdf' }), output.name);
              notify('Organised PDF downloaded');
            }}
          >
            <Download size={15} aria-hidden="true" /> Download PDF
          </button>
        </div>
      )}
      <p className="tool-privacy-line">Pages are copied with pdf-lib, so vectors, links, and selectable text stay intact.</p>
    </div>
  );
}
