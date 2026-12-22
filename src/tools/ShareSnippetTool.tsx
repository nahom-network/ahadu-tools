import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Cloud,
  Clock3,
  Database,
  Link2,
  LoaderCircle,
  Plus,
  Send,
} from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { useToast } from '../context/ToastContext';
import { useDraftState } from '../hooks/useDraftState';
import { API_BASE, ApiError, createSnippet, getApiStats } from '../lib/api';
import type { ApiStats } from '../lib/api';
import { formatDate, formatNumber } from '../lib/format';

const LANGUAGES = [
  'Plain text',
  'JavaScript',
  'TypeScript',
  'JSON',
  'HTML',
  'CSS',
  'Python',
  'Bash',
  'SQL',
  'Markdown',
  'Rust',
  'Go',
  'YAML',
];

const EXPIRY_OPTIONS: Array<{ value: 7 | 30 | 90; label: string }> = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
];

const MAX_CHARS = 100000;

interface ShareResult {
  id: string;
  url: string;
  expiresAt: string;
  expiresIn: number;
  queued?: boolean;
}

export default function ShareSnippetTool() {
  const { notify } = useToast();
  const [title, setTitle] = useDraftState('share-snippet:title', '');
  const [content, setContent, contentDraft] = useDraftState('share-snippet:content', '');
  const [language, setLanguage] = useDraftState('share-snippet:language', 'Plain text');
  const [expiresIn, setExpiresIn] = useDraftState<7 | 30 | 90>('share-snippet:expiresIn', 30);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ShareResult | null>(null);
  const [stats, setStats] = useState<ApiStats | null>(null);
  const [statsError, setStatsError] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  async function refreshStats() {
    try {
      const next = await getApiStats();
      setStats(next);
      setStatsError(false);
    } catch {
      setStatsError(true);
    }
  }

  useEffect(() => {
    void refreshStats();
  }, []);

  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [result]);

  const tooLong = content.length > MAX_CHARS;
  const canSubmit = content.trim().length > 0 && !tooLong && title.length <= 100 && !submitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      const created = await createSnippet({ title: title.trim(), language, content, expiresIn });
      const url = new URL(created.path, window.location.origin).toString();
      const wasQueued = Boolean(created.queued);
      setResult({ id: created.id, url, expiresAt: created.expiresAt, expiresIn, queued: wasQueued });
      setContent('');
      setTitle('');
      notify(wasQueued ? 'Snippet saved offline — queued to publish' : 'Share link created');
      if (!wasQueued) void refreshStats();
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(
          caught.status === 0
            ? caught.message
            : `${caught.message}${caught.status === 429 ? ' Try again in a little while.' : ''}`,
        );
      } else {
        setError('The snippet could not be shared. Check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="tool-pad">
      <div className="cloud-strip">
        <div className="cloud-strip-main">
          <span className="cloud-strip-icon">
            <Cloud size={19} aria-hidden="true" />
          </span>
          <div>
            <strong>Cloud-backed tool</strong>
            <span>
              This page posts JSON to a Cloudflare Worker
              {API_BASE ? (
                <>
                  {' '}at <code>{new URL(API_BASE).host}</code>
                </>
              ) : null}
              , which saves it in Workers KV. Offline, snippets are queued safely in IndexedDB and published automatically.
            </span>
          </div>
        </div>
        <div className="cloud-strip-stats">
          <Database size={15} aria-hidden="true" />
          {statsError ? (
            <span>Stats unavailable</span>
          ) : stats ? (
            <span>
              <strong>{formatNumber(stats.snippetsCreated)}</strong>{' '}
              {stats.snippetsCreated === 1 ? 'snippet' : 'snippets'} shared so far
            </span>
          ) : (
            <span>Checking API…</span>
          )}
        </div>
      </div>

      {result && (
        <div className="share-result" ref={resultRef} role="status">
          <div className="share-result-head">
            <span className="tag tag--lime">
              <CheckCircle2 size={13} aria-hidden="true" /> {result.queued ? 'Saved offline' : 'Link ready'}
            </span>
            <h3>
              {result.queued
                ? `Snippet saved on this device for ${result.expiresIn} days.`
                : `Your snippet is live for ${result.expiresIn} days.`}
            </h3>
            <p>
              {result.queued
                ? 'You’re offline, so this snippet lives in IndexedDB on this device for now. It will be published to the cloud automatically when you reconnect, and this local link works immediately.'
                : `Anyone with this link can read it until ${formatDate(result.expiresAt)}. There’s no edit or delete key — treat it as public.`}
            </p>
          </div>
          <div className="share-link-box">
            <code>{result.url}</code>
            <CopyButton
              text={result.url}
              label="Copy link"
              copiedLabel="Copied"
              className="btn btn--primary btn--sm"
              toastMessage="Share link copied"
            />
          </div>
          <div className="share-result-actions">
            <Link to={`/s/${result.id}`} className="btn btn--dark btn--sm">
              Open link <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => setResult(null)}>
              <Plus size={15} aria-hidden="true" /> Share another
            </button>
          </div>
        </div>
      )}

      <form className="share-form" onSubmit={handleSubmit}>
        <div className="share-form-grid">
          <div className="field">
            <label className="field-label" htmlFor="share-title">
              Title <span className="mono muted">optional</span>
            </label>
            <input
              id="share-title"
              className="input"
              type="text"
              maxLength={100}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Deploy notes for Friday"
              autoComplete="off"
            />
          </div>

          <div className="form-grid">
            <div className="field">
              <label className="field-label" htmlFor="share-language">
                Language
              </label>
              <select id="share-language" className="select" value={language} onChange={(event) => setLanguage(event.target.value)}>
                {LANGUAGES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="share-expiry">
                Expires after
              </label>
              <select
                id="share-expiry"
                className="select"
                value={expiresIn}
                onChange={(event) => setExpiresIn(Number(event.target.value) as 7 | 30 | 90)}
              >
                {EXPIRY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="field">
          <div className="field-label">
            <label htmlFor="share-content">Text or code</label>
            <span className={`mono ${tooLong ? 'text-danger' : 'muted'}`}>
              {formatNumber(content.length)} / {formatNumber(MAX_CHARS)}
            </span>
          </div>
          <textarea
            id="share-content"
            className="textarea textarea--code share-textarea"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={'Paste the text or code you want to share…\n\nGood candidates: config fragments, meeting notes, error messages, snippets to review.'}
            spellCheck={false}
            aria-invalid={tooLong}
          />
        </div>

        {error && (
          <div className="alert" role="alert">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="tool-action-bar">
          <div className="tool-action-info">
            <span>
              <Clock3 size={14} aria-hidden="true" /> Stored for {EXPIRY_OPTIONS.find((option) => option.value === expiresIn)?.label} · max{' '}
              {formatNumber(MAX_CHARS)} characters
            </span>
            {contentDraft.savedAt && content.trim() ? (
              <span className="share-draft-note">Draft saved on this device</span>
            ) : null}
          </div>
          <button type="submit" className="btn btn--primary" disabled={!canSubmit}>
            {submitting ? (
              <>
                <LoaderCircle size={17} className="spin" aria-hidden="true" /> Creating link…
              </>
            ) : (
              <>
                <Send size={16} aria-hidden="true" /> Create share link
              </>
            )}
          </button>
        </div>
      </form>

      <div className="share-arch" aria-label="How Share Snippet works">
        <div className="share-arch-step">
          <span className="share-arch-num">1</span>
          <div>
            <strong>POST /api/snippets</strong>
            <span>This page sends JSON to the Cloudflare Worker.</span>
          </div>
        </div>
        <span className="share-arch-line" aria-hidden="true" />
        <div className="share-arch-step">
          <span className="share-arch-num">2</span>
          <div>
            <strong>Worker validates &amp; stores</strong>
            <span>Payload checks, rate limit, random ID, expiry.</span>
          </div>
        </div>
        <span className="share-arch-line" aria-hidden="true" />
        <div className="share-arch-step">
          <span className="share-arch-num">3</span>
          <div>
            <strong>GET /s/:id</strong>
            <span>The link page reads it back from Workers KV.</span>
          </div>
        </div>
      </div>

      <p className="tool-privacy-line">
        <Link2 size={13} aria-hidden="true" /> Only Share Snippet sends your content to the cloud. It is never used for analytics or ads.
      </p>
    </div>
  );
}
