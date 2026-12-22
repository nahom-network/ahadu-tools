import { useMemo, useState } from 'react';
import { Dices, KeyRound, ShieldCheck, Sparkles } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { cx, formatLargeCount } from '../lib/format';

interface Recipe {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
}

const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  numbers: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/',
} as const;

const AMBIGUOUS = new Set(['I', 'l', '1', 'O', '0', 'o']);

function randomInt(maxExclusive: number): number {
  if (maxExclusive <= 0) return 0;
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const bucket = new Uint32Array(1);
  do {
    crypto.getRandomValues(bucket);
  } while (bucket[0] >= limit);
  return bucket[0] % maxExclusive;
}

function filterSet(value: string, excludeAmbiguous: boolean): string {
  return excludeAmbiguous ? Array.from(value).filter((char) => !AMBIGUOUS.has(char)).join('') : value;
}

function buildPools(recipe: Recipe) {
  const pools: string[] = [];
  if (recipe.lowercase) pools.push(filterSet(SETS.lower, recipe.excludeAmbiguous));
  if (recipe.uppercase) pools.push(filterSet(SETS.upper, recipe.excludeAmbiguous));
  if (recipe.numbers) pools.push(filterSet(SETS.numbers, recipe.excludeAmbiguous));
  if (recipe.symbols) pools.push(SETS.symbols);
  return pools.filter(Boolean);
}

function generatePassword(recipe: Recipe): { password: string; poolSize: number; entropy: number } {
  const pools = buildPools(recipe);
  if (pools.length === 0) return { password: '', poolSize: 0, entropy: 0 };
  const all = pools.join('');
  const length = Math.max(recipe.length, pools.length);
  const chars: string[] = [];

  // Guarantee at least one character from every selected category.
  for (const pool of pools) {
    chars.push(pool[randomInt(pool.length)]);
  }
  while (chars.length < length) {
    chars.push(all[randomInt(all.length)]);
  }
  // Fisher–Yates shuffle with cryptographic randomness.
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  const password = chars.join('');
  const entropy = password.length * Math.log2(all.length);
  return { password, poolSize: all.length, entropy };
}

function strengthOf(entropy: number): { label: string; level: number } {
  if (entropy < 40) return { label: 'Weak', level: 1 };
  if (entropy < 60) return { label: 'Fair', level: 2 };
  if (entropy < 80) return { label: 'Good', level: 3 };
  if (entropy < 110) return { label: 'Strong', level: 4 };
  return { label: 'Excellent', level: 5 };
}

export default function PasswordGeneratorTool() {
  const [recipe, setRecipe] = useState<Recipe>({
    length: 20,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
    excludeAmbiguous: false,
  });
  const [round, setRound] = useState(0);

  const generated = useMemo(
    () => generatePassword(recipe),
    // The round is the explicit reroll trigger; everything else is the recipe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recipe, round],
  );

  const hasAnySet = recipe.uppercase || recipe.lowercase || recipe.numbers || recipe.symbols;
  const strength = strengthOf(generated.entropy);
  const poolSize = generated.poolSize;

  function patch(next: Partial<Recipe>) {
    setRecipe((current) => ({ ...current, ...next }));
  }

  function toggle(key: 'uppercase' | 'lowercase' | 'numbers' | 'symbols', value: boolean) {
    patch({ [key]: value });
  }

  return (
    <div className="tool-pad">
      <div className="password-display" aria-live="polite">
        <div className="password-topline">
          <span className="mono">Generated password</span>
          <span className="mono">{generated.password.length} characters</span>
        </div>
        {hasAnySet ? (
          <p className="password-text" aria-label={generated.password}>
            {generated.password}
          </p>
        ) : (
          <p className="password-empty">Pick at least one character type below to generate a password.</p>
        )}
      </div>

      <div className="password-meter-row">
        <div className="strength strength--five">
          <div className="strength-bars" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((level) => (
              <span
                key={level}
                className={cx('strength-bar', hasAnySet && level <= strength.level && 'is-on', hasAnySet && `pw-level-${strength.level}`)}
              />
            ))}
          </div>
          <div>
            <strong>{hasAnySet ? strength.label : 'Nothing selected'}</strong>
            <span>
              {hasAnySet
                ? `${generated.entropy.toFixed(1)} bits of entropy · pool of ${poolSize} characters · 1 in ${formatLargeCount(Math.pow(2, generated.entropy))} guesses`
                : 'Enable uppercase, lowercase, numbers, or symbols.'}
            </span>
          </div>
        </div>
        <div className="inline-actions">
          <button type="button" className="btn btn--dark" onClick={() => setRound((value) => value + 1)} disabled={!hasAnySet}>
            <Dices size={17} aria-hidden="true" /> Generate new
          </button>
          <CopyButton
            text={generated.password}
            label="Copy password"
            copiedLabel="Copied"
            className="btn btn--primary"
            toastMessage="Password copied"
            disabled={!hasAnySet}
          />
        </div>
      </div>

      <div className="password-controls panel">
        <div className="field">
          <div className="field-label">
            <label htmlFor="password-length">Password length</label>
            <span className="mono muted">{recipe.length} characters</span>
          </div>
          <input
            id="password-length"
            type="range"
            className="range"
            min={6}
            max={64}
            step={1}
            value={recipe.length}
            style={{ ['--fill' as string]: `${((recipe.length - 6) / 58) * 100}%` }}
            onChange={(event) => patch({ length: Number(event.target.value) })}
          />
          <div className="password-length-presets">
            {[12, 16, 20, 32, 48].map((value) => (
              <button
                key={value}
                type="button"
                className={cx('size-chip', recipe.length === value && 'is-active')}
                onClick={() => patch({ length: value })}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">Character types</span>
          <div className="password-toggles">
            <label className="check check--pill">
              <input type="checkbox" checked={recipe.uppercase} onChange={(event) => toggle('uppercase', event.target.checked)} />
              Uppercase <span className="mono muted">A–Z</span>
            </label>
            <label className="check check--pill">
              <input type="checkbox" checked={recipe.lowercase} onChange={(event) => toggle('lowercase', event.target.checked)} />
              Lowercase <span className="mono muted">a–z</span>
            </label>
            <label className="check check--pill">
              <input type="checkbox" checked={recipe.numbers} onChange={(event) => toggle('numbers', event.target.checked)} />
              Numbers <span className="mono muted">0–9</span>
            </label>
            <label className="check check--pill">
              <input type="checkbox" checked={recipe.symbols} onChange={(event) => toggle('symbols', event.target.checked)} />
              Symbols <span className="mono muted">!@#</span>
            </label>
          </div>
        </div>

        <div className="field">
          <span className="field-label">Tidiness</span>
          <div className="password-toggles">
            <label className="check check--pill">
              <input
                type="checkbox"
                checked={recipe.excludeAmbiguous}
                onChange={(event) => patch({ excludeAmbiguous: event.target.checked })}
              />
              Exclude look-alikes <span className="mono muted">I l 1 O 0 o</span>
            </label>
          </div>
        </div>
      </div>

      <div className="password-notes-grid">
        <div className="passphrase-note">
          <ShieldCheck size={17} aria-hidden="true" />
          <p>
            Characters are drawn with <code>crypto.getRandomValues</code> and shuffled cryptographically. Passwords are
            generated locally and never stored or sent anywhere.
          </p>
        </div>
        <div className="passphrase-note">
          <Sparkles size={17} aria-hidden="true" />
          <p>
            Length beats complexity: every extra character multiplies the search space by the pool size. Aim for 16+ characters
            with all four types for important accounts.
          </p>
        </div>
      </div>

      <div className="passphrase-foot">
        <KeyRound size={15} aria-hidden="true" />
        <span>Use a password manager to keep each generated password unique — and turn on two-factor authentication.</span>
      </div>
    </div>
  );
}
