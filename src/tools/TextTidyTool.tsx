import { useMemo, useState } from 'react';
import { CaseSensitive, Download, Eraser, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { useToast } from '../context/ToastContext';
import { useDraftState } from '../hooks/useDraftState';
import { downloadBlob } from '../lib/format';

const SMALL_WORDS = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'on', 'at', 'to', 'of', 'in', 'by', 'as']);

function toTitleCase(input: string): string {
  const words = input.toLocaleLowerCase().split(/(\s+)/);
  return words
    .map((word) => {
      if (!word || /^\s+$/.test(word)) return word;
      const lower = word.toLocaleLowerCase();
      const lead = lower.match(/^[^\p{L}\p{N}]+/u)?.[0] ?? '';
      const tail = lower.match(/[^\p{L}\p{N}]+$/u)?.[0] ?? '';
      const core = lower.slice(lead.length, lower.length - tail.length);
      if (!core) return word;
      if (SMALL_WORDS.has(core) && lead.length === 0) return lower;
      return `${lead}${core.charAt(0).toLocaleUpperCase()}${core.slice(1)}${tail}`;
    })
    .join('');
}

function toSentenceCase(input: string): string {
  const lower = input.toLocaleLowerCase();
  let capitalizeNext = true;
  let output = '';
  for (const char of lower) {
    if (capitalizeNext && /\p{L}/u.test(char)) {
      output += char.toLocaleUpperCase();
      capitalizeNext = false;
      continue;
    }
    output += char;
    if (/[.!?]/.test(char)) capitalizeNext = true;
  }
  return output;
}

function smartQuotes(input: string): string {
  let output = '';
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    const prev = i > 0 ? input[i - 1] : '';
    const next = i + 1 < input.length ? input[i + 1] : '';
    if (char === '"') {
      output += !prev || /[\s([{\u2014\u2013\-]/.test(prev) ? '\u201C' : '\u201D';
    } else if (char === "'") {
      if (/[\p{L}\p{N}]/u.test(prev) && /[\p{L}\p{N}]/u.test(next)) output += '\u2019';
      else if (!prev || /[\s([{\u2014\u2013\-]/.test(prev)) output += '\u2018';
      else output += '\u2019';
    } else {
      output += char;
    }
  }
  return output;
}

function straightenQuotes(input: string): string {
  return input
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[\u2013\u2014]/g, '-');
}

export default function TextTidyTool() {
  const { notify } = useToast();
  const [text, setText] = useDraftState('text-tidy', '');
  const [undo, setUndo] = useState<string | null>(null);

  const stats = useMemo(() => {
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const sentences = trimmed ? (trimmed.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? []).filter((part) => part.trim()).length : 0;
    return {
      words,
      chars: text.length,
      sentences,
      minutes: words === 0 ? 0 : Math.max(1, Math.round(words / 220)),
    };
  }, [text]);

  function apply(operation: (input: string) => string, message: string) {
    if (!text) return;
    const next = operation(text);
    if (next === text) {
      notify('Nothing to change');
      return;
    }
    setUndo(text);
    setText(next);
    notify(message);
  }

  function handleUndo() {
    if (undo == null) return;
    setText(undo);
    setUndo(null);
    notify('Undone');
  }

  const empty = text.length === 0;

  return (
    <div className="tool-pad">
      <div className="tidy-controls">
        <div className="tidy-group">
          <span className="tidy-group-label">
            <Wand2 size={14} aria-hidden="true" /> Clean up
          </span>
          <div className="chip-row">
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply((value) => value.replace(/[ \t]+/g, ' '), 'Extra spaces removed')}>
              Collapse spaces
            </button>
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply((value) => value.split(/\r?\n/).map((line) => line.trim()).join('\n'), 'Line edges trimmed')}>
              Trim lines
            </button>
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply((value) => value.replace(/\r?\n+/g, ' ').replace(/ {2,}/g, ' ').trim(), 'Lines joined')}>
              Join lines
            </button>
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply((value) => value.split(/\r?\n/).filter((line) => line.trim()).join('\n'), 'Empty lines removed')}>
              Remove empty lines
            </button>
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply((value) => value.replace(/\n{3,}/g, '\n\n'), 'Extra blank lines removed')}>
              Squash blank lines
            </button>
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply(smartQuotes, 'Curly quotes applied')}>
              Smart quotes
            </button>
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply(straightenQuotes, 'Quotes straightened')}>
              Straighten quotes
            </button>
          </div>
        </div>

        <div className="tidy-group">
          <span className="tidy-group-label">
            <CaseSensitive size={15} aria-hidden="true" /> Change case
          </span>
          <div className="chip-row">
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply((value) => value.toLocaleLowerCase(), 'Changed to lowercase')}>
              lowercase
            </button>
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply((value) => value.toLocaleUpperCase(), 'Changed to UPPERCASE')}>
              UPPERCASE
            </button>
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply(toSentenceCase, 'Changed to Sentence case')}>
              Sentence case
            </button>
            <button type="button" className="action-chip" disabled={empty} onClick={() => apply(toTitleCase, 'Changed to Title Case')}>
              Title Case
            </button>
          </div>
        </div>
      </div>

      <label htmlFor="tidy-input" className="sr-only">
        Text to tidy
      </label>
      <textarea
        id="tidy-input"
        className="textarea tidy-textarea"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setUndo(null);
        }}
        placeholder="Paste messy text here — emails, notes, captions, anything with extra spaces, wobbly quotes, or line breaks that need to behave."
        spellCheck={false}
      />

      <div className="tidy-foot">
        <div className="tidy-stats" aria-live="polite">
          <span>
            <strong>{stats.words}</strong> words
          </span>
          <span>
            <strong>{stats.chars}</strong> characters
          </span>
          <span>
            <strong>{stats.sentences}</strong> sentences
          </span>
          <span>
            <strong>{stats.minutes}</strong> min read
          </span>
        </div>
        <div className="inline-actions">
          <button type="button" className="btn btn--outline btn--sm" onClick={handleUndo} disabled={undo == null}>
            <RotateCcw size={14} aria-hidden="true" /> Undo
          </button>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => {
              setUndo(text);
              setText('');
              notify('Text cleared');
            }}
            disabled={empty}
          >
            <Eraser size={14} aria-hidden="true" /> Clear
          </button>
          <CopyButton text={text} label="Copy text" copiedLabel="Copied" className="btn btn--outline btn--sm" toastMessage="Tidied text copied" disabled={empty} />
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={empty}
            onClick={() => {
              downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'tidied-text.txt');
              notify('Text file downloaded');
            }}
          >
            <Download size={14} aria-hidden="true" /> Download .txt
          </button>
        </div>
      </div>

      {empty && (
        <div className="tidy-empty-hint">
          <Sparkles size={15} aria-hidden="true" />
          <span>Paste text above to wake up the cleanup buttons. Everything stays in this box.</span>
        </div>
      )}
    </div>
  );
}
