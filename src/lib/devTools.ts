/* Pure helpers for the text and developer tools. Everything here is deterministic
   and browser-free so it can be unit-tested directly. */

export interface JwtParts {
  header: unknown;
  payload: unknown;
  headerText: string;
  payloadText: string;
  signature: string;
}

function base64UrlToBytes(part: string): Uint8Array {
  const cleaned = part.replace(/-/g, '+').replace(/_/g, '/');
  const padded = cleaned + '='.repeat((4 - (cleaned.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function base64UrlDecodeText(part: string): string {
  const bytes = base64UrlToBytes(part);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function decodeJwt(token: string): JwtParts {
  const trimmed = token.trim().replace(/^bearer\s+/i, '');
  if (!trimmed) throw new Error('Paste a JWT to decode.');
  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    throw new Error('A JWT has three dot-separated parts: header.payload.signature.');
  }
  let headerText: string;
  let payloadText: string;
  try {
    headerText = base64UrlDecodeText(parts[0]);
  } catch {
    throw new Error('The JWT header isn’t valid Base64URL UTF-8.');
  }
  try {
    payloadText = base64UrlDecodeText(parts[1]);
  } catch {
    throw new Error('The JWT payload isn’t valid Base64URL UTF-8.');
  }
  let header: unknown;
  let payload: unknown;
  try {
    header = JSON.parse(headerText);
  } catch {
    throw new Error('The decoded JWT header isn’t valid JSON.');
  }
  try {
    payload = JSON.parse(payloadText);
  } catch {
    throw new Error('The decoded JWT payload isn’t valid JSON.');
  }
  return { header, payload, headerText, payloadText, signature: parts[2] ?? '' };
}

export function jwtTimeClaims(payload: unknown, now = Date.now() / 1000) {
  if (!payload || typeof payload !== 'object') return [];
  const record = payload as Record<string, unknown>;
  const labels: Array<[string, string]> = [
    ['iat', 'Issued at'],
    ['nbf', 'Not before'],
    ['exp', 'Expires'],
  ];
  const claims: Array<{ key: string; label: string; value: number; date: string; status: string }> = [];
  for (const [key, label] of labels) {
    const raw = record[key];
    if (typeof raw !== 'number') continue;
    const date = new Date(raw * 1000);
    let status = '';
    if (key === 'exp') status = now >= raw ? 'Expired' : 'Still valid';
    else if (key === 'nbf') status = now < raw ? 'Not active yet' : 'Active';
    else status = 'Recorded';
    claims.push({
      key,
      label,
      value: raw,
      date: Number.isNaN(date.getTime()) ? String(raw) : date.toISOString().replace('.000Z', 'Z'),
      status,
    });
  }
  return claims;
}

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'ILIKE', 'BETWEEN',
  'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT', 'OFFSET', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET',
  'DELETE', 'CREATE', 'TABLE', 'VIEW', 'INDEX', 'ALTER', 'DROP', 'TRUNCATE', 'JOIN', 'LEFT', 'RIGHT',
  'INNER', 'OUTER', 'FULL', 'CROSS', 'ON', 'AS', 'DISTINCT', 'UNION', 'ALL', 'EXCEPT', 'INTERSECT',
  'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'ASC', 'DESC', 'WITH', 'RETURNING', 'CONFLICT', 'DO',
  'NOTHING', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'DEFAULT', 'UNIQUE', 'CHECK', 'EXISTS',
  'CAST', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'IF', 'REPLACE', 'OVER', 'PARTITION', 'WINDOW',
]);

const SQL_MAJOR_CLAUSES = [
  'SELECT', 'FROM', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT', 'OFFSET', 'UNION ALL',
  'UNION', 'VALUES', 'SET', 'RETURNING', 'INSERT INTO', 'UPDATE', 'DELETE FROM', 'CREATE TABLE',
  'ALTER TABLE', 'DROP TABLE', 'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'FULL OUTER JOIN',
  'LEFT OUTER JOIN', 'RIGHT OUTER JOIN', 'CROSS JOIN', 'JOIN',
];

interface SqlToken {
  type: 'word' | 'string' | 'comment' | 'space' | 'symbol';
  value: string;
}

function tokenizeSql(input: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let i = 0;
  while (i < input.length) {
    const char = input[i];
    const next = input[i + 1];
    if (/\s/.test(char)) {
      let j = i + 1;
      while (j < input.length && /\s/.test(input[j])) j += 1;
      tokens.push({ type: 'space', value: input.slice(i, j) });
      i = j;
      continue;
    }
    if (char === '-' && next === '-') {
      const end = input.indexOf('\n', i);
      const j = end === -1 ? input.length : end;
      tokens.push({ type: 'comment', value: input.slice(i, j) });
      i = j;
      continue;
    }
    if (char === '/' && next === '*') {
      const end = input.indexOf('*/', i + 2);
      const j = end === -1 ? input.length : end + 2;
      tokens.push({ type: 'comment', value: input.slice(i, j) });
      i = j;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      const quote = char;
      let j = i + 1;
      while (j < input.length) {
        if (input[j] === '\\') {
          j += 2;
          continue;
        }
        if (input[j] === quote) {
          if (input[j + 1] === quote) {
            j += 2;
            continue;
          }
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ type: 'string', value: input.slice(i, j) });
      i = j;
      continue;
    }
    if (/[A-Za-z_@#]/.test(char)) {
      let j = i + 1;
      while (j < input.length && /[A-Za-z0-9_$#@]/.test(input[j])) j += 1;
      tokens.push({ type: 'word', value: input.slice(i, j) });
      i = j;
      continue;
    }
    tokens.push({ type: 'symbol', value: char });
    i += 1;
  }
  return tokens;
}

export function formatSql(input: string): string {
  const tokens = tokenizeSql(input.trim());
  const out: string[] = [];
  let indent = 0;
  let line = '';
  let pendingSpace = false;

  const flush = () => {
    const cleaned = line.replace(/\s+$/g, '');
    if (cleaned) out.push(cleaned);
    line = '';
    pendingSpace = false;
  };
  const append = (text: string) => {
    if (pendingSpace && line && !/^\s*$/.test(line) && !/^[),;.]/.test(text)) line += ' ';
    line += text;
    pendingSpace = false;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.type === 'space') {
      pendingSpace = true;
      continue;
    }
    if (token.type === 'comment') {
      if (line.trim()) flush();
      append(token.value);
      flush();
      continue;
    }
    if (token.type === 'word') {
      const upper = token.value.toUpperCase();
      // Combine two-word major clauses.
      let phrase = upper;
      let consumed = 0;
      if (i + 2 < tokens.length) {
        const nextWord = tokens[i + 1].type === 'word' ? tokens[i + 1].value.toUpperCase() : '';
        const thirdWord = tokens[i + 2].type === 'word' ? tokens[i + 2].value.toUpperCase() : '';
        const pair = `${upper} ${nextWord}`;
        const triple = `${upper} ${nextWord} ${thirdWord}`;
        if (SQL_MAJOR_CLAUSES.includes(triple)) {
          phrase = triple;
          consumed = 2;
        } else if (SQL_MAJOR_CLAUSES.includes(pair)) {
          phrase = pair;
          consumed = 1;
        }
      }
      if (SQL_MAJOR_CLAUSES.includes(phrase)) {
        const isJoin = phrase.endsWith('JOIN');
        if (phrase === 'ON' || phrase === 'WHERE' || phrase === 'FROM' || phrase === 'SET' || phrase === 'HAVING' || phrase === 'VALUES' || phrase === 'SELECT' || phrase === 'ORDER BY' || phrase === 'GROUP BY') {
          flush();
          if (indent > 0 && phrase === 'SELECT') line = '  '.repeat(indent);
          append(phrase);
          flush();
        } else if (isJoin) {
          flush();
          append(phrase);
          flush();
        } else {
          flush();
          append(phrase);
          flush();
        }
        i += consumed;
        continue;
      }
      if (upper === 'BY' && line.trim().endsWith('ORDER') || upper === 'BY' && line.trim().endsWith('GROUP')) {
        append(upper);
        continue;
      }
      if (SQL_KEYWORDS.has(upper)) append(upper);
      else append(token.value);
      continue;
    }
    if (token.type === 'symbol') {
      const value = token.value;
      if (value === '(') {
        append('(');
        indent += 1;
        continue;
      }
      if (value === ')') {
        indent = Math.max(0, indent - 1);
        append(')');
        continue;
      }
      if (value === ',') {
        append(',');
        if (indent === 0) {
          // Put each SELECT column on its own line if we are after SELECT.
          const lastClause = [...out, line].join('\n');
          if (/\bSELECT$/m.test(lastClause.trimEnd()) || /^ {2}/.test(line)) {
            flush();
            line = '  ';
          } else {
            append(' ');
          }
        } else {
          append(' ');
        }
        continue;
      }
      if (value === ';') {
        flush();
        append(';');
        flush();
        continue;
      }
      append(value);
      continue;
    }
    append(token.value);
  }
  flush();
  // Clean up odd blank lines and add simple two-space clause bodies.
  const lines = out.filter((item) => item.trim().length > 0);
  const result: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    let current = lines[i].trimEnd();
    if (/^(SELECT|FROM|WHERE|SET|VALUES|HAVING|RETURNING)$/.test(current) && i + 1 < lines.length) {
      const nextLine = lines[i + 1];
      if (!/^(SELECT|FROM|WHERE|ORDER BY|GROUP BY|LIMIT|OFFSET|UNION|JOIN|LEFT|RIGHT|INNER|FULL|CROSS)/.test(nextLine.trim())) {
        result.push(current);
        current = `  ${nextLine.trim()}`;
        i += 1;
        // Also indent following AND/OR lines lightly.
        result.push(current);
        while (i + 1 < lines.length && /^(AND|OR)\b/.test(lines[i + 1].trim())) {
          i += 1;
          result.push(`  ${lines[i].trim()}`);
        }
        continue;
      }
    }
    result.push(current);
  }
  return result.join('\n');
}

// ---------------------------- Cron expressions -----------------------------

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

interface CronFieldSpec {
  min: number;
  max: number;
  names?: string[];
  nameOffset?: number;
}

export interface ParsedCron {
  minute: Set<number>;
  hour: Set<number>;
  dayOfMonth: Set<number>;
  month: Set<number>;
  dayOfWeek: Set<number>;
  domAny: boolean;
  dowAny: boolean;
  normalized: string;
}

function parseCronField(raw: string, spec: CronFieldSpec): Set<number> {
  const values = new Set<number>();
  for (const part of raw.split(',')) {
    const piece = part.trim().toUpperCase();
    if (!piece) throw new Error('Empty cron field');
    let rangePart = piece;
    let step = 1;
    const slash = piece.indexOf('/');
    if (slash !== -1) {
      rangePart = piece.slice(0, slash);
      step = Number(piece.slice(slash + 1));
      if (!Number.isInteger(step) || step <= 0) throw new Error(`Invalid step “${piece}”`);
    }
    let start: number;
    let end: number;
    if (rangePart === '*') {
      start = spec.min;
      end = spec.max;
    } else if (rangePart.includes('-')) {
      const [a, b] = rangePart.split('-');
      start = parseCronValue(a, spec);
      end = parseCronValue(b, spec);
      if (start > end) throw new Error(`Range start is after end in “${piece}”`);
    } else {
      start = parseCronValue(rangePart, spec);
      end = slash === -1 ? start : spec.max;
    }
    for (let value = start; value <= end; value += step) {
      let normalized = value;
      if (spec.max === 7 && normalized === 7) normalized = 0;
      values.add(normalized);
    }
  }
  return values;
}

function parseCronValue(text: string, spec: CronFieldSpec): number {
  const upper = text.toUpperCase();
  if (spec.names) {
    const index = spec.names.indexOf(upper);
    if (index !== -1) return index + (spec.nameOffset ?? 0);
  }
  const number = Number(upper);
  if (!Number.isInteger(number) || number < spec.min || number > spec.max) {
    throw new Error(`Value “${text}” is outside ${spec.min}–${spec.max}`);
  }
  return number;
}

export function parseCron(expression: string): ParsedCron {
  const fields = expression.trim().replace(/\s+/g, ' ').split(' ');
  if (fields.length !== 5) throw new Error('Use five fields: minute hour day month weekday.');
  const minute = parseCronField(fields[0], { min: 0, max: 59 });
  const hour = parseCronField(fields[1], { min: 0, max: 23 });
  const dayOfMonth = parseCronField(fields[2], { min: 1, max: 31 });
  const month = parseCronField(fields[3], { min: 1, max: 12, names: MONTH_NAMES, nameOffset: 1 });
  const dayOfWeekRaw = parseCronField(fields[4], { min: 0, max: 7, names: DAY_NAMES, nameOffset: 0 });
  const dayOfWeek = new Set([...dayOfWeekRaw].map((value) => (value === 7 ? 0 : value)));
  return {
    minute,
    hour,
    dayOfMonth,
    month,
    dayOfWeek,
    domAny: fields[2] === '*',
    dowAny: fields[4] === '*',
    normalized: fields.join(' '),
  };
}

function cronDayMatches(parsed: ParsedCron, date: Date): boolean {
  if (!parsed.month.has(date.getMonth() + 1)) return false;
  const dom = parsed.dayOfMonth.has(date.getDate());
  const dow = parsed.dayOfWeek.has(date.getDay());
  if (parsed.domAny && parsed.dowAny) return true;
  if (parsed.domAny) return dow;
  if (parsed.dowAny) return dom;
  return dom || dow;
}

export function nextCronRuns(expression: string, count = 5, from = new Date()): Date[] {
  const parsed = parseCron(expression);
  const hours = [...parsed.hour].sort((a, b) => a - b);
  const minutes = [...parsed.minute].sort((a, b) => a - b);
  const results: Date[] = [];
  const cursor = new Date(from.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  const limit = new Date(from.getTime());
  limit.setFullYear(limit.getFullYear() + 5);

  while (cursor <= limit && results.length < count) {
    if (!cronDayMatches(parsed, cursor)) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }
    let found = false;
    for (const hour of hours) {
      if (hour < cursor.getHours()) continue;
      for (const minute of minutes) {
        if (hour === cursor.getHours() && minute < cursor.getMinutes()) continue;
        const candidate = new Date(cursor);
        candidate.setHours(hour, minute, 0, 0);
        if (candidate.getTime() >= cursor.getTime()) {
          results.push(candidate);
          if (results.length >= count) return results;
          cursor.setTime(candidate.getTime() + 60_000);
          found = true;
          break;
        }
      }
      if (found) break;
    }
    if (!found) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
    }
  }
  return results;
}

function describeList(values: Set<number>): string {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return `${sorted[0]}`;
  if (sorted.length === 2) return `${sorted[0]} and ${sorted[1]}`;
  return `${sorted.slice(0, -1).join(', ')}, and ${sorted[sorted.length - 1]}`;
}

export function describeCron(expression: string): string {
  const parsed = parseCron(expression);
  const raw = expression.trim().replace(/\s+/g, ' ').split(' ');
  const [minRaw, hourRaw, domRaw, monthRaw, dowRaw] = raw;
  if (raw.every((field) => field === '*')) return 'Every minute';
  if (/^\*\/\d+$/.test(minRaw) && hourRaw === '*' && domRaw === '*' && monthRaw === '*' && dowRaw === '*') {
    const step = Number(minRaw.slice(2));
    return step === 1 ? 'Every minute' : `Every ${step} minutes`;
  }
  const pad = (value: number) => String(value).padStart(2, '0');
  const minuteValues = [...parsed.minute].sort((a, b) => a - b);
  const hourValues = [...parsed.hour].sort((a, b) => a - b);

  if (domRaw === '*' && monthRaw === '*' && dowRaw === '*') {
    if (hourRaw === '*' && minuteValues.length === 1 && /^\d+$/.test(minRaw)) {
      return minuteValues[0] === 0 ? 'Every hour, on the hour' : `Every hour at minute ${minuteValues[0]}`;
    }
    const times = hourValues
      .slice(0, 8)
      .map((hour) => `${pad(hour)}:${minuteValues.map(pad).join(`,${pad(hour)}:`) }`);
    const timeText = times.length > 1 ? `${times.slice(0, -1).join(', ')} and ${times[times.length - 1]}` : times[0] ?? '';
    if (hourValues.length > 8) return `Every day at minute ${minuteValues.join(', ')} across ${hourValues.length} hours`;
    return `Every day at ${timeText}`;
  }
  if (domRaw === '*' && monthRaw === '*' && dowRaw !== '*') {
    const dayNames = [...parsed.dayOfWeek]
      .sort((a, b) => a - b)
      .map((day) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day]);
    const time =
      hourValues.length === 1 && minuteValues.length === 1
        ? ` at ${pad(hourValues[0])}:${pad(minuteValues[0])}`
        : ` at minute ${minuteValues.join(', ')} past hour ${hourValues.join(', ')}`;
    if (dayNames.length === 5 && !parsed.dayOfWeek.has(0) && !parsed.dayOfWeek.has(6)) return `Every weekday${time}`;
    if (dayNames.length === 2 && parsed.dayOfWeek.has(0) && parsed.dayOfWeek.has(6)) return `Every weekend${time}`;
    return `Every ${dayNames.join(', ')}${time}`;
  }
  const parts = [`At minute ${describeList(parsed.minute)} past hour ${describeList(parsed.hour)}`];
  if (domRaw !== '*') parts.push(`on day ${describeList(parsed.dayOfMonth)} of the month`);
  if (monthRaw !== '*') parts.push(`in months ${describeList(parsed.month)}`);
  if (dowRaw !== '*') {
    const days = [...parsed.dayOfWeek]
      .sort((a, b) => a - b)
      .map((day) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day]);
    parts.push(`on ${days.join(', ')}`);
  }
  return parts.join(' ');
}

// ------------------------------- Diff lines --------------------------------

export interface DiffRow {
  type: 'equal' | 'add' | 'remove';
  left?: string;
  right?: string;
  leftNo?: number;
  rightNo?: number;
}

export function diffLines(leftText: string, rightText: string): DiffRow[] {
  const left = leftText.length ? leftText.split(/\r?\n/) : [];
  const right = rightText.length ? rightText.split(/\r?\n/) : [];
  const n = left.length;
  const m = right.length;
  if (n * m > 4_000_000) {
    throw new Error('That diff is too large for the line-by-line comparer — try chunks under 2,000 lines.');
  }
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = left[i] === right[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  let leftNo = 1;
  let rightNo = 1;
  while (i < n && j < m) {
    if (left[i] === right[j]) {
      rows.push({ type: 'equal', left: left[i], right: right[j], leftNo, rightNo });
      i += 1;
      j += 1;
      leftNo += 1;
      rightNo += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({ type: 'remove', left: left[i], leftNo });
      i += 1;
      leftNo += 1;
    } else {
      rows.push({ type: 'add', right: right[j], rightNo });
      j += 1;
      rightNo += 1;
    }
  }
  while (i < n) {
    rows.push({ type: 'remove', left: left[i], leftNo });
    i += 1;
    leftNo += 1;
  }
  while (j < m) {
    rows.push({ type: 'add', right: right[j], rightNo });
    j += 1;
    rightNo += 1;
  }
  return rows;
}

export function diffStats(rows: DiffRow[]) {
  return {
    added: rows.filter((row) => row.type === 'add').length,
    removed: rows.filter((row) => row.type === 'remove').length,
    unchanged: rows.filter((row) => row.type === 'equal').length,
  };
}

// ---------------------------- JSON → TypeScript ----------------------------

function pascalCase(input: string): string {
  const cleaned = input
    .replace(/[^A-Za-z0-9]+(.)?/g, (_, chr: string | undefined) => (chr ? chr.toUpperCase() : ''))
    .replace(/^[a-z]/, (chr) => chr.toUpperCase());
  return /^[A-Za-z]/.test(cleaned) ? cleaned : `Type${cleaned || 'Name'}`;
}

function propertyKey(key: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}

export function jsonToTypeScript(value: unknown, rootName = 'Root'): string {
  const interfaces: string[] = [];
  const usedNames = new Set<string>();
  const root = pascalCase(rootName || 'Root');

  function uniqueName(base: string): string {
    let name = base;
    let counter = 2;
    while (usedNames.has(name)) {
      name = `${base}${counter}`;
      counter += 1;
    }
    usedNames.add(name);
    return name;
  }

  function typeFor(sample: unknown, hint: string, depth: number): string {
    if (sample === null) return 'null';
    if (Array.isArray(sample)) {
      if (sample.length === 0) return 'unknown[]';
      const itemTypes = new Set<string>();
      for (const item of sample.slice(0, 40)) {
        itemTypes.add(typeFor(item, hint, depth + 1));
      }
      if (itemTypes.size === 1) return `${[...itemTypes][0]}[]`;
      return `(${[...itemTypes].join(' | ')})[]`;
    }
    if (typeof sample === 'string') return 'string';
    if (typeof sample === 'number') return 'number';
    if (typeof sample === 'boolean') return 'boolean';
    if (typeof sample === 'object') {
      const name = uniqueName(pascalCase(hint));
      const lines = [`interface ${name} {`];
      for (const [key, item] of Object.entries(sample as Record<string, unknown>)) {
        let childHint = key;
        if (Array.isArray(item)) {
          const firstObject = item.find((entry) => entry && typeof entry === 'object' && !Array.isArray(entry));
          childHint = firstObject ? `${key.replace(/s$/, '') || key}` : key;
        }
        const optional = item === null ? '?' : '';
        const type = optional ? 'unknown | null' : typeFor(item, childHint, depth + 1);
        lines.push(`  ${propertyKey(key)}${optional}: ${type};`);
      }
      lines.push('}');
      interfaces.push(lines.join('\n'));
      return name;
    }
    return 'unknown';
  }

  const rootType = typeFor(value, root, 0);
  const declarations: string[] = [];
  if (rootType === root && interfaces.length) {
    // Interfaces are already declared.
  } else if (rootType.endsWith('[]') || rootType.includes('|')) {
    declarations.push(`type ${uniqueName(root)} = ${rootType};`);
  } else if (!interfaces.length) {
    declarations.push(`type ${uniqueName(root)} = ${rootType};`);
  }
  // Interfaces are generated inner-first (children before parents); reverse for readability.
  return [...declarations, ...interfaces.reverse()].join('\n\n');
}

// ---------------------------- HTML entities -------------------------------

const NAMED_ENTITIES: Record<string, number> = {
  amp: 38, lt: 60, gt: 62, quot: 34, apos: 39, nbsp: 160, copy: 169, reg: 174, trade: 8482,
  euro: 8364, pound: 163, yen: 165, cent: 162, sect: 167, deg: 176, plusmn: 177, times: 215,
  divide: 247, frac12: 189, frac14: 188, frac34: 190, sup2: 178, sup3: 179, micro: 181, para: 182,
  middot: 183, laquo: 171, raquo: 187, lsquo: 8216, rsquo: 8217, ldquo: 8220, rdquo: 8221,
  sbquo: 8218, bdquo: 8222, ndash: 8211, mdash: 8212, hellip: 8230, bull: 8226, dagger: 8224,
  Dagger: 8225, permil: 8240, lsaquo: 8249, rsaquo: 8250, larr: 8592, uarr: 8593, rarr: 8594,
  darr: 8595, harr: 8596, crarr: 8629, le: 8804, ge: 8805, ne: 8800, equiv: 8801, infin: 8734,
  sum: 8721, prod: 8719, radic: 8730, lowast: 8727, minus: 8722, asymp: 8776, alpha: 945,
  beta: 946, gamma: 947, delta: 948, pi: 960, sigma: 963, omega: 969, Delta: 916, Omega: 937,
  spades: 9824, clubs: 9827, hearts: 9829, diams: 9830, check: 10003, cross: 10007,
};

const CHAR_TO_ENTITY = new Map<number, string>();
for (const [name, code] of Object.entries(NAMED_ENTITIES)) {
  if (!CHAR_TO_ENTITY.has(code)) CHAR_TO_ENTITY.set(code, name);
}

export function encodeHtmlEntities(input: string, numeric = false): string {
  let output = '';
  for (const char of input) {
    const code = char.codePointAt(0) ?? 0;
    if (char === '&') output += '&amp;';
    else if (char === '<') output += '&lt;';
    else if (char === '>') output += '&gt;';
    else if (char === '"') output += '&quot;';
    else if (char === "'") output += '&#39;';
    else if (code > 126 || (numeric && code > 127)) {
      if (!numeric) {
        const named = CHAR_TO_ENTITY.get(code);
        output += named ? `&${named};` : `&#${code};`;
      } else {
        output += `&#${code};`;
      }
    } else output += char;
  }
  return output;
}

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const isHex = entity[1] === 'x' || entity[1] === 'X';
      const code = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    const lower = entity.toLowerCase();
    const exact = NAMED_ENTITIES[entity] ?? NAMED_ENTITIES[lower];
    return exact ? String.fromCodePoint(exact) : match;
  });
}

// ----------------------------- Unix timestamps -----------------------------

export function parseUnixInput(raw: string): { date: Date; unit: 's' | 'ms' } | null {
  const trimmed = raw.trim().replace(/,/g, '');
  if (!trimmed || !/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  const number = Number(trimmed);
  if (!Number.isFinite(number)) return null;
  const abs = Math.abs(number);
  if (abs >= 1e11) {
    const date = new Date(number);
    return Number.isNaN(date.getTime()) ? null : { date, unit: 'ms' };
  }
  const date = new Date(number * 1000);
  return Number.isNaN(date.getTime()) ? null : { date, unit: 's' };
}

export function formatTimestampDate(date: Date): {
  iso: string;
  utc: string;
  local: string;
  relative: string;
} {
  const now = Date.now();
  const diffSeconds = Math.round((date.getTime() - now) / 1000);
  const abs = Math.abs(diffSeconds);
  let relative = 'just now';
  if (abs >= 60) {
    if (abs < 3600) relative = `${Math.round(abs / 60)} minute${Math.round(abs / 60) === 1 ? '' : 's'}`;
    else if (abs < 86400) relative = `${Math.round(abs / 3600)} hour${Math.round(abs / 3600) === 1 ? '' : 's'}`;
    else if (abs < 86400 * 30) relative = `${Math.round(abs / 86400)} day${Math.round(abs / 86400) === 1 ? '' : 's'}`;
    else if (abs < 86400 * 365) relative = `${Math.round(abs / (86400 * 30))} month${Math.round(abs / (86400 * 30)) === 1 ? '' : 's'}`;
    else relative = `${Math.round(abs / (86400 * 365))} year${Math.round(abs / (86400 * 365)) === 1 ? '' : 's'}`;
    relative = diffSeconds < 0 ? `${relative} ago` : `in ${relative}`;
  } else if (diffSeconds > 0) relative = `in ${abs} seconds`;
  else if (diffSeconds < 0) relative = `${abs} seconds ago`;
  return {
    iso: date.toISOString(),
    utc: date.toUTCString(),
    local: date.toString(),
    relative,
  };
}
