import { useRef, useState } from 'react';
import { AlertCircle, Download, FileText, Upload } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { buildDocx, extractPdfText } from '../lib/pdfTools';
import { downloadBlob, sanitizeFilename } from '../lib/format';
import { useToast } from '../context/ToastContext';

export default function PdfToWordTool() {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    name: string;
    docx: Uint8Array;
    text: string;
    pages: number;
    words: number;
  } | null>(null);

  async function convert(selected: File) {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const bytes = new Uint8Array(await selected.arrayBuffer());
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
      const extracted = await extractPdfText(bytes);
      if (!extracted.text.trim()) {
        throw new Error('No selectable text was found in this PDF. It may be a scanned image, which needs OCR first.');
      }
      const paragraphs: Array<{ text: string; heading?: number }> = [];
      extracted.pages.forEach((pageText, index) => {
        if (extracted.pages.length > 1) paragraphs.push({ text: `Page ${index + 1}`, heading: 1 });
        for (const line of pageText.split(/\n+/)) {
          const trimmed = line.trim();
          if (trimmed) paragraphs.push({ text: trimmed });
        }
      });
      const docx = await buildDocx(paragraphs);
      const words = extracted.text.trim().split(/\s+/).length;
      setResult({
        name: `${sanitizeFilename(selected.name, 'document')}.docx`,
        docx,
        text: extracted.text,
        pages: doc.getPageCount(),
        words,
      });
      notify('Word document ready');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not convert that PDF.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tool-pad">
      <div className="qr-drop pdf-file-drop">
        <input
          ref={inputRef}
          id="pdf-word-file"
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(event) => {
            const selected = event.target.files?.[0];
            if (selected) void convert(selected);
          }}
        />
        <span className="qr-reader-icon">
          <FileText size={32} aria-hidden="true" />
        </span>
        <strong>PDF to Word (.docx)</strong>
        <span className="field-hint">Text is extracted page by page and packaged into an editable Word document.</span>
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <Upload size={15} aria-hidden="true" /> {busy ? 'Extracting text…' : 'Choose a PDF'}
        </button>
      </div>

      {error && (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <>
          <div className="util-card util-card--accent">
            <div className="util-card-head">
              <strong>
                <FileText size={16} aria-hidden="true" /> {result.name}
              </strong>
              <span className="tag tag--lime">
                {result.pages} page{result.pages === 1 ? '' : 's'} · {result.words.toLocaleString()} words
              </span>
            </div>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                downloadBlob(
                  new Blob([result.docx.slice().buffer], {
                    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                  }),
                  result.name,
                );
                notify('Word document downloaded');
              }}
            >
              <Download size={15} aria-hidden="true" /> Download .docx
            </button>
          </div>
          <div className="util-pane">
            <div className="util-head">
              <span className="field-label">Extracted text preview</span>
              <span className="mono muted">{result.text.length.toLocaleString()} chars</span>
            </div>
            <pre className="code-block code-block--scroll code-block--wrap" tabIndex={0}>
              <code>{result.text}</code>
            </pre>
          </div>
        </>
      )}
      <p className="tool-privacy-line">
        Text extraction and DOCX packaging happen entirely in the tab. Scanned image PDFs need OCR and are flagged instead of producing blank text.
      </p>
    </div>
  );
}
