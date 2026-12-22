import { useMemo, useState } from 'react';
import { Landmark, PiggyBank } from 'lucide-react';
import { loanSummary } from '../lib/calcTools';

function money(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export default function LoanCalculatorTool() {
  const [principal, setPrincipal] = useState('250000');
  const [rate, setRate] = useState('12.5');
  const [years, setYears] = useState('5');
  const [currency, setCurrency] = useState('ETB');
  const [showSchedule, setShowSchedule] = useState(false);

  const summary = useMemo(() => {
    const p = Number(principal);
    const r = Number(rate);
    const y = Number(years);
    if (!Number.isFinite(p) || !Number.isFinite(r) || !Number.isFinite(y) || p <= 0 || r < 0 || y <= 0) return null;
    if (y > 50) return null;
    return loanSummary(p, r, y);
  }, [principal, rate, years]);

  return (
    <div className="tool-pad">
      <div className="form-grid form-grid--3">
        <div className="field">
          <label htmlFor="loan-principal" className="field-label">
            Loan amount
          </label>
          <input id="loan-principal" className="input" type="number" min="0" value={principal} onChange={(event) => setPrincipal(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="loan-rate" className="field-label">
            Annual interest rate (%)
          </label>
          <input id="loan-rate" className="input" type="number" min="0" step="0.01" value={rate} onChange={(event) => setRate(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="loan-years" className="field-label">
            Term (years)
          </label>
          <input id="loan-years" className="input" type="number" min="0.5" step="0.5" value={years} onChange={(event) => setYears(event.target.value)} />
        </div>
      </div>
      <div className="field loan-currency">
        <label htmlFor="loan-currency" className="field-label">Currency</label>
        <select id="loan-currency" className="select" value={currency} onChange={(event) => setCurrency(event.target.value)}>
          {['ETB', 'USD', 'EUR', 'GBP', 'KES', 'AED', 'CAD'].map((code) => (
            <option key={code} value={code}>{code}</option>
          ))}
        </select>
      </div>

      {summary ? (
        <>
          <div className="big-result">
            <span className="big-result-label">Monthly payment</span>
            <div className="big-result-line">
              <strong id="loan-payment">{money(summary.payment, currency)}</strong>
            </div>
            <p>
              {summary.months} monthly payments of {money(summary.payment, currency)}.
            </p>
          </div>
          <div className="stat-grid">
            <div className="stat-card">
              <strong>{money(summary.totalPaid, currency)}</strong>
              <span>Total paid</span>
            </div>
            <div className="stat-card">
              <strong>{money(summary.totalInterest, currency)}</strong>
              <span>Total interest</span>
            </div>
            <div className="stat-card">
              <strong>{money(Number(principal), currency)}</strong>
              <span>Principal</span>
            </div>
            <div className="stat-card stat-card--accent">
              <strong>{((summary.totalInterest / Number(principal)) * 100).toFixed(1)}%</strong>
              <span>Interest over principal</span>
            </div>
          </div>

          <div className="util-card">
            <div className="util-card-head">
              <strong>
                <PiggyBank size={15} aria-hidden="true" /> Amortisation schedule
              </strong>
              <button type="button" className="btn btn--sm btn--outline" onClick={() => setShowSchedule((value) => !value)}>
                {showSchedule ? 'Hide schedule' : 'Show schedule'}
              </button>
            </div>
            {showSchedule && (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>Payment</th>
                      <th>Interest</th>
                      <th>Principal</th>
                      <th>Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.schedule.map((row) => (
                      <tr key={row.month}>
                        <td>{row.month}</td>
                        <td>{money(row.payment, currency)}</td>
                        <td>{money(row.interest, currency)}</td>
                        <td>{money(row.principal, currency)}</td>
                        <td>{money(row.balance, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="util-empty">
          <Landmark size={16} aria-hidden="true" /> Enter a positive amount, rate, and term under 50 years.
        </div>
      )}
      <p className="tool-privacy-line">Uses the standard reducing-balance annuity formula. Figures are estimates; check your lender’s fees and rounding.</p>
    </div>
  );
}
