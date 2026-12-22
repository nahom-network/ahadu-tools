import { useRef, useState } from 'react';
import { AlertCircle, Download, FileUp, Upload } from 'lucide-react';
import { extractDocxParagraphs } from '../lib/pdfTools';
import { downloadBlob, sanitizeFilename } from '../lib/format';
import { useToast } from '../context/ToastContext';

async function buildPdfFromParagraphs(paragraphs: Array<{ text: string; heading?: number }>, title: string): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 54;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;
  doc.setProperties({ title });

  const addPageNumber = () => {
    const pageCount = doc.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      doc.setPage(page);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 118, 108);
      doc.text(`${page} / ${pageCount}`, pageWidth - margin, pageHeight - 24, { align: 'right' });
    }
  };

  const ensureSpace = (height: number) => {
    if (y + height > pageHeight - 54) {
      doc.addPage();
      y = margin;
    }
  };

  for (const paragraph of paragraphs) {
    if (!paragraph.text.trim()) continue;
    const heading = paragraph.heading ?? 0;
    const fontSize = heading === 1 ? 20 : heading === 2 ? 16 : heading === 3 ? 13.5 : 11;
    const style = heading ? 'bold' : 'normal';
    doc.setFont('helvetica', style);
    doc.setFontSize(fontSize);
    doc.setTextColor(19, 38, 31);
    const lineHeight = fontSize * 1.45;
    const lines = doc.splitTextToSize(paragraph.text, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight);
      doc.text(line, margin, y + fontSize);
      y += lineHeight;
    }
    y += heading ? 10 : 6;
  }

  if (y === margin) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.text('(The document was empty.)', margin, margin + 12);
  }
  addPageNumber();
  return new Uint8Array(doc.output('arraybuffer'));
}

export default function WordToPdfTool() {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ pdf: Uint8Array; name: string; paragraphs: number; words: number; source: string } | null>(null);

  async function convert(selected: File) {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      let paragraphs: Array<{ text: string; heading?: number }> = [];
      const lower = selected.name.toLowerCase();
      if (lower.endsWith('.docx')) {
        paragraphs = await extractDocxParagraphs(await selected.arrayBuffer());
      } else if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.markdown') || selected.type.startsWith('text/')) {
        const text = await selected.text();
        paragraphs = text
          .replace(/\r\n/g, '\n')
          .split(/\n{2,}/)
          .map((block) => block.trim())
          .filter(Boolean)
          .map((block) => {
            const headingMatch = block.match(/^(#{1,3})\s+(.*)$/);
            if (headingMatch) return { text: headingMatch[2], heading: headingMatch[1].length };
            return { text: block.replace(/\n/g, ' ') };
          });
      } else {
        throw new Error('Use a .docx Word file, or a .txt / .md text file.');
      }
      if (!paragraphs.length) throw new Error('The document is empty — nothing to typeset.');
      const pdf = await buildPdfFromParagraphs(paragraphs, sanitizeFilename(selected.name, 'document'));
      const words = paragraphs.reduce((sum, paragraph) => sum + paragraph.text.split(/\s+/).filter(Boolean).length, 0);
      setResult({
        pdf,
        name: `${sanitizeFilename(selected.name, 'document')}.pdf`,
        paragraphs: paragraphs.length,
        words,
        source: selected.name,
      });
      notify('PDF ready');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not convert that document.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tool-pad">
      <div className="qr-drop pdf-file-drop">
        <input
          ref={inputRef}
          id="word-pdf-file"
          type="file"
          accept=".docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          className="sr-only"
          onChange={(event) => {
            const selected = event.target.files?.[0];
            if (selected) void convert(selected);
          }}
        />
        <span className="qr-reader-icon">
          <FileUp size={32} aria-hidden="true" />
        </span>
        <strong>Word to PDF</strong>
        <span className="field-hint">Drop a .docx file (or a .txt/.md draft) and get a clean A4 PDF with page numbers.</span>
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <Upload size={15} aria-hidden="true" /> {busy ? 'Typesetting…' : 'Choose a document'}
        </button>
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
            <strong>{result.name}</strong>
            <span className="tag tag--lime">
              {result.paragraphs} paragraphs · {result.words.toLocaleString()} words
            </span>
          </div>
          <p className="field-hint">Converted from {result.source}. Headings are kept bold and larger; body text wraps across A4 pages.</p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              downloadBlob(new Blob([result.pdf.slice().buffer], { type: 'application/pdf' }), result.name);
              notify('PDF downloaded');
            }}
          >
            <Download size={15} aria-hidden="true" /> Download PDF
          </button>
        </div>
      )}
      <p className="tool-privacy-line">
        .docx files are unzipped locally with JSZip and typeset with jsPDF — no conversion server involved.
      </p>
    </div>
  );
}
