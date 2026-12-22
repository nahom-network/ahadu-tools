import { useMemo, useState } from 'react';
import { CalendarPlus, CalendarRange } from 'lucide-react';
import { addDateParts, dateDifference, formatIsoDate, parseIsoDate } from '../lib/calcTools';

export default function DateCalculatorTool() {
  const today = formatIsoDate(new Date());
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [base, setBase] = useState(today);
  const [direction, setDirection] = useState<'add' | 'subtract'>('add');
  const [years, setYears] = useState('0');
  const [months, setMonths] = useState('1');
  const [weeks, setWeeks] = useState('0');
  const [days, setDays] = useState('0');

  const difference = useMemo(() => {
    const a = parseIsoDate(start);
    const b = parseIsoDate(end);
    if (!a || !b) return null;
    return dateDifference(a, b);
  }, [start, end]);

  const adjusted = useMemo(() => {
    const fromDate = parseIsoDate(base);
    if (!fromDate) return null;
    const sign = direction === 'add' ? 1 : -1;
    const result = addDateParts(
      fromDate,
      sign * (Number(years) || 0),
      sign * (Number(months) || 0),
      sign * ((Number(days) || 0) + (Number(weeks) || 0) * 7),
    );
    return result;
  }, [base, direction, years, months, weeks, days]);

  return (
    <div className="tool-pad">
      <div className="util-pane">
        <div className="util-head">
          <span className="field-label">
            <CalendarRange size={14} aria-hidden="true" /> Difference between two dates
          </span>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="date-start" className="field-label">Start date</label>
            <input id="date-start" type="date" className="input" value={start} onChange={(event) => setStart(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="date-end" className="field-label">End date</label>
            <input id="date-end" type="date" className="input" value={end} onChange={(event) => setEnd(event.target.value)} />
          </div>
        </div>
        {difference && (
          <>
            <div className="big-result big-result--compact">
              <span className="big-result-label">{difference.sign >= 0 ? 'From start to end' : 'End is before start'}</span>
              <div className="big-result-line">
                <strong>{difference.years}</strong> <span>years</span>
                <strong>{difference.months}</strong> <span>months</span>
                <strong>{difference.days}</strong> <span>days</span>
              </div>
            </div>
            <div className="stat-grid">
              <div className="stat-card">
                <strong>{difference.totalDays.toLocaleString()}</strong>
                <span>Total days</span>
              </div>
              <div className="stat-card">
                <strong>{difference.totalWeeks.toFixed(1)}</strong>
                <span>Total weeks</span>
              </div>
              <div className="stat-card">
                <strong>{difference.businessDays.toLocaleString()}</strong>
                <span>Weekdays (Mon–Fri)</span>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="util-pane">
        <div className="util-head">
          <span className="field-label">
            <CalendarPlus size={14} aria-hidden="true" /> Add or subtract time
          </span>
          <div className="segmented" role="group" aria-label="Add or subtract">
            <button type="button" aria-pressed={direction === 'add'} onClick={() => setDirection('add')}>Add</button>
            <button type="button" aria-pressed={direction === 'subtract'} onClick={() => setDirection('subtract')}>Subtract</button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="date-base" className="field-label">Starting date</label>
          <input id="date-base" type="date" className="input" value={base} onChange={(event) => setBase(event.target.value)} />
        </div>
        <div className="date-add-grid">
          {[
            ['Years', years, setYears, 'date-add-years'],
            ['Months', months, setMonths, 'date-add-months'],
            ['Weeks', weeks, setWeeks, 'date-add-weeks'],
            ['Days', days, setDays, 'date-add-days'],
          ].map(([label, value, setter, id]) => (
            <div className="field" key={id as string}>
              <label htmlFor={id as string} className="field-label">{label as string}</label>
              <input
                id={id as string}
                type="number"
                className="input"
                value={value as string}
                onChange={(event) => (setter as (next: string) => void)(event.target.value)}
              />
            </div>
          ))}
        </div>
        {adjusted && (
          <div className="big-result">
            <span className="big-result-label">Result date</span>
            <div className="big-result-line">
              <strong id="date-result">{adjusted.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</strong>
            </div>
            <p>{formatIsoDate(adjusted)}</p>
          </div>
        )}
      </div>
      <p className="tool-privacy-line">Calendar arithmetic runs locally, including leap years and month-end clamping.</p>
    </div>
  );
}
