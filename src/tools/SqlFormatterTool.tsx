import { useMemo, useState } from 'react';
import { Eraser, Sparkles } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { formatSql } from '../lib/devTools';

const SAMPLE_SQL = `select u.id, u.name, count(o.id) as orders, sum(o.total) as spent from users u left join orders o on o.user_id = u.id where u.active = true and o.created_at >= '2026-01-01' group by u.id, u.name having count(o.id) > 2 order by spent desc limit 20;`;

export default function SqlFormatterTool() {
  const [sql, setSql] = useState(SAMPLE_SQL);
  const formatted = useMemo(() => formatSql(sql), [sql]);

  return (
    <div className="tool-pad">
      <div className="codec-head">
        <label htmlFor="sql-input" className="field-label">
          SQL query
        </label>
        <div className="inline-actions">
          <button type="button" className="btn btn--outline btn--sm" onClick={() => setSql(SAMPLE_SQL)}>
            <Sparkles size={14} aria-hidden="true" /> Sample
          </button>
          <button type="button" className="btn btn--outline btn--sm" onClick={() => setSql('')} disabled={!sql}>
            <Eraser size={14} aria-hidden="true" /> Clear
          </button>
        </div>
      </div>
      <div className="codec-layout">
        <div className="codec-pane">
          <div className="codec-head">
            <strong>Input</strong>
            <span className="mono muted">{sql.length} chars</span>
          </div>
          <textarea
            id="sql-input"
            className="textarea textarea--code codec-textarea"
            value={sql}
            onChange={(event) => setSql(event.target.value)}
            placeholder="SELECT id, name FROM users WHERE active = true;"
            spellCheck={false}
          />
        </div>
        <div className="codec-pane codec-pane--output">
          <div className="codec-head">
            <strong>Formatted SQL</strong>
            <CopyButton text={formatted} label="Copy SQL" className="btn btn--sm btn--outline" disabled={!formatted} />
          </div>
          <pre id="sql-output" className="code-block code-block--scroll sql-output" tabIndex={0}>
            <code>{formatted || '-- Formatted SQL appears here'}</code>
          </pre>
        </div>
      </div>
      <p className="tool-privacy-line">Keywords are uppercased and major clauses put on their own lines. Comments and quoted strings are left untouched.</p>
    </div>
  );
}
