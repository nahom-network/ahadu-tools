import { useEffect, useState } from 'react';
import { CopyButton } from '../components/CopyButton';
import { md5 } from '../lib/md5';
import { toArrayBuffer } from '../lib/format';

const ALGORITHMS = [
  { id: 'md5', label: 'MD5', note: 'Legacy checksum compatibility' },
  { id: 'sha-1', label: 'SHA-1', note: 'Legacy — prefer SHA-256' },
  { id: 'sha-256', label: 'SHA-256', note: 'Recommended default' },
  { id: 'sha-384', label: 'SHA-384', note: 'Longer SHA-2 digest' },
  { id: 'sha-512', label: 'SHA-512', note: 'Strong 512-bit digest' },
] as const;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export default function HashGeneratorTool() {
  const [text, setText] = useState('abc');
  const [file, setFile] = useState<File | null>(null);
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        setBusy(true);
        setError('');
        let bytes: Uint8Array;
        if (file) {
          bytes = new Uint8Array(await file.arrayBuffer());
        } else {
          bytes = new TextEncoder().encode(text);
        }
        const next: Record<string, string> = {
          md5: md5(bytes),
        };
        for (const algorithm of ['sha-1', 'sha-256', 'sha-384', 'sha-512']) {
          const digest = await crypto.subtle.digest(algorithm.toUpperCase(), toArrayBuffer(bytes));
          next[algorithm] = toHex(new Uint8Array(digest));
        }
        if (!cancelled) setHashes(next);
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'Could not compute hashes.');
      } finally {
        if (!cancelled) setBusy(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [text, file]);

  return (
    <div className="tool-pad">
      <div className="util-pane">
        <div className="util-head">
          <label htmlFor="hash-input" className="field-label">
            Text to hash
          </label>
          <div className="inline-actions">
            {file && (
              <button type="button" className="btn-text" onClick={() => setFile(null)}>
                Switch back to text
              </button>
            )}
            <label className="btn btn--outline btn--sm file-inline-btn">
              Hash a file
              <input
                type="file"
                aria-label="Choose a file to hash"
                onChange={(event) => {
                  const selected = event.target.files?.[0] ?? null;
                  setFile(selected);
                }}
              />
            </label>
          </div>
        </div>
        {file ? (
          <div className="checksum-file-card">
            <div className="checksum-file-icon">FILE</div>
            <div className="checksum-file-copy">
              <strong>{file.name}</strong>
              <span>{Math.max(1, Math.round(file.size / 1024))} KB · read locally</span>
            </div>
          </div>
        ) : (
          <textarea
            id="hash-input"
            className="textarea textarea--code codec-textarea"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Type or paste text to hash…"
            spellCheck={false}
          />
        )}
      </div>

      {error && <div className="alert" role="alert">{error}</div>}

      <div className="hash-list">
        {ALGORITHMS.map((algorithm) => (
          <div className="hash-row" key={algorithm.id}>
            <div className="hash-row-head">
              <div className="hash-row-label">
                <strong>{algorithm.label}</strong>
                <span className="hash-row-note">{algorithm.note}</span>
                {busy && <span className="mono muted">hashing…</span>}
              </div>
              <CopyButton
                text={hashes[algorithm.id] ?? ''}
                iconOnly
                label={`Copy ${algorithm.label}`}
                className="btn btn--sm btn--outline"
                disabled={!hashes[algorithm.id]}
              />
            </div>
            <code className="hash-value">{hashes[algorithm.id] ?? '…'}</code>
          </div>
        ))}
      </div>
      <p className="tool-privacy-line">MD5 runs in JavaScript; SHA hashes use the browser’s Web Crypto API. Nothing is uploaded.</p>
    </div>
  );
}
