import { useMemo, useState } from 'react';
import { ArrowLeftRight, Eraser } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { decodeHtmlEntities, encodeHtmlEntities } from '../lib/devTools';

type Mode = 'encode' | 'decode';

export default function HtmlEntityTool() {
  const [mode, setMode] = useState<Mode>('encode');
  const [numeric, setNumeric] = useState(false);
  const [input, setInput] = useState('Tom & Jerry <script> "quoted" — café');

  const output = useMemo(() => {
    if (!input) return '';
    return mode === 'encode' ? encodeHtmlEntities(input, numeric) : decodeHtmlEntities(input);
  }, [input, mode, numeric]);

  function swap() {
    if (!output) return;
    setInput(output);
    setMode((current) => (current === 'encode' ? 'decode' : 'encode'));
  }

  const placeholder =
    mode === 'encode' ? 'Type text with & < > " \' or symbols…' : 'Paste text containing &amp;, &#169;, or &#x1F44B;…';

  return (
    <div className="tool-pad">
      <div className="codec-head">
        <div className="segmented" role="group" aria-label="Entity mode">
          <button type="button" aria-pressed={mode === 'encode'} onClick={() => setMode('encode')}>
            Encode
          </button>
          <button type="button" aria-pressed={mode === 'decode'} onClick={() => setMode('decode')}>
            Decode
          </button>
        </div>
        <div className="inline-actions">
          {mode === 'encode' && (
            <label className="check">
              <input type="checkbox" checked={numeric} onChange={(event) => setNumeric(event.target.checked)} />
              Numeric only
            </label>
          )}
          <button type="button" className="btn btn--outline btn--sm" onClick={swap} disabled={!output}>
            <ArrowLeftRight size={14} aria-hidden="true" /> Use output as input
          </button>
        </div>
      </div>

      <div className="codec-layout">
        <div className="codec-pane">
          <div className="codec-head">
            <label htmlFor="html-entity-input" className="field-label">
              {mode === 'encode' ? 'Plain text' : 'Encoded text'}
            </label>
            <button type="button" className="btn-text" onClick={() => setInput('')} disabled={!input}>
              <Eraser size={13} aria-hidden="true" /> Clear
            </button>
          </div>
          <textarea
            id="html-entity-input"
            className="textarea textarea--code codec-textarea"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={placeholder}
            spellCheck={false}
          />
        </div>

        <div className="codec-pane codec-pane--output">
          <div className="codec-head">
            <strong>{mode === 'encode' ? 'HTML-safe output' : 'Decoded text'}</strong>
            <CopyButton text={output} label="Copy" className="btn btn--sm btn--outline" disabled={!output} />
          </div>
          <textarea
            id="html-entity-output"
            className="textarea textarea--code codec-textarea"
            readOnly
            value={output}
            placeholder="Output appears here as you type…"
            aria-label="Entity output"
            spellCheck={false}
          />
        </div>
      </div>
      <p className="tool-privacy-line">Named and numeric entities are handled locally; nothing is posted to a server.</p>
    </div>
  );
}
