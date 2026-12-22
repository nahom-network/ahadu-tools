import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Eraser, KeyRound, Sparkles } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { decodeJwt, jwtTimeClaims } from '../lib/devTools';

const SAMPLE_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFoYWR1IFRvb2xzIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE5MDAwMDAwMDB9.demo-signature';

export default function JwtDecoderTool() {
  const [token, setToken] = useState(SAMPLE_TOKEN);

  const result = useMemo(() => {
    if (!token.trim()) return { error: '', parts: null as ReturnType<typeof decodeJwt> | null, claims: [] };
    try {
      const parts = decodeJwt(token);
      return {
        error: '',
        parts,
        claims: jwtTimeClaims(parts.payload),
      };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : 'Could not decode that token.',
        parts: null,
        claims: [],
      };
    }
  }, [token]);

  return (
    <div className="tool-pad">
      <div className="util-pane">
        <div className="util-head">
          <label htmlFor="jwt-input" className="field-label">
            Paste a JWT
          </label>
          <div className="inline-actions">
            <button
              type="button"
              className="btn-text"
              onClick={() => setToken(SAMPLE_TOKEN)}
            >
              <Sparkles size={13} aria-hidden="true" /> Load sample
            </button>
            <button type="button" className="btn-text" onClick={() => setToken('')}>
              <Eraser size={13} aria-hidden="true" /> Clear
            </button>
          </div>
        </div>
        <textarea
          id="jwt-input"
          className="textarea textarea--code codec-textarea"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature"
          spellCheck={false}
        />
      </div>

      {result.error ? (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{result.error}</span>
        </div>
      ) : result.parts ? (
        <>
          <div className="util-grid">
            <div className="util-card">
              <div className="util-card-head">
                <strong>
                  <KeyRound size={15} aria-hidden="true" /> Header
                </strong>
                <CopyButton text={JSON.stringify(result.parts.header, null, 2)} iconOnly className="btn btn--sm btn--outline" />
              </div>
              <pre className="code-block" tabIndex={0}>
                <code>{JSON.stringify(result.parts.header, null, 2)}</code>
              </pre>
            </div>
            <div className="util-card">
              <div className="util-card-head">
                <strong>Signature</strong>
                <CopyButton text={result.parts.signature} iconOnly className="btn btn--sm btn--outline" />
              </div>
              <pre className="code-block code-block--wrap" tabIndex={0}>
                <code>{result.parts.signature || '(empty — unsigned token)'}</code>
              </pre>
              <div className="util-meta-line">
                <CheckCircle2 size={14} aria-hidden="true" />
                Decoded locally. A signature is shown as text; this tool does not verify it with a secret.
              </div>
            </div>
          </div>

          <div className="util-card">
            <div className="util-card-head">
              <strong>Payload</strong>
              <CopyButton text={JSON.stringify(result.parts.payload, null, 2)} label="Copy JSON" className="btn btn--sm btn--outline" />
            </div>
            <pre className="code-block code-block--scroll" tabIndex={0}>
              <code>{JSON.stringify(result.parts.payload, null, 2)}</code>
            </pre>
          </div>

          {result.claims.length > 0 && (
            <div className="util-card">
              <div className="util-card-head">
                <strong>Time claims</strong>
              </div>
              <div className="claim-grid">
                {result.claims.map((claim) => (
                  <div className="claim-row" key={claim.key}>
                    <span className="claim-label">{claim.label}</span>
                    <code>{claim.date}</code>
                    <span className={`tag ${claim.status === 'Expired' ? 'tag--orange' : 'tag--lime'}`}>{claim.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="util-empty">Paste a JWT above to see its header, payload, and time claims.</div>
      )}
    </div>
  );
}
