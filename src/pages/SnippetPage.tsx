import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Clock, Code2, LoaderCircle, Plus } from 'lucide-react';
import { ApiError, getSnippet } from '../lib/api';
import type { Snippet } from '../lib/api';
import { CopyButton } from '../components/CopyButton';
import { formatDate } from '../lib/format';

type LoadState =
  | { status: 'loading' }
  | { status: 'done'; snippet: Snippet }
  | { status: 'error'; message: string; missing: boolean };

export function SnippetPage() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    if (!id) {
      setState({ status: 'error', message: 'No snippet ID was provided in the link.', missing: true });
      return;
    }
    setState({ status: 'loading' });
    getSnippet(id)
      .then((snippet) => {
        if (!active) return;
        setState({ status: 'done', snippet });
        document.title = `${snippet.title || 'Shared snippet'} — Ahadu Tools`;
      })
      .catch((error: unknown) => {
        if (!active) return;
        const missing = error instanceof ApiError && error.status === 404;
        setState({
          status: 'error',
          missing,
          message:
            error instanceof Error
              ? error.message
              : 'This snippet could not be loaded. The link may have expired.',
        });
      });
    return () => {
      active = false;
      document.title = 'Ahadu Tools — Everyday tools, minus the fuss.';
    };
  }, [id]);

  return (
    <section className="snippet-page">
      <div className="container snippet-container">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/tools/share-snippet" className="crumbs-link">
            <ArrowLeft size={15} aria-hidden="true" /> Share Snippet
          </Link>
        </nav>

        {state.status === 'loading' && (
          <div className="panel snippet-state" role="status">
            <LoaderCircle size={24} className="spin" aria-hidden="true" />
            <h1>Fetching the snippet…</h1>
            <p>Checking this device’s offline cache and /api/snippets/{id}.</p>
          </div>
        )}

        {state.status === 'error' && (
          <div className="panel snippet-state">
            <span className="snippet-state-icon">
              <AlertCircle size={28} aria-hidden="true" />
            </span>
            <span className="tag tag--dark">{state.missing ? '404 · not found' : 'Connection problem'}</span>
            <h1>{state.missing ? 'This snippet is gone or never existed.' : 'We couldn’t load this snippet.'}</h1>
            <p>
              {state.missing
                ? 'Share links expire automatically after 7, 30, or 90 days. You can always make a fresh one.'
                : state.message}
            </p>
            <Link to="/tools/share-snippet" className="btn btn--primary">
              <Plus size={16} aria-hidden="true" /> Share a new snippet
            </Link>
          </div>
        )}

        {state.status === 'done' && (
          <article className="panel snippet-card">
            <header className="snippet-card-head">
              <div className="snippet-title-wrap">
                <span className="tag tag--lime">
                  <Code2 size={13} aria-hidden="true" /> {state.snippet.language}
                </span>
                {state.snippet.source === 'local' && <span className="tag tag--dark">Saved offline on this device</span>}
                <h1>{state.snippet.title || 'Untitled snippet'}</h1>
                <div className="snippet-meta">
                  <span>
                    <Clock size={13} aria-hidden="true" /> Expires {formatDate(state.snippet.expiresAt)}
                  </span>
                  <span className="snippet-id">/s/{state.snippet.id}</span>
                </div>
              </div>
              <CopyButton
                text={state.snippet.content}
                label="Copy text"
                copiedLabel="Copied"
                className="btn btn--dark"
                toastMessage="Snippet copied"
              />
            </header>
            <pre className="snippet-code" tabIndex={0} aria-label="Shared snippet content">
              <code>{state.snippet.content}</code>
            </pre>
            <footer className="snippet-card-foot">
              <p>
                {state.snippet.source === 'local' ? (
                  <>
                    Saved in this browser’s IndexedDB. It will publish to <strong>Ahadu Tools</strong> automatically when
                    you’re back online.
                    {state.snippet.remoteId && (
                      <>
                        {' '}
                        <Link to={`/s/${state.snippet.remoteId}`}>Open the published copy</Link>.
                      </>
                    )}
                  </>
                ) : (
                  <>
                    Shared with <strong>Ahadu Tools</strong> · stored on Cloudflare Workers KV until{' '}
                    {formatDate(state.snippet.expiresAt)}.
                  </>
                )}
              </p>
              <Link to="/tools/share-snippet" className="btn btn--primary btn--sm">
                <Plus size={15} aria-hidden="true" /> Share your own
              </Link>
            </footer>
          </article>
        )}
      </div>
    </section>
  );
}
