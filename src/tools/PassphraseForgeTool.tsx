import { Fragment, useMemo, useState } from 'react';
import { Dices, KeyRound, ShieldCheck, Sparkles } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { WORDLIST, WORDLIST_SIZE } from '../data/wordlist';
import { cx } from '../lib/format';

const SEPARATORS = [
  { value: '-', label: '-' },
  { value: '.', label: '.' },
  { value: '_', label: '_' },
  { value: ' ', label: 'space' },
  { value: '', label: 'none' },
];

function randomInt(maxExclusive: number): number {
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const bucket = new Uint32Array(1);
  do {
    crypto.getRandomValues(bucket);
  } while (bucket[0] >= limit);
  return bucket[0] % maxExclusive;
}

interface Recipe {
  wordCount: number;
  separator: string;
  capitalize: boolean;
  addNumber: boolean;
}

interface Generated {
  tokens: string[];
  separators: string[];
  phrase: string;
  entropy: number;
}

function generatePassphrase({ wordCount, separator, capitalize, addNumber }: Recipe): Generated {
  const words: string[] = [];
  const separators: string[] = [];
  for (let i = 0; i < wordCount; i += 1) {
    const word = WORDLIST[randomInt(WORDLIST_SIZE)];
    words.push(capitalize ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : word);
    if (i < wordCount - 1) separators.push(separator);
  }
  if (addNumber) {
    separators.push(separator);
    words.push(String(randomInt(100)).padStart(2, '0'));
  }
  const phrase = words
    .map((token, index) => {
      const sep = index < separators.length ? separators[index] : '';
      return `${token}${sep}`;
    })
    .join('');
  const entropy = wordCount * Math.log2(WORDLIST_SIZE) + (addNumber ? Math.log2(100) : 0);
  return { tokens: words, separators, phrase, entropy };
}

function strengthOf(entropy: number): { label: string; level: number } {
  if (entropy < 45) return { label: 'Okay', level: 1 };
  if (entropy < 60) return { label: 'Good', level: 2 };
  if (entropy < 78) return { label: 'Strong', level: 3 };
  return { label: 'Very strong', level: 4 };
}

export default function PassphraseForgeTool() {
  const [wordCount, setWordCount] = useState(5);
  const [separator, setSeparator] = useState('-');
  const [capitalize, setCapitalize] = useState(false);
  const [addNumber, setAddNumber] = useState(true);
  const [round, setRound] = useState(0);

  const generated = useMemo(
    () => generatePassphrase({ wordCount, separator, capitalize, addNumber }),
    // The round is the explicit reroll trigger; everything else is a recipe change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wordCount, separator, capitalize, addNumber, round],
  );

  const strength = strengthOf(generated.entropy);
  const poolSpace = Math.pow(2, generated.entropy);

  return (
    <div className="tool-pad">
      <div className="passphrase-display" aria-live="polite">
        <div className="passphrase-topline">
          <span className="mono">Your passphrase</span>
          <span className="passphrase-count">{generated.tokens.length} pieces · {generated.entropy.toFixed(1)} bits</span>
        </div>
        <p className="passphrase-text" aria-label={generated.phrase}>
          {generated.tokens.map((token, index) => {
            const isNumber = addNumber && index === generated.tokens.length - 1;
            return (
              <Fragment key={`${token}-${index}`}>
                {index > 0 && <span className="pass-sep">{generated.separators[index - 1] || ''}</span>}
                <span className={cx('pass-token', isNumber && 'pass-token--num')}>{token}</span>
              </Fragment>
            );
          })}
        </p>
      </div>

      <div className="passphrase-meter-row">
        <div className="strength">
          <div className="strength-bars" aria-hidden="true">
            {[1, 2, 3, 4].map((level) => (
              <span key={level} className={cx('strength-bar', level <= strength.level && 'is-on', `level-${strength.level}`)} />
            ))}
          </div>
          <div>
            <strong>{strength.label}</strong>
            <span>
              {generated.entropy.toFixed(1)} bits of entropy · 1 in {poolSpace > 1e15 ? `${(poolSpace / 1e15).toFixed(1)} quadrillion` : Math.round(poolSpace).toLocaleString('en-US')} guesses
            </span>
          </div>
        </div>
        <div className="inline-actions">
          <button type="button" className="btn btn--dark" onClick={() => setRound((value) => value + 1)}>
            <Dices size={17} aria-hidden="true" /> New passphrase
          </button>
          <CopyButton
            text={generated.phrase}
            label="Copy"
            copiedLabel="Copied"
            className="btn btn--primary"
            toastMessage="Passphrase copied"
          />
        </div>
      </div>

      <div className="passphrase-controls panel">
        <div className="field">
          <div className="field-label">
            <label htmlFor="pass-words">Words</label>
            <span className="mono muted">
              {wordCount} {wordCount === 1 ? 'word' : 'words'}
            </span>
          </div>
          <input
            id="pass-words"
            type="range"
            className="range"
            min={3}
            max={8}
            step={1}
            value={wordCount}
            style={{ ['--fill' as string]: `${((wordCount - 3) / 5) * 100}%` }}
            onChange={(event) => setWordCount(Number(event.target.value))}
          />
          <div className="range-ticks" aria-hidden="true">
            {[3, 4, 5, 6, 7, 8].map((value) => (
              <span key={value} className={value === wordCount ? 'is-active' : undefined}>
                {value}
              </span>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label" id="pass-sep-label">
            Separator
          </span>
          <div className="segmented" role="group" aria-labelledby="pass-sep-label">
            {SEPARATORS.map((item) => (
              <button
                key={item.label}
                type="button"
                aria-pressed={separator === item.value}
                onClick={() => setSeparator(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="passphrase-toggles">
          <label className="check check--pill">
            <input type="checkbox" checked={capitalize} onChange={(event) => setCapitalize(event.target.checked)} />
            Capitalize words
          </label>
          <label className="check check--pill">
            <input type="checkbox" checked={addNumber} onChange={(event) => setAddNumber(event.target.checked)} />
            <Sparkles size={13} aria-hidden="true" /> Add a number
          </label>
        </div>
      </div>

      <div className="passphrase-note">
        <ShieldCheck size={17} aria-hidden="true" />
        <p>
          Words come from the <strong>EFF Short Wordlist 1</strong> ({WORDLIST_SIZE.toLocaleString('en-US')} words) and are picked
          with <code>crypto.getRandomValues</code>. Six words alone give about 62 bits; add a word every time you want a wider
          safety margin. Nothing is stored or sent.
        </p>
      </div>

      <div className="passphrase-foot">
        <KeyRound size={15} aria-hidden="true" />
        <span>Tip: use a unique passphrase for each account and let a password manager remember it.</span>
      </div>
    </div>
  );
}
