import type { jsPDF } from 'jspdf';
import regularFontUrl from '../assets/fonts/Spectral-Regular.ttf?url';
import boldFontUrl from '../assets/fonts/Spectral-Bold.ttf?url';
import italicFontUrl from '../assets/fonts/Spectral-Italic.ttf?url';
import boldItalicFontUrl from '../assets/fonts/Spectral-BoldItalic.ttf?url';
import type { MobiBook, MobiImage } from './mobiTypes';
import { sanitizeFilename, yieldToBrowser } from './format';

export type PageSizeKey = 'a4' | 'letter' | 'a5';

export interface PdfOptions {
  pageSize: PageSizeKey;
  includeCover: boolean;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

export interface PdfResult {
  blob: Blob;
  filename: string;
  pageCount: number;
  bodyPages: number;
  bytes: number;
}

export const PAGE_SIZES: Record<PageSizeKey, { label: string; width: number; height: number }> = {
  a4: { label: 'A4', width: 595.28, height: 841.89 },
  letter: { label: 'US Letter', width: 612, height: 792 },
  a5: { label: 'A5', width: 419.53, height: 595.28 },
};

const INK: [number, number, number] = [19, 38, 31];
const MUTED: [number, number, number] = [99, 118, 108];
const LINE: [number, number, number] = [203, 212, 201];
const ORANGE: [number, number, number] = [255, 91, 47];
const LIME: [number, number, number] = [216, 240, 106];
const COBALT: [number, number, number] = [43, 73, 255];
const PAPER: [number, number, number] = [255, 254, 248];

const FONT_SCALE_MAP: Record<number, number> = {
  1: 0.78,
  2: 0.88,
  3: 1,
  4: 1.15,
  5: 1.5,
  6: 1.85,
  7: 2.2,
};

const HEADING_SCALES = [2.25, 1.85, 1.55, 1.3, 1.15, 1.05];

type Align = 'left' | 'center' | 'right' | 'justify';
type FontStyleName = 'normal' | 'bold' | 'italic' | 'bolditalic';

interface InlineStyle {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  scale: number;
  link: boolean;
}

interface InlineItem {
  type: 'text' | 'break';
  text: string;
  style: InlineStyle;
}

interface WalkContext {
  align: Align;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  scale: number;
  link: boolean;
  indent: number;
  headingLevel: number | null;
  pre: boolean;
}

interface ParagraphBlock {
  type: 'paragraph';
  items: InlineItem[];
  align: Align;
  indent: number;
  headingLevel: number | null;
}

interface ImageBlock {
  type: 'image';
  imageIndex: number;
  align: Align;
}

interface PageBreakBlock {
  type: 'pagebreak';
}

interface RuleBlock {
  type: 'rule';
}

interface SpacerBlock {
  type: 'space';
  height: number;
}

type Block = ParagraphBlock | ImageBlock | PageBreakBlock | RuleBlock | SpacerBlock;

interface PreparedImage {
  dataUrl: string;
  format: 'JPEG' | 'PNG';
  width: number;
  height: number;
}

interface WordToken {
  text: string;
  style: InlineStyle;
  size: number;
  width: number;
  spaceWidth: number;
}

const BASE_CTX: WalkContext = {
  align: 'justify',
  bold: false,
  italic: false,
  underline: false,
  scale: 1,
  link: false,
  indent: 0,
  headingLevel: null,
  pre: false,
};

const CHAPTER_RE =
  /^(chapter|part|book|prologue|epilogue|introduction|preface|foreword|afterword|contents|table of contents|act\s+[ivxlcdm\d]|scene\s+[ivxlcdm\d]|letter\s+[ivxlcdm\d]|[ivxlcdm]+\s*[—–.-]\s*\S)/i;

const BLOCK_TAGS = new Set([
  'p',
  'div',
  'blockquote',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'section',
  'article',
  'aside',
  'header',
  'footer',
  'main',
  'nav',
  'figure',
  'figcaption',
  'center',
  'form',
  'fieldset',
  'address',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'pre',
]);

const SKIP_TAGS = new Set(['script', 'style', 'head', 'title', 'meta', 'link', 'guide', 'reference', 'metadata']);

// ---------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

interface FontBundle {
  regular: string;
  bold: string;
  italic: string;
  boldItalic: string;
}

let fontBundlePromise: Promise<FontBundle> | null = null;

async function loadFontBundle(): Promise<FontBundle> {
  if (!fontBundlePromise) {
    fontBundlePromise = (async () => {
      const urls = [regularFontUrl, boldFontUrl, italicFontUrl, boldItalicFontUrl];
      const buffers = await Promise.all(
        urls.map(async (url) => {
          const response = await fetch(url);
          if (!response.ok) throw new Error('Could not load the PDF typeface.');
          return response.arrayBuffer();
        }),
      );
      return {
        regular: arrayBufferToBase64(buffers[0]),
        bold: arrayBufferToBase64(buffers[1]),
        italic: arrayBufferToBase64(buffers[2]),
        boldItalic: arrayBufferToBase64(buffers[3]),
      };
    })().catch((error) => {
      fontBundlePromise = null;
      throw error;
    });
  }
  return fontBundlePromise;
}

function registerFonts(doc: jsPDF, fonts: FontBundle): void {
  doc.addFileToVFS('Spectral-Regular.ttf', fonts.regular);
  doc.addFileToVFS('Spectral-Bold.ttf', fonts.bold);
  doc.addFileToVFS('Spectral-Italic.ttf', fonts.italic);
  doc.addFileToVFS('Spectral-BoldItalic.ttf', fonts.boldItalic);
  doc.addFont('Spectral-Regular.ttf', 'Spectral', 'normal');
  doc.addFont('Spectral-Bold.ttf', 'Spectral', 'bold');
  doc.addFont('Spectral-Italic.ttf', 'Spectral', 'italic');
  doc.addFont('Spectral-BoldItalic.ttf', 'Spectral', 'bolditalic');
}

// ---------------------------------------------------------------------------
// DOM -> blocks
// ---------------------------------------------------------------------------

function styleOf(ctx: WalkContext): InlineStyle {
  return {
    bold: ctx.bold,
    italic: ctx.italic,
    underline: ctx.underline,
    scale: Math.min(3.2, Math.max(0.55, ctx.scale)),
    link: ctx.link,
  };
}

function parseAlign(value: string | null, fallback: Align): Align {
  switch ((value ?? '').toLowerCase().trim()) {
    case 'center':
    case 'middle':
      return 'center';
    case 'right':
      return 'right';
    case 'left':
      return 'left';
    case 'justify':
    case 'full':
      return 'justify';
    default:
      return fallback;
  }
}

function headingLevelOf(tag: string): number | null {
  if (/^h[1-6]$/.test(tag)) return Number(tag[1]);
  return null;
}

function resolveImageIndex(element: Element): number | null {
  const recindex = element.getAttribute('recindex');
  if (recindex) {
    const parsed = Number.parseInt(recindex, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const src = element.getAttribute('src') ?? '';
  const embed = /kindle:embed:([0-9A-Va-v]+)/.exec(src);
  if (embed) {
    let value = 0;
    for (const char of embed[1].toUpperCase()) {
      const digit = '0123456789ABCDEFGHIJKLMNOPQRSTUV'.indexOf(char);
      if (digit < 0) break;
      value = value * 32 + digit;
    }
    if (value > 0) return value;
  }
  return null;
}

function cleanInlineItems(items: InlineItem[]): InlineItem[] {
  const cleaned: InlineItem[] = [];
  for (const item of items) {
    if (item.type === 'break') {
      while (cleaned.length && cleaned[cleaned.length - 1].type === 'text') {
        const last = cleaned[cleaned.length - 1];
        const trimmed = last.text.replace(/\s+$/g, '');
        if (trimmed) {
          last.text = trimmed;
          break;
        }
        cleaned.pop();
      }
      if (cleaned.length && cleaned[cleaned.length - 1].type === 'break') continue;
      cleaned.push(item);
      continue;
    }

    let text = item.text.replace(/[\t\n\r\f ]+/g, ' ').replace(/\u00a0/g, ' ');
    if (!text) continue;
    const previous = cleaned[cleaned.length - 1];
    if (previous && previous.type === 'break') text = text.replace(/^\s+/, '');
    if (!cleaned.length) text = text.replace(/^\s+/, '');
    if (!text) continue;

    if (
      previous &&
      previous.type === 'text' &&
      previous.style.bold === item.style.bold &&
      previous.style.italic === item.style.italic &&
      previous.style.underline === item.style.underline &&
      previous.style.scale === item.style.scale &&
      previous.style.link === item.style.link
    ) {
      previous.text += text;
    } else {
      cleaned.push({ type: 'text', text, style: item.style });
    }
  }

  while (cleaned.length) {
    const last = cleaned[cleaned.length - 1];
    if (last.type === 'break') {
      cleaned.pop();
      continue;
    }
    const trimmed = last.text.replace(/\s+$/g, '');
    if (trimmed) {
      last.text = trimmed;
      break;
    }
    cleaned.pop();
  }

  return cleaned.filter((item) => item.type === 'break' || item.text.trim().length > 0);
}

function inlineTextOf(items: InlineItem[]): string {
  return items
    .map((item) => (item.type === 'break' ? ' ' : item.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

class BlockCollector {
  blocks: Block[] = [];
  private inline: InlineItem[] = [];
  private readonly imageIndices: Set<number>;

  constructor(imageIndices: Set<number>) {
    this.imageIndices = imageIndices;
  }

  collect(root: Element): Block[] {
    this.walkChildren(root, BASE_CTX);
    this.flush(BASE_CTX);
    return this.blocks;
  }

  private flush(ctx: Pick<WalkContext, 'align' | 'indent' | 'headingLevel'>): void {
    const items = cleanInlineItems(this.inline);
    this.inline = [];
    if (!items.length) return;
    const visible = items.some((item) => item.type === 'break' || item.text.trim().length > 0);
    if (!visible) return;
    this.blocks.push({
      type: 'paragraph',
      items,
      align: ctx.align,
      indent: ctx.indent,
      headingLevel: ctx.headingLevel,
    });
  }

  private pushText(text: string, ctx: WalkContext): void {
    if (!text) return;
    if (ctx.pre) {
      const lines = text.replace(/\r\n?/g, '\n').split('\n');
      lines.forEach((line, index) => {
        if (line) this.inline.push({ type: 'text', text: line.replace(/\t/g, ' '), style: styleOf(ctx) });
        if (index < lines.length - 1) this.inline.push({ type: 'break', text: '', style: styleOf(ctx) });
      });
      return;
    }
    this.inline.push({ type: 'text', text, style: styleOf(ctx) });
  }

  private emitImage(index: number, align: Align, ctx: Pick<WalkContext, 'align' | 'indent' | 'headingLevel'>): void {
    this.flush(ctx);
    if (!this.imageIndices.has(index)) return;
    this.blocks.push({
      type: 'image',
      imageIndex: index,
      align: align === 'justify' ? 'center' : align,
    });
  }

  private walkChildren(parent: Node, ctx: WalkContext): void {
    const children = parent.childNodes;
    for (let i = 0; i < children.length; i += 1) {
      this.walkNode(children[i], ctx);
    }
  }

  private walkNode(node: Node, ctx: WalkContext): void {
    if (node.nodeType === Node.TEXT_NODE) {
      this.pushText(node.nodeValue ?? '', ctx);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const element = node as Element;
    const tag = element.tagName.toLowerCase();

    if (SKIP_TAGS.has(tag)) return;

    if (tag === 'br') {
      this.inline.push({ type: 'break', text: '', style: styleOf(ctx) });
      return;
    }

    if (tag === 'img') {
      const index = resolveImageIndex(element);
      if (index != null) this.emitImage(index, ctx.align, ctx);
      return;
    }

    if (tag === 'mbp:pagebreak' || tag === 'pagebreak' || tag.includes('pagebreak')) {
      this.flush(ctx);
      this.blocks.push({ type: 'pagebreak' });
      // HTML parsers treat `<mbp:pagebreak/>` as an open tag (custom elements
      // can't self-close in HTML), so the rest of the book can end up nested
      // inside it. Walk any children so no content is lost.
      if (element.childNodes.length > 0) this.walkChildren(element, ctx);
      return;
    }

    if (tag === 'hr') {
      this.flush(ctx);
      this.blocks.push({ type: 'rule' });
      return;
    }

    const headingLevel = headingLevelOf(tag);

    if (BLOCK_TAGS.has(tag) || headingLevel != null) {
      // A block boundary closes any loose inline text in the parent context.
      this.flush(ctx);

      const blockAlignAttr = element.getAttribute('align');
      let blockCtx: WalkContext = { ...ctx };

      if (headingLevel != null) {
        blockCtx = {
          ...blockCtx,
          headingLevel,
          scale: HEADING_SCALES[headingLevel - 1],
          bold: true,
          align: parseAlign(blockAlignAttr, 'left'),
        };
      } else {
        if (blockAlignAttr) blockCtx.align = parseAlign(blockAlignAttr, ctx.align);
      }

      if (tag === 'center') blockCtx.align = 'center';
      if (tag === 'pre') {
        blockCtx.pre = true;
        blockCtx.align = 'left';
      }

      if (tag === 'ul' || tag === 'ol') {
        let itemNumber = 1;
        for (const child of Array.from(element.children)) {
          const childTag = child.tagName.toLowerCase();
          const childCtx: WalkContext = {
            ...blockCtx,
            indent: Math.min(ctx.indent + 16, 48),
            align: parseAlign(child.getAttribute('align'), 'left'),
          };
          const prefix = childTag === 'li' ? (tag === 'ol' ? `${itemNumber++}.  ` : '•  ') : '';
          if (prefix) {
            this.inline.push({ type: 'text', text: prefix, style: styleOf(childCtx) });
          }
          this.walkChildren(child, childCtx);
          this.flush(childCtx);
        }
        return;
      }

      if (tag === 'blockquote') {
        // MOBI files nest blockquotes 10+ deep as layout hacks. Treat them as
        // transparent containers while inheriting their alignment.
        this.walkChildren(element, blockCtx);
        this.flush(blockCtx);
        return;
      }

      if (tag === 'table') {
        blockCtx.align = parseAlign(blockAlignAttr, 'left');
        blockCtx.indent = 0;
        this.walkChildren(element, blockCtx);
        this.flush(blockCtx);
        return;
      }

      this.walkChildren(element, blockCtx);
      this.flush(blockCtx);
      return;
    }

    // Inline element: adjust the style, then keep walking inside the same flow.
    let inlineCtx: WalkContext = { ...ctx };
    switch (tag) {
      case 'b':
      case 'strong':
        inlineCtx.bold = true;
        break;
      case 'i':
      case 'em':
      case 'cite':
      case 'var':
        inlineCtx.italic = true;
        break;
      case 'u':
      case 'ins':
        inlineCtx.underline = true;
        break;
      case 'font': {
        const sizeAttr = Number.parseInt(element.getAttribute('size') ?? '', 10);
        if (Number.isFinite(sizeAttr) && FONT_SCALE_MAP[sizeAttr]) {
          inlineCtx.scale = FONT_SCALE_MAP[sizeAttr];
        }
        break;
      }
      case 'big':
        inlineCtx.scale = Math.min(3.2, inlineCtx.scale * 1.25);
        break;
      case 'small':
      case 'sub':
      case 'sup':
        inlineCtx.scale = Math.max(0.55, inlineCtx.scale * 0.82);
        break;
      case 'a': {
        const href = element.getAttribute('href') ?? '';
        if (/^(https?:|mailto:)/i.test(href)) inlineCtx.link = true;
        break;
      }
      default:
        break;
    }
    this.walkChildren(element, inlineCtx);
  }
}

// ---------------------------------------------------------------------------
// Image preparation
// ---------------------------------------------------------------------------

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Image decode failed'));
    image.src = src;
  });
}

class ImageStore {
  private readonly images = new Map<number, MobiImage>();
  private readonly prepared = new Map<number, Promise<PreparedImage | null>>();

  constructor(images: MobiImage[]) {
    for (const image of images) this.images.set(image.index, image);
  }

  has(index: number): boolean {
    return this.images.has(index);
  }

  prepare(index: number): Promise<PreparedImage | null> {
    const existing = this.prepared.get(index);
    if (existing) return existing;
    const image = this.images.get(index);
    if (!image) return Promise.resolve(null);
    const task = (async (): Promise<PreparedImage | null> => {
      const original = `data:${image.mime};base64,${image.data}`;
      let element: HTMLImageElement;
      try {
        element = await loadHtmlImage(original);
      } catch {
        return null;
      }
      const width = element.naturalWidth || element.width;
      const height = element.naturalHeight || element.height;
      if (!width || !height) return null;

      if (image.mime === 'image/jpeg' || image.mime === 'image/png') {
        return { dataUrl: original, format: image.mime === 'image/jpeg' ? 'JPEG' : 'PNG', width, height };
      }

      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) return null;
        context.drawImage(element, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/png');
        return { dataUrl, format: 'PNG', width, height };
      } catch {
        return null;
      }
    })();
    this.prepared.set(index, task);
    return task;
  }
}

// ---------------------------------------------------------------------------
// PDF layout
// ---------------------------------------------------------------------------

interface PageMetrics {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  headerY: number;
  bottom: number;
  footerY: number;
  contentWidth: number;
  bodyFontSize: number;
  lineFactor: number;
}

class PdfLayout {
  readonly doc: jsPDF;
  readonly book: MobiBook;
  readonly options: PdfOptions;
  readonly metrics: PageMetrics;
  readonly imageStore: ImageStore;
  private y: number;
  private pageHasContent = false;
  private bodyStartPage = 1;
  private coverPage = false;
  private readonly widthCache = new Map<string, number>();
  private readonly spaceCache = new Map<string, number>();
  private lastFontKey = '';
  private imagesUsed = 0;
  private warnings: string[] = [];
  private readonly coverPrepared: PreparedImage | null;

  constructor(doc: jsPDF, book: MobiBook, options: PdfOptions, metrics: PageMetrics, imageStore: ImageStore, coverPrepared: PreparedImage | null) {
    this.doc = doc;
    this.book = book;
    this.options = options;
    this.metrics = metrics;
    this.imageStore = imageStore;
    this.coverPrepared = coverPrepared;
    this.y = metrics.top;
  }

  get totalPages(): number {
    return this.doc.getNumberOfPages();
  }

  get bodyPages(): number {
    return this.totalPages - (this.coverPage ? 1 : 0);
  }

  get imagesPlaced(): number {
    return this.imagesUsed;
  }

  get layoutWarnings(): string[] {
    return this.warnings;
  }

  private static fontStyleName(style: InlineStyle): FontStyleName {
    if (style.bold && style.italic) return 'bolditalic';
    if (style.bold) return 'bold';
    if (style.italic) return 'italic';
    return 'normal';
  }

  private setFont(styleName: FontStyleName, size: number): void {
    const key = `${styleName}|${size.toFixed(2)}`;
    if (this.lastFontKey !== key) {
      this.doc.setFont('Spectral', styleName);
      this.doc.setFontSize(size);
      this.lastFontKey = key;
    }
  }

  private measure(text: string, style: InlineStyle, size: number): number {
    const styleName = PdfLayout.fontStyleName(style);
    const key = `${styleName}|${size.toFixed(2)}|${text}`;
    const cached = this.widthCache.get(key);
    if (cached != null) return cached;
    this.setFont(styleName, size);
    const width = this.doc.getTextWidth(text);
    if (this.widthCache.size > 12000) this.widthCache.clear();
    this.widthCache.set(key, width);
    return width;
  }

  private measureSpace(style: InlineStyle, size: number): number {
    const styleName = PdfLayout.fontStyleName(style);
    const key = `${styleName}|${size.toFixed(2)}`;
    const cached = this.spaceCache.get(key);
    if (cached != null) return cached;
    this.setFont(styleName, size);
    const width = this.doc.getTextWidth(' ');
    this.spaceCache.set(key, width);
    return width;
  }

  private newPage(): void {
    this.doc.addPage([this.metrics.width, this.metrics.height], this.metrics.width > this.metrics.height ? 'landscape' : 'portrait');
    this.y = this.metrics.top;
    this.pageHasContent = false;
    this.lastFontKey = '';
  }

  private ensureSpace(height: number): void {
    if (this.y + height > this.metrics.bottom) this.newPage();
  }

  async render(): Promise<void> {
    if (this.options.includeCover) {
      this.drawCover();
      this.coverPage = true;
      this.doc.addPage([this.metrics.width, this.metrics.height], 'portrait');
      this.bodyStartPage = 2;
      this.y = this.metrics.top;
      this.lastFontKey = '';
    } else {
      this.bodyStartPage = 1;
    }

    const imageIndices = new Set(this.book.images.map((image) => image.index));
    const parser = new DOMParser();
    const parsed = parser.parseFromString(this.book.html, 'text/html');
    let root: Element = parsed.body;
    if (!root || (!root.textContent?.trim() && !root.querySelector('img'))) {
      root = parsed.documentElement;
    }

    // Strip presentational paragraphs that only exist to add vertical space.
    const collector = new BlockCollector(imageIndices);
    const blocks = collector.collect(root);
    this.options.onProgress?.(0.12);

    for (let i = 0; i < blocks.length; i += 1) {
      this.throwIfAborted();
      const block = blocks[i];
      if (block.type === 'pagebreak') {
        if (this.pageHasContent) this.newPage();
      } else if (block.type === 'rule') {
        this.drawRule();
      } else if (block.type === 'space') {
        this.y += block.height;
      } else if (block.type === 'image') {
        await this.drawImageBlock(block);
      } else {
        this.drawParagraph(block);
      }
      if (i % 20 === 0) {
        this.options.onProgress?.(0.12 + 0.8 * (i / Math.max(1, blocks.length)));
        await yieldToBrowser();
      }
    }

    if (!this.pageHasContent && this.totalPages > this.bodyStartPage) {
      this.doc.deletePage(this.totalPages);
    }
    this.finalizePages();
    this.options.onProgress?.(1);
  }

  private throwIfAborted(): void {
    if (this.options.signal?.aborted) throw new DOMException('Conversion cancelled', 'AbortError');
  }

  // ------------------------------- Cover --------------------------------

  private wrapLines(text: string, styleName: FontStyleName, size: number, maxWidth: number): string[] {
    this.doc.setFont('Spectral', styleName);
    this.doc.setFontSize(size);
    return this.doc.splitTextToSize(text, maxWidth) as string[];
  }

  private drawCover(): void {
    const { doc, metrics } = this;
    const { width, height, left, right, contentWidth } = metrics;

    doc.setFillColor(...INK);
    doc.rect(0, 0, width, height, 'F');

    // Small brand row
    doc.setFont('Spectral', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...PAPER);
    doc.text('ahadu', left, 44);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...LIME);
    doc.text(`${this.book.sourceType === 'epub' ? 'EPUB' : 'MOBI'} TO PDF  /  ON-DEVICE EDITION`, right, 43, { align: 'right' });
    doc.setDrawColor(...LIME);
    doc.setLineWidth(0.8);
    doc.line(left, 56, right, 56);

    const title = this.book.title || 'Untitled book';
    const author = this.book.author || 'Unknown author';

    if (this.coverPrepared) {
      const frameY = 86;
      const maxFrameW = contentWidth;
      const maxFrameH = height * 0.49;
      const pad = 12;
      const image = this.coverPrepared;
      const availW = maxFrameW - pad * 2;
      const availH = maxFrameH - pad * 2;
      const ratio = Math.min(availW / image.width, availH / image.height);
      const drawW = image.width * ratio;
      const drawH = image.height * ratio;
      const frameW = drawW + pad * 2;
      const frameH = drawH + pad * 2;
      const frameX = left + (contentWidth - frameW) / 2;

      // Offset accent card + paper frame sized around the artwork itself.
      doc.setFillColor(...ORANGE);
      doc.roundedRect(frameX + 9, frameY + 9, frameW, frameH, 10, 10, 'F');
      doc.setFillColor(...PAPER);
      doc.roundedRect(frameX, frameY, frameW, frameH, 10, 10, 'F');

      try {
        doc.addImage(image.dataUrl, image.format, frameX + pad, frameY + pad, drawW, drawH, undefined, 'FAST');
      } catch {
        // If the cover bytes are unusual, the typographic block below still carries the cover.
      }

      const textTop = frameY + maxFrameH + 38;
      const maxTitleHeight = height - textTop - 170;
      let titleSize = 34;
      let titleLines: string[] = [];
      for (const size of [34, 30, 27, 24, 21]) {
        titleSize = size;
        titleLines = this.wrapLines(title, 'bold', size, contentWidth);
        if (titleLines.length <= 3 && titleLines.length * size * 1.05 <= Math.max(maxTitleHeight, 70)) break;
      }
      if (titleLines.length > 4) titleLines = [...titleLines.slice(0, 4).slice(0, -1), `${titleLines.slice(0, 4).slice(-1)[0].replace(/\s+\S*$/, '')}…`];

      doc.setFont('Spectral', 'bold');
      doc.setFontSize(titleSize);
      doc.setTextColor(...PAPER);
      let ty = textTop;
      for (const line of titleLines) {
        doc.text(line, left, ty);
        ty += titleSize * 1.07;
      }

      doc.setFillColor(...ORANGE);
      doc.rect(left, ty - 4, 42, 3.5, 'F');
      ty += 22;

      doc.setFont('Spectral', 'italic');
      doc.setFontSize(13.5);
      doc.setTextColor(...LIME);
      const authorLines = this.wrapLines(author, 'italic', 13.5, contentWidth).slice(0, 2);
      for (const line of authorLines) {
        doc.text(line, left, ty);
        ty += 18;
      }
    } else {
      // Typographic cover with geometric accents
      doc.setFillColor(...LIME);
      doc.circle(width - 46, height - 124, 146, 'F');
      doc.setFillColor(...ORANGE);
      doc.circle(width - 138, height - 72, 50, 'F');
      doc.setFillColor(...COBALT);
      doc.roundedRect(left, height - 72, 132, 20, 10, 10, 'F');
      doc.setFillColor(...PAPER);
      doc.roundedRect(left + 142, height - 72, 46, 20, 10, 10, 'F');

      let titleSize = 50;
      let titleLines: string[] = [];
      for (const size of [50, 44, 38, 33, 28, 24]) {
        titleSize = size;
        titleLines = this.wrapLines(title, 'bold', size, contentWidth);
        if (titleLines.length <= 4) break;
      }
      if (titleLines.length > 5) titleLines = [...titleLines.slice(0, 5)];

      doc.setFillColor(...ORANGE);
      doc.rect(left, 132, 46, 5, 'F');

      let ty = 208;
      doc.setFont('Spectral', 'bold');
      doc.setFontSize(titleSize);
      doc.setTextColor(...PAPER);
      for (const line of titleLines) {
        doc.text(line, left, ty);
        ty += titleSize * 1.05;
      }

      ty += 18;
      doc.setFillColor(...LIME);
      doc.rect(left, ty - 4, 58, 3, 'F');
      ty += 28;

      doc.setFont('Spectral', 'italic');
      doc.setFontSize(15);
      doc.setTextColor(...LIME);
      const authorLines = this.wrapLines(author, 'italic', 15, contentWidth).slice(0, 2);
      for (const line of authorLines) {
        doc.text(line, left, ty);
        ty += 20;
      }

      if (this.book.publisher) {
        ty += 6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...PAPER);
        doc.text(this.book.publisher.slice(0, 70), left, ty);
      }
    }

    // Bottom line
    doc.setDrawColor(70, 96, 84);
    doc.setLineWidth(0.6);
    doc.line(left, height - 58, right, height - 58);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...( [178, 196, 185] as [number, number, number]));
    doc.text('TYPESET IN YOUR BROWSER · ON-DEVICE', left, height - 42);
    doc.text('AHADU TOOLS', right, height - 42, { align: 'right' });
    this.pageHasContent = false;
  }

  // ------------------------------ Blocks --------------------------------

  private drawRule(): void {
    const { doc, metrics } = this;
    this.ensureSpace(16);
    this.y += 5;
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.6);
    doc.line(metrics.left, this.y, metrics.right, this.y);
    this.y += 11;
  }

  private async drawImageBlock(block: ImageBlock): Promise<void> {
    const prepared = await this.imageStore.prepare(block.imageIndex);
    if (!prepared) {
      this.warnings.push('One image in this book could not be decoded and was skipped.');
      return;
    }
    const { doc, metrics } = this;
    const maxW = metrics.contentWidth;
    const maxH = (metrics.bottom - metrics.top) * 0.62;
    let drawW = prepared.width * 0.75;
    let drawH = prepared.height * 0.75;
    const scale = Math.min(1, maxW / drawW, maxH / drawH);
    drawW *= scale;
    drawH *= scale;

    // Tiny decorative images: keep them small but not microscopic.
    if (drawW < 16 && drawH < 16) return;

    this.ensureSpace(drawH + 14);
    let x = metrics.left;
    if (block.align === 'center') x = metrics.left + (maxW - drawW) / 2;
    else if (block.align === 'right') x = metrics.right - drawW;

    try {
      doc.addImage(prepared.dataUrl, prepared.format, x, this.y, drawW, drawH, `ahi-${block.imageIndex}`, 'FAST');
      this.imagesUsed += 1;
      this.y += drawH + 10;
      this.pageHasContent = true;
    } catch {
      this.warnings.push('One image in this book could not be embedded and was skipped.');
    }
  }

  private buildTokens(block: ParagraphBlock, bodyFont: number, headingScale: number | null): WordToken[] {
    const tokens: WordToken[] = [];
    const forceHeading = block.headingLevel != null;
    const scaleFor = (style: InlineStyle) => {
      if (headingScale != null) return headingScale;
      if (forceHeading) return HEADING_SCALES[0];
      return style.scale;
    };

    for (const item of block.items) {
      const style = item.style;
      if (item.type === 'break') {
        tokens.push({ text: '\n', style, size: 0, width: 0, spaceWidth: 0 });
        continue;
      }
      const scale = scaleFor(style);
      const size = bodyFont * scale;
      const parts = item.text.split(/(\s+)/);
      for (const part of parts) {
        if (!part || /^\s+$/.test(part)) continue;
        tokens.push({
          text: part,
          style,
          size,
          width: this.measure(part, style, size),
          spaceWidth: this.measureSpace(style, size),
        });
      }
    }
    return tokens;
  }

  private splitLongToken(token: WordToken, maxWidth: number): WordToken[] {
    if (token.width <= maxWidth) return [token];
    const chars = Array.from(token.text);
    const pieces: WordToken[] = [];
    let start = 0;
    while (start < chars.length) {
      let low = 1;
      let high = chars.length - start;
      let best = 1;
      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const candidate = chars.slice(start, start + mid).join('');
        const width = this.measure(candidate, token.style, token.size);
        if (width <= maxWidth) {
          best = Math.max(1, mid);
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      const text = chars.slice(start, start + best).join('');
      pieces.push({ ...token, text, width: this.measure(text, token.style, token.size) });
      start += best;
    }
    return pieces;
  }

  private drawParagraph(block: ParagraphBlock): void {
    const { doc, metrics } = this;
    const bodyFont = metrics.bodyFontSize;

    // Detect heading-like MOBI paragraphs (e.g. <p><font size="5"><b>Chapter…</b></font></p>).
    let charCount = 0;
    let boldChars = 0;
    let scaleSum = 0;
    let breakCount = 0;
    for (const item of block.items) {
      if (item.type === 'break') {
        breakCount += 1;
        continue;
      }
      const text = item.text.replace(/\s+/g, '');
      const count = text.length;
      charCount += count;
      if (item.style.bold) boldChars += count;
      scaleSum += count * item.style.scale;
    }
    const hasBreak = breakCount > 0;
    const text = inlineTextOf(block.items);
    if (!text && !hasBreak) return;

    const dominantScale = charCount > 0 ? scaleSum / charCount : 1;
    const boldRatio = charCount > 0 ? boldChars / charCount : 0;
    // Large display text (e.g. MOBI <font size="7"> chapter headings) is often
    // not wrapped in <b>, so size + brevity count as heading signals too.
    const displayHeading = dominantScale >= 1.8 && charCount > 0 && charCount <= 95 && breakCount <= 4;
    const isMobiHeading =
      block.headingLevel == null &&
      charCount > 0 &&
      ((dominantScale >= 1.38 && boldRatio >= 0.72 && charCount <= 150 && breakCount <= 3) || displayHeading);
    const isHeading = block.headingLevel != null || isMobiHeading;

    let headingScale: number | null = null;
    if (block.headingLevel != null) {
      headingScale = HEADING_SCALES[block.headingLevel - 1];
    } else if (isMobiHeading) {
      headingScale = Math.min(2.35, Math.max(1.45, dominantScale));
    }

    const tokens = this.buildTokens(block, bodyFont, headingScale);
    if (!tokens.length) return;

    const cleanText = text.replace(/\s+/g, ' ').trim();
    const chapterStart =
      isHeading &&
      cleanText.length > 0 &&
      cleanText.length < 90 &&
      CHAPTER_RE.test(cleanText);

    if (chapterStart && this.pageHasContent) {
      this.newPage();
    }

    const spaceBefore = isHeading ? (this.pageHasContent ? (chapterStart ? 0 : 14) : 0) : this.pageHasContent ? 0 : 0;
    const spaceAfter = isHeading ? 10 : text.length < 3 ? 2 : 5.5;

    this.y += spaceBefore;
    this.ensureSpace((headingScale ?? 1) * bodyFont * 1.5 + 10 + spaceAfter);

    // Build wrapped lines.
    const indent = block.indent;
    const maxLineW = metrics.contentWidth - indent;
    const lines: Array<{ tokens: WordToken[]; gapBefore: number[]; hardBreakAfter: boolean }> = [];
    let current: { tokens: WordToken[]; gapBefore: number[]; naturalWidth: number } = { tokens: [], gapBefore: [], naturalWidth: 0 };

    const commitLine = (hardBreakAfter: boolean) => {
      lines.push({ tokens: current.tokens, gapBefore: current.gapBefore, hardBreakAfter });
      current = { tokens: [], gapBefore: [], naturalWidth: 0 };
    };

    for (const rawToken of tokens) {
      if (rawToken.text === '\n') {
        commitLine(true);
        continue;
      }
      const pieces = this.splitLongToken(rawToken, maxLineW);
      for (const piece of pieces) {
        const gap = current.tokens.length ? current.tokens[current.tokens.length - 1].spaceWidth : 0;
        const needed = current.naturalWidth + gap + piece.width;
        if (current.tokens.length && needed > maxLineW + 0.05) {
          commitLine(false);
        }
        const newGap = current.tokens.length ? current.tokens[current.tokens.length - 1].spaceWidth : 0;
        current.gapBefore.push(newGap);
        current.tokens.push(piece);
        current.naturalWidth += (current.tokens.length > 1 ? newGap : 0) + piece.width;
      }
    }
    if (current.tokens.length) commitLine(false);

    // Drop leading/trailing empty lines created by explicit breaks.
    while (lines.length && lines[0].tokens.length === 0) lines.shift();
    while (lines.length && lines[lines.length - 1].tokens.length === 0) lines.pop();
    if (!lines.length) return;

    const noJustify = hasBreak || block.headingLevel != null || isMobiHeading;
    const applyJustify = block.align === 'justify' && !noJustify;
    const accentWidth = 30;

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
      const line = lines[lineIndex];
      if (!line.tokens.length) {
        const emptyH = bodyFont * metrics.lineFactor;
        this.ensureSpace(emptyH);
        this.y += emptyH;
        this.pageHasContent = true;
        continue;
      }
      const maxSize = line.tokens.reduce((max, token) => Math.max(max, token.size), 0);
      const lineGap = maxSize * 0.32;
      const lineHeight = maxSize * metrics.lineFactor + (lineGap > 0 && maxSize > bodyFont * 1.15 ? lineGap * 0.35 : 0);
      this.ensureSpace(lineHeight);
      const baseline = this.y + maxSize * 0.94;

      const naturalWidth =
        currentNatural(line.tokens, line.gapBefore) +
        line.tokens.slice(1).reduce((sum, _token, idx) => sum + (line.gapBefore[idx + 1] ?? 0), 0);
      const gapCount = Math.max(0, line.tokens.length - 1);
      const isLastLine = lineIndex === lines.length - 1 || line.hardBreakAfter;
      let extraPerGap = 0;
      const shouldJustify = applyJustify && !isLastLine && gapCount > 0 && !line.hardBreakAfter;
      if (shouldJustify) {
        const extra = (maxLineW - naturalWidth) / gapCount;
        if (extra > 0 && extra < maxSize * 0.55) extraPerGap = extra;
      }

      const lineWidth = naturalWidth + extraPerGap * gapCount;
      let x = metrics.left + indent;
      if (block.align === 'center') x = metrics.left + indent + (maxLineW - lineWidth) / 2;
      else if (block.align === 'right') x = metrics.left + indent + (maxLineW - lineWidth);

      this.drawLine(line.tokens, line.gapBefore, x, baseline, extraPerGap);
      this.y += lineHeight;
      this.pageHasContent = true;
    }

    // A small persimmon rule gives headings a recognizable, editorial finish.
    if (isHeading) {
      const accentY = this.y + 3;
      this.ensureSpace(16);
      doc.setFillColor(...ORANGE);
      if (block.align === 'center') {
        doc.rect(metrics.left + metrics.contentWidth / 2 - accentWidth / 2, accentY, accentWidth, 3, 'F');
      } else if (block.align === 'right') {
        doc.rect(metrics.right - accentWidth, accentY, accentWidth, 3, 'F');
      } else {
        doc.rect(metrics.left + indent, accentY, accentWidth, 3, 'F');
      }
      this.y += 12;
    }

    this.y += spaceAfter;

    function currentNatural(tokens: WordToken[], _gaps: number[]): number {
      return tokens.reduce((sum, token) => sum + token.width, 0);
    }
  }

  private drawLine(tokens: WordToken[], gaps: number[], startX: number, baseline: number, extraPerGap: number): void {
    const { doc } = this;
    let x = startX;
    let index = 0;
    while (index < tokens.length) {
      const token = tokens[index];
      const style = token.style;
      const styleName = PdfLayout.fontStyleName(style);
      doc.setFont('Spectral', styleName);
      doc.setFontSize(token.size);
      const color = style.link ? COBALT : INK;
      doc.setTextColor(color[0], color[1], color[2]);

      // Group adjacent tokens with the same style when no special justification
      // gap is needed, which keeps long books fast.
      const canGroup = extraPerGap < 0.01;
      if (canGroup) {
        let text = token.text;
        let groupWidth = token.width;
        let cursor = index + 1;
        while (cursor < tokens.length) {
          const next = tokens[cursor];
          const prev = tokens[cursor - 1];
          if (
            next.style.bold !== style.bold ||
            next.style.italic !== style.italic ||
            next.style.underline !== style.underline ||
            next.style.link !== style.link ||
            Math.abs(next.size - token.size) > 0.01
          ) {
            break;
          }
          const gap = gaps[cursor] ?? prev.spaceWidth;
          const defaultSpace = this.measureSpace(style, token.size);
          // Only absorb the gap into a literal space when it is a normal word space.
          if (Math.abs(gap - 0) < 0.01) break;
          const candidate = `${text} ${next.text}`;
          const candidateWidth = this.measure(candidate, style, token.size);
          // Make sure the measured width matches the advance we would otherwise use.
          if (Math.abs(candidateWidth - (groupWidth + gap + next.width)) > 0.35 && Math.abs(gap - defaultSpace) > 0.05) break;
          text = candidate;
          groupWidth = candidateWidth;
          cursor += 1;
        }
        doc.text(text, x, baseline);
        if (style.underline) {
          doc.setDrawColor(color[0], color[1], color[2]);
          doc.setLineWidth(0.5);
          doc.line(x, baseline + 1.8, x + groupWidth, baseline + 1.8);
        }
        x += groupWidth;
        index = cursor;
        if (index < tokens.length) {
          const nextGap = gaps[index] ?? 0;
          x += nextGap + extraPerGap;
        }
      } else {
        doc.text(token.text, x, baseline);
        if (style.underline) {
          doc.setDrawColor(color[0], color[1], color[2]);
          doc.setLineWidth(0.5);
          doc.line(x, baseline + 1.8, x + token.width, baseline + 1.8);
        }
        x += token.width;
        index += 1;
        if (index < tokens.length) {
          x += (gaps[index] ?? 0) + extraPerGap;
        }
      }
    }
  }

  // --------------------------- Header / footer --------------------------

  private finalizePages(): void {
    const { doc, metrics } = this;
    const total = this.totalPages;
    const title = this.book.title || 'Untitled book';

    for (let page = this.bodyStartPage; page <= total; page += 1) {
      doc.setPage(page);
      const bodyPageNumber = page - this.bodyStartPage + 1;

      // Running header
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
      let shortTitle = title;
      const maxTitleWidth = metrics.contentWidth * 0.66;
      if (doc.getTextWidth(shortTitle) > maxTitleWidth) {
        while (shortTitle.length > 8 && doc.getTextWidth(`${shortTitle}…`) > maxTitleWidth) {
          shortTitle = shortTitle.slice(0, -1);
        }
        shortTitle = `${shortTitle.trim()}…`;
      }
      doc.text(shortTitle, metrics.left, metrics.headerY);
      doc.setFont('helvetica', 'bold');
      doc.text('AHADU TOOLS', metrics.right, metrics.headerY, { align: 'right' });

      doc.setDrawColor(LINE[0], LINE[1], LINE[2]);
      doc.setLineWidth(0.5);
      doc.line(metrics.left, metrics.headerY + 7, metrics.right, metrics.headerY + 7);

      // Footer page number
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(INK[0], INK[1], INK[2]);
      doc.text(String(bodyPageNumber), metrics.width / 2, metrics.footerY, { align: 'center' });
    }
  }
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

export async function convertMobiToPdf(book: MobiBook, options: PdfOptions): Promise<PdfResult> {
  const size = PAGE_SIZES[options.pageSize];
  const isSmall = options.pageSize === 'a5';
  const sideMargin = isSmall ? 38 : 58;
  const metrics: PageMetrics = {
    width: size.width,
    height: size.height,
    left: sideMargin,
    right: size.width - sideMargin,
    top: isSmall ? 58 : 74,
    headerY: isSmall ? 35 : 45,
    bottom: size.height - (isSmall ? 54 : 66),
    footerY: size.height - (isSmall ? 26 : 34),
    contentWidth: size.width - sideMargin * 2,
    bodyFontSize: isSmall ? 10 : 10.8,
    lineFactor: 1.56,
  };

  options.onProgress?.(0.03);
  const fonts = await loadFontBundle();
  const { jsPDF: JsPDF } = await import('jspdf');
  options.onProgress?.(0.08);

  const doc = new JsPDF({
    unit: 'pt',
    format: [size.width, size.height],
    orientation: 'portrait',
    compress: true,
  });
  registerFonts(doc, fonts);
  doc.setProperties({
    title: book.title || 'Untitled book',
    author: book.author || 'Unknown author',
    subject: book.description || 'Converted from ebook with Ahadu Tools',
    keywords: 'MOBI, PDF, ebook, Ahadu Tools, WebAssembly',
    creator: 'Ahadu Tools — in-browser ebook to PDF',
  });

  const imageStore = new ImageStore(book.images);
  let coverPrepared: PreparedImage | null = null;
  if (options.includeCover && book.coverIndex != null) {
    coverPrepared = await imageStore.prepare(book.coverIndex);
  }

  const layout = new PdfLayout(doc, book, options, metrics, imageStore, coverPrepared);
  await layout.render();

  const filename = `${sanitizeFilename(book.title, 'book')}.pdf`;
  const blob = doc.output('blob');
  return {
    blob,
    filename,
    pageCount: layout.totalPages,
    bodyPages: layout.bodyPages,
    bytes: blob.size,
  };
}

/** Small helper exported for tests: builds the token count estimate shown in the UI. */
export function estimateReadingMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}
