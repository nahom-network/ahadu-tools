import { useMemo, useState } from 'react';
import { AlertCircle, Play, Sparkles } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';

const SAMPLE_TEXT = `Order #1042 — Ahadu Tools
Email: hello@ahadu.dev
Phone: +251 911 234 567
Backup phone: +251 922 765 432`;

function buildMatches(regex: RegExp, text: string) {
  const matches: Array<{ index: number; length: number; text: string; groups: Array<string | undefined>; named: Record<string, string | undefined> }> = [];
  const globalRegex = regex.global ? regex : new RegExp(regex.source, `${regex.flags}g`);
  let match: RegExpExecArray | null;
  let safety = 0;
  while ((match = globalRegex.exec(text)) && safety < 1000) {
    safety += 1;
    matches.push({
      index: match.index,
      length: match[0].length,
      text: match[0],
      groups: match.slice(1),
      named: match.groups ?? {},
    });
    if (match[0].length === 0) globalRegex.lastIndex += 1;
    if (!regex.global && !regex.sticky) break;
  }
  return matches;
}

export default function RegexTesterTool() {
  const [pattern, setPattern] = useState('(\\+251|0)\\s?\\d{2,3}[\\s-]?\\d{3}[\\s-]?\\d{3}');
  const [flags, setFlags] = useState({ g: true, i: false, m: false, s: false });
  const [text, setText] = useState(SAMPLE_TEXT);
  const [replacement, setReplacement] = useState('[$&]');

  const compiled = useMemo(() => {
    const flagString = Object.entries(flags)
      .filter(([, active]) => active)
      .map(([flag]) => flag)
      .join('');
    if (!pattern) return { regex: null as RegExp | null, error: '' };
    try {
      return { regex: new RegExp(pattern, flagString), error: '' };
    } catch (error) {
      return { regex: null, error: error instanceof Error ? error.message : 'Invalid regular expression.' };
    }
  }, [pattern, flags]);

  const matches = useMemo(() => {
    if (!compiled.regex) return [];
    try {
      return buildMatches(compiled.regex, text);
    } catch {
      return [];
    }
  }, [compiled.regex, text]);

  const replaced = useMemo(() => {
    if (!compiled.regex) return '';
    try {
      return text.replace(compiled.regex, replacement);
    } catch {
      return '';
    }
  }, [compiled.regex, text, replacement]);

  const highlighted = useMemo(() => {
    if (!compiled.regex || !matches.length) return null;
    const parts: Array<{ text: string; match: boolean }> = [];
    let cursor = 0;
    for (const match of matches) {
      if (match.index < cursor) continue;
      if (match.index > cursor) parts.push({ text: text.slice(cursor, match.index), match: false });
      parts.push({ text: match.text, match: true });
      cursor = match.index + match.length;
    }
    if (cursor < text.length) parts.push({ text: text.slice(cursor), match: false });
    return parts;
  }, [compiled.regex, matches, text]);

  function setFlag(flag: 'g' | 'i' | 'm' | 's', value: boolean) {
    setFlags((current) => ({ ...current, [flag]: value }));
  }

  return (
    <div className="tool-pad">
      <div className="regex-bar">
        <span className="regex-slash">/</span>
        <input
          id="regex-pattern"
          className="input input--mono"
          value={pattern}
          onChange={(event) => setPattern(event.target.value)}
          placeholder="Enter a regular expression"
          spellCheck={false}
          aria-label="Regular expression pattern"
        />
        <span className="regex-slash">/</span>
        <div className="regex-flags" aria-label="Regex flags">
          {(['g', 'i', 'm', 's'] as const).map((flag) => (
            <button
              key={flag}
              type="button"
              className={`flag-chip${flags[flag] ? ' is-active' : ''}`}
              aria-pressed={flags[flag]}
              title={{ g: 'Global', i: 'Case-insensitive', m: 'Multiline', s: 'Dot matches newline' }[flag]}
              onClick={() => setFlag(flag, !flags[flag])}
            >
              {flag}
            </button>
          ))}
        </div>
      </div>

      {compiled.error && (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{compiled.error}</span>
        </div>
      )}

      <div className="util-grid">
        <div className="util-pane">
          <div className="util-head">
            <label htmlFor="regex-text" className="field-label">
              Test string
            </label>
            <button type="button" className="btn-text" onClick={() => setText(SAMPLE_TEXT)}>
              <Sparkles size={13} aria-hidden="true" /> Sample
            </button>
          </div>
          <textarea
            id="regex-text"
            className="textarea textarea--code util-textarea"
            value={text}
            onChange={(event) => setText(event.target.value)}
            spellCheck={false}
          />
        </div>

        <div className="util-pane">
          <div className="util-head">
            <span className="field-label">Live match preview</span>
            <span className="mono muted">{matches.length} match{matches.length === 1 ? '' : 'es'}</span>
          </div>
          <div className="regex-preview" aria-live="polite">
            {highlighted
              ? highlighted.map((part, index) =>
                  part.match ? (
                    <mark key={index} className="regex-mark">
                      {part.text || '∅'}
                    </mark>
                  ) : (
                    <span key={index}>{part.text}</span>
                  ),
                )
              : text || 'Matches will be highlighted here.'}
          </div>
        </div>
      </div>

      <div className="util-pane">
        <div className="util-head">
          <label htmlFor="regex-replace" className="field-label">
            Replace with
          </label>
          <div className="inline-actions">
            <CopyButton text={replaced} label="Copy result" className="btn btn--sm btn--outline" disabled={!compiled.regex || !text} />
          </div>
        </div>
        <div className="input-row">
          <input
            id="regex-replace"
            className="input input--mono"
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
            placeholder="$1, $&, etc."
            spellCheck={false}
          />
        </div>
        <pre className="code-block code-block--wrap">{replaced || '(result preview)'}</pre>
      </div>

      <div className="util-pane">
        <div className="util-head">
          <span className="field-label">Matches &amp; groups</span>
          <span className="mono muted">Up to 1,000 shown</span>
        </div>
        {matches.length === 0 ? (
          <div className="util-empty">
            <Play size={15} aria-hidden="true" /> {compiled.regex ? 'No matches yet — tweak the pattern or flags.' : 'Enter a valid pattern to start testing.'}
          </div>
        ) : (
          <div className="match-list">
            {matches.slice(0, 100).map((match, index) => (
              <div className="match-row" key={`${match.index}-${index}`}>
                <span className="match-index">#{index + 1}</span>
                <code className="match-text">{match.text || '(empty match)'}</code>
                <span className="mono muted">@{match.index}</span>
                {match.groups.length > 0 && (
                  <div className="match-groups">
                    {match.groups.map((group, groupIndex) => (
                      <span className="removed-chip" key={groupIndex}>
                        ${groupIndex + 1}: {group ?? 'undefined'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
