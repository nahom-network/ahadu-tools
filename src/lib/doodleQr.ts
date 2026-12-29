import jsQR from 'jsqr';

export const DOODLE_DEFAULT_URL = 'https://ahadutools.pages.dev';
export const DOODLE_DEFAULT_TEXT = 'Hi! this is my site and a valid QR code!';
export const DOODLE_MAX_TEXT = 120;
export const DOODLE_DEFAULT_INK = '#18171C';
export const DOODLE_DEFAULT_PAPER = '#FFFFFF';
export const DOODLE_PNG_SIZE = 1600;

export interface DoodlePath {
  d: string;
  width?: number;
  at?: string;
  paper?: boolean;
  hole?: boolean;
}

export interface DoodleArt {
  size: number;
  paths: DoodlePath[];
}

export interface DoodleWorkerRequest {
  content: string;
  seed: number;
  text: string;
}

export interface DoodleWorkerResponse {
  art?: DoodleArt;
  options: DoodleWorkerRequest;
}

export type DoodleLinkError = 'empty' | 'invalid' | 'too-long' | 'unsupported';

export const DOODLE_LINK_ERRORS: Record<DoodleLinkError, string> = {
  empty: 'Paste a link to make a doodle QR',
  invalid: 'That doesn’t look like a link',
  'too-long': 'That link is too long for a doodle QR. Try a shorter one',
  unsupported: 'Only http and https links work',
};

export const DOODLE_CROWDED_MESSAGE = 'That’s more than fits inside. Try fewer words.';

// ---------------------------------------------------------------- QR capacity

const LAYERS = [
  { blocks: 1, data: 19, parity: 7 },
  { blocks: 1, data: 34, parity: 10 },
  { blocks: 1, data: 55, parity: 15 },
  { blocks: 1, data: 80, parity: 20 },
  { blocks: 1, data: 108, parity: 26 },
  { blocks: 2, data: 68, parity: 18 },
];
const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const VERSIONS = LAYERS.length;

const range = (start: number, end: number, step = 1) => {
  const out: number[] = [];
  for (let index = start; step > 0 ? index < end : index > end; index += step) out.push(index);
  return out;
};

const bits = (value: number, length: number) =>
  range(0, length).map((index) => (value >> (length - 1 - index)) & 1);

const encodeAlnum = (content: string): number[] => {
  const codes = [...content].map((char) => ALNUM.indexOf(char));
  return [
    0,
    0,
    1,
    0,
    ...bits(codes.length, 9),
    ...range(0, codes.length, 2).flatMap((index) => {
      const first = codes[index] ?? 0;
      const second = codes[index + 1];
      return second === undefined ? bits(first, 6) : bits(first * 45 + second, 11);
    }),
  ];
};

const encodeByte = (content: string): number[] => {
  const bytes = [...new TextEncoder().encode(content)];
  return [0, 1, 0, 0, ...bits(bytes.length, 8), ...bytes.flatMap((byte) => bits(byte, 8))];
};

const optimizeContent = (content: string): number[] => {
  const allByte = encodeByte(content);
  const chars = [...content];
  const firstByte = chars.findIndex((char) => !ALNUM.includes(char));
  if (firstByte === -1) return encodeAlnum(content);
  const mixed = [
    ...encodeAlnum(chars.slice(0, firstByte).join('')),
    ...encodeByte(chars.slice(firstByte).join('')),
  ];
  return mixed.length < allByte.length ? mixed : allByte;
};

const capacityOf = (version: number): number => {
  const layer = LAYERS[version - 1];
  return layer === undefined ? 0 : layer.blocks * layer.data * 8;
};

export const doodleContentFits = (content: string): boolean =>
  optimizeContent(content).length <= capacityOf(VERSIONS);

// ---------------------------------------------------------------- link parsing

const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/u;
const LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/iu;
const IPV6 = /^\[[0-9a-f:.]+\]$/iu;

const plausibleHost = (hostname: string): boolean => {
  if (IPV6.test(hostname) || hostname === 'localhost') return true;
  const labels = hostname.replace(/\.$/u, '').split('.');
  return labels.length >= 2 && labels.every((label) => LABEL.test(label));
};

const normalizeLink = (url: URL): string => {
  if (url.username !== '' || url.password !== '') return url.href;
  const tail = url.href.slice(url.origin.length);
  return `${url.origin.toUpperCase()}${tail === '/' ? '' : tail}`;
};

export type DoodleLinkResult = { link: { content: string; host: string }; error?: never } | { link?: never; error: DoodleLinkError };

export function parseDoodleLink(raw: string): DoodleLinkResult {
  const trimmed = raw.trim();
  if (trimmed === '') return { error: 'empty' };
  let url: URL;
  try {
    url = new URL(SCHEME.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return { error: 'invalid' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { error: 'unsupported' };
  if (!plausibleHost(url.hostname)) return { error: 'invalid' };
  const content = normalizeLink(url);
  if (!doodleContentFits(content)) return { error: 'too-long' };
  return { link: { content, host: url.hostname.replace(/^www\./u, '') } };
}

// ---------------------------------------------------------------- SVG helpers

export function doodleFileName(host: string, ext: 'png' | 'svg'): string {
  const slug = (host || 'ahadu').replace(/[^a-z0-9.-]+/giu, '-');
  return `doodle-qr-${slug}.${ext}`;
}

const escapeXmlAttribute = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildDoodleSvg(art: DoodleArt, size: number, ink: string, paper: string): string {
  const total = art.size + 8;
  const paths = art.paths
    .map((path) => {
      if (path.width !== undefined) {
        return `<path d="${escapeXmlAttribute(path.d)}" fill="none" stroke="${ink}" stroke-width="${path.width.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      const transform = path.at === undefined ? '' : ` transform="${escapeXmlAttribute(path.at)}"`;
      const fill = path.paper === true ? paper : ink;
      const rule = path.hole === true ? ' fill-rule="evenodd"' : '';
      return `<path d="${escapeXmlAttribute(path.d)}" fill="${fill}"${rule}${transform}/>`;
    })
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${total} ${total}" width="${size}" height="${size}">` +
    `<rect x="-4" y="-4" width="${total}" height="${total}" fill="${paper}"/>` +
    paths +
    '</svg>'
  );
}

async function svgToCanvas(art: DoodleArt, size: number, ink: string, paper: string): Promise<HTMLCanvasElement | null> {
  const svg = buildDoodleSvg(art, size, ink, paper);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.fillStyle = paper;
    context.fillRect(0, 0, size, size);
    context.drawImage(image, 0, 0, size, size);
    return canvas;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function verifyDoodleArt(
  art: DoodleArt,
  expectedContent: string,
  ink: string,
  paper: string,
): Promise<boolean> {
  const canvas = await svgToCanvas(art, 984, ink, paper);
  if (!canvas) return false;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return false;
  try {
    const full = context.getImageData(0, 0, canvas.width, canvas.height);
    if (jsQR(full.data, canvas.width, canvas.height)?.data === expectedContent) return true;
    const small = document.createElement('canvas');
    small.width = small.height = Math.round(canvas.width * 0.4);
    const smallContext = small.getContext('2d', { willReadFrequently: true });
    if (!smallContext) return false;
    smallContext.drawImage(canvas, 0, 0, small.width, small.height);
    const thumb = smallContext.getImageData(0, 0, small.width, small.height);
    return jsQR(thumb.data, small.width, small.height)?.data === expectedContent;
  } catch {
    return false;
  }
}

export async function renderDoodlePng(
  art: DoodleArt,
  ink: string,
  paper: string,
): Promise<Blob | null> {
  const canvas = await svgToCanvas(art, DOODLE_PNG_SIZE, ink, paper);
  if (!canvas) return null;
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
