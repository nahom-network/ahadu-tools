import { useMemo, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  FileText,
  Layers,
  LoaderCircle,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { FileDrop } from '../components/FileDrop';
import { useToast } from '../context/ToastContext';
import { cx, downloadBlob, formatBytes, toArrayBuffer } from '../lib/format';

interface PdfItem {
  id: string;
  file: File;
  size: number;
  pages: number | null;
  status: 'loading' | 'ready' | 'invalid';
  error?: string;
}

interface MergeResult {
  blob: Blob;
  filename: string;
  bytes: number;
  pages: number;
  documents: number;
}

function makeId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function looksLikePdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export default function MergePdfTool() {
  const { notify } = useToast();
  const [items, setItems] = useState<PdfItem[]>([]);
  const [merging, setMerging] = useState(false);
  const [result, setResult] = useState<MergeResult | null>(null);
  const [error, setError] = useState('');
  const runRef = useRef(0);

  const readyItems = useMemo(() => items.filter((item) => item.status === 'ready'), [items]);
  const loadingCount = items.filter((item) => item.status === 'loading').length;
  const invalidCount = items.filter((item) => item.status === 'invalid').length;
  const totalPages = readyItems.reduce((sum, item) => sum + (item.pages ?? 0), 0);

  async function addFiles(files: File[]) {
    setError('');
    setResult(null);
    const pdfFiles = files.filter(looksLikePdf);
    const skipped = files.length - pdfFiles.length;
    if (skipped > 0) {
      setError(`${skipped} ${skipped === 1 ? 'file was' : 'files were'} skipped because only PDFs can be merged.`);
    }
    if (!pdfFiles.length) return;

    const newItems: PdfItem[] = pdfFiles.map((file) => ({
      id: makeId(),
      file,
      size: file.size,
      pages: null,
      status: 'loading',
    }));
    setItems((current) => [...current, ...newItems]);

    await Promise.all(
      newItems.map(async (item) => {
        try {
          if (item.size === 0) throw new Error('This file is empty.');
          const bytes = await item.file.arrayBuffer();
          const document = await PDFDocument.load(bytes, { updateMetadata: false });
          const pages = document.getPageCount();
          if (pages === 0) throw new Error('This PDF has no pages.');
          setItems((current) =>
            current.map((entry) => (entry.id === item.id ? { ...entry, pages, status: 'ready' } : entry)),
          );
        } catch (caught) {
          const raw = caught instanceof Error ? caught.message : '';
          const message = /encrypt/i.test(raw)
            ? 'This PDF is password-protected or encrypted, so it can’t be merged.'
            : raw && /empty/i.test(raw)
              ? raw
              : 'This file couldn’t be read as a PDF. It may be damaged.';
          setItems((current) =>
            current.map((entry) =>
              entry.id === item.id ? { ...entry, status: 'invalid', error: message } : entry,
            ),
          );
        }
      }),
    );
  }

  function moveItem(id: string, direction: -1 | 1) {
    setItems((current) => {
      const index = current.findIndex((item) => item.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setResult(null);
  }

  function removeItem(id: string) {
    setItems((current) => current.filter((item) => item.id !== id));
    setResult(null);
  }

  function clearAll() {
    runRef.current += 1;
    setItems([]);
    setResult(null);
    setError('');
    setMerging(false);
  }

  async function mergePdfs() {
    if (readyItems.length < 2 || loadingCount > 0) return;
    setMerging(true);
    setError('');
    setResult(null);
    const runId = ++runRef.current;
    try {
      const merged = await PDFDocument.create();
      let pageCount = 0;
      for (const item of readyItems) {
        const source = await PDFDocument.load(await item.file.arrayBuffer(), { updateMetadata: false });
        const copied = await merged.copyPages(source, source.getPageIndices());
        copied.forEach((page) => merged.addPage(page));
        pageCount += copied.length;
      }
      merged.setTitle(`Merged PDF (${readyItems.length} documents)`);
      merged.setCreator('Ahadu Tools');
      merged.setProducer('Ahadu Tools — in-browser PDF merge');
      merged.setCreationDate(new Date());
      const bytes = await merged.save();
      if (runId !== runRef.current) return;
      const blob = new Blob([toArrayBuffer(bytes)], { type: 'application/pdf' });
      const output: MergeResult = {
        blob,
        filename: `merged-${readyItems.length}-documents.pdf`,
        bytes: blob.size,
        pages: pageCount,
        documents: readyItems.length,
      };
      setResult(output);
      notify('PDFs merged');
    } catch (caught) {
      if (runId !== runRef.current) return;
      setError(
        caught instanceof Error
          ? `The merge stopped: ${caught.message}`
          : 'The merge stopped unexpectedly. Check that each file is a valid, unencrypted PDF.',
      );
    } finally {
      if (runId === runRef.current) setMerging(false);
    }
  }

  return (
    <div className="tool-pad">
      {result ? (
        <div className="result-card" role="status">
          <span className="result-icon result-icon--lime">
            <CheckCircle2 size={26} aria-hidden="true" />
          </span>
          <div className="result-main">
            <h3>Merged PDF is ready</h3>
            <p>
              {result.documents} documents · {result.pages} pages · {formatBytes(result.bytes)}
            </p>
          </div>
          <div className="result-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                downloadBlob(result.blob, result.filename);
                notify('Merged PDF downloaded');
              }}
            >
              <Download size={17} aria-hidden="true" /> Download PDF
            </button>
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => {
                setResult(null);
                setItems([]);
              }}
            >
              <RefreshCw size={15} aria-hidden="true" /> Start over
            </button>
          </div>
        </div>
      ) : (
        <>
          <FileDrop
            accept=".pdf,application/pdf"
            multiple
            onFiles={addFiles}
            title="Drop your PDFs here"
            hint="two or more PDFs · arrange the order below"
            icon={<Layers size={22} aria-hidden="true" />}
          />

          {items.length > 0 && (
            <div className="file-list-wrap">
              <div className="file-list-head">
                <span>
                  {items.length} {items.length === 1 ? 'file' : 'files'} · {totalPages} pages
                </span>
                <button type="button" className="btn-text" onClick={clearAll} disabled={merging}>
                  Clear all
                </button>
              </div>
              <ol className="file-list">
                {items.map((item, index) => (
                  <li key={item.id} className={cx('file-row', item.status === 'invalid' && 'is-invalid')}>
                    <span className="file-row-index">{index + 1}</span>
                    <span className="file-row-icon">
                      {item.status === 'loading' ? (
                        <LoaderCircle size={18} className="spin" aria-hidden="true" />
                      ) : (
                        <FileText size={18} aria-hidden="true" />
                      )}
                    </span>
                    <div className="file-row-copy">
                      <strong title={item.file.name}>{item.file.name}</strong>
                      {item.status === 'invalid' ? (
                        <span className="file-row-error">{item.error}</span>
                      ) : (
                        <span>
                          {formatBytes(item.size)}
                          {item.pages != null ? ` · ${item.pages} ${item.pages === 1 ? 'page' : 'pages'}` : ' · reading pages…'}
                        </span>
                      )}
                    </div>
                    <div className="file-row-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move ${item.file.name} up`}
                        title="Move up"
                        disabled={index === 0 || merging}
                        onClick={() => moveItem(item.id, -1)}
                      >
                        <ArrowUp size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Move ${item.file.name} down`}
                        title="Move down"
                        disabled={index === items.length - 1 || merging}
                        onClick={() => moveItem(item.id, 1)}
                      >
                        <ArrowDown size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--plain"
                        aria-label={`Remove ${item.file.name}`}
                        title="Remove"
                        disabled={merging}
                        onClick={() => removeItem(item.id)}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
              {invalidCount > 0 && (
                <p className="file-list-note">
                  {invalidCount} unreadable {invalidCount === 1 ? 'file is' : 'files are'} left out of the merge. Remove{' '}
                  {invalidCount === 1 ? 'it' : 'them'} or fix the source first.
                </p>
              )}
            </div>
          )}

          {error && (
            <div className="alert" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="tool-action-bar">
            <div className="tool-action-info">
              {readyItems.length >= 2 ? (
                <span>
                  <strong>{readyItems.length}</strong> PDFs in order · <strong>{totalPages}</strong> pages total
                </span>
              ) : (
                <span>Add at least two readable PDFs to merge.</span>
              )}
            </div>
            <button
              type="button"
              className="btn btn--primary"
              disabled={readyItems.length < 2 || loadingCount > 0 || merging || invalidCount > 0}
              onClick={mergePdfs}
            >
              {merging ? (
                <>
                  <LoaderCircle size={17} className="spin" aria-hidden="true" /> Merging…
                </>
              ) : (
                <>
                  <Layers size={17} aria-hidden="true" /> Merge {readyItems.length >= 2 ? `${readyItems.length} PDFs` : 'PDFs'}
                </>
              )}
            </button>
          </div>
          {invalidCount > 0 && readyItems.length >= 2 && (
            <p className="tool-hint">Remove the unreadable file(s) above to enable merging.</p>
          )}
          <p className="tool-privacy-line">Everything happens in this tab via pdf-lib. No PDF is uploaded.</p>
        </>
      )}
    </div>
  );
}
