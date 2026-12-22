import { useEffect, useRef, useState } from 'react';
import { FileText, Fingerprint, LoaderCircle, ShieldCheck, Type, X } from 'lucide-react';
import { FileDrop } from '../components/FileDrop';
import { CopyButton } from '../components/CopyButton';
import { formatBytes } from '../lib/format';
import { md5 } from '../lib/md5';

type Tab = 'file' | 'text';
type HashKey = 'sha256' | 'sha512' | 'sha1' | 'md5';

interface Hashes {
  sha256: string;
  sha512: string;
  sha1: string;
  md5: string;
}

const ROWS: Array<{ key: HashKey; label: string; note: string; badge?: string; warn?: boolean }> = [
  { key: 'sha256', label: 'SHA-256', note: 'Best for verifying downloads and releases', badge: 'Recommended' },
  { key: 'sha512', label: 'SHA-512', note: 'Longer digest, stronger margin' },
  { key: 'sha1', label: 'SHA-1', note: 'Legacy checksum — avoid for security', warn: true },
  { key: 'md5', label: 'MD5', note: 'Compatibility checksum — not collision-safe', warn: true },
];

const MAX_FILE_BYTES = 100 * 1024 * 1024;

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function computeHashes(bytes: Uint8Array): Promise<Hashes> {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto is not available in this browser context. Open Ahadu on HTTPS or localhost.');
  }
  const [sha256, sha512, sha1] = await Promise.all([
    crypto.subtle.digest('SHA-256', buffer),
    crypto.subtle.digest('SHA-512', buffer),
    crypto.subtle.digest('SHA-1', buffer),
  ]);
  return {
    sha256: toHex(sha256),
    sha512: toHex(sha512),
    sha1: toHex(sha1),
    md5: md5(bytes),
  };
}

export default function FileChecksumTool() {
  const [tab, setTab] = useState<Tab>('file');
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [hashes, setHashes] = useState<Hashes | null>(null);
  const [hashing, setHashing] = useState(false);
  const [error, setError] = useState('');
  const runRef = useRef(0);

  async function hashFile(target: File) {
    const runId = ++runRef.current;
    setHashing(true);
    setHashes(null);
    setError('');
    try {
      const buffer = await target.arrayBuffer();
      const result = await computeHashes(new Uint8Array(buffer));
      if (runId !== runRef.current) return;
      setHashes(result);
    } catch (caught) {
      if (runId !== runRef.current) return;
      setError(caught instanceof Error ? caught.message : 'The checksums could not be computed.');
    } finally {
      if (runId === runRef.current) setHashing(false);
    }
  }

  function handleFiles(files: File[]) {
    const next = files[0];
    if (!next) return;
    if (next.size > MAX_FILE_BYTES) {
      setFile(null);
      setHashes(null);
      setHashing(false);
      runRef.current += 1;
      setError(`“${next.name}” is ${formatBytes(next.size)}. Choose a file under 100 MB for tab-friendly hashing.`);
      return;
    }
    setFile(next);
    setError('');
    void hashFile(next);
  }

  useEffect(() => {
    if (tab !== 'text') return;
    const runId = ++runRef.current;
    setError('');
    if (!text) {
      setHashes(null);
      setHashing(false);
      return;
    }
    setHashes(null);
    setHashing(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await computeHashes(new TextEncoder().encode(text));
        if (runId !== runRef.current) return;
        setHashes(result);
      } catch (caught) {
        if (runId !== runRef.current) return;
        setError(caught instanceof Error ? caught.message : 'The checksums could not be computed.');
      } finally {
        if (runId === runRef.current) setHashing(false);
      }
    }, 160);
    return () => window.clearTimeout(timer);
  }, [tab, text]);

  function switchTab(next: Tab) {
    runRef.current += 1;
    setTab(next);
    setError('');
    setHashes(null);
    setHashing(false);
  }

  function clearFile() {
    runRef.current += 1;
    setFile(null);
    setHashes(null);
    setHashing(false);
    setError('');
  }

  return (
    <div className="tool-pad">
      <div className="tabs tabs--standalone" role="tablist" aria-label="Checksum input type">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'file'}
          aria-controls="checksum-panel-file"
          className="tab"
          onClick={() => switchTab('file')}
        >
          <Fingerprint size={15} aria-hidden="true" /> File
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'text'}
          aria-controls="checksum-panel-text"
          className="tab"
          onClick={() => switchTab('text')}
        >
          <Type size={15} aria-hidden="true" /> Text
        </button>
      </div>

      {tab === 'file' ? (
        <div id="checksum-panel-file" role="tabpanel" className="checksum-input">
          {!file ? (
            <FileDrop
              onFiles={handleFiles}
              title="Drop a file to fingerprint"
              hint="any file type · up to 100 MB"
              icon={<Fingerprint size={22} aria-hidden="true" />}
            />
          ) : (
            <div className="checksum-file-card">
              <span className="checksum-file-icon">
                <FileText size={22} aria-hidden="true" />
              </span>
              <div className="checksum-file-copy">
                <strong title={file.name}>{file.name}</strong>
                <span>{formatBytes(file.size)} · read locally and hashed on-device</span>
              </div>
              <button type="button" className="btn btn--outline btn--sm" onClick={clearFile}>
                <X size={14} aria-hidden="true" /> Remove
              </button>
            </div>
          )}
        </div>
      ) : (
        <div id="checksum-panel-text" role="tabpanel" className="checksum-input">
          <label htmlFor="checksum-text" className="field-label">
            Text to fingerprint
          </label>
          <textarea
            id="checksum-text"
            className="textarea textarea--code checksum-textarea"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Type or paste any text…"
            spellCheck={false}
          />
        </div>
      )}

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {hashing && (
        <div className="checksum-loading" role="status">
          <LoaderCircle size={18} className="spin" aria-hidden="true" /> Computing checksums in this tab…
        </div>
      )}

      {hashes && (
        <div className="hash-list" aria-live="polite">
          {ROWS.map((row) => (
            <div className={`hash-row${row.warn ? ' hash-row--warn' : ''}`} key={row.key}>
              <div className="hash-row-head">
                <div className="hash-row-label">
                  <strong>{row.label}</strong>
                  {row.badge && (
                    <span className="tag tag--lime">
                      <ShieldCheck size={12} aria-hidden="true" /> {row.badge}
                    </span>
                  )}
                  <span className="hash-row-note">{row.note}</span>
                </div>
                <CopyButton
                  text={hashes[row.key]}
                  iconOnly
                  label={`Copy ${row.label} hash`}
                  copiedLabel={`${row.label} hash copied`}
                  toastMessage={`${row.label} copied`}
                  className="btn"
                />
              </div>
              <code className="hash-value">{hashes[row.key]}</code>
            </div>
          ))}
        </div>
      )}

      {!hashes && !hashing && !error && (
        <div className="checksum-empty">
          <ShieldCheck size={17} aria-hidden="true" />
          <span>
            {tab === 'file'
              ? 'Choose a file to get its MD5, SHA-1, SHA-256, and SHA-512 checksums.'
              : 'Start typing to see all four checksums appear here.'}
          </span>
        </div>
      )}

      <p className="tool-privacy-line">Hashes are computed in your browser with Web Crypto and local JavaScript. No file is uploaded.</p>
    </div>
  );
}
