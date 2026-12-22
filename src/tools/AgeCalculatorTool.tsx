import { useMemo, useState } from 'react';
import { Cake, CalendarDays, PartyPopper } from 'lucide-react';
import { exactAge, formatIsoDate, parseIsoDate } from '../lib/calcTools';

export default function AgeCalculatorTool() {
  const today = formatIsoDate(new Date());
  const [birthValue, setBirthValue] = useState('1995-07-12');
  const [asOfValue, setAsOfValue] = useState(today);

  const result = useMemo(() => {
    const birth = parseIsoDate(birthValue);
    const asOf = parseIsoDate(asOfValue);
    if (!birth) return { error: 'Enter a valid birth date.' };
    if (!asOf) return { error: 'Enter a valid “as of” date.' };
    const age = exactAge(birth, asOf);
    if (!age) return { error: 'The “as of” date must be on or after the birth date.' };
    return {
      error: '',
      age,
      birthLabel: birth.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
    };
  }, [birthValue, asOfValue]);

  return (
    <div className="tool-pad">
      <div className="form-grid">
        <div className="field">
          <label htmlFor="age-birth" className="field-label">
            <Cake size={14} aria-hidden="true" /> Date of birth
          </label>
          <input id="age-birth" type="date" className="input" value={birthValue} onChange={(event) => setBirthValue(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="age-asof" className="field-label">
            <CalendarDays size={14} aria-hidden="true" /> Calculate age as of
          </label>
          <input id="age-asof" type="date" className="input" value={asOfValue} onChange={(event) => setAsOfValue(event.target.value)} />
        </div>
      </div>

      {result.error ? (
        <div className="alert" role="alert">{result.error}</div>
      ) : result.age ? (
        <>
          <div className="big-result">
            <span className="big-result-label">Exact age</span>
            <div className="big-result-line">
              <strong id="age-result">{result.age.years}</strong> <span>years</span>
              <strong>{result.age.months}</strong> <span>months</span>
              <strong>{result.age.days}</strong> <span>days</span>
            </div>
            <p>Born {result.birthLabel}.</p>
          </div>
          <div className="stat-grid">
            <div className="stat-card">
              <strong>{result.age.totalDays.toLocaleString()}</strong>
              <span>Total days</span>
            </div>
            <div className="stat-card">
              <strong>{result.age.totalWeeks.toFixed(1)}</strong>
              <span>Total weeks</span>
            </div>
            <div className="stat-card">
              <strong>{(result.age.totalDays * 24).toLocaleString()}</strong>
              <span>Total hours</span>
            </div>
            <div className="stat-card stat-card--accent">
              <strong>
                <PartyPopper size={17} aria-hidden="true" /> {result.age.daysToBirthday === 0 ? 'Today!' : result.age.daysToBirthday}
              </strong>
              <span>
                {result.age.daysToBirthday === 0
                  ? 'Happy birthday'
                  : `day${result.age.daysToBirthday === 1 ? '' : 's'} to next birthday (${result.age.nextBirthday.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`}
              </span>
            </div>
          </div>
        </>
      ) : null}
      <p className="tool-privacy-line">Dates are compared using calendar months and leap years on your device.</p>
    </div>
  );
}
