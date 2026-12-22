import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Languages, Sparkles } from 'lucide-react';
import { CopyButton } from '../components/CopyButton';
import { useToast } from '../context/ToastContext';
import { useDraftState } from '../hooks/useDraftState';
import { cx, downloadBlob, formatNumber } from '../lib/format';

type ArtStyle = 'blocks' | 'braille' | 'classic' | 'shade';

const STYLES: Array<{ value: ArtStyle; label: string; hint: string }> = [
  { value: 'blocks', label: 'Blocks', hint: 'Solid █ characters — bold banner style' },
  { value: 'braille', label: 'Braille', hint: '2×4 dots per cell — the most detail' },
  { value: 'classic', label: 'Classic ASCII', hint: 'Pure 7-bit # and space art' },
  { value: 'shade', label: 'Shade', hint: '@#%*+=-:. — soft anti-aliased tones' },
];

const EXAMPLES: Array<{ label: string; text: string }> = [
  { label: 'AHADU', text: 'AHADU' },
  { label: 'ሰላም ዓለም', text: 'ሰላም ዓለም' },
  { label: 'ኢትዮጵያ', text: 'ኢትዮጵያ' },
  { label: 'Hello!', text: 'Hello!' },
];

const FONT_STACK = '"Bricolage Grotesque Variable", "Noto Sans Ethiopic Variable", "Noto Sans", sans-serif';
const BRAILLE_STACK = '"Apple Braille", "Segoe UI Symbol", "Noto Sans Symbols 2", "DejaVu Sans", monospace';
const MAX_CHARS = 120;
const LINE_CHARS = 16;

const BRAILLE_BITS = [
  [0x01, 0x02, 0x04, 0x40],
  [0x08, 0x10, 0x20, 0x80],
];

function splitCodePoints(value: string, size: number): string[] {
  const chars = Array.from(value);
  const chunks: string[] = [];
  for (let i = 0; i < chars.length; i += size) chunks.push(chars.slice(i, i + size).join(''));
  return chunks;
}

function wrapInput(text: string): string[] {
  const output: string[] = [];
  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    if (Array.from(line).length <= LINE_CHARS) {
      output.push(line);
      continue;
    }
    let current = '';
    for (const word of line.split(/\s+/)) {
      const pieces = Array.from(word).length > LINE_CHARS ? splitCodePoints(word, LINE_CHARS) : [word];
      for (const piece of pieces) {
        const candidate = current ? `${current} ${piece}` : piece;
        if (Array.from(candidate).length > LINE_CHARS && current) {
          output.push(current);
          current = piece;
        } else {
          current = candidate;
        }
      }
    }
    if (current) output.push(current);
  }
  return output;
}

async function ensureFonts(text: string): Promise<void> {
  if (!('fonts' in document)) return;
  try {
    await Promise.all([
      document.fonts.load('800 100px "Bricolage Grotesque Variable"', text),
      document.fonts.load('800 100px "Noto Sans Ethiopic Variable"', text),
    ]);
    await document.fonts.ready;
  } catch {
    // Fallback fonts still render if a font fails to load.
  }
}

async function renderTextArt(input: string, columns: number, style: ArtStyle): Promise<string> {
  const lines = wrapInput(input);
  if (lines.length === 0) return '';
  await ensureFonts(input);

  const BASE = 100;
  const LINE_STEP = 112;
  const PAD_X = 18;
  const PAD_Y = 12;
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  if (!measureCtx) throw new Error('Canvas is not available in this browser.');
  const font = `800 ${BASE}px ${FONT_STACK}`;
  measureCtx.font = font;

  const widths = lines.map((line) => measureCtx.measureText(line).width);
  const metrics = lines.map((line) => measureCtx.measureText(line));
  const maxWidth = Math.max(1, ...widths);
  const ascent = Math.max(BASE * 0.78, ...metrics.map((metric) => metric.actualBoundingBoxAscent || 0));
  const descent = Math.max(BASE * 0.22, ...metrics.map((metric) => metric.actualBoundingBoxDescent || 0));
  const totalW = maxWidth + PAD_X * 2;
  const totalH = PAD_Y * 2 + ascent + descent + (lines.length - 1) * LINE_STEP;

  const sampleW = style === 'braille' ? Math.max(24, columns * 2) : Math.max(24, columns);
  const scale = sampleW / totalW;
  const sampleH = Math.max(1, Math.round(totalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  lines.forEach((line, index) => {
    const x = PAD_X + (maxWidth - widths[index]) / 2;
    const y = PAD_Y + ascent + index * LINE_STEP;
    ctx.strokeText(line, x, y);
    ctx.fillText(line, x, y);
  });

  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
  const coverageAt = (x: number, y: number): number => {
    if (x < 0 || x >= sampleW || y < 0 || y >= sampleH) return 0;
    return data[(y * sampleW + x) * 4 + 3] / 255;
  };

  const art: string[] = [];

  if (style === 'braille') {
    const rows = Math.ceil(sampleH / 4);
    for (let row = 0; row < rows; row += 1) {
      let line = '';
      for (let col = 0; col < columns; col += 1) {
        let mask = 0;
        for (let dx = 0; dx < 2; dx += 1) {
          for (let dy = 0; dy < 4; dy += 1) {
            if (coverageAt(col * 2 + dx, row * 4 + dy) > 0.34) {
              mask |= BRAILLE_BITS[dx][dy];
            }
          }
        }
        line += String.fromCodePoint(0x2800 + mask);
      }
      art.push(line.replace(/\u2800+$/g, ''));
    }
  } else if (style === 'blocks' || style === 'classic') {
    const ink = style === 'blocks' ? '█' : '#';
    const threshold = style === 'blocks' ? 0.4 : 0.38;
    for (let y = 0; y < sampleH; y += 1) {
      let line = '';
      for (let x = 0; x < sampleW; x += 1) {
        line += coverageAt(x, y) > threshold ? ink : ' ';
      }
      art.push(line.replace(/\s+$/g, ''));
    }
  } else {
    const ramp = '@#%*+=-:. ';
    for (let y = 0; y < sampleH; y += 1) {
      let line = '';
      for (let x = 0; x < sampleW; x += 1) {
        const coverage = coverageAt(x, y);
        const index = Math.min(ramp.length - 1, Math.max(0, Math.round((1 - coverage) * (ramp.length - 1))));
        line += ramp[index];
      }
      art.push(line.replace(/\s+$/g, ''));
    }
  }

  while (art.length && !art[0].trim()) art.shift();
  while (art.length && !art[art.length - 1].trim()) art.pop();
  return art.join('\n');
}

export default function TextToAsciiTool() {
  const { notify } = useToast();
  const [text, setText] = useDraftState('text-to-ascii:text', 'AHADU');
  const [columns, setColumns] = useDraftState('text-to-ascii:columns', 100);
  const [style, setStyle] = useDraftState<ArtStyle>('text-to-ascii:style', 'blocks');
  const [art, setArt] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0);
  const runRef = useRef(0);

  useEffect(() => {
    const runId = ++runRef.current;
    const trimmed = text.trim();
    if (!trimmed) {
      setArt('');
      setLoading(false);
      setError('Type a word or phrase to turn it into text art.');
      return;
    }
    if (Array.from(text).length > MAX_CHARS) {
      setArt('');
      setLoading(false);
      setError(`Keep it under ${MAX_CHARS} characters so the art stays crisp.`);
      return;
    }
    setError('');
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await renderTextArt(text, columns, style);
        if (runId !== runRef.current) return;
        setArt(result);
      } catch (caught) {
        if (runId !== runRef.current) return;
        setError(caught instanceof Error ? caught.message : 'The text art could not be rendered.');
        setArt('');
      } finally {
        if (runId === runRef.current) setLoading(false);
      }
    }, 140);
    return () => window.clearTimeout(timer);
  }, [text, columns, style, round]);

  const styleMeta = STYLES.find((item) => item.value === style)!;
  const lineCount = useMemo(() => (art ? art.split('\n').length : 0), [art]);
  const usesFallbackFont = useMemo(() => /[^\u0000-\u024f]/.test(text), [text]);

  return (
    <div className="tool-pad">
      <div className="ascii-controls-panel">
        <div className="field">
          <div className="field-label">
            <label htmlFor="text-ascii-input">Text or phrase</label>
            <span className={cx('mono', text.length > MAX_CHARS ? 'text-danger' : 'muted')}>
              {Array.from(text).length}/{MAX_CHARS}
            </span>
          </div>
          <textarea
            id="text-ascii-input"
            className="textarea ascii-textarea"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Type a word, name, or greeting…"
            rows={2}
            spellCheck={false}
          />
          <div className="ascii-examples">
            <span className="mono muted">Try:</span>
            {EXAMPLES.map((example) => (
              <button
                key={example.label}
                type="button"
                className={cx('size-chip', text === example.text && 'is-active')}
                onClick={() => setText(example.text)}
              >
                {example.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ascii-controls-row">
          <div className="field">
            <span className="field-label" id="text-ascii-style-label">
              Art style
            </span>
            <div className="segmented ascii-style-segmented" role="group" aria-labelledby="text-ascii-style-label">
              {STYLES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={style === item.value}
                  onClick={() => setStyle(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <span className="field-hint">{styleMeta.hint}</span>
          </div>

          <div className="field">
            <div className="field-label">
              <label htmlFor="text-ascii-cols">Output width</label>
              <span className="mono muted">{columns} columns</span>
            </div>
            <input
              id="text-ascii-cols"
              type="range"
              className="range"
              min={48}
              max={180}
              step={2}
              value={columns}
              style={{ ['--fill' as string]: `${((columns - 48) / 132) * 100}%` }}
              onChange={(event) => setColumns(Number(event.target.value))}
            />
            <span className="field-hint">Narrower columns make bigger, chunkier letters; wider columns give smoother shapes.</span>
          </div>
        </div>

        <div className="ascii-ethiopic-note">
          <Languages size={16} aria-hidden="true" />
          <span>
            Amharic / Ge’ez is built in: <strong>ሰላም ዓለም</strong>, <strong>ኢትዮጵያ</strong>, and mixed English–Amharic text
            render through the bundled Noto Sans Ethiopic font.
          </span>
        </div>
      </div>

      <div className="ascii-output-wrap">
        <div className="ascii-output-head">
          <div>
            <strong>Text art</strong>
            <span>
              {loading
                ? 'Rendering…'
                : `${formatNumber(lineCount)} lines · ${columns} columns · ${STYLES.find((item) => item.value === style)?.label}`}
            </span>
          </div>
          <div className="inline-actions">
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => setRound((value) => value + 1)}
              disabled={loading || !text.trim()}
            >
              <Sparkles size={14} aria-hidden="true" /> Render again
            </button>
            <CopyButton
              text={art}
              label="Copy art"
              copiedLabel="Copied"
              className="btn btn--outline btn--sm"
              toastMessage="Text art copied"
              disabled={!art}
            />
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={!art}
              onClick={() => {
                downloadBlob(new Blob([art], { type: 'text/plain;charset=utf-8' }), 'ahadu-text-art.txt');
                notify('Text art downloaded');
              }}
            >
              <Download size={15} aria-hidden="true" /> Download .txt
            </button>
          </div>
        </div>
        {error && !art ? (
          <div className="ascii-empty">{error}</div>
        ) : (
          <pre
            className={cx(
              'ascii-output',
              'ascii-output--text',
              style === 'braille' && 'ascii-output--braille',
              usesFallbackFont && style !== 'braille' && 'ascii-output--wide-glyph',
            )}
            style={style === 'braille' ? { fontFamily: BRAILLE_STACK } : undefined}
            tabIndex={0}
            aria-label="Text art output"
            aria-busy={loading}
          >
            {art || (loading ? 'Shaping your letters…' : '')}
          </pre>
        )}
      </div>

      <p className="tool-privacy-line">Rendered on a Canvas in this tab using bundled fonts. Nothing is uploaded.</p>
    </div>
  );
}
