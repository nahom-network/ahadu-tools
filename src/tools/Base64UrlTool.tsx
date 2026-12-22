import { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeftRight, ArrowUpRight, CheckCircle2, Code2, Eraser, Link2, Wand2 } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';

type Tab = 'base64' | 'url';
type Mode = 'encode' | 'decode';

const TRACKING_EXACT = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'twclid',
  'ttclid',
  'yclid',
  'li_fat_id',
  '_hsenc',
  '_hsmi',
  '_ga',
  '_gl',
  'mkt_tok',
  'vero_id',
  'oly_anon_id',
  'oly_enc_id',
  'ref_src',
  'ref_url',
  'spm',
  'scm',
  'si',
  'trk',
  'trkcampaign',
]);

const TRACKING_PREFIXES = ['utm_', 'pk_', 'mtm_', 'piwik_', 'hsa_', 'sc_'];

function isTrackingParam(key: string): boolean {
  const lower = key.toLowerCase();
  if (TRACKING_EXACT.has(lower)) return true;
  return TRACKING_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function encodeBase64(text: string, urlSafe: boolean): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const encoded = btoa(binary);
  return urlSafe ? encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '') : encoded;
}

function decodeBase64(input: string): string {
  const cleaned = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!cleaned) return '';
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
    throw new Error('That doesn’t look like Base64. It contains characters outside the Base64 alphabet.');
  }
  if (cleaned.length % 4 === 1) {
    throw new Error('That Base64 string is incomplete — check that it wasn’t cut off.');
  }
  const padded = cleaned.replace(/=+$/g, '') + '='.repeat((4 - (cleaned.replace(/=+$/g, '').length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new Error('That Base64 string couldn’t be decoded.');
  }
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('The decoded bytes aren’t valid UTF-8 text, so they can’t be shown as words.');
  }
}

function cleanUrl(input: string): {
  cleaned: string;
  removed: string[];
  error: string;
  hasChanges: boolean;
} {
  const trimmed = input.trim();
  if (!trimmed) return { cleaned: '', removed: [], error: '', hasChanges: false };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return {
      cleaned: '',
      removed: [],
      error: 'Enter a complete URL, including http:// or https://.',
      hasChanges: false,
    };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return {
      cleaned: '',
      removed: [],
      error: 'Only http:// and https:// links can be cleaned here.',
      hasChanges: false,
    };
  }
  const removed: string[] = [];
  const kept: Array<[string, string]> = [];
  for (const [key, value] of url.searchParams.entries()) {
    if (isTrackingParam(key)) {
      removed.push(value ? `${key}=${value.length > 24 ? `${value.slice(0, 24)}…` : value}` : key);
    } else {
      kept.push([key, value]);
    }
  }
  const next = new URL(url.toString());
  next.search = '';
  for (const [key, value] of kept) next.searchParams.append(key, value);
  const cleaned = next.toString();
  return { cleaned, removed, error: '', hasChanges: removed.length > 0 || cleaned !== trimmed };
}

export default function Base64UrlTool() {
  const [tab, setTab] = useState<Tab>('base64');
  const [mode, setMode] = useState<Mode>('encode');
  const [urlSafe, setUrlSafe] = useState(false);
  const [b64Input, setB64Input] = useState('');
  const [urlInput, setUrlInput] = useState('');

  const base64Result = useMemo(() => {
    if (!b64Input) return { output: '', error: '' };
    try {
      return {
        output: mode === 'encode' ? encodeBase64(b64Input, urlSafe) : decodeBase64(b64Input),
        error: '',
      };
    } catch (caught) {
      return { output: '', error: caught instanceof Error ? caught.message : 'Conversion failed.' };
    }
  }, [b64Input, mode, urlSafe]);

  const urlResult = useMemo(() => cleanUrl(urlInput), [urlInput]);

  function swapBase64() {
    if (!base64Result.output) return;
    setB64Input(base64Result.output);
    setMode((current) => (current === 'encode' ? 'decode' : 'encode'));
  }

  return (
    <div className="tool-pad">
      <div className="tabs tabs--standalone" role="tablist" aria-label="Choose a codec">
        <button
          type="button"
          role="tab"
          id="tab-base64"
          aria-selected={tab === 'base64'}
          aria-controls="panel-base64"
          className="tab"
          onClick={() => setTab('base64')}
        >
          <Code2 size={15} aria-hidden="true" /> Base64
        </button>
        <button
          type="button"
          role="tab"
          id="tab-url"
          aria-selected={tab === 'url'}
          aria-controls="panel-url"
          className="tab"
          onClick={() => setTab('url')}
        >
          <Link2 size={15} aria-hidden="true" /> URL cleaner
        </button>
      </div>

      {tab === 'base64' ? (
        <div id="panel-base64" role="tabpanel" aria-labelledby="tab-base64" className="codec-layout">
          <div className="codec-pane">
            <header className="codec-head">
              <div className="segmented" role="group" aria-label="Base64 mode">
                <button type="button" aria-pressed={mode === 'encode'} onClick={() => setMode('encode')}>
                  Encode
                </button>
                <button type="button" aria-pressed={mode === 'decode'} onClick={() => setMode('decode')}>
                  Decode
                </button>
              </div>
              {mode === 'encode' && (
                <label className="check">
                  <input type="checkbox" checked={urlSafe} onChange={(event) => setUrlSafe(event.target.checked)} />
                  URL-safe
                </label>
              )}
            </header>
            <label htmlFor="b64-input" className="sr-only">
              {mode === 'encode' ? 'Text to encode' : 'Base64 to decode'}
            </label>
            <textarea
              id="b64-input"
              className="textarea textarea--code codec-textarea"
              value={b64Input}
              onChange={(event) => setB64Input(event.target.value)}
              placeholder={mode === 'encode' ? 'Type or paste UTF-8 text here…' : 'Paste Base64 here…'}
              spellCheck={false}
            />
            <footer className="codec-foot">
              <span className="mono muted">{b64Input.length} chars in</span>
              <div className="inline-actions">
                <button type="button" className="btn-text" onClick={swapBase64} disabled={!base64Result.output}>
                  <ArrowLeftRight size={14} aria-hidden="true" /> Use output as input
                </button>
                <button type="button" className="btn-text" onClick={() => setB64Input('')} disabled={!b64Input}>
                  <Eraser size={14} aria-hidden="true" /> Clear
                </button>
              </div>
            </footer>
          </div>

          <div className="codec-pane codec-pane--output">
            <header className="codec-head">
              <strong>{mode === 'encode' ? 'Base64 output' : 'Decoded text'}</strong>
              <CopyButton
                text={base64Result.output}
                label="Copy"
                copiedLabel="Copied"
                className="btn btn--sm btn--outline"
                disabled={!base64Result.output}
                toastMessage="Output copied"
              />
            </header>
            {base64Result.error ? (
              <div className="alert" role="alert">
                <AlertCircle size={17} aria-hidden="true" />
                <span>{base64Result.error}</span>
              </div>
            ) : (
              <>
                <textarea
                  className="textarea textarea--code codec-textarea"
                  readOnly
                  value={base64Result.output}
                  placeholder="Output appears here as you type…"
                  aria-label="Converted output"
                  spellCheck={false}
                />
                <footer className="codec-foot">
                  <span className="mono muted">{base64Result.output.length} chars out</span>
                </footer>
              </>
            )}
          </div>
        </div>
      ) : (
        <div id="panel-url" role="tabpanel" aria-labelledby="tab-url" className="url-layout">
          <div className="field">
            <label htmlFor="url-input" className="field-label">
              Paste a link
            </label>
            <textarea
              id="url-input"
              className="textarea textarea--code url-input"
              value={urlInput}
              onChange={(event) => setUrlInput(event.target.value)}
              placeholder="https://example.com/article?id=42&utm_source=newsletter&utm_campaign=spring"
              spellCheck={false}
            />
            <span className="field-hint">
              Strips utm_*, fbclid, gclid, mc_cid, igshid, and other common click-tracking parameters. Everything else is left alone.
            </span>
          </div>

          {urlResult.error && (
            <div className="alert" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              <span>{urlResult.error}</span>
            </div>
          )}

          {urlResult.cleaned && !urlResult.error && (
            <div className="url-result panel">
              <div className="url-result-head">
                <div>
                  <span className="tag tag--lime">
                    {urlResult.removed.length ? (
                      <>
                        <Wand2 size={12} aria-hidden="true" /> {urlResult.removed.length} tracking{' '}
                        {urlResult.removed.length === 1 ? 'parameter' : 'parameters'} removed
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={12} aria-hidden="true" /> Already tidy
                      </>
                    )}
                  </span>
                </div>
                <div className="inline-actions">
                  <CopyButton text={urlResult.cleaned} label="Copy link" copiedLabel="Copied" className="btn btn--primary btn--sm" toastMessage="Clean link copied" />
                  <a className="btn btn--outline btn--sm" href={urlResult.cleaned} target="_blank" rel="noreferrer">
                    Open <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                </div>
              </div>
              <code className="url-cleaned">{urlResult.cleaned}</code>
              {urlResult.removed.length > 0 ? (
                <div className="url-removed">
                  <span className="mono muted">Removed:</span>
                  <div className="chip-row">
                    {urlResult.removed.map((item, index) => (
                      <span className="removed-chip" key={`${item}-${index}`}>
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="url-note">No known tracking parameters were found in this link.</p>
              )}
            </div>
          )}
        </div>
      )}

      <p className="tool-privacy-line">Encoding and URL cleaning happen entirely in this tab. Nothing is sent anywhere.</p>
    </div>
  );
}
