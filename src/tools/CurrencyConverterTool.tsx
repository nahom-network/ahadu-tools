import { useState } from 'react';
import { ArrowLeftRight, Coins, Globe2 } from 'lucide-react';
import { CURRENCIES, convertCurrency } from '../lib/calcTools';

const DEFAULT_RATES = Object.fromEntries(CURRENCIES.map((currency) => [currency.code, currency.perUsd]));

function formatMoney(value: number, code: string): string {
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: code, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${code} ${value.toFixed(2)}`;
  }
}

export default function CurrencyConverterTool() {
  const [amount, setAmount] = useState('100');
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('ETB');
  const [customRate, setCustomRate] = useState('');

  const fromInfo = CURRENCIES.find((currency) => currency.code === from);
  const toInfo = CURRENCIES.find((currency) => currency.code === to);
  const defaultRate = fromInfo && toInfo ? defaultRatesPerUnit(fromInfo.perUsd, toInfo.perUsd) : Number.NaN;
  const activeRate = customRate.trim() ? Number(customRate) : defaultRate;

  const numericAmount = Number(amount);
  const converted =
    Number.isFinite(numericAmount) && Number.isFinite(activeRate) && activeRate > 0
      ? numericAmount * activeRate
      : Number.NaN;

  function swap() {
    setFrom(to);
    setTo(from);
    setCustomRate('');
  }

  return (
    <div className="tool-pad">
      <div className="currency-card">
        <div className="field">
          <label htmlFor="currency-amount" className="field-label">Amount</label>
          <input
            id="currency-amount"
            className="input currency-amount-input"
            type="number"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
        <div className="currency-row">
          <div className="field">
            <label htmlFor="currency-from" className="field-label">From</label>
            <select id="currency-from" className="select" value={from} onChange={(event) => { setFrom(event.target.value); setCustomRate(''); }}>
              {CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code} — {currency.name}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="icon-btn currency-swap" onClick={swap} aria-label="Swap currencies">
            <ArrowLeftRight size={18} aria-hidden="true" />
          </button>
          <div className="field">
            <label htmlFor="currency-to" className="field-label">To</label>
            <select id="currency-to" className="select" value={to} onChange={(event) => { setTo(event.target.value); setCustomRate(''); }}>
              {CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code} — {currency.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="big-result">
        <span className="big-result-label">Converted amount</span>
        <div className="big-result-line">
          <strong id="currency-result">{formatMoney(converted, to)}</strong>
        </div>
        <p>
          1 {from} = {Number.isFinite(activeRate) ? activeRate.toLocaleString('en-US', { maximumFractionDigits: 6 }) : '—'} {to}
          {customRate.trim() ? ' (your custom rate)' : ' (reference rate)'}
        </p>
      </div>

      <div className="util-card">
        <div className="util-card-head">
          <label htmlFor="currency-custom-rate" className="field-label">
            <Coins size={14} aria-hidden="true" /> Override rate (optional)
          </label>
          {customRate.trim() && (
            <button type="button" className="btn-text" onClick={() => setCustomRate('')}>
              Reset to reference
            </button>
          )}
        </div>
        <input
          id="currency-custom-rate"
          className="input input--mono"
          type="number"
          step="any"
          value={customRate}
          onChange={(event) => setCustomRate(event.target.value)}
          placeholder={Number.isFinite(defaultRate) ? `1 ${from} = ${defaultRate.toFixed(4)} ${to}` : '1 from = X to'}
        />
        <p className="field-hint">
          Reference rates come bundled with the app so it works offline. Enter your bank or market rate above for an exact figure.
        </p>
      </div>

      <div className="util-pane">
        <div className="util-head">
          <span className="field-label">
            <Globe2 size={14} aria-hidden="true" /> Quick conversions for {formatMoney(numericAmount || 0, from)}
          </span>
        </div>
        <div className="quick-rates">
          {['USD', 'ETB', 'EUR', 'GBP', 'AED', 'KES', 'CNY', 'JPY'].map((code) => (
            <div className="quick-rate" key={code}>
              <span>{code}</span>
              <strong>{formatMoney(convertCurrency(Number.isFinite(numericAmount) ? numericAmount : 0, from, code, DEFAULT_RATES), code)}</strong>
            </div>
          ))}
        </div>
      </div>
      <p className="tool-privacy-line">Conversions run locally against bundled reference rates — no external request is made.</p>
    </div>
  );
}

function defaultRatesPerUnit(fromPerUsd: number, toPerUsd: number): number {
  return convertCurrency(1, 'USD', 'USD', { USD: 1 }) * (toPerUsd / fromPerUsd);
}
