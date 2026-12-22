import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { FileDrop } from './FileDrop';
import { useToast } from '../context/ToastContext';
import { parseMobiFile } from '../lib/mobiEngine';
import type { ParsedMobi } from '../lib/mobiEngine';
import { convertMobiToPdf, PAGE_SIZES } from '../lib/mobiPdf';
import type { PageSizeKey, PdfResult } from '../lib/mobiPdf';
import { cx, downloadBlob, formatBytes, formatNumber } from '../lib/format';

interface MobiConverterProps {
  variant?: 'compact' | 'full';
}

type Stage = 'idle' | 'working' | 'done' | 'error';

const ACCEPTED = /\.(mobi|prc|azw|azw3|epub)$/i;
const EPUB_PATTERN = /\.epub$/i;
const ACCEPT_ATTR = '.mobi,.prc,.azw,.azw3,.epub,application/x-mobipocket-ebook,application/epub+zip';
const SAMPLE_FILES = {
  mobi: '/samples/alice-in-wonderland.mobi',
  epub: '/samples/alice-in-wonderland.epub',
} as const;

function MiniCover({ parsed, title }: { parsed: ParsedMobi | null; title: string }) {
  const cover = useMemo(() => {
    if (!parsed || parsed.coverIndex == null) return null;
    const image = parsed.images.find((item) => item.index === parsed.coverIndex);
    return image ? `data:${image.mime};base64,${image.data}` : null;
  }, [parsed]);

  if (cover) {
    return (
      <div className="mini-cover mini-cover--image">
        <img src={cover} alt="" />
      </div>
    );
  }
  return (
    <div className="mini-cover mini-cover--type" aria-hidden="true">
      <span className="mini-cover-brand">ahadu</span>
      <strong>{title || 'Your book'}</strong>
      <span className="mini-cover-rule" />
      <span className="mini-cover-foot">PDF edition</span>
    </div>
  );
}

export function MobiConverter({ variant = 'compact' }: MobiConverterProps) {
  const { notify } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<Stage>('idle');
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [parsed, setParsed] = useState<ParsedMobi | null>(null);
  const [result, setResult] = useState<PdfResult | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<PageSizeKey>('a4');
  const [includeCover, setIncludeCover] = useState(true);
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      runIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  const working = stage === 'working';

  function clearResult() {
    setResult(null);
    setPdfUrl(null);
  }

  function resetAll() {
    abortRef.current?.abort();
    runIdRef.current += 1;
    setFile(null);
    setParsed(null);
    clearResult();
    setStage('idle');
    setProgress(0);
    setStatus('');
    setError('');
  }

  function handleFiles(files: File[]) {
    const next = files[0];
    if (!next) return;
    if (!ACCEPTED.test(next.name)) {
      setError(`“${next.name}” isn’t a supported ebook. Choose a .mobi, .prc, .epub, or DRM-free .azw book.`);
      setStage('error');
      setParsed(null);
      clearResult();
      return;
    }
    if (next.size > 100 * 1024 * 1024) {
      setError('That book is larger than 100 MB. Try a smaller edition of the book.');
      setStage('error');
      return;
    }
    abortRef.current?.abort();
    runIdRef.current += 1;
    setFile(next);
    setParsed(null);
    clearResult();
    setError('');
    setStage('idle');
    setProgress(0);
    setStatus('');
  }

  async function runConversion(target: File) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const runId = ++runIdRef.current;

    const isEpub = EPUB_PATTERN.test(target.name);
    setStage('working');
    setError('');
    clearResult();
    setProgress(0.02);
    setStatus(isEpub ? 'Unzipping and reading the EPUB in your browser…' : 'Unpacking the book with WebAssembly…');

    try {
      let book: ParsedMobi;
      if (isEpub) {
        const { parseEpubFile } = await import('../lib/epubEngine');
        book = await parseEpubFile(target);
      } else {
        book = await parseMobiFile(target);
      }
      if (runId !== runIdRef.current) return;
      setParsed(book);
      setProgress(0.14);
      setStatus('Typesetting pages, images, and cover…');

      const pdf = await convertMobiToPdf(book, {
        pageSize,
        includeCover,
        signal: controller.signal,
        onProgress: (ratio) => {
          if (runId !== runIdRef.current) return;
          setProgress((value) => Math.max(value, 0.14 + ratio * 0.86));
        },
      });
      if (runId !== runIdRef.current) return;
      setResult(pdf);
      setPdfUrl(URL.createObjectURL(pdf.blob));
      setProgress(1);
      setStatus('Your PDF is ready.');
      setStage('done');
    } catch (caught) {
      if (runId !== runIdRef.current) return;
      if (caught instanceof DOMException && caught.name === 'AbortError') return;
      const message =
        caught instanceof Error ? caught.message : 'Something went wrong while converting this book.';
      setError(message);
      setStage('error');
      setProgress(0);
    }
  }

  async function trySample(kind: 'mobi' | 'epub') {
    setStage('working');
    setError('');
    clearResult();
    setProgress(0.03);
    setStatus(`Fetching Alice in Wonderland (${kind.toUpperCase()})…`);
    try {
      const response = await fetch(SAMPLE_FILES[kind]);
      if (!response.ok) throw new Error('The sample book could not be loaded.');
      const blob = await response.blob();
      const sample = new File([blob], `alice-in-wonderland.${kind}`, {
        type: kind === 'epub' ? 'application/epub+zip' : 'application/x-mobipocket-ebook',
      });
      setFile(sample);
      await runConversion(sample);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The sample book could not be loaded.');
      setStage('error');
    }
  }

  function downloadPdf() {
    if (!result) return;
    downloadBlob(result.blob, result.filename);
    notify('PDF downloaded');
  }

  return (
    <div className={cx('converter', `converter--${variant}`)}>
      <input
        ref={fileInputRef}
        className="sr-only"
        type="file"
        tabIndex={-1}
        aria-hidden="true"
        accept={ACCEPT_ATTR}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) handleFiles(files);
          event.target.value = '';
        }}
      />
      {stage === 'done' && result && parsed ? (
        <div className="converter-success" aria-live="polite">
          <div className="success-head">
            <span className="success-badge">
              <Sparkles size={15} aria-hidden="true" /> PDF ready
            </span>
            <MiniCover parsed={parsed} title={parsed.title} />
          </div>
          <div className="success-copy">
            <h3>{parsed.title}</h3>
            <p className="success-author">{parsed.author || 'Unknown author'}</p>
            <div className="success-facts">
              <span>{formatNumber(result.pageCount)} {result.pageCount === 1 ? 'page' : 'pages'}</span>
              <span>{formatBytes(result.bytes)}</span>
              <span>{PAGE_SIZES[pageSize].label}</span>
              <span>{includeCover ? 'With cover' : 'No cover'}</span>
            </div>
            {parsed.warnings.length > 0 && (
              <p className="success-note">
                {parsed.warnings[0]}
              </p>
            )}
          </div>
          <div className="success-actions">
            <button type="button" className="btn btn--primary" onClick={downloadPdf}>
              <Download size={17} aria-hidden="true" /> Download PDF
            </button>
            <button type="button" className="btn btn--outline" onClick={resetAll}>
              <RefreshCw size={15} aria-hidden="true" /> Convert another
            </button>
          </div>
          <p className="success-privacy">
            <ShieldCheck size={14} aria-hidden="true" />
            {parsed.sourceType === 'epub'
              ? `Unzipped and read locally in ${Math.round(parsed.elapsedMs)} ms. Nothing was uploaded.`
              : `Unpacked in ${Math.round(parsed.elapsedMs)} ms on this device. Nothing was uploaded.`}
          </p>
        </div>
      ) : stage === 'error' ? (
        <div className="converter-error" role="alert">
          <div className="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <div>
              <strong>That book didn’t convert.</strong>
              <p>{error}</p>
            </div>
          </div>
          <div className="converter-error-actions">
            <button type="button" className="btn btn--dark btn--sm" onClick={resetAll}>
              Try another book
            </button>
            {file && (
              <button type="button" className="btn btn--outline btn--sm" onClick={() => runConversion(file)}>
                Retry this file
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {!file ? (
            <FileDrop
              accept={ACCEPT_ATTR}
              onFiles={handleFiles}
              title="Drop your MOBI or EPUB book here"
              hint=".mobi, .epub, .prc, or DRM-free .azw · up to 100 MB"
              icon={<BookOpen size={22} aria-hidden="true" />}
              compact={variant === 'compact'}
            />
          ) : (
            <div className="picker-card">
              <div className="picker-main">
                <span className="picker-icon">
                  <FileText size={20} aria-hidden="true" />
                </span>
                <div className="picker-copy">
                  <strong title={file.name}>{file.name}</strong>
                  <span>
                    {formatBytes(file.size)} ·{' '}
                    {parsed
                      ? `${parsed.stats.format} · ${parsed.stats.compression}`
                      : EPUB_PATTERN.test(file.name)
                        ? 'EPUB · unzips locally'
                        : 'MOBI · ready for the WASM core'}
                  </span>
                </div>
                <label className={cx('btn btn--outline btn--sm picker-replace', working && 'is-disabled')}>
                  Replace
                  <input
                    type="file"
                    accept={ACCEPT_ATTR}
                    disabled={working}
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      if (files.length) handleFiles(files);
                      event.target.value = '';
                    }}
                  />
                </label>
              </div>
              {parsed && (
                <div className="picker-meta">
                  <span>{parsed.title}</span>
                  <span>{parsed.author || 'Unknown author'}</span>
                  <span>{parsed.stats.images} images</span>
                </div>
              )}
            </div>
          )}

          <div className="converter-options">
            <div className="field">
              <span className="field-label" id="page-size-label">
                Page size
              </span>
              <div className="segmented" role="group" aria-labelledby="page-size-label">
                {(Object.keys(PAGE_SIZES) as PageSizeKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={pageSize === key}
                    disabled={working}
                    onClick={() => setPageSize(key)}
                  >
                    {PAGE_SIZES[key].label}
                  </button>
                ))}
              </div>
            </div>
            <label className="check check--pill converter-cover-toggle">
              <input
                type="checkbox"
                checked={includeCover}
                disabled={working}
                onChange={(event) => setIncludeCover(event.target.checked)}
              />
              Add cover page
            </label>
          </div>

          {stage === 'working' && (
            <div className="converter-progress" aria-live="polite">
              <div className="progress-head">
                <span className="progress-status">{status}</span>
                <span className="progress-percent">{Math.round(progress * 100)}%</span>
              </div>
              <div
                className="progress-track"
                role="progressbar"
                aria-label="Conversion progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
              >
                <span className="progress-fill" style={{ width: `${Math.max(4, progress * 100)}%` }} />
              </div>
            </div>
          )}

          <div className="converter-actions">
            <button
              type="button"
              className="btn btn--primary btn--block"
              disabled={working}
              onClick={() => {
                if (!file) fileInputRef.current?.click();
                else void runConversion(file);
              }}
            >
              {working ? (
                <>
                  <span className="spinner" aria-hidden="true" /> Converting…
                </>
              ) : !file ? (
                <>
                  <BookOpen size={17} aria-hidden="true" /> Choose a book
                </>
              ) : (
                <>
                  <Sparkles size={17} aria-hidden="true" /> Convert to PDF
                </>
              )}
            </button>
          </div>

          {!file && (
            <p className="converter-sample">
              No book handy?{' '}
              <button type="button" className="btn-text" onClick={() => trySample('mobi')}>
                Try Alice as MOBI
              </button>{' '}
              or{' '}
              <button type="button" className="btn-text" onClick={() => trySample('epub')}>
                EPUB
              </button>
            </p>
          )}

          <p className="converter-privacy">
            <LockKeyhole size={13} aria-hidden="true" />
            Your book stays in this tab. MOBI runs in WebAssembly; EPUB unzips locally.
          </p>
        </>
      )}

      {variant === 'full' && stage === 'done' && pdfUrl && result && (
        <div className="pdf-preview">
          <div className="pdf-preview-head">
            <div>
              <strong>Preview</strong>
              <span>
                {result.filename} · {result.bodyPages} body {result.bodyPages === 1 ? 'page' : 'pages'}
                {includeCover ? ' + cover' : ''}
              </span>
            </div>
            <a className="btn btn--outline btn--sm" href={pdfUrl} target="_blank" rel="noreferrer">
              Open in new tab <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
          <iframe src={pdfUrl} title={`PDF preview of ${parsed?.title ?? 'converted book'}`} loading="lazy" />
        </div>
      )}
    </div>
  );
}
