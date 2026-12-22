import { useMemo, useState } from 'react';
import { AlertCircle, CalendarClock, Sparkles } from 'lucide-react';
import { describeCron, nextCronRuns } from '../lib/devTools';
import { CopyButton } from '../components/CopyButton';

const PRESETS: Array<{ label: string; expression: string }> = [
  { label: 'Every minute', expression: '* * * * *' },
  { label: 'Every 5 minutes', expression: '*/5 * * * *' },
  { label: 'Hourly', expression: '0 * * * *' },
  { label: 'Daily at 09:00', expression: '0 9 * * *' },
  { label: 'Weekdays at 09:00', expression: '0 9 * * 1-5' },
  { label: 'Monthly on the 1st', expression: '0 0 1 * *' },
  { label: 'Yearly on Jan 1', expression: '0 0 1 1 *' },
];

export default function CronGeneratorTool() {
  const [expression, setExpression] = useState('0 9 * * 1-5');

  const parsed = useMemo(() => {
    if (!expression.trim()) return { error: '', description: '', runs: [] as Date[], normalized: '' };
    try {
      const description = describeCron(expression);
      const runs = nextCronRuns(expression, 5);
      return { error: '', description, runs, normalized: expression.trim().replace(/\s+/g, ' ') };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : 'Could not parse that cron expression.',
        description: '',
        runs: [] as Date[],
        normalized: '',
      };
    }
  }, [expression]);

  return (
    <div className="tool-pad">
      <div className="util-pane">
        <div className="util-head">
          <label htmlFor="cron-input" className="field-label">
            Cron expression (minute hour day month weekday)
          </label>
          <button type="button" className="btn-text" onClick={() => setExpression(PRESETS[4].expression)}>
            <Sparkles size={13} aria-hidden="true" /> Weekday default
          </button>
        </div>
        <input
          id="cron-input"
          className="input input--mono cron-input"
          value={expression}
          onChange={(event) => setExpression(event.target.value)}
          placeholder="*/15 9-17 * * 1-5"
          spellCheck={false}
          aria-describedby="cron-hint"
        />
        <p id="cron-hint" className="field-hint">
          Supports lists (1,15), ranges (1-5), steps (*/10), month names (JAN–DEC), and weekday names (SUN–SAT).
        </p>
      </div>

      {parsed.error ? (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{parsed.error}</span>
        </div>
      ) : (
        <div className="util-card util-card--accent">
          <div className="util-card-head">
            <strong>
              <CalendarClock size={16} aria-hidden="true" /> Schedule in plain English
            </strong>
            <CopyButton text={parsed.normalized} label="Copy expression" className="btn btn--sm btn--outline" disabled={!parsed.normalized} />
          </div>
          <p className="cron-description">{parsed.description}</p>
          <code className="cron-normalized">{parsed.normalized}</code>
        </div>
      )}

      <div className="util-pane">
        <span className="field-label">Quick recipes</span>
        <div className="preset-grid">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className={`preset-card${expression.trim().replace(/\s+/g, ' ') === preset.expression ? ' is-active' : ''}`}
              onClick={() => setExpression(preset.expression)}
            >
              <strong>{preset.label}</strong>
              <code>{preset.expression}</code>
              <span>Use</span>
            </button>
          ))}
        </div>
      </div>

      {!parsed.error && parsed.runs.length > 0 && (
        <div className="util-pane">
          <div className="util-head">
            <span className="field-label">Next 5 runs in your local time</span>
            <span className="mono muted">Computed on-device</span>
          </div>
          <ol className="run-list">
            {parsed.runs.map((run) => (
              <li key={run.getTime()}>
                <span className="run-index">{parsed.runs.indexOf(run) + 1}</span>
                <div>
                  <strong>
                    {run.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                  </strong>
                  <span>
                    {run.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="tool-privacy-line">Paste the expression into cron, systemd, or your scheduler of choice. Five fields are interpreted in local time.</p>
    </div>
  );
}
