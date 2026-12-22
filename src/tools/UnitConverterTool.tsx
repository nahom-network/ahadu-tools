import { useMemo, useState } from 'react';
import { ArrowLeftRight, Ruler } from 'lucide-react';
import { UNIT_GROUPS, convertUnit } from '../lib/calcTools';
import type { UnitCategory } from '../lib/calcTools';

const CATEGORY_ORDER: UnitCategory[] = ['length', 'weight', 'temperature', 'area', 'volume', 'speed', 'time', 'data'];

function formatResult(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e12 || abs < 1e-6) return value.toExponential(6);
  return Number(value.toPrecision(10)).toLocaleString('en-US', { maximumFractionDigits: 8 });
}

export default function UnitConverterTool() {
  const [category, setCategory] = useState<UnitCategory>('length');
  const [value, setValue] = useState('1');
  const [from, setFrom] = useState('m');
  const [to, setTo] = useState('ft');

  const group = UNIT_GROUPS[category];
  const numeric = Number(value);
  const result = convertUnit(category, numeric, from, to);

  function changeCategory(next: UnitCategory) {
    const units = UNIT_GROUPS[next].units;
    setCategory(next);
    setFrom(units[0].id);
    setTo(units[Math.min(1, units.length - 1)].id);
  }

  function swap() {
    setFrom(to);
    setTo(from);
  }

  const allValues = useMemo(
    () => group.units.map((unit) => ({ ...unit, value: convertUnit(category, numeric, from, unit.id) })),
    [group, category, numeric, from],
  );

  return (
    <div className="tool-pad">
      <div className="util-pane">
        <span className="field-label">
          <Ruler size={14} aria-hidden="true" /> Category
        </span>
        <div className="chip-row">
          {CATEGORY_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              className={`action-chip${category === key ? ' is-active' : ''}`}
              aria-pressed={category === key}
              onClick={() => changeCategory(key)}
            >
              {UNIT_GROUPS[key].label}
            </button>
          ))}
        </div>
      </div>

      <div className="unit-card">
        <div className="field">
          <label htmlFor="unit-value" className="field-label">Value</label>
          <input
            id="unit-value"
            className="input unit-value-input"
            type="number"
            inputMode="decimal"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </div>
        <div className="unit-row">
          <div className="field">
            <label htmlFor="unit-from" className="field-label">From</label>
            <select id="unit-from" className="select" value={from} onChange={(event) => setFrom(event.target.value)}>
              {group.units.map((unit) => (
                <option key={unit.id} value={unit.id}>{unit.label}</option>
              ))}
            </select>
          </div>
          <button type="button" className="icon-btn currency-swap" onClick={swap} aria-label="Swap units">
            <ArrowLeftRight size={18} aria-hidden="true" />
          </button>
          <div className="field">
            <label htmlFor="unit-to" className="field-label">To</label>
            <select id="unit-to" className="select" value={to} onChange={(event) => setTo(event.target.value)}>
              {group.units.map((unit) => (
                <option key={unit.id} value={unit.id}>{unit.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="big-result">
        <span className="big-result-label">Result</span>
        <div className="big-result-line">
          <strong id="unit-result">{formatResult(result)}</strong>
          <span>{group.units.find((unit) => unit.id === to)?.label}</span>
        </div>
        <p>
          {formatResult(numeric)} {group.units.find((unit) => unit.id === from)?.label} = {formatResult(result)} {group.units.find((unit) => unit.id === to)?.label}
        </p>
      </div>

      <div className="util-pane">
        <div className="util-head">
          <span className="field-label">All {group.label.toLowerCase()} units</span>
        </div>
        <div className="quick-rates">
          {allValues.map((unit) => (
            <button
              key={unit.id}
              type="button"
              className={`quick-rate quick-rate--button${unit.id === to ? ' is-active' : ''}`}
              onClick={() => setTo(unit.id)}
              title={`Use ${unit.label} as output`}
            >
              <span>{unit.label}</span>
              <strong>{formatResult(unit.value)}</strong>
            </button>
          ))}
        </div>
      </div>
      <p className="tool-privacy-line">Exact conversion factors for length, weight, temperature, area, volume, speed, time, and data.</p>
    </div>
  );
}
