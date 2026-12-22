import { useMemo, useState } from 'react';
import { AlertCircle, Download } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { downloadBlob } from '../lib/format';
import { jsonToTypeScript } from '../lib/devTools';

const SAMPLE_JSON = `{
  "id": 42,
  "name": "Ahadu Tools",
  "verified": true,
  "tags": ["tools", "browser"],
  "author": {
    "name": "Nahom",
    "email": "hello@ahadu.dev"
  },
  "items": [
    { "sku": "PDF-01", "price": 199.5, "inStock": true }
  ],
  "note": null
}`;

export default function JsonToTsTool() {
  const [json, setJson] = useState(SAMPLE_JSON);
  const [rootName, setRootName] = useState('Root');
  const [optionalNulls, setOptionalNulls] = useState(true);

  const result = useMemo(() => {
    if (!json.trim()) return { output: '', error: '' };
    try {
      const value = JSON.parse(json);
      let output = jsonToTypeScript(value, rootName || 'Root');
      if (!optionalNulls) output = output.replace(/\?: unknown \| null;/g, ': unknown | null;');
      return { output, error: '' };
    } catch (error) {
      return { output: '', error: error instanceof Error ? error.message : 'That isn’t valid JSON.' };
    }
  }, [json, rootName, optionalNulls]);

  return (
    <div className="tool-pad">
      <div className="codec-head">
        <div className="input-row">
          <label htmlFor="json-ts-name" className="field-label">
            Root name
          </label>
          <input
            id="json-ts-name"
            className="input"
            value={rootName}
            onChange={(event) => setRootName(event.target.value)}
            placeholder="Root"
            maxLength={40}
          />
        </div>
        <label className="check">
          <input type="checkbox" checked={optionalNulls} onChange={(event) => setOptionalNulls(event.target.checked)} />
          Nullable fields optional
        </label>
      </div>

      <div className="codec-layout">
        <div className="codec-pane">
          <div className="codec-head">
            <label htmlFor="json-ts-input" className="field-label">
              JSON sample
            </label>
            <button type="button" className="btn-text" onClick={() => setJson(SAMPLE_JSON)}>
              Load sample
            </button>
          </div>
          <textarea
            id="json-ts-input"
            className="textarea textarea--code codec-textarea"
            value={json}
            onChange={(event) => setJson(event.target.value)}
            placeholder='{ "id": 1, "name": "Ahadu" }'
            spellCheck={false}
          />
        </div>
        <div className="codec-pane codec-pane--output">
          <div className="codec-head">
            <strong>TypeScript</strong>
            <div className="inline-actions">
              <CopyButton text={result.output} label="Copy" className="btn btn--sm btn--outline" disabled={!result.output} />
              <button
                type="button"
                className="btn btn--sm btn--outline"
                disabled={!result.output}
                onClick={() => downloadBlob(new Blob([result.output], { type: 'text/plain;charset=utf-8' }), 'types.ts')}
              >
                <Download size={14} aria-hidden="true" /> .ts
              </button>
            </div>
          </div>
          {result.error ? (
            <div className="alert" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              <span>{result.error}</span>
            </div>
          ) : (
            <pre id="json-ts-output" className="code-block code-block--scroll json-ts-output" tabIndex={0}>
              <code>{result.output || '// Interfaces appear here as you type'}</code>
            </pre>
          )}
        </div>
      </div>
      <p className="tool-privacy-line">Interfaces are inferred from your sample JSON — nested objects and arrays included.</p>
    </div>
  );
}
