import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  CheckCircle2,
  Lightbulb,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Send,
  Sparkles,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { ApiError, createSuggestion, getApiStats } from '../lib/api';
import { formatNumber } from '../lib/format';

const MAX_IDEA = 600;
const MIN_IDEA = 5;

export function SuggestionBox() {
  const { notify } = useToast();
  const [idea, setIdea] = useState('');
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [inBox, setInBox] = useState<number | null>(null);
  const ideaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let active = true;
    getApiStats()
      .then((stats) => {
        if (active && typeof stats.suggestionsInBox === 'number') setInBox(stats.suggestionsInBox);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const ideaLength = Array.from(idea.trim()).length;
  const tooLong = Array.from(idea).length > MAX_IDEA;
  const canSubmit = ideaLength >= MIN_IDEA && !tooLong && !submitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      await createSuggestion({ idea: idea.trim(), name: name.trim() || undefined });
      setSent(true);
      setIdea('');
      setName('');
      setInBox((value) => (value == null ? value : value + 1));
      notify('Suggestion sent — thank you');
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Your suggestion couldn’t be sent. Check your connection and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function suggestAnother() {
    setSent(false);
    setError('');
    window.requestAnimationFrame(() => ideaRef.current?.focus());
  }

  if (sent) {
    return (
      <div className="suggestion-success" role="status">
        <span className="suggestion-success-icon">
          <CheckCircle2 size={28} aria-hidden="true" />
        </span>
        <span className="tag tag--lime">
          <Sparkles size={13} aria-hidden="true" /> In the box
        </span>
        <h3>Idea received — thank you.</h3>
        <p>
          Your suggestion is saved in the Ahadu suggestion box for review. We read every one while choosing what to build
          next; no account or follow-up is needed.
        </p>
        <button type="button" className="btn btn--dark btn--sm" onClick={suggestAnother}>
          <Plus size={15} aria-hidden="true" /> Suggest another tool
        </button>
      </div>
    );
  }

  return (
    <form className="suggestion-form" onSubmit={handleSubmit} noValidate>
      <div className="suggestion-form-head">
        <span className="suggestion-form-icon">
          <Lightbulb size={20} aria-hidden="true" />
        </span>
        <div>
          <strong>What should we build next?</strong>
          <span>
            {inBox != null && inBox > 0
              ? `${formatNumber(inBox)} ${inBox === 1 ? 'idea' : 'ideas'} in the box so far`
              : 'One short form. Zero accounts.'}
          </span>
        </div>
      </div>

      <div className="field">
        <div className="field-label">
          <label htmlFor="suggestion-idea">Tool idea</label>
          <span className={`mono ${tooLong ? 'text-danger' : 'muted'}`}>
            {formatNumber(Array.from(idea).length)} / {MAX_IDEA}
          </span>
        </div>
        <textarea
          ref={ideaRef}
          id="suggestion-idea"
          className="textarea suggestion-textarea"
          value={idea}
          onChange={(event) => {
            setIdea(event.target.value);
            setError('');
          }}
          placeholder="e.g. A CSV to JSON converter that handles huge files, or a tool that turns recipes into shopping lists…"
          aria-invalid={tooLong}
          aria-describedby="suggestion-hint"
        />
        <span className="field-hint" id="suggestion-hint">
          A sentence or two about the job you want done is plenty. Please don’t include passwords or private data.
        </span>
      </div>

      <div className="suggestion-row">
        <div className="field">
          <label className="field-label" htmlFor="suggestion-name">
            Name or handle <span className="mono muted">optional</span>
          </label>
          <input
            id="suggestion-name"
            className="input"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Anonymous is fine too"
            maxLength={60}
            autoComplete="off"
          />
        </div>
        <button type="submit" className="btn btn--primary suggestion-submit" disabled={!canSubmit}>
          {submitting ? (
            <>
              <LoaderCircle size={17} className="spin" aria-hidden="true" /> Sending…
            </>
          ) : (
            <>
              <Send size={16} aria-hidden="true" /> Send suggestion
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <p className="suggestion-privacy">
        <LockKeyhole size={13} aria-hidden="true" />
        Ideas go to a Cloudflare Worker and live in Workers KV for 180 days. No email, no account, no tracking.
      </p>
    </form>
  );
}
