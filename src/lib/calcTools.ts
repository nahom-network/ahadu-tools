/* Everyday calculators: percentages, dates, loans, Ethiopian tax, units, colour
   conversion and offline reference currency rates. */

import { hexToRgb, hslToHex, normalizeHex, rgbToHex, rgbToHsl } from './color';
import type { HSL, RGB } from './color';

// ------------------------------- Percentages -------------------------------

export function percentOf(percent: number, value: number): number {
  return (percent / 100) * value;
}

export function whatPercent(part: number, whole: number): number {
  if (whole === 0) return Number.NaN;
  return (part / whole) * 100;
}

export function percentChange(from: number, to: number): number {
  if (from === 0) return Number.NaN;
  return ((to - from) / Math.abs(from)) * 100;
}

// ---------------------------------- Loans ----------------------------------

export interface LoanSummary {
  payment: number;
  totalPaid: number;
  totalInterest: number;
  months: number;
  schedule: Array<{ month: number; payment: number; interest: number; principal: number; balance: number }>;
}

export function loanSummary(principal: number, annualRate: number, years: number): LoanSummary {
  const months = Math.max(1, Math.round(years * 12));
  const monthlyRate = annualRate / 100 / 12;
  let payment: number;
  if (monthlyRate === 0) {
    payment = principal / months;
  } else {
    payment = (principal * monthlyRate) / (1 - (1 + monthlyRate) ** -months);
  }
  const schedule: LoanSummary['schedule'] = [];
  let balance = principal;
  let totalInterest = 0;
  for (let month = 1; month <= months; month += 1) {
    const interest = balance * monthlyRate;
    const principalPart = Math.min(balance, payment - interest);
    balance = Math.max(0, balance - principalPart);
    totalInterest += interest;
    schedule.push({ month, payment: principalPart + interest, interest, principal: principalPart, balance });
  }
  return {
    payment,
    totalPaid: payment * months,
    totalInterest,
    months,
    schedule,
  };
}

// ----------------------------------- Dates ---------------------------------

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function exactAge(birth: Date, asOf: Date) {
  const from = startOfDay(birth);
  const to = startOfDay(asOf);
  if (from > to) return null;
  let years = to.getFullYear() - from.getFullYear();
  let months = to.getMonth() - from.getMonth();
  let days = to.getDate() - from.getDate();
  if (days < 0) {
    months -= 1;
    const previousMonthDays = new Date(to.getFullYear(), to.getMonth(), 0).getDate();
    days += previousMonthDays;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  let nextBirthday = new Date(to.getFullYear(), from.getMonth(), from.getDate());
  if (nextBirthday < to) nextBirthday = new Date(to.getFullYear() + 1, from.getMonth(), from.getDate());
  const daysToBirthday = Math.round((startOfDay(nextBirthday).getTime() - to.getTime()) / 86400000);
  const totalDays = Math.round((to.getTime() - from.getTime()) / 86400000);
  return { years, months, days, totalDays, totalWeeks: totalDays / 7, daysToBirthday, nextBirthday };
}

export function addMonthsSafe(date: Date, months: number): Date {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
}

export function addDateParts(date: Date, years: number, months: number, days: number): Date {
  const result = new Date(date);
  result.setFullYear(result.getFullYear() + years);
  const withMonths = addMonthsSafe(result, months);
  withMonths.setDate(withMonths.getDate() + days);
  return withMonths;
}

export function dateDifference(from: Date, to: Date) {
  const start = startOfDay(from);
  const end = startOfDay(to);
  const sign = end >= start ? 1 : -1;
  const [a, b] = end >= start ? [start, end] : [end, start];
  const age = exactAge(a, b);
  let businessDays = 0;
  const cursor = new Date(a);
  while (cursor < b) {
    cursor.setDate(cursor.getDate() + 1);
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) businessDays += 1;
  }
  const totalDays = Math.round((b.getTime() - a.getTime()) / 86400000);
  return {
    sign,
    years: age?.years ?? 0,
    months: age?.months ?? 0,
    days: age?.days ?? 0,
    totalDays: totalDays * sign,
    totalWeeks: (totalDays / 7) * sign,
    businessDays: businessDays * sign,
  };
}

// ---------------------------- Ethiopian tax rules --------------------------
// Income Tax Proclamation (Amendment) No. 1395/2025 — monthly employment rates.

export const ETHIOPIAN_MONTHLY_BRACKETS = [
  { upTo: 2000, rate: 0 },
  { upTo: 4000, rate: 0.15 },
  { upTo: 7000, rate: 0.2 },
  { upTo: 10000, rate: 0.25 },
  { upTo: 14000, rate: 0.3 },
  { upTo: Infinity, rate: 0.35 },
] as const;

export function ethiopianEmploymentTax(taxableMonthly: number): { tax: number; breakdown: Array<{ bracket: string; rate: number; taxable: number; tax: number }> } {
  if (!Number.isFinite(taxableMonthly) || taxableMonthly <= 0) return { tax: 0, breakdown: [] };
  let remaining = taxableMonthly;
  let lower = 0;
  let tax = 0;
  const breakdown: Array<{ bracket: string; rate: number; taxable: number; tax: number }> = [];
  for (const bracket of ETHIOPIAN_MONTHLY_BRACKETS) {
    const width = bracket.upTo === Infinity ? remaining : bracket.upTo - lower;
    const taxable = Math.min(remaining, width);
    if (taxable > 0) {
      const sliceTax = taxable * bracket.rate;
      tax += sliceTax;
      breakdown.push({
        bracket: bracket.upTo === Infinity ? `Over ${lower.toLocaleString('en-US')}` : `${(lower + 1).toLocaleString('en-US')} – ${bracket.upTo.toLocaleString('en-US')}`,
        rate: bracket.rate,
        taxable,
        tax: sliceTax,
      });
      remaining -= taxable;
    }
    lower = bracket.upTo;
    if (remaining <= 0) break;
  }
  return { tax, breakdown };
}

export function ethiopianPayroll(grossMonthly: number, basicMonthly = grossMonthly) {
  const basic = Math.max(0, Math.min(basicMonthly, grossMonthly));
  const pensionEmployee = basic * 0.07;
  const pensionEmployer = basic * 0.11;
  const taxable = Math.max(0, grossMonthly - pensionEmployee);
  const { tax, breakdown } = ethiopianEmploymentTax(taxable);
  return {
    gross: grossMonthly,
    basic,
    pensionEmployee,
    pensionEmployer,
    taxable,
    tax,
    net: grossMonthly - pensionEmployee - tax,
    employerCost: grossMonthly + pensionEmployer,
    effectiveRate: grossMonthly > 0 ? (tax / grossMonthly) * 100 : 0,
    breakdown,
  };
}

export function ethiopianCorporateTax(profit: number, turnover: number) {
  const standard = Math.max(0, profit) * 0.3;
  const minimum = Math.max(0, turnover) * 0.025;
  const tax = Math.max(standard, minimum);
  return { standard, minimum, tax, usedMinimum: minimum > standard };
}

// ----------------------------- Unit conversion -----------------------------

export type UnitCategory = 'length' | 'weight' | 'temperature' | 'area' | 'volume' | 'speed' | 'time' | 'data';

export interface UnitDef {
  id: string;
  label: string;
  toBase: number;
}

export const UNIT_GROUPS: Record<UnitCategory, { label: string; units: UnitDef[] }> = {
  length: {
    label: 'Length',
    units: [
      { id: 'mm', label: 'Millimetre (mm)', toBase: 0.001 },
      { id: 'cm', label: 'Centimetre (cm)', toBase: 0.01 },
      { id: 'm', label: 'Metre (m)', toBase: 1 },
      { id: 'km', label: 'Kilometre (km)', toBase: 1000 },
      { id: 'in', label: 'Inch (in)', toBase: 0.0254 },
      { id: 'ft', label: 'Foot (ft)', toBase: 0.3048 },
      { id: 'yd', label: 'Yard (yd)', toBase: 0.9144 },
      { id: 'mi', label: 'Mile (mi)', toBase: 1609.344 },
    ],
  },
  weight: {
    label: 'Weight',
    units: [
      { id: 'mg', label: 'Milligram (mg)', toBase: 0.000001 },
      { id: 'g', label: 'Gram (g)', toBase: 0.001 },
      { id: 'kg', label: 'Kilogram (kg)', toBase: 1 },
      { id: 'tonne', label: 'Metric tonne (t)', toBase: 1000 },
      { id: 'oz', label: 'Ounce (oz)', toBase: 0.028349523125 },
      { id: 'lb', label: 'Pound (lb)', toBase: 0.45359237 },
      { id: 'stone', label: 'Stone (st)', toBase: 6.35029318 },
    ],
  },
  temperature: {
    label: 'Temperature',
    units: [
      { id: 'c', label: 'Celsius (°C)', toBase: 1 },
      { id: 'f', label: 'Fahrenheit (°F)', toBase: 1 },
      { id: 'k', label: 'Kelvin (K)', toBase: 1 },
    ],
  },
  area: {
    label: 'Area',
    units: [
      { id: 'cm2', label: 'Square centimetre (cm²)', toBase: 0.0001 },
      { id: 'm2', label: 'Square metre (m²)', toBase: 1 },
      { id: 'km2', label: 'Square kilometre (km²)', toBase: 1_000_000 },
      { id: 'hectare', label: 'Hectare (ha)', toBase: 10_000 },
      { id: 'sqft', label: 'Square foot (ft²)', toBase: 0.09290304 },
      { id: 'acre', label: 'Acre', toBase: 4046.8564224 },
    ],
  },
  volume: {
    label: 'Volume',
    units: [
      { id: 'ml', label: 'Millilitre (ml)', toBase: 0.001 },
      { id: 'l', label: 'Litre (L)', toBase: 1 },
      { id: 'm3', label: 'Cubic metre (m³)', toBase: 1000 },
      { id: 'tsp', label: 'Teaspoon (US)', toBase: 0.00492892 },
      { id: 'tbsp', label: 'Tablespoon (US)', toBase: 0.0147868 },
      { id: 'cup', label: 'Cup (US)', toBase: 0.236588 },
      { id: 'gal', label: 'Gallon (US)', toBase: 3.78541 },
    ],
  },
  speed: {
    label: 'Speed',
    units: [
      { id: 'mps', label: 'Metre / second (m/s)', toBase: 1 },
      { id: 'kmh', label: 'Kilometre / hour (km/h)', toBase: 0.2777777778 },
      { id: 'mph', label: 'Mile / hour (mph)', toBase: 0.44704 },
      { id: 'knot', label: 'Knot (kn)', toBase: 0.5144444444 },
    ],
  },
  time: {
    label: 'Time',
    units: [
      { id: 'ms', label: 'Millisecond (ms)', toBase: 0.001 },
      { id: 's', label: 'Second (s)', toBase: 1 },
      { id: 'min', label: 'Minute (min)', toBase: 60 },
      { id: 'h', label: 'Hour (h)', toBase: 3600 },
      { id: 'day', label: 'Day', toBase: 86400 },
      { id: 'week', label: 'Week', toBase: 604800 },
    ],
  },
  data: {
    label: 'Digital data',
    units: [
      { id: 'B', label: 'Byte (B)', toBase: 1 },
      { id: 'KB', label: 'Kilobyte (KB, 1024 B)', toBase: 1024 },
      { id: 'MB', label: 'Megabyte (MB)', toBase: 1024 ** 2 },
      { id: 'GB', label: 'Gigabyte (GB)', toBase: 1024 ** 3 },
      { id: 'TB', label: 'Terabyte (TB)', toBase: 1024 ** 4 },
      { id: 'bit', label: 'Bit (b)', toBase: 0.125 },
    ],
  },
};

export function convertUnit(category: UnitCategory, value: number, fromId: string, toId: string): number {
  if (!Number.isFinite(value)) return Number.NaN;
  if (category === 'temperature') {
    let celsius = value;
    if (fromId === 'f') celsius = ((value - 32) * 5) / 9;
    else if (fromId === 'k') celsius = value - 273.15;
    if (toId === 'f') return (celsius * 9) / 5 + 32;
    if (toId === 'k') return celsius + 273.15;
    return celsius;
  }
  const group = UNIT_GROUPS[category];
  const from = group.units.find((unit) => unit.id === fromId);
  const to = group.units.find((unit) => unit.id === toId);
  if (!from || !to) return Number.NaN;
  return (value * from.toBase) / to.toBase;
}

// ------------------------------ Colour formats -----------------------------

export interface ColorFormats {
  hex: string;
  rgb: RGB;
  hsl: HSL;
  hsv: { h: number; s: number; v: number };
  cmyk: { c: number; m: number; y: number; k: number };
  cssRgb: string;
  cssHsl: string;
}

export function rgbToHsv({ r, g, b }: RGB) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === rn) h = ((gn - bn) / delta) % 6;
    else if (max === gn) h = (bn - rn) / delta + 2;
    else h = (rn - gn) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : (delta / max) * 100, v: max * 100 };
}

export function rgbToCmyk({ r, g, b }: RGB) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k === 1) return { c: 0, m: 0, y: 0, k: 100 };
  return {
    c: ((1 - rn - k) / (1 - k)) * 100,
    m: ((1 - gn - k) / (1 - k)) * 100,
    y: ((1 - bn - k) / (1 - k)) * 100,
    k: k * 100,
  };
}

export function parseColorInput(input: string): ColorFormats | null {
  const trimmed = input.trim();
  let rgb: RGB | null = null;
  const hex = normalizeHex(trimmed);
  if (hex) rgb = hexToRgb(hex);
  if (!rgb) {
    const rgbMatch = trimmed.match(/^rgba?\(\s*([0-9.]+)[\s,]+([0-9.]+)[\s,]+([0-9.]+)(?:[\s,/]+[0-9.]+)?\s*\)$/i);
    if (rgbMatch) {
      const values = rgbMatch.slice(1, 4).map(Number);
      if (values.every((value) => Number.isFinite(value))) rgb = { r: values[0], g: values[1], b: values[2] };
    }
  }
  if (!rgb) {
    const hslMatch = trimmed.match(/^hsla?\(\s*([0-9.]+)(?:deg)?[\s,]+([0-9.]+)%[\s,]+([0-9.]+)%(?:[\s,/]+[0-9.]+)?\s*\)$/i);
    if (hslMatch) {
      const h = Number(hslMatch[1]);
      const s = Number(hslMatch[2]);
      const l = Number(hslMatch[3]);
      if ([h, s, l].every(Number.isFinite)) rgb = hslToHex({ h, s, l }) ? hexToRgb(hslToHex({ h, s, l })) : null;
    }
  }
  if (!rgb) return null;
  const safe: RGB = {
    r: Math.min(255, Math.max(0, Math.round(rgb.r))),
    g: Math.min(255, Math.max(0, Math.round(rgb.g))),
    b: Math.min(255, Math.max(0, Math.round(rgb.b))),
  };
  const finalHex = rgbToHex(safe);
  const hsl = rgbToHsl(safe);
  const hsv = rgbToHsv(safe);
  const cmyk = rgbToCmyk(safe);
  const round = (value: number, digits = 1) => Number(value.toFixed(digits));
  return {
    hex: finalHex,
    rgb: safe,
    hsl: { h: round(hsl.h, 0), s: round(hsl.s, 0), l: round(hsl.l, 0) },
    hsv: { h: round(hsv.h, 0), s: round(hsv.s, 0), v: round(hsv.v, 0) },
    cmyk: { c: round(cmyk.c, 0), m: round(cmyk.m, 0), y: round(cmyk.y, 0), k: round(cmyk.k, 0) },
    cssRgb: `rgb(${safe.r}, ${safe.g}, ${safe.b})`,
    cssHsl: `hsl(${round(hsl.h, 0)}, ${round(hsl.s, 0)}%, ${round(hsl.l, 0)}%)`,
  };
}

// ----------------------------- Currency (offline) --------------------------
// Indicative reference rates, quoted as units per 1 USD. Editable in the UI.

export interface CurrencyInfo {
  code: string;
  name: string;
  perUsd: number;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', name: 'US Dollar', perUsd: 1 },
  { code: 'ETB', name: 'Ethiopian Birr', perUsd: 155 },
  { code: 'EUR', name: 'Euro', perUsd: 0.92 },
  { code: 'GBP', name: 'British Pound', perUsd: 0.79 },
  { code: 'JPY', name: 'Japanese Yen', perUsd: 156 },
  { code: 'CNY', name: 'Chinese Yuan', perUsd: 7.25 },
  { code: 'AED', name: 'UAE Dirham', perUsd: 3.6725 },
  { code: 'SAR', name: 'Saudi Riyal', perUsd: 3.75 },
  { code: 'KES', name: 'Kenyan Shilling', perUsd: 129 },
  { code: 'DJF', name: 'Djiboutian Franc', perUsd: 177.72 },
  { code: 'NGN', name: 'Nigerian Naira', perUsd: 1500 },
  { code: 'ZAR', name: 'South African Rand', perUsd: 18.5 },
  { code: 'INR', name: 'Indian Rupee', perUsd: 83.5 },
  { code: 'CAD', name: 'Canadian Dollar', perUsd: 1.37 },
  { code: 'AUD', name: 'Australian Dollar', perUsd: 1.52 },
  { code: 'CHF', name: 'Swiss Franc', perUsd: 0.9 },
  { code: 'SEK', name: 'Swedish Krona', perUsd: 10.5 },
  { code: 'TRY', name: 'Turkish Lira', perUsd: 34 },
  { code: 'BRL', name: 'Brazilian Real', perUsd: 5.4 },
  { code: 'MXN', name: 'Mexican Peso', perUsd: 18.5 },
  { code: 'EGP', name: 'Egyptian Pound', perUsd: 48.5 },
];

export function convertCurrency(amount: number, fromCode: string, toCode: string, rates: Record<string, number> = Object.fromEntries(CURRENCIES.map((currency) => [currency.code, currency.perUsd]))): number {
  const from = rates[fromCode];
  const to = rates[toCode];
  if (!from || !to) return Number.NaN;
  return (amount / from) * to;
}
