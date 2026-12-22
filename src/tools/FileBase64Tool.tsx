import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  FileCode2,
  FileText,
  Image as ImageIcon,
  LoaderCircle,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { FileDrop } from '../components/FileDrop';
import { CopyButton } from '../components/CopyButton';
import { useToast } from '../context/ToastContext';
import { downloadBlob, formatBytes, formatNumber, sanitizeFilename, toArrayBuffer } from '../lib/format';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_BASE64_CHARS = 36_000_000;

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/json': 'json',
  'text/plain': 'txt',
  'text/html': 'html',
  'text/css': 'css',
  'text/csv': 'csv',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'video/mp4': 'mp4',
  'application/wasm': 'wasm',
};

interface EncodedFile {
  file: File;
  base64: string;
}

interface DecodedFile {
  bytes: Uint8Array;
  blob: Blob;
  name: string;
  mime: string;
  textPreview: string | null;
  imageUrl: string | null;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function sniffMime(bytes: Uint8Array): string {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'application/pdf';
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)) return 'application/zip';
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return 'image/webp';
  // Try UTF-8 text for a short prefix.
  try {
    const sample = bytes.subarray(0, Math.min(bytes.length, 2048));
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(sample);
    const printable = Array.from(decoded).filter((char) => char === '\n' || char === '\r' || char === '\t' || char >= ' ').length;
    if (decoded.length > 0 && printable / decoded.length > 0.94) {
      const trimmed = decoded.trimStart().toLowerCase();
      if (trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html')) return 'text/html';
      return 'text/plain';
    }
  } catch {
    // Not UTF-8 text.
  }
  return 'application/octet-stream';
}

function extForMime(mime: string): string {
  return MIME_EXT[mime.toLowerCase()] ?? 'bin';
}

function isPreviewableImage(mime: string): boolean {
  return ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/svg+xml'].includes(mime.toLowerCase());
}

function decodeInput(raw: string, customName: string): Omit<DecodedFile, 'imageUrl'> {
  let text = raw.trim();
  if (!text) throw new Error('Paste Base64 text or a data: URL to decode.');
  let declaredMime = '';
  if (/^data:/i.test(text)) {
    const comma = text.indexOf(',');
    if (comma < 0) throw new Error('That data: URL is missing its comma separator.');
    const header = text.slice(5, comma);
    if (!/;base64$/i.test(header) && !/;base64;/i.test(header)) {
      throw new Error('Only base64-encoded data: URLs are supported here.');
    }
    declaredMime = header.split(';')[0].trim().toLowerCase();
    text = text.slice(comma + 1);
  }
  const cleaned = text.replace(/\s+/g, '');
  if (!cleaned) throw new Error('Paste Base64 text or a data: URL to decode.');
  if (cleaned.length > MAX_BASE64_CHARS) {
    throw new Error('That Base64 is larger than this tab handles comfortably. Keep it under about 25 MB of decoded data.');
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
    throw new Error('That isn’t valid Base64 — check for stray characters or a missing chunk.');
  }
  const withoutPadding = cleaned.replace(/=+$/g, '');
  if (withoutPadding.length % 4 === 1) {
    throw new Error('That Base64 looks cut off. Check that you copied the whole value.');
  }
  const padded = withoutPadding + '='.repeat((4 - (withoutPadding.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new Error('That Base64 couldn’t be decoded.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  if (bytes.length === 0) throw new Error('The decoded file is empty.');

  const sniffed = sniffMime(bytes);
  let mime = declaredMime && declaredMime !== 'application/octet-stream' ? declaredMime : sniffed;
  if (!mime) mime = 'application/octet-stream';
  if (declaredMime === 'text/plain' && sniffed === 'text/html') mime = declaredMime;
  if (declaredMime === 'application/octet-stream' && sniffed !== 'application/octet-stream') mime = sniffed;

  const cleanName = customName.trim().replace(/[\\/:*?"<>|]+/g, '-');
  const fallbackName = `decoded-file.${extForMime(mime)}`;
  const name = cleanName || fallbackName;
  const blob = new Blob([toArrayBuffer(bytes)], { type: mime });

  let textPreview: string | null = null;
  if (mime.startsWith('text/') || mime === 'application/json') {
    try {
      textPreview = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, 600));
    } catch {
      textPreview = null;
    }
  }
  return { bytes, blob, name, mime, textPreview };
}

export default function FileBase64Tool() {
  const { notify } = useToast();
  const [tab, setTab] = useState<'encode' | 'decode'>('encode');

  // File → Base64
  const [encoded, setEncoded] = useState<EncodedFile | null>(null);
  const [encoding, setEncoding] = useState(false);
  const [encodeError, setEncodeError] = useState('');
  const [useDataUrl, setUseDataUrl] = useState(false);
  const encodeRunRef = useRef(0);

  // Base64 → File
  const [rawInput, setRawInput] = useState('');
  const [fileName, setFileName] = useState('');
  const [decoded, setDecoded] = useState<DecodedFile | null>(null);
  const [decodeError, setDecodeError] = useState('');
  const [decoding, setDecoding] = useState(false);

  useEffect(() => {
    return () => {
      if (decoded?.imageUrl) URL.revokeObjectURL(decoded.imageUrl);
    };
  }, [decoded]);

  async function handleEncodeFiles(files: File[]) {
    const file = files[0];
    if (!file) return;
    const runId = ++encodeRunRef.current;
    setEncodeError('');
    setEncoded(null);
    if (file.size > MAX_FILE_BYTES) {
      setEncodeError(`“${file.name}” is ${formatBytes(file.size)}. Choose a file under 25 MB for smooth Base64 encoding.`);
      return;
    }
    setEncoding(true);
    try {
      const buffer = await file.arrayBuffer();
      const base64 = bytesToBase64(new Uint8Array(buffer));
      if (runId !== encodeRunRef.current) return;
      setEncoded({ file, base64 });
    } catch {
      if (runId !== encodeRunRef.current) return;
      setEncodeError('That file couldn’t be read in this browser.');
    } finally {
      if (runId === encodeRunRef.current) setEncoding(false);
    }
  }

  function removeEncoded() {
    encodeRunRef.current += 1;
    setEncoded(null);
    setEncoding(false);
    setEncodeError('');
  }

  function runDecode() {
    setDecodeError('');
    if (decoded?.imageUrl) URL.revokeObjectURL(decoded.imageUrl);
    setDecoded(null);
    setDecoding(true);
    // Let the button paint its loading state before the synchronous decode.
    window.setTimeout(() => {
      try {
        const info = decodeInput(rawInput, fileName);
        const imageUrl = isPreviewableImage(info.mime)
          ? URL.createObjectURL(new Blob([toArrayBuffer(info.bytes)], { type: info.mime }))
          : null;
        setDecoded({ ...info, imageUrl });
        setFileName(info.name);
        notify('File decoded');
      } catch (caught) {
        setDecodeError(caught instanceof Error ? caught.message : 'That Base64 couldn’t be decoded.');
      } finally {
        setDecoding(false);
      }
    }, 20);
  }

  function clearDecode() {
    if (decoded?.imageUrl) URL.revokeObjectURL(decoded.imageUrl);
    setDecoded(null);
    setDecodeError('');
    setRawInput('');
    setFileName('');
  }

  const encodeOutput = encoded
    ? useDataUrl
      ? `data:${encoded.file.type || 'application/octet-stream'};base64,${encoded.base64}`
      : encoded.base64
    : '';

  const encodeMime = encoded ? encoded.file.type || 'application/octet-stream' : '';

  return (
    <div className="tool-pad">
      <div className="tabs tabs--standalone" role="tablist" aria-label="File Base64 direction">
        <button
          type="button"
          role="tab"
          id="tab-file-encode"
          aria-selected={tab === 'encode'}
          aria-controls="panel-file-encode"
          className="tab"
          onClick={() => setTab('encode')}
        >
          File → Base64
        </button>
        <button
          type="button"
          role="tab"
          id="tab-file-decode"
          aria-selected={tab === 'decode'}
          aria-controls="panel-file-decode"
          className="tab"
          onClick={() => setTab('decode')}
        >
          Base64 → File
        </button>
      </div>

      {tab === 'encode' ? (
        <div id="panel-file-encode" role="tabpanel" aria-labelledby="tab-file-encode" className="fileb64-panel">
          {!encoded ? (
            <FileDrop
              onFiles={handleEncodeFiles}
              title={encoding ? 'Encoding file as Base64…' : 'Drop a file to encode as Base64'}
              hint="any file type · up to 25 MB"
              icon={encoding ? <LoaderCircle size={22} className="spin" aria-hidden="true" /> : <FileCode2 size={22} aria-hidden="true" />}
            />
          ) : (
            <>
              <div className="base64-file-row">
                <span className="base64-file-icon">
                  <FileText size={22} aria-hidden="true" />
                </span>
                <div className="checksum-file-copy">
                  <strong title={encoded.file.name}>{encoded.file.name}</strong>
                  <span>
                    {formatBytes(encoded.file.size)} · {encodeMime} · {formatNumber(encoded.base64.length)} Base64 characters
                  </span>
                </div>
                <div className="inline-actions">
                  <label className="btn btn--outline btn--sm base64-replace">
                    <Upload size={14} aria-hidden="true" /> Replace
                    <input
                      type="file"
                      onChange={(event) => {
                        const files = Array.from(event.target.files ?? []);
                        if (files.length) void handleEncodeFiles(files);
                        event.target.value = '';
                      }}
                    />
                  </label>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={removeEncoded}>
                    Remove
                  </button>
                </div>
              </div>

              <div className="base64-output-card">
                <div className="base64-output-head">
                  <label className="check check--pill">
                    <input type="checkbox" checked={useDataUrl} onChange={(event) => setUseDataUrl(event.target.checked)} />
                    Include <code>data:</code> URL prefix
                  </label>
                  <div className="inline-actions">
                    <CopyButton
                      text={encodeOutput}
                      label="Copy Base64"
                      copiedLabel="Copied"
                      className="btn btn--primary btn--sm"
                      toastMessage={`${useDataUrl ? 'Data URL' : 'Base64'} copied`}
                    />
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      onClick={() => {
                        downloadBlob(new Blob([encodeOutput], { type: 'text/plain;charset=utf-8' }), `${sanitizeFilename(encoded.file.name, 'file')}.base64.txt`);
                        notify('Base64 text downloaded');
                      }}
                    >
                      <Download size={15} aria-hidden="true" /> .txt
                    </button>
                  </div>
                </div>
                <textarea
                  className="textarea textarea--code base64-output"
                  readOnly
                  value={encodeOutput}
                  aria-label="Base64 output"
                  spellCheck={false}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <p className="base64-foot-note">
                  {useDataUrl
                    ? 'Paste the whole data: URL into HTML, CSS, or Markdown as a self-contained file.'
                    : 'Raw Base64 is about 33% larger than the original file. Toggle the data: prefix for a ready-to-embed URL.'}
                </p>
              </div>
            </>
          )}

          {encodeError && (
            <div className="alert" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              <span>{encodeError}</span>
            </div>
          )}
        </div>
      ) : (
        <div id="panel-file-decode" role="tabpanel" aria-labelledby="tab-file-decode" className="fileb64-panel">
          {decoded ? (
            <div className="base64-result-card">
              <div className="base64-preview">
                {decoded.imageUrl ? (
                  <img src={decoded.imageUrl} alt={`Decoded preview of ${decoded.name}`} />
                ) : (
                  <span className="base64-preview-generic">
                    <FileText size={36} aria-hidden="true" />
                    {decoded.mime}
                  </span>
                )}
              </div>
              <div className="base64-result-copy">
                <span className="tag tag--lime">
                  <CheckCircle2 size={13} aria-hidden="true" /> File decoded
                </span>
                <h3>{decoded.name}</h3>
                <p>
                  {formatBytes(decoded.bytes.length)} · {decoded.mime}
                </p>
                <div className="inline-actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => {
                      downloadBlob(decoded.blob, decoded.name);
                      notify('Decoded file downloaded');
                    }}
                  >
                    <Download size={15} aria-hidden="true" /> Download file
                  </button>
                  <button type="button" className="btn btn--outline btn--sm" onClick={clearDecode}>
                    <RefreshCw size={14} aria-hidden="true" /> Decode another
                  </button>
                </div>
              </div>
              {decoded.textPreview && (
                <pre className="base64-text-preview" tabIndex={0}>
                  {decoded.textPreview}
                  {decoded.bytes.length > 600 ? '\n…' : ''}
                </pre>
              )}
            </div>
          ) : (
            <>
              <div className="field">
                <div className="field-label">
                  <label htmlFor="file-b64-input">Base64 or data: URL</label>
                  {rawInput.length > 0 && <span className="mono muted">{formatNumber(rawInput.length)} chars</span>}
                </div>
                <textarea
                  id="file-b64-input"
                  className="textarea textarea--code fileb64-input"
                  value={rawInput}
                  onChange={(event) => {
                    setRawInput(event.target.value);
                    setDecodeError('');
                  }}
                  placeholder={'Paste raw Base64 or a full data: URL here…\n\nExample: data:image/png;base64,iVBORw0KGgo…'}
                  spellCheck={false}
                />
              </div>
              <div className="field base64-name-field">
                <label className="field-label" htmlFor="file-b64-name">
                  Output file name <span className="mono muted">optional — guessed from the file type</span>
                </label>
                <input
                  id="file-b64-name"
                  className="input"
                  type="text"
                  value={fileName}
                  onChange={(event) => setFileName(event.target.value)}
                  placeholder="e.g. logo.png (leave blank to auto-name)"
                  autoComplete="off"
                />
              </div>
              {decodeError && (
                <div className="alert" role="alert">
                  <AlertCircle size={17} aria-hidden="true" />
                  <span>{decodeError}</span>
                </div>
              )}
              <div className="tool-action-bar">
                <div className="tool-action-info">
                  <ImageIcon size={15} aria-hidden="true" />
                  <span>Images, PDFs, ZIPs, audio, text — detected from the decoded bytes.</span>
                </div>
                <button type="button" className="btn btn--primary" onClick={runDecode} disabled={!rawInput.trim() || decoding}>
                  {decoding ? (
                    <>
                      <LoaderCircle size={16} className="spin" aria-hidden="true" /> Decoding…
                    </>
                  ) : (
                    <>
                      <ArrowLeftRight size={16} aria-hidden="true" /> Decode to file
                    </>
                  )}
                </button>
              </div>
            </>
          )}
          {decoded && decodeError && (
            <div className="alert" role="alert">
              <span>{decodeError}</span>
            </div>
          )}
        </div>
      )}

      <p className="tool-privacy-line">Encoding and decoding happen entirely in this tab with FileReader, btoa/atob, and Blob. Nothing is uploaded.</p>
    </div>
  );
}
