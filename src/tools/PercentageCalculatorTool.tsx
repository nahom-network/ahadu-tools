import { useState } from 'react';
import { Percent } from 'lucide-react';
import { percentChange, percentOf, whatPercent } from '../lib/calcTools';

function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);
}

export default function PercentageCalculatorTool() {
  const [pct, setPct] = useState('15');
  const [ofValue, setOfValue] = useState('2400');
  const [part, setPart] = useState('45');
  const [whole, setWhole] = useState('180');
  const [from, setFrom] = useState('120');
  const [to, setTo] = useState('150');

  const pctNum = Number(pct);
  const ofNum = Number(ofValue);
  const partNum = Number(part);
  const wholeNum = Number(whole);
  const fromNum = Number(from);
  const toNum = Number(to);

  const first = Number.isFinite(pctNum) && Number.isFinite(ofNum) ? percentOf(pctNum, ofNum) : Number.NaN;
  const second = Number.isFinite(partNum) && Number.isFinite(wholeNum) ? whatPercent(partNum, wholeNum) : Number.NaN;
  const third = Number.isFinite(fromNum) && Number.isFinite(toNum) ? percentChange(fromNum, toNum) : Number.NaN;

  return (
    <div className="tool-pad">
      <div className="calc-stack">
        <div className="calc-card">
          <div className="calc-card-head">
            <span className="calc-badge">
              <Percent size={14} aria-hidden="true" /> 01
            </span>
            <h3>What is X% of Y?</h3>
          </div>
          <div className="calc-row">
            <label className="field">
              <span className="field-label">Percentage</span>
              <input id="pct-of-percent" className="input" type="number" value={pct} onChange={(event) => setPct(event.target.value)} />
            </label>
            <span className="calc-word">% of</span>
            <label className="field">
              <span className="field-label">Value</span>
              <input id="pct-of-value" className="input" type="number" value={ofValue} onChange={(event) => setOfValue(event.target.value)} />
            </label>
          </div>
          <div className="calc-result">
            <span>Result</span>
            <strong id="pct-of-result">{formatNumber(first)}</strong>
          </div>
        </div>

        <div className="calc-card">
          <div className="calc-card-head">
            <span className="calc-badge">
              <Percent size={14} aria-hidden="true" /> 02
            </span>
            <h3>X is what percent of Y?</h3>
          </div>
          <div className="calc-row">
            <label className="field">
              <span className="field-label">Part</span>
              <input id="pct-part" className="input" type="number" value={part} onChange={(event) => setPart(event.target.value)} />
            </label>
            <span className="calc-word">out of</span>
            <label className="field">
              <span className="field-label">Whole</span>
              <input id="pct-whole" className="input" type="number" value={whole} onChange={(event) => setWhole(event.target.value)} />
            </label>
          </div>
          <div className="calc-result">
            <span>Result</span>
            <strong id="pct-whole-result">{formatNumber(second)}%</strong>
          </div>
        </div>

        <div className="calc-card">
          <div className="calc-card-head">
            <span className="calc-badge">
              <Percent size={14} aria-hidden="true" /> 03
            </span>
            <h3>Percentage change</h3>
          </div>
          <div className="calc-row">
            <label className="field">
              <span className="field-label">From</span>
              <input id="pct-from" className="input" type="number" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <span className="calc-word">to</span>
            <label className="field">
              <span className="field-label">To</span>
              <input id="pct-to" className="input" type="number" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
          </div>
          <div className="calc-result">
            <span>{third >= 0 ? 'Increase' : 'Decrease'}</span>
            <strong id="pct-change-result">{Number.isFinite(third) ? `${formatNumber(Math.abs(third))}%` : '—'}</strong>
          </div>
        </div>
      </div>
      <p className="tool-privacy-line">All four answers update live as you type — no formulas to remember.</p>
    </div>
  );
}
