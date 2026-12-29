import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { normalizeHex } from './color';

export const DOODLE_MODULE = 24;
export const DOODLE_QUIET = 4;

export const DOODLE_FONTS = [
  { id: 'patrick-hand', label: 'Patrick Hand', family: 'Patrick Hand' },
  { id: 'gochi-hand', label: 'Gochi Hand', family: 'Gochi Hand' },
  { id: 'indie-flower', label: 'Indie Flower', family: 'Indie Flower' },
  { id: 'caveat-brush', label: 'Caveat Brush', family: 'Caveat Brush' },
  { id: 'permanent-marker', label: 'Permanent Marker', family: 'Permanent Marker' },
  { id: 'rock-salt', label: 'Rock Salt', family: 'Rock Salt' },
] as const;

export type DoodleFontId = (typeof DOODLE_FONTS)[number]['id'];

export const DOODLE_NOISE_STYLES = [
  { id: 'dots', label: 'Dots' },
  { id: 'squiggles', label: 'Squiggles' },
  { id: 'stars', label: 'Stars' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'crosses', label: 'Crosses' },
] as const;

export type DoodleNoiseStyle = (typeof DOODLE_NOISE_STYLES)[number]['id'];

export const DOODLE_DEFAULTS: DoodleOptions = {
  url: 'https://ahadutools.pages.dev',
  text: 'Hi! you should check out my epic website at ahadutools.pages.dev',
  font: 'patrick-hand',
  noise: 'dots',
  ink: '#14145A',
  deco: '#B0305C',
  paper: '#FFFDF5',
};

export interface DoodleOptions {
  url: string;
  text: string;
  font: DoodleFontId;
  noise: DoodleNoiseStyle;
  ink: string;
  deco: string;
  paper: string;
}

export interface DoodleLetter {
  ch: string;
  h: number;
  cx: number;
  cy: number;
}

export interface DoodleRow {
  y: number;
  x0: number;
  x1: number;
}

export interface DoodleMatrix {
  version: number;
  size: number;
  data: Uint8Array | number[];
}

export type DoodleRenderResult =
  | {
      ok: true;
      scanned: boolean;
      width: number;
      height: number;
      version: number;
      moduleCount: number;
    }
  | {
      ok: false;
      message: string;
    };

export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function doodleSeed(options: Pick<DoodleOptions, 'url' | 'text' | 'font' | 'noise'>): number {
  const input = [options.url.trim(), options.text, options.font, options.noise].join('|');
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** The three corner markers (including their separator rows/columns). */
export function doodleFinderCell(row: number, col: number, size: number): boolean {
  return (row < 8 && col < 8) || (row < 8 && col >= size - 8) || (row >= size - 8 && col < 8);
}

const ALIGNMENT_CENTERS: Record<number, number[]> = {
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

function alignmentCenters(size: number): Array<[number, number]> {
  const version = (size - 17) / 4;
  const coordinates = ALIGNMENT_CENTERS[version];
  if (!coordinates) return [];
  const centers: Array<[number, number]> = [];
  for (const row of coordinates) {
    for (const col of coordinates) {
      const overlapsFinder =
        (row - 2 < 8 && col - 2 < 8) ||
        (row - 2 < 8 && col + 2 >= size - 8) ||
        (row + 2 >= size - 8 && col - 2 < 8);
      if (!overlapsFinder) centers.push([row, col]);
    }
  }
  return centers;
}

/**
 * The alignment patterns are solid 5×5 squares too. Keeping them crisp makes
 * the code reliably detectable by jsQR (and phone cameras) while the words
 * and noise remain free to decorate the data modules.
 */
export function doodleAlignmentCell(row: number, col: number, size: number): boolean {
  return alignmentCenters(size).some(
    ([centerRow, centerCol]) => Math.abs(row - centerRow) <= 2 && Math.abs(col - centerCol) <= 2,
  );
}

export function doodleFunctionCell(row: number, col: number, size: number): boolean {
  return doodleFinderCell(row, col, size) || doodleAlignmentCell(row, col, size);
}

interface DoodleRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface DoodleBlock {
  y: number;
  segments: Array<[number, number]>;
  capacity: number;
}

function doodleObstacles(size: number): DoodleRect[] {
  const rects: DoodleRect[] = [
    { x0: 0, y0: 0, x1: 8.5, y1: 8 },
    { x0: size - 8.5, y0: 0, x1: size, y1: 8 },
    { x0: 0, y0: size - 8, x1: 8.5, y1: size },
  ];
  for (const [row, col] of alignmentCenters(size)) {
    rects.push({ x0: col - 2.5, y0: row - 2.5, x1: col + 3.5, y1: row + 3.5 });
  }
  return rects;
}

function subtractSegment(
  segments: Array<[number, number]>,
  rect: DoodleRect,
): Array<[number, number]> {
  const next: Array<[number, number]> = [];
  for (const [start, end] of segments) {
    if (rect.x1 <= start + 0.001 || rect.x0 >= end - 0.001) {
      next.push([start, end]);
      continue;
    }
    if (rect.x0 > start + 0.001) next.push([start, rect.x0]);
    if (rect.x1 < end - 0.001) next.push([rect.x1, end]);
  }
  return next;
}

function buildDoodleBlocks(size: number, h: number, rowCount: number): DoodleBlock[] | null {
  const offset = Math.max(0, (size - rowCount * h) / 2);
  const obstacles = doodleObstacles(size);
  const blocks: DoodleBlock[] = [];
  for (let index = 0; index < rowCount; index += 1) {
    const y = offset + index * h;
    let segments: Array<[number, number]> = [[0, size]];
    for (const rect of obstacles) {
      if (y < rect.y1 - 0.001 && y + h > rect.y0 + 0.001) {
        segments = subtractSegment(segments, rect);
      }
    }
    segments = segments
      .filter(([start, end]) => end - start > 0.5)
      .sort((a, b) => a[0] - b[0]);
    if (!segments.length) return null;
    const capacity = Math.max(...segments.map(([start, end]) => end - start));
    blocks.push({ y, segments, capacity });
  }
  return blocks;
}

/** Free horizontal bands for a row count, using the widest free segment per band. */
export function buildDoodleRows(size: number, h: number): DoodleRow[] {
  const count = Math.max(1, Math.floor((size + 0.5) / h));
  const blocks = buildDoodleBlocks(size, h, count);
  if (!blocks) return [];
  return blocks.map((block) => {
    const widest = [...block.segments].sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
    return { y: block.y, x0: widest[0], x1: widest[1] };
  });
}

export function createDoodleQrMatrix(url: string): DoodleMatrix {
  for (let version = 4; version <= 10; version += 1) {
    try {
      const created = QRCode.create(url, { version, errorCorrectionLevel: 'H' });
      return {
        version,
        size: created.modules.size,
        data: created.modules.data,
      };
    } catch {
      if (version === 10) {
        throw new Error('Use a shorter link.');
      }
    }
  }
  throw new Error('Use a shorter link.');
}

const MIN_DOODLE_FONT = 1.5;
const FONT_STEP = 0.25;

interface DoodleMetric {
  chars: Array<{ ch: string; cw: number }>;
  width: number;
}

interface DoodleLine {
  block: DoodleBlock;
  width: number;
  chars: Array<{ ch: string; cw: number }>;
}

function packDoodleLines(
  metrics: DoodleMetric[],
  blocks: DoodleBlock[],
  space: number,
): DoodleLine[] | null {
  const lines: DoodleLine[] = [];
  let blockIndex = 0;
  let current: DoodleLine | null = null;

  for (const metric of metrics) {
    if (current) {
      const gap = current.chars.length ? space : 0;
      if (current.width + gap + metric.width <= current.block.capacity + 0.001) {
        current.width += gap + metric.width;
        current.chars.push(...metric.chars);
        continue;
      }
      lines.push(current);
      current = null;
      blockIndex += 1;
    }
    if (blockIndex >= blocks.length) return null;
    const block = blocks[blockIndex];
    if (metric.width > block.capacity + 0.001) return null;
    current = { block, width: metric.width, chars: [...metric.chars] };
  }
  if (current) lines.push(current);
  if (lines.length !== blocks.length) return null;
  return lines;
}

export function layoutDoodleWords(
  words: string[],
  size: number,
  measure: (text: string, h: number) => number,
): DoodleLetter[] | null {
  if (!words.length) return [];
  const maxH = Math.round(size * 0.62 * 4) / 4;
  for (let h = maxH; h >= MIN_DOODLE_FONT - 1e-6; h -= FONT_STEP) {
    const metrics: DoodleMetric[] = words.map((word) => {
      const chars = Array.from(word).map((ch) => ({
        ch,
        cw: measure(ch, h) / DOODLE_MODULE,
      }));
      return {
        chars,
        width: chars.reduce((total, item) => total + item.cw, 0),
      };
    });
    const space = h * 0.35;
    const maxRows = Math.max(1, Math.floor((size + 0.5) / h));
    for (let rowCount = 1; rowCount <= maxRows; rowCount += 1) {
      const blocks = buildDoodleBlocks(size, h, rowCount);
      if (!blocks) continue;
      const lines = packDoodleLines(metrics, blocks, space);
      if (!lines) continue;
      const centeredSegments = lines.map((line) => {
        const centeredStart = (size - line.width) / 2;
        const centeredEnd = centeredStart + line.width;
        return line.block.segments.find(
          ([start, end]) => start <= centeredStart + 0.001 && end >= centeredEnd - 0.001,
        );
      });
      if (rowCount === 1 && !centeredSegments[0]) continue;
      const placed: DoodleLetter[] = [];
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        let segment = centeredSegments[index];
        let x: number;
        if (segment) {
          x = (size - line.width) / 2;
        } else {
          segment = [...line.block.segments]
            .filter(([start, end]) => end - start >= line.width - 0.001)
            .sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
          if (!segment) continue;
          x = segment[0] + (segment[1] - segment[0] - line.width) / 2;
        }
        const cy = line.block.y + h / 2;
        for (const char of line.chars) {
          placed.push({ ch: char.ch, h, cx: x + char.cw / 2, cy });
          x += char.cw;
        }
      }
      if (placed.length) return placed;
    }
  }
  return null;
}

function parseHex(value: string, fallback: string): [number, number, number] {
  const normalized = normalizeHex(value) ?? fallback;
  return [
    parseInt(normalized.slice(1, 3), 16),
    parseInt(normalized.slice(3, 5), 16),
    parseInt(normalized.slice(5, 7), 16),
  ];
}

export async function renderClassicDoodleQr(
  canvas: HTMLCanvasElement,
  options: DoodleOptions,
): Promise<DoodleRenderResult> {
  const url = options.url.trim();
  if (!url) {
    return { ok: false, message: 'Type the link the QR code should open.' };
  }

  const font = DOODLE_FONTS.find((item) => item.id === options.font) ?? DOODLE_FONTS[0];
  const noise = DOODLE_NOISE_STYLES.some((item) => item.id === options.noise) ? options.noise : 'dots';
  const ink = parseHex(options.ink, DOODLE_DEFAULTS.ink);
  const deco = parseHex(options.deco, DOODLE_DEFAULTS.deco);
  const paper = parseHex(options.paper, DOODLE_DEFAULTS.paper);

  try {
    await document.fonts.load(`400 40px "${font.family}"`, 'Aa');
  } catch {
    // The browser falls back to cursive if the bundled font is unavailable.
  }

  let matrix: DoodleMatrix;
  try {
    matrix = createDoodleQrMatrix(url);
  } catch (caught) {
    return {
      ok: false,
      message: caught instanceof Error ? caught.message : 'Use a shorter link.',
    };
  }

  const random = createSeededRandom(doodleSeed({ url, text: options.text, font: options.font, noise }));
  const rnd = (min: number, max: number) => min + random() * (max - min);

  const S = DOODLE_MODULE;
  const Q = DOODLE_QUIET;
  const n = matrix.size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return { ok: false, message: 'Canvas is unavailable in this browser.' };
  }
  const x = context;
  const isDark = (row: number, col: number) => Boolean(matrix.data[row * n + col]);

  canvas.width = (n + 2 * Q) * S;
  canvas.height = (n + 2 * Q) * S;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, canvas.width, canvas.height);

  const words = options.text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let measuredH = -1;
  const letters = layoutDoodleWords(words, n, (text, h) => {
    if (h !== measuredH) {
      x.font = `${h * S}px "${font.family}", cursive`;
      measuredH = h;
    }
    return x.measureText(text).width;
  });
  if (!letters) {
    return { ok: false, message: 'Use fewer words.' };
  }

  x.fillStyle = '#000';
  x.strokeStyle = '#000';

  const glyphSize = Math.ceil((letters[0]?.h ?? 8) * S * 1.6);
  const glyph = document.createElement('canvas');
  glyph.width = glyphSize;
  glyph.height = glyphSize;
  const g = glyph.getContext('2d', { willReadFrequently: true });

  const drawLetter = (letter: DoodleLetter) => {
    if (!g) return;
    const size = glyphSize;
    g.clearRect(0, 0, size, size);
    g.font = `${letter.h * S}px "${font.family}", cursive`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = S * 0.2;
    g.lineJoin = 'round';
    g.strokeStyle = '#000';
    g.fillStyle = '#000';
    g.strokeText(letter.ch, size / 2, size / 2);
    g.fillText(letter.ch, size / 2, size / 2);
    const pixels = g.getImageData(0, 0, size, size).data;

    let best: { score: number; X: number; Y: number; a: number } | null = null;
    for (let t = 0; t < 250; t += 1) {
      const X = (letter.cx + Q + rnd(-0.35, 0.35)) * S;
      const Y = (letter.cy + Q + rnd(-0.5, 0.5)) * S;
      const angle = rnd(-0.08, 0.08);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const R = letter.h * 0.6;
      let score = 0;
      const rowStart = Math.floor(Y / S - Q - R);
      const rowEnd = Math.floor(Y / S - Q + R);
      const colStart = Math.floor(X / S - Q - R);
      const colEnd = Math.floor(X / S - Q + R);
      for (let row = rowStart; row <= rowEnd; row += 1) {
        for (let col = colStart; col <= colEnd; col += 1) {
          if (row < 0 || col < 0 || row >= n || col >= n) continue;
          const dx = (col + Q + 0.5) * S - X;
          const dy = (row + Q + 0.5) * S - Y;
          const u = Math.round(dx * cos + dy * sin + size / 2);
          const v = Math.round(-dx * sin + dy * cos + size / 2);
          if (u >= 0 && v >= 0 && u < size && v < size && pixels[(v * size + u) * 4 + 3] > 128) {
            score += isDark(row, col) ? 1 : -1.2;
          }
        }
      }
      if (!best || score > best.score) best = { score, X, Y, a: angle };
    }
    if (!best) return;
    x.save();
    x.translate(best.X, best.Y);
    x.rotate(best.a);
    x.drawImage(glyph, -size / 2, -size / 2);
    x.restore();
  };

  const center = (row: number, col: number): [number, number] => [
    (col + Q + 0.5) * S,
    (row + Q + 0.5) * S,
  ];

  const drawFunctionPatterns = () => {
    for (let row = 0; row < n; row += 1) {
      for (let col = 0; col < n; col += 1) {
        if (!doodleFunctionCell(row, col, n)) continue;
        x.fillStyle = isDark(row, col) ? '#000' : '#fff';
        x.fillRect((col + Q) * S, (row + Q) * S, S, S);
      }
    }
  };

  letters.forEach(drawLetter);
  drawFunctionPatterns();

  const art = x.getImageData(0, 0, canvas.width, canvas.height);
  const artData = art.data;

  const mistakes: Array<{ r: number; k: number; o: number }> = [];
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      if (doodleFunctionCell(row, col, n)) continue;
      const [cx, cy] = center(row, col);
      const pixelIndex = (Math.floor(cy) * canvas.width + Math.floor(cx)) * 4;
      const inked = artData[pixelIndex] < 128;
      if (isDark(row, col) !== inked) mistakes.push({ r: row, k: col, o: random() });
    }
  }
  mistakes.sort((a, b) => a.o - b.o);

  const repair = (share: number) => {
    const picked = mistakes.slice(0, Math.ceil(mistakes.length * share));
    const need = new Set<string>();
    for (const { r, k } of picked) {
      if (isDark(r, k)) {
        need.add(`${r},${k}`);
        continue;
      }
      const [cx, cy] = center(r, k);
      x.fillStyle = '#fff';
      x.beginPath();
      x.arc(cx, cy, S * 0.2, 0, 7);
      x.fill();
    }
    x.fillStyle = '#000';
    x.strokeStyle = '#000';
    x.lineCap = 'round';
    while (need.size) {
      const key = need.values().next().value as string;
      need.delete(key);
      const [startRow, startCol] = key.split(',').map(Number);
      const startPoint = center(startRow, startCol);
      x.beginPath();
      if (noise === 'squiggles') {
        let r = startRow;
        let k = startCol;
        let p = startPoint;
        const [X, Y] = p;
        let linked = false;
        x.lineWidth = S * 0.5;
        x.moveTo(X, Y);
        x.lineTo(X, Y);
        for (let i = 0; i < 3; i += 1) {
          const next = [
            [0, 1],
            [1, 0],
            [1, 1],
            [1, -1],
          ].find(([a, b]) => need.has(`${r + a},${k + b}`));
          if (!next) break;
          linked = true;
          r += next[0];
          k += next[1];
          need.delete(`${r},${k}`);
          const q = center(r, k);
          x.quadraticCurveTo(
            (p[0] + q[0]) / 2 + ((r * 7 + k) % 9 - 4),
            (p[1] + q[1]) / 2 + ((k * 5 + r) % 9 - 4),
            q[0],
            q[1],
          );
          p = q;
        }
        x.stroke();
        if (!linked) {
          x.beginPath();
          x.arc(X, Y, S * 0.23, 0, 7);
          x.fill();
        }
      } else if (noise === 'crosses') {
        const [X, Y] = startPoint;
        const d = S * 0.27;
        x.lineWidth = S * 0.24;
        x.moveTo(X - d, Y - d);
        x.lineTo(X + d, Y + d);
        x.moveTo(X + d, Y - d);
        x.lineTo(X - d, Y + d);
        x.stroke();
      } else if (noise === 'stars') {
        const [X, Y] = startPoint;
        for (let i = 0; i < 10; i += 1) {
          const angle = (i * Math.PI) / 5 - Math.PI / 2;
          const R = S * (i % 2 ? 0.25 : 0.5);
          x.lineTo(X + R * Math.cos(angle), Y + R * Math.sin(angle));
        }
        x.fill();
      } else if (noise === 'hearts') {
        const [X, Y] = startPoint;
        const d = S * 0.4;
        x.moveTo(X, Y + d);
        x.bezierCurveTo(X - d * 1.8, Y - d * 0.2, X - d * 0.7, Y - d * 1.5, X, Y - d * 0.5);
        x.bezierCurveTo(X + d * 0.7, Y - d * 1.5, X + d * 1.8, Y - d * 0.2, X, Y + d);
        x.fill();
      } else {
        const [X, Y] = startPoint;
        x.arc(X, Y, S * 0.23, 0, 7);
        x.fill();
      }
    }
  };

  const draw = (share: number) => {
    x.putImageData(art, 0, 0);
    repair(share);
    drawFunctionPatterns();
  };

  const scanCanvas = document.createElement('canvas');
  scanCanvas.width = canvas.width;
  scanCanvas.height = canvas.height;
  const scanContext = scanCanvas.getContext('2d', { willReadFrequently: true });
  const scans = (scale: number) => {
    if (!scanContext) return false;
    const dimension = Math.max(1, Math.round(canvas.width * scale));
    scanContext.drawImage(canvas, 0, 0, dimension, dimension);
    const pixels = scanContext.getImageData(0, 0, dimension, dimension);
    return jsQR(pixels.data, dimension, dimension)?.data === url;
  };

  let share = 0.5;
  for (; share < 1; share += 0.1) {
    draw(share);
    if (scans(1) && scans(0.4)) break;
  }
  draw(Math.min(1, share + 0.15));

  const tinted = x.getImageData(0, 0, canvas.width, canvas.height);
  const data = tinted.data;
  for (let i = 0; i < data.length; i += 4) {
    const t = 1 - data[i] / 255;
    const color = artData[i] < 128 ? ink : deco;
    for (let channel = 0; channel < 3; channel += 1) {
      data[i + channel] = paper[channel] + (color[channel] - paper[channel]) * t;
    }
  }
  x.putImageData(tinted, 0, 0);

  const scanned = scans(1);
  glyph.width = 0;
  glyph.height = 0;
  scanCanvas.width = 0;
  scanCanvas.height = 0;

  return {
    ok: true,
    scanned,
    width: canvas.width,
    height: canvas.height,
    version: matrix.version,
    moduleCount: n,
  };
}
