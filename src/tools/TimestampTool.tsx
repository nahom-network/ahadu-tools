import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarDays, Clock, RefreshCw } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { formatTimestampDate, parseUnixInput } from '../lib/devTools';
import { formatIsoDate } from '../lib/calcTools';

export default function TimestampTool() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [input, setInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [dateInput, setDateInput] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const parsed = useMemo(() => parseUnixInput(input), [input]);
  const formatted = useMemo(() => (parsed ? formatTimestampDate(parsed.date) : null), [parsed]);

  const dateAsTimestamp = useMemo(() => {
    if (!dateInput) return null;
    const date = new Date(dateInput);
    if (Number.isNaN(date.getTime())) return null;
    return {
      seconds: Math.floor(date.getTime() / 1000),
      millis: date.getTime(),
      date,
    };
  }, [dateInput]);

  return (
    <div className="tool-pad">
      <div className="now-strip">
        <div>
          <span className="field-label">Right now</span>
          <strong className="now-value">{now}</strong>
          <span className="mono muted">{formatTimestampDate(new Date(now * 1000)).utc}</span>
        </div>
        <button
          type="button"
          className="btn btn--outline btn--sm"
          onClick={() => {
            const fresh = Math.floor(Date.now() / 1000);
            setNow(fresh);
            setInput(String(fresh));
          }}
        >
          <RefreshCw size={14} aria-hidden="true" /> Use current time
        </button>
      </div>

      <div className="util-pane">
        <div className="util-head">
          <label htmlFor="timestamp-input" className="field-label">
            Unix timestamp
          </label>
          <div className="inline-actions">
            <button type="button" className="btn-text" onClick={() => setInput(String(Math.floor(Date.now() * 1000)))}>
              Milliseconds
            </button>
            <button type="button" className="btn-text" onClick={() => setInput(String(Math.floor(Date.now() / 1000)))}>
              Seconds
            </button>
          </div>
        </div>
        <input
          id="timestamp-input"
          className="input input--mono"
          value={input}
          onChange={(event) => setInput(event.target.value.replace(/[^\d.-]/g, ''))}
          placeholder="1760000000"
          inputMode="numeric"
          spellCheck={false}
        />
        {!parsed && input.trim() && (
          <div className="alert" role="alert">
            <AlertCircle size={17} aria-hidden="true" />
            <span>Enter a numeric Unix timestamp in seconds or milliseconds.</span>
          </div>
        )}
        {parsed && formatted && (
          <>
            <div className="timestamp-unit-line">
              <span className="tag tag--lime">
                <Clock size={12} aria-hidden="true" /> Detected {parsed.unit === 'ms' ? 'milliseconds' : 'seconds'}
              </span>
              <span className="muted">{formatted.relative}</span>
            </div>
            <div className="result-grid">
              {[
                ['ISO 8601', formatted.iso],
                ['UTC', formatted.utc],
                ['Local time', formatted.local],
              ].map(([label, value]) => (
                <div className="result-row" key={label}>
                  <span className="result-label">{label}</span>
                  <code>{value}</code>
                  <CopyButton text={value} iconOnly label={`Copy ${label}`} className="btn btn--sm btn--outline" />
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="util-pane">
        <div className="util-head">
          <label htmlFor="timestamp-date" className="field-label">
            <CalendarDays size={14} aria-hidden="true" /> Date → timestamp
          </label>
          {dateInput && (
            <button type="button" className="btn-text" onClick={() => setDateInput('')}>
              Clear
            </button>
          )}
        </div>
        <input
          id="timestamp-date"
          type="datetime-local"
          className="input"
          value={dateInput}
          onChange={(event) => setDateInput(event.target.value)}
        />
        {dateAsTimestamp && (
          <div className="result-grid">
            <div className="result-row">
              <span className="result-label">Seconds</span>
              <code>{dateAsTimestamp.seconds}</code>
              <CopyButton text={String(dateAsTimestamp.seconds)} iconOnly label="Copy seconds" className="btn btn--sm btn--outline" />
            </div>
            <div className="result-row">
              <span className="result-label">Milliseconds</span>
              <code>{dateAsTimestamp.millis}</code>
              <CopyButton text={String(dateAsTimestamp.millis)} iconOnly label="Copy milliseconds" className="btn btn--sm btn--outline" />
            </div>
            <div className="result-row">
              <span className="result-label">Date</span>
              <code>{formatIsoDate(dateAsTimestamp.date)}</code>
            </div>
          </div>
        )}
      </div>
      <p className="tool-privacy-line">Timestamps are converted with your device clock and timezone — no server round-trip.</p>
    </div>
  );
}
