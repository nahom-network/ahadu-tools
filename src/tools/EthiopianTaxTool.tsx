import { useMemo, useState } from 'react';
import { Building2, Calculator, Landmark, ReceiptText, TrendingUp } from 'lucide-react';
import {
  ETHIOPIAN_MONTHLY_BRACKETS,
  ethiopianCorporateTax,
  ethiopianPayroll,
} from '../lib/calcTools';

function birr(value: number): string {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

export default function EthiopianTaxTool() {
  const [gross, setGross] = useState('30000');
  const [basic, setBasic] = useState('30000');
  const [profit, setProfit] = useState('500000');
  const [turnover, setTurnover] = useState('800000');
  const [amount, setAmount] = useState('100000');

  const payroll = useMemo(() => {
    const grossValue = Number(gross);
    const basicValue = Number(basic) || grossValue;
    if (!Number.isFinite(grossValue) || grossValue < 0) return null;
    return ethiopianPayroll(grossValue, basicValue);
  }, [gross, basic]);

  const corporate = useMemo(() => {
    const profitValue = Number(profit);
    const turnoverValue = Number(turnover);
    if (!Number.isFinite(profitValue) || !Number.isFinite(turnoverValue)) return null;
    return ethiopianCorporateTax(profitValue, turnoverValue);
  }, [profit, turnover]);

  const numericAmount = Number(amount);
  const flatTax = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount * 0.15 : 0;
  const vat = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount * 0.15 : 0;

  return (
    <div className="tool-pad">
      <div className="tax-banner">
        <span className="tag tag--lime">Income Tax Proclamation (Amendment) No. 1395/2025</span>
        <h3>Ethiopian tax calculator</h3>
        <p>
          Monthly PAYE brackets, pension contributions, corporate tax with the 2.5% minimum alternative tax, VAT, and
          flat 15% capital gains / dividend withholding — all calculated on-device.
        </p>
      </div>

      <div className="util-card">
        <div className="util-card-head">
          <strong>
            <Calculator size={16} aria-hidden="true" /> Monthly employment income (PAYE)
          </strong>
          <span className="mono muted">ETB</span>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="tax-gross" className="field-label">Gross monthly salary</label>
            <input id="tax-gross" className="input" type="number" min="0" value={gross} onChange={(event) => setGross(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="tax-basic" className="field-label">Basic salary (pension base)</label>
            <input id="tax-basic" className="input" type="number" min="0" value={basic} onChange={(event) => setBasic(event.target.value)} />
          </div>
        </div>

        {payroll && (
          <>
            <div className="stat-grid">
              <div className="stat-card">
                <strong>{birr(payroll.taxable)}</strong>
                <span>Taxable income</span>
              </div>
              <div className="stat-card stat-card--accent">
                <strong id="tax-employment-result">{birr(payroll.tax)}</strong>
                <span>Monthly income tax</span>
              </div>
              <div className="stat-card">
                <strong>{birr(payroll.pensionEmployee)}</strong>
                <span>Employee pension (7%)</span>
              </div>
              <div className="stat-card">
                <strong>{birr(payroll.pensionEmployer)}</strong>
                <span>Employer pension (11%)</span>
              </div>
              <div className="stat-card stat-card--dark">
                <strong>{birr(payroll.net)}</strong>
                <span>Net pay</span>
              </div>
              <div className="stat-card">
                <strong>{birr(payroll.employerCost)}</strong>
                <span>Total employer cost</span>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Bracket (ETB)</th>
                    <th>Rate</th>
                    <th>Taxed amount</th>
                    <th>Tax</th>
                  </tr>
                </thead>
                <tbody>
                  {payroll.breakdown.map((row) => (
                    <tr key={row.bracket}>
                      <td>{row.bracket}</td>
                      <td>{Math.round(row.rate * 100)}%</td>
                      <td>{birr(row.taxable)}</td>
                      <td>{birr(row.tax)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="field-hint">
              Pension is deducted before PAYE: 7% employee / 11% employer on basic salary. Effective tax rate on gross: {payroll.effectiveRate.toFixed(1)}%.
            </p>
          </>
        )}
      </div>

      <div className="util-grid">
        <div className="util-card">
          <div className="util-card-head">
            <strong>
              <Building2 size={16} aria-hidden="true" /> Corporate income tax
            </strong>
            <span className="tag">30% / 2.5% floor</span>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="tax-profit" className="field-label">Assessable profit</label>
              <input id="tax-profit" className="input" type="number" min="0" value={profit} onChange={(event) => setProfit(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="tax-turnover" className="field-label">Turnover</label>
              <input id="tax-turnover" className="input" type="number" min="0" value={turnover} onChange={(event) => setTurnover(event.target.value)} />
            </div>
          </div>
          {corporate && (
            <div className="result-grid">
              <div className="result-row">
                <span className="result-label">30% of profit</span>
                <code>{birr(corporate.standard)} ETB</code>
              </div>
              <div className="result-row">
                <span className="result-label">2.5% of turnover</span>
                <code>{birr(corporate.minimum)} ETB</code>
              </div>
              <div className="result-row result-row--accent">
                <span className="result-label">Corporate tax due</span>
                <code>{birr(corporate.tax)} ETB</code>
              </div>
              <p className="field-hint">
                {corporate.usedMinimum
                  ? 'The 2.5% minimum alternative tax is higher than the standard 30% profit tax here (subject to statutory exemptions).'
                  : 'The standard 30% rate on assessable profit is higher than the 2.5% turnover floor.'}
              </p>
            </div>
          )}
        </div>

        <div className="util-card">
          <div className="util-card-head">
            <strong>
              <ReceiptText size={16} aria-hidden="true" /> VAT &amp; 15% taxes
            </strong>
            <span className="tag">15% standard</span>
          </div>
          <div className="field">
            <label htmlFor="tax-amount" className="field-label">Taxable amount (ETB)</label>
            <input id="tax-amount" className="input" type="number" min="0" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div className="result-grid">
            <div className="result-row">
              <span className="result-label">VAT (15%)</span>
              <code>{birr(vat)} ETB</code>
            </div>
            <div className="result-row">
              <span className="result-label">Capital gains / dividend (15%)</span>
              <code>{birr(flatTax)} ETB</code>
            </div>
            <div className="result-row">
              <span className="result-label">Amount incl. VAT</span>
              <code>{birr((Number.isFinite(numericAmount) ? numericAmount : 0) + vat)} ETB</code>
            </div>
          </div>
          <p className="field-hint">
            VAT registration threshold: ETB 2 million over 12 months. Reverse VAT applies to imported services.
          </p>
        </div>
      </div>

      <div className="util-card">
        <div className="util-card-head">
          <strong>
            <Landmark size={16} aria-hidden="true" /> Monthly employment tax brackets
          </strong>
          <span className="mono muted">Progressive — marginal rates</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Monthly taxable income (ETB)</th>
                <th>Rate</th>
                <th>Tax on slice (approximate)</th>
              </tr>
            </thead>
            <tbody>
              {ETHIOPIAN_MONTHLY_BRACKETS.map((bracket, index) => {
                const lower = index === 0 ? 0 : ETHIOPIAN_MONTHLY_BRACKETS[index - 1].upTo;
                return (
                  <tr key={bracket.upTo}>
                    <td>
                      {bracket.upTo === Infinity
                        ? `Over ${lower.toLocaleString('en-US')}`
                        : `${index === 0 ? '0' : (lower + 1).toLocaleString('en-US')} – ${bracket.upTo.toLocaleString('en-US')}`}
                    </td>
                    <td>{Math.round(bracket.rate * 100)}%</td>
                    <td>
                      {bracket.upTo === Infinity
                        ? '35% of the excess'
                        : `${birr((bracket.upTo - lower) * bracket.rate)} ETB max`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="util-meta-line">
          <TrendingUp size={14} aria-hidden="true" />
          Residents are taxed on worldwide income; non-residents on Ethiopian-sourced income. Figures are guidance, not tax advice.
        </div>
      </div>
    </div>
  );
}
