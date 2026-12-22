import { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeftRight, Sparkles } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { diffLines, diffStats } from '../lib/devTools';

const SAMPLE_LEFT = `Ahadu Tools release notes
- Added Ebook to PDF converter
- Added QR Studio
- 16 tools on the shelf
- Runs in the browser`;

const SAMPLE_RIGHT = `Ahadu Tools release notes
- Added Ebook to PDF converter
- Added QR Studio, Color Lab, and Markdown Studio
- 43 tools on the shelf
- Runs in the browser
- New PDF workbench tools`;

function unifiedDiff(rows: ReturnType<typeof diffLines>): string {
  const lines: string[] = [];
  for (const row of rows) {
    if (row.type === 'equal') lines.push(`  ${row.left ?? ''}`);
    else if (row.type === 'remove') lines.push(`- ${row.left ?? ''}`);
    else lines.push(`+ ${row.right ?? ''}`);
  }
  return lines.join('\n');
}

export default function DiffCheckerTool() {
  const [left, setLeft] = useState(SAMPLE_LEFT);
  const [right, setRight] = useState(SAMPLE_RIGHT);

  const diff = useMemo(() => {
    try {
      const rows = diffLines(left, right);
      return { rows, stats: diffStats(rows), error: '' };
    } catch (error) {
      return {
        rows: [],
        stats: { added: 0, removed: 0, unchanged: 0 },
        error: error instanceof Error ? error.message : 'Could not compare those texts.',
      };
    }
  }, [left, right]);

  return (
    <div className="tool-pad">
      <div className="codec-head">
        <div className="inline-actions">
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => {
              setLeft(SAMPLE_LEFT);
              setRight(SAMPLE_RIGHT);
            }}
          >
            <Sparkles size={14} aria-hidden="true" /> Sample
          </button>
          <button type="button" className="btn btn--outline btn--sm" onClick={() => { setLeft(right); setRight(left); }}>
            <ArrowLeftRight size={14} aria-hidden="true" /> Swap sides
          </button>
        </div>
        <div className="diff-stats" aria-live="polite">
          <span className="diff-pill diff-pill--add">+{diff.stats.added} added</span>
          <span className="diff-pill diff-pill--remove">−{diff.stats.removed} removed</span>
          <span className="diff-pill">{diff.stats.unchanged} unchanged</span>
        </div>
      </div>

      <div className="codec-layout">
        <div className="codec-pane">
          <div className="codec-head">
            <label htmlFor="diff-left" className="field-label">
              Original
            </label>
            <span className="mono muted">{left ? left.split(/\r?\n/).length : 0} lines</span>
          </div>
          <textarea
            id="diff-left"
            className="textarea textarea--code codec-textarea"
            value={left}
            onChange={(event) => setLeft(event.target.value)}
            spellCheck={false}
          />
        </div>
        <div className="codec-pane">
          <div className="codec-head">
            <label htmlFor="diff-right" className="field-label">
              Changed
            </label>
            <span className="mono muted">{right ? right.split(/\r?\n/).length : 0} lines</span>
          </div>
          <textarea
            id="diff-right"
            className="textarea textarea--code codec-textarea"
            value={right}
            onChange={(event) => setRight(event.target.value)}
            spellCheck={false}
          />
        </div>
      </div>

      {diff.error ? (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{diff.error}</span>
        </div>
      ) : (
        <div className="util-pane">
          <div className="util-head">
            <span className="field-label">Line-by-line diff</span>
            <CopyButton text={unifiedDiff(diff.rows)} label="Copy diff" className="btn btn--sm btn--outline" disabled={!diff.rows.length} />
          </div>
          <div className="diff-table" id="diff-output" role="table" aria-label="Line diff">
            {diff.rows.length === 0 ? (
              <div className="util-empty">Paste text on both sides to compare them line by line.</div>
            ) : (
              diff.rows.map((row, index) => {
                if (row.type === 'equal') {
                  return (
                    <div className="diff-row" role="row" key={index}>
                      <span className="diff-no">{row.leftNo ?? ''}</span>
                      <span className="diff-no">{row.rightNo ?? ''}</span>
                      <span className="diff-sign"> </span>
                      <code className="diff-cell">{row.left || ' '}</code>
                    </div>
                  );
                }
                if (row.type === 'remove') {
                  return (
                    <div className="diff-row diff-row--remove" role="row" key={index}>
                      <span className="diff-no">{row.leftNo ?? ''}</span>
                      <span className="diff-no"> </span>
                      <span className="diff-sign">−</span>
                      <code className="diff-cell">{row.left || ' '}</code>
                    </div>
                  );
                }
                return (
                  <div className="diff-row diff-row--add" role="row" key={index}>
                    <span className="diff-no"> </span>
                    <span className="diff-no">{row.rightNo ?? ''}</span>
                    <span className="diff-sign">+</span>
                    <code className="diff-cell">{row.right || ' '}</code>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
      <p className="tool-privacy-line">Differences are computed with a longest-common-subsequence pass, right in your browser.</p>
    </div>
  );
}
