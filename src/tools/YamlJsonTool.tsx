import { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeftRight, Download, Eraser } from 'lucide-react';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { CopyButton } from '../components/CopyButton';
import { downloadBlob } from '../lib/format';

type Mode = 'yaml-json' | 'json-yaml';

const SAMPLE_YAML = `name: Ahadu Tools
version: 1.0
offline: true
tags:
  - utilities
  - pdf
  - developer
author:
  name: Nahom
  city: Addis Ababa
limits:
  snippets: 40
  ideas: 10`;

const SAMPLE_JSON = `{
  "name": "Ahadu Tools",
  "version": 1.0,
  "offline": true,
  "tags": ["utilities", "pdf", "developer"],
  "author": { "name": "Nahom", "city": "Addis Ababa" }
}`;

export default function YamlJsonTool() {
  const [mode, setMode] = useState<Mode>('yaml-json');
  const [input, setInput] = useState(SAMPLE_YAML);

  const result = useMemo(() => {
    if (!input.trim()) return { output: '', error: '' };
    try {
      if (mode === 'yaml-json') {
        const value = parseYaml(input);
        return { output: JSON.stringify(value ?? null, null, 2), error: '' };
      }
      const value = JSON.parse(input);
      return { output: stringifyYaml(value, { lineWidth: 100, indent: 2 }), error: '' };
    } catch (error) {
      return { output: '', error: error instanceof Error ? error.message : 'Could not convert that input.' };
    }
  }, [input, mode]);

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    if (next === 'yaml-json' && input.trim().startsWith('{')) setInput(SAMPLE_YAML);
    if (next === 'json-yaml' && !input.trim().startsWith('{') && !input.trim().startsWith('[')) setInput(SAMPLE_JSON);
  }

  function swap() {
    if (!result.output) return;
    const nextMode: Mode = mode === 'yaml-json' ? 'json-yaml' : 'yaml-json';
    setMode(nextMode);
    setInput(result.output);
  }

  const inputLabel = mode === 'yaml-json' ? 'YAML input' : 'JSON input';
  const outputLabel = mode === 'yaml-json' ? 'JSON output' : 'YAML output';
  const extension = mode === 'yaml-json' ? 'json' : 'yaml';
  const mime = mode === 'yaml-json' ? 'application/json' : 'text/yaml';

  return (
    <div className="tool-pad">
      <div className="codec-head">
        <div className="segmented" role="group" aria-label="Conversion direction">
          <button type="button" aria-pressed={mode === 'yaml-json'} onClick={() => switchMode('yaml-json')}>
            YAML → JSON
          </button>
          <button type="button" aria-pressed={mode === 'json-yaml'} onClick={() => switchMode('json-yaml')}>
            JSON → YAML
          </button>
        </div>
        <div className="inline-actions">
          <button type="button" className="btn btn--outline btn--sm" onClick={() => setInput(mode === 'yaml-json' ? SAMPLE_YAML : SAMPLE_JSON)}>
            Load sample
          </button>
          <button type="button" className="btn btn--outline btn--sm" onClick={swap} disabled={!result.output}>
            <ArrowLeftRight size={14} aria-hidden="true" /> Use output as input
          </button>
        </div>
      </div>

      <div className="codec-layout">
        <div className="codec-pane">
          <div className="codec-head">
            <label htmlFor="yaml-json-input" className="field-label">
              {inputLabel}
            </label>
            <button type="button" className="btn-text" onClick={() => setInput('')} disabled={!input}>
              <Eraser size={13} aria-hidden="true" /> Clear
            </button>
          </div>
          <textarea
            id="yaml-json-input"
            className="textarea textarea--code codec-textarea"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            spellCheck={false}
          />
        </div>
        <div className="codec-pane codec-pane--output">
          <div className="codec-head">
            <strong>{outputLabel}</strong>
            <div className="inline-actions">
              <CopyButton text={result.output} label="Copy" className="btn btn--sm btn--outline" disabled={!result.output} />
              <button
                type="button"
                className="btn btn--sm btn--outline"
                disabled={!result.output}
                onClick={() => downloadBlob(new Blob([result.output], { type: `${mime};charset=utf-8` }), `converted.${extension}`)}
              >
                <Download size={14} aria-hidden="true" /> Download
              </button>
            </div>
          </div>
          {result.error ? (
            <div className="alert" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              <span>{result.error}</span>
            </div>
          ) : (
            <textarea
              id="yaml-json-output"
              className="textarea textarea--code codec-textarea"
              readOnly
              value={result.output}
              aria-label={outputLabel}
              spellCheck={false}
            />
          )}
        </div>
      </div>
      <p className="tool-privacy-line">Both directions are parsed and written locally with the YAML library — no data leaves this tab.</p>
    </div>
  );
}
