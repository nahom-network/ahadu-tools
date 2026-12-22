import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export interface PdfParagraph {
  text: string;
  heading?: number;
  bullet?: boolean;
  pageBreakBefore?: boolean;
}

export interface ExtractedPdfText {
  pages: string[];
  text: string;
  paragraphs: PdfParagraph[];
  pageCount: number;
}

interface RawTextItem {
  str?: unknown;
  transform?: unknown;
  width?: unknown;
  height?: unknown;
  fontName?: unknown;
  hasEOL?: unknown;
}

interface PositionedItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

interface TextSegment {
  text: string;
  x0: number;
  x1: number;
  y: number;
  fontSize: number;
}

interface PageLayout {
  width: number;
  height: number;
  blocks: Array<{ lines: TextSegment[] }>;
}

interface PageParagraph {
  text: string;
  x0: number;
  x1: number;
  maxWidth: number;
  fontSize: number;
  heading?: number;
  bullet?: boolean;
}

const BULLET_PATTERN = /^\s*(?:[•●▪◦‣·●○◆◇■□▶▸–—*]|[-–—](?=\s)|\d+[.)]\s|[a-zA-Z][.)]\s)/u;

function isCjkChar(char: string): boolean {
  if (!char) return false;
  const code = char.codePointAt(0) ?? 0;
  return (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0x20000 && code <= 0x2fa1f)
  );
}

function textNeedsSpace(previous: string, next: string): boolean {
  if (!previous || !next) return false;
  if (/\s$/.test(previous) || /^\s/.test(next)) return false;
  const last = Array.from(previous).at(-1) ?? '';
  const first = Array.from(next)[0] ?? '';
  if (isCjkChar(last) || isCjkChar(first)) return false;
  if (/^[,.;:!?，。；：！？、）】》」』"]/.test(first)) return false;
  if (/[（【《「『"]$/.test(last)) return false;
  return true;
}

function appendWithGap(output: string, text: string, gap: number, fontSize: number): string {
  const clean = text.replace(/\u00a0/g, ' ');
  if (!clean) return output;
  if (!output) return clean.trimStart();
  if (/^\s/.test(clean) || /\s$/.test(output)) return output + clean;
  if (gap > fontSize * 0.18 || gap > 0.9) {
    return output + (textNeedsSpace(output, clean) ? ' ' : '') + clean;
  }
  return output + (textNeedsSpace(output, clean) ? '' : '') + clean;
}

function extractPositionedItems(items: unknown[]): { horizontal: PositionedItem[]; rotated: PositionedItem[] } {
  const horizontal: PositionedItem[] = [];
  const rotated: PositionedItem[] = [];

  for (const raw of items) {
    const item = raw as RawTextItem;
    if (typeof item.str !== 'string') continue;
    const text = item.str.replace(/\u0000/g, '');
    const transform = Array.isArray(item.transform) && item.transform.length >= 6 ? (item.transform as number[]) : [12, 0, 0, 12, 0, 0];
    const a = Number(transform[0]) || 0;
    const b = Number(transform[1]) || 0;
    const c = Number(transform[2]) || 0;
    const d = Number(transform[3]) || 0;
    const e = Number(transform[4]) || 0;
    const f = Number(transform[5]) || 0;
    const fontSize = Math.hypot(c, d) || Math.hypot(a, b) || Math.abs(Number(item.height)) || 12;
    const width = Math.max(0, Number(item.width) || 0);
    const height = Math.abs(Number(item.height)) || fontSize;
    const positioned: PositionedItem = { text, x: e, y: f, width, height, fontSize };
    if (Math.abs(b) > 0.05 || Math.abs(c) > 0.05) rotated.push(positioned);
    else if (text.length > 0) horizontal.push(positioned);
  }

  return { horizontal, rotated };
}

function buildSegmentsFromLine(items: PositionedItem[]): TextSegment[] {
  if (!items.length) return [];
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const segments: TextSegment[] = [];
  let current: TextSegment | null = null;
  let previousEnd = 0;

  for (const item of sorted) {
    const text = item.text.replace(/\r/g, '');
    if (!text) continue;
    const fontSize = item.fontSize || 12;
    const gap = current ? item.x - previousEnd : 0;
    const hugeGap = Boolean(current) && gap > Math.max(fontSize * 2, 16);

    if (!current || hugeGap) {
      if (current) segments.push(current);
      current = {
        text: text.trimStart(),
        x0: item.x,
        x1: item.x + Math.max(item.width, text.length * fontSize * 0.35),
        y: item.y,
        fontSize,
      };
    } else {
      const next = appendWithGap(current.text, text, gap, fontSize);
      current.text = next;
      current.x1 = Math.max(current.x1, item.x + Math.max(item.width, 0));
      current.fontSize = Math.max(current.fontSize, fontSize);
    }
    previousEnd = item.x + item.width;
  }

  if (current) segments.push(current);
  return segments
    .map((segment) => ({
      ...segment,
      text: segment.text.replace(/\s+/g, ' ').trim(),
      x1: Math.max(segment.x1, segment.x0 + segment.text.length * segment.fontSize * 0.3),
    }))
    .filter((segment) => segment.text.length > 0);
}

function buildRawLines(items: PositionedItem[]): PositionedItem[][] {
  if (!items.length) return [];
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 2) return b.y - a.y;
    return a.x - b.x;
  });

  const lines: PositionedItem[][] = [];
  for (const item of sorted) {
    const itemFont = item.fontSize || 12;
    const line = lines.find((candidate) => {
      const avgY = candidate.reduce((sum, value) => sum + value.y, 0) / candidate.length;
      const candidateFont = Math.max(...candidate.map((value) => value.fontSize || 12));
      return Math.abs(avgY - item.y) <= Math.max(2.4, Math.min(itemFont, candidateFont) * 0.42);
    });
    if (line) line.push(item);
    else lines.push([item]);
  }

  // Merge lines that are visually on the same baseline even if discovered out of order.
  const merged: PositionedItem[][] = [];
  for (const line of lines) {
    const y = line.reduce((sum, value) => sum + value.y, 0) / line.length;
    const maxFont = Math.max(...line.map((value) => value.fontSize || 12));
    const existing = merged.find((candidate) => {
      const otherY = candidate.reduce((sum, value) => sum + value.y, 0) / candidate.length;
      const otherMax = Math.max(...candidate.map((value) => value.fontSize || 12));
      return Math.abs(otherY - y) <= Math.max(2.4, Math.min(maxFont, otherMax) * 0.42);
    });
    if (existing) existing.push(...line);
    else merged.push([...line]);
  }

  merged.sort((a, b) => {
    const ay = a.reduce((sum, value) => sum + value.y, 0) / a.length;
    const by = b.reduce((sum, value) => sum + value.y, 0) / b.length;
    return by - ay;
  });
  return merged;
}

interface ColumnLayout {
  leftX: number;
  rightX: number;
}

function detectColumns(segments: TextSegment[], pageWidth: number): ColumnLayout | null {
  if (segments.length < 4) return null;

  const sorted = [...segments].sort((a, b) => a.x0 - b.x0);
  const clusters: Array<{ anchor: number; x: number; count: number; segments: TextSegment[] }> = [];
  for (const segment of sorted) {
    const tolerance = Math.max(4.5, segment.fontSize * 0.35);
    const last = clusters.at(-1);
    if (last && Math.abs(segment.x0 - last.anchor) <= tolerance) {
      last.segments.push(segment);
      last.count += 1;
      last.x += (segment.x0 - last.x) / last.count;
    } else {
      clusters.push({ anchor: segment.x0, x: segment.x0, count: 1, segments: [segment] });
    }
  }

  const candidates = clusters.filter((cluster) => cluster.segments.length >= 2);
  let best: ColumnLayout | null = null;
  let bestScore = 0;

  for (const left of candidates) {
    for (const right of candidates) {
      if (right.x <= left.x) continue;
      if (left.x > pageWidth * 0.45) continue;
      if (right.x < pageWidth * 0.28) continue;
      if (right.x - left.x < pageWidth * 0.24) continue;

      const leftNarrow = left.segments.filter((segment) => segment.x1 - segment.x0 <= pageWidth * 0.55);
      const rightNarrow = right.segments.filter((segment) => segment.x1 - segment.x0 <= pageWidth * 0.55);
      if (leftNarrow.length < 2 || rightNarrow.length < 2) continue;

      const leftY = left.segments.map((segment) => segment.y);
      const rightY = right.segments.map((segment) => segment.y);
      const overlap =
        Math.min(Math.max(...leftY), Math.max(...rightY)) -
        Math.max(Math.min(...leftY), Math.min(...rightY));
      if (overlap <= 0) continue;

      const crossing = leftNarrow.filter((segment) => segment.x1 > right.x + 10);
      if (crossing.length > 0) continue;

      const score = overlap * Math.min(left.segments.length, right.segments.length);
      if (score > bestScore) {
        bestScore = score;
        best = { leftX: left.x, rightX: right.x };
      }
    }
  }

  return best;
}

function mergeSegmentsIntoLines(segments: TextSegment[]): TextSegment[] {
  if (!segments.length) return [];
  const sorted = [...segments].sort((a, b) => b.y - a.y || a.x0 - b.x0);
  const groups: TextSegment[][] = [];

  for (const segment of sorted) {
    const group = groups.find((candidate) => {
      const avgY = candidate.reduce((sum, value) => sum + value.y, 0) / candidate.length;
      const maxFont = Math.max(...candidate.map((value) => value.fontSize));
      return Math.abs(avgY - segment.y) <= Math.max(2.4, Math.min(maxFont, segment.fontSize) * 0.42);
    });
    if (group) group.push(segment);
    else groups.push([segment]);
  }

  return groups
    .map((group) => {
      const ordered = [...group].sort((a, b) => a.x0 - b.x0);
      const first = ordered[0];
      let text = '';
      let x1 = first.x0;
      for (const segment of ordered) {
        const gap = segment.x0 - x1;
        text = appendWithGap(text, segment.text, gap, segment.fontSize);
        x1 = Math.max(x1, segment.x1);
      }
      const y = ordered.reduce((sum, value) => sum + value.y, 0) / ordered.length;
      return {
        text: text.replace(/\s+/g, ' ').trim(),
        x0: first.x0,
        x1,
        y,
        fontSize: Math.max(...ordered.map((segment) => segment.fontSize)),
      };
    })
    .filter((line) => line.text.length > 0)
    .sort((a, b) => b.y - a.y || a.x0 - b.x0);
}

function buildOrderedBlocks(
  segments: TextSegment[],
  columns: ColumnLayout,
): Array<{ lines: TextSegment[] }> {
  const { rightX } = columns;
  const leftSegments: TextSegment[] = [];
  const rightSegments: TextSegment[] = [];
  const fullSegments: TextSegment[] = [];

  for (const segment of segments) {
    if (segment.x0 >= rightX - 4) rightSegments.push(segment);
    else if (segment.x1 <= rightX + 10) leftSegments.push(segment);
    else fullSegments.push(segment);
  }

  const leftLines = mergeSegmentsIntoLines(leftSegments);
  const rightLines = mergeSegmentsIntoLines(rightSegments);
  if (leftLines.length < 2 || rightLines.length < 2) {
    return [{ lines: mergeSegmentsIntoLines(segments) }];
  }

  const fullLines = mergeSegmentsIntoLines(fullSegments);
  const allColumnLines = [...leftLines, ...rightLines];
  const colTop = Math.max(...allColumnLines.map((line) => line.y));
  const colBottom = Math.min(...allColumnLines.map((line) => line.y));

  const aboveFull = fullLines.filter((line) => line.y > colTop + 2);
  const belowFull = fullLines.filter((line) => line.y < colBottom - 2);
  const middleFull = fullLines.filter((line) => line.y <= colTop + 2 && line.y >= colBottom - 2);

  const blocks: Array<{ lines: TextSegment[] }> = [];
  if (aboveFull.length) blocks.push({ lines: aboveFull });

  let leftRemaining = [...leftLines];
  let rightRemaining = [...rightLines];
  const takeAbove = (y: number) => {
    const left = leftRemaining.filter((line) => line.y > y + 0.5);
    const right = rightRemaining.filter((line) => line.y > y + 0.5);
    leftRemaining = leftRemaining.filter((line) => line.y <= y + 0.5);
    rightRemaining = rightRemaining.filter((line) => line.y <= y + 0.5);
    if (left.length) blocks.push({ lines: left });
    if (right.length) blocks.push({ lines: right });
  };

  for (const fullLine of middleFull) {
    takeAbove(fullLine.y);
    blocks.push({ lines: [fullLine] });
  }
  if (leftRemaining.length) blocks.push({ lines: leftRemaining });
  if (rightRemaining.length) blocks.push({ lines: rightRemaining });
  if (belowFull.length) blocks.push({ lines: belowFull });

  return blocks;
}

function buildPageLayout(items: unknown[], pageWidth: number, pageHeight: number): PageLayout {
  const { horizontal, rotated } = extractPositionedItems(items);
  const rawLines = buildRawLines(horizontal);
  const lines = rawLines
    .map((lineItems) => buildSegmentsFromLine(lineItems))
    .filter((segments) => segments.length > 0);

  if (rotated.length) {
    const rotatedLines = buildRawLines(rotated).map(buildSegmentsFromLine).filter((segments) => segments.length > 0);
    lines.push(...rotatedLines);
  }

  const flatSegments = lines.flat();
  const columns = detectColumns(flatSegments, pageWidth);
  const blocks = columns
    ? buildOrderedBlocks(flatSegments, columns)
    : [{ lines: mergeSegmentsIntoLines(flatSegments) }];

  return { width: pageWidth, height: pageHeight, blocks };
}

function weightedMedianFontSize(layouts: PageLayout[]): number {
  const buckets = new Map<number, number>();
  for (const layout of layouts) {
    for (const block of layout.blocks) {
      for (const line of block.lines) {
        const key = Math.round(line.fontSize * 2) / 2;
        buckets.set(key, (buckets.get(key) ?? 0) + Math.max(1, line.text.length));
      }
    }
  }
  const entries = Array.from(buckets.entries()).sort((a, b) => a[0] - b[0]);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  let running = 0;
  for (const [size, count] of entries) {
    running += count;
    if (running >= total * 0.5) return size;
  }
  return 12;
}

function headingLevelFor(fontSize: number, bodySize: number): number | undefined {
  if (!bodySize) return undefined;
  const ratio = fontSize / bodySize;
  if (ratio >= 1.55) return 1;
  if (ratio >= 1.24) return 2;
  if (ratio >= 1.1) return 3;
  return undefined;
}

function stripBulletPrefix(text: string): { text: string; bullet: boolean } {
  if (!BULLET_PATTERN.test(text)) return { text, bullet: false };
  return { text, bullet: true };
}

function buildParagraphsForBlock(lines: TextSegment[], bodySize: number): PageParagraph[] {
  if (!lines.length) return [];
  const leftEdge = Math.min(...lines.map((line) => line.x0));
  const rightEdge = Math.max(...lines.map((line) => line.x1));
  const maxWidth = Math.max(1, rightEdge - leftEdge);

  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const gap = lines[i - 1].y - lines[i].y;
    if (gap > 0 && gap < Math.max(lines[i - 1].fontSize, lines[i].fontSize) * 4) gaps.push(gap);
  }
  gaps.sort((a, b) => a - b);
  const medianGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : bodySize * 1.2;
  const normalGap = Math.max(medianGap, bodySize * 0.9);

  const paragraphs: PageParagraph[] = [];
  let currentText = '';
  let currentLine: TextSegment | null = null;
  let currentFontSize = bodySize;
  let currentHeading: number | undefined;
  let currentBullet = false;

  const flush = () => {
    const text = currentText.replace(/\s+/g, ' ').trim();
    if (text) {
      paragraphs.push({
        text,
        x0: currentLine?.x0 ?? leftEdge,
        x1: currentLine?.x1 ?? leftEdge,
        maxWidth,
        fontSize: currentFontSize,
        heading: currentHeading,
        bullet: currentBullet,
      });
    }
    currentText = '';
    currentLine = null;
    currentFontSize = bodySize;
    currentHeading = undefined;
    currentBullet = false;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const previous = index > 0 ? lines[index - 1] : null;
    const isBullet = BULLET_PATTERN.test(line.text);
    const heading = headingLevelFor(line.fontSize, bodySize);
    const gap = previous ? previous.y - line.y : 0;
    const fontDelta = previous ? Math.abs(line.fontSize - previous.fontSize) : 0;
    const previousIsShort = previous ? previous.x1 < rightEdge - Math.max(previous.fontSize * 3.8, 28) : false;
    const previousFillsLine = previous ? previous.x1 >= rightEdge - Math.max(previous.fontSize * 2.5, 20) : false;
    const indented = line.x0 > leftEdge + Math.max(line.fontSize * 1.4, 12);

    const shouldStartNew =
      !currentText ||
      isBullet ||
      Boolean(heading && heading !== currentHeading) ||
      fontDelta > Math.max(1.2, bodySize * 0.16) ||
      gap > normalGap * 1.55 ||
      (previousIsShort && !previousFillsLine) ||
      (indented && previousFillsLine);

    if (shouldStartNew) {
      flush();
      currentText = line.text;
      currentLine = line;
      currentFontSize = line.fontSize;
      currentHeading = heading;
      currentBullet = isBullet;
      continue;
    }

    // Join wrapped lines belonging to the same paragraph.
    const previousText = currentText;
    const nextText = line.text;
    if (/[-\u2010\u2011]$/.test(previousText) && /^[a-zà-ÿ]/u.test(nextText)) {
      currentText = previousText.slice(0, -1) + nextText;
    } else if (/\u00ad$/.test(previousText)) {
      currentText = previousText.slice(0, -1) + nextText;
    } else if (/%$/.test(previousText) && /^\d/.test(nextText)) {
      currentText = `${previousText}${nextText}`;
    } else {
      currentText = `${previousText}${textNeedsSpace(previousText, nextText) ? ' ' : ''}${nextText}`;
    }
    currentLine = line;
    currentFontSize = Math.max(currentFontSize, line.fontSize);
    if (heading && (!currentHeading || heading < currentHeading)) currentHeading = heading;
  }
  flush();

  return paragraphs;
}

function buildPageParagraphs(layout: PageLayout, bodySize: number): PageParagraph[] {
  const paragraphs: PageParagraph[] = [];
  for (const block of layout.blocks) {
    paragraphs.push(...buildParagraphsForBlock(block.lines, bodySize));
  }
  return paragraphs.filter((paragraph) => paragraph.text.trim().length > 0);
}

export async function extractPdfTextWithPdfJs(input: Uint8Array): Promise<ExtractedPdfText> {
  if (!input || input.byteLength === 0) throw new Error('That file is empty.');
  const data = input.slice();
  const loadingTask = pdfjsLib.getDocument({
    data,
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
    useWorkerFetch: false,
    disableFontFace: true,
    useSystemFonts: false,
    verbosity: 0,
  });

  let pdf: Awaited<typeof loadingTask.promise> | null = null;
  try {
    pdf = await loadingTask.promise;
    const layouts: PageLayout[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      layouts.push(buildPageLayout(content.items, viewport.width, viewport.height));
      page.cleanup();
    }

    const bodySize = weightedMedianFontSize(layouts);
    const pages: string[] = [];
    const paragraphs: PdfParagraph[] = [];

    layouts.forEach((layout, pageIndex) => {
      const pageParagraphs = buildPageParagraphs(layout, bodySize);
      const pageText = pageParagraphs.map((paragraph) => paragraph.text).join('\n\n');
      pages.push(pageText);

      pageParagraphs.forEach((paragraph, paragraphIndex) => {
        const { text, bullet } = stripBulletPrefix(paragraph.text);
        paragraphs.push({
          text,
          heading: paragraph.heading,
          bullet: bullet || undefined,
          pageBreakBefore: pageIndex > 0 && paragraphIndex === 0 ? true : undefined,
        });
      });
    });

    const text = pages
      .map((page, index) => (pages.length > 1 ? `--- Page ${index + 1} ---\n${page}` : page))
      .join('\n\n');

    return { pages, text, paragraphs, pageCount: layouts.length };
  } catch (error) {
    const name = typeof error === 'object' && error && 'name' in error ? String((error as { name: unknown }).name) : '';
    if (name === 'PasswordException') {
      throw new Error('This PDF is password-protected. Unlock it first, then convert it to Word.');
    }
    if (name === 'InvalidPDFException') {
      throw new Error('That file isn’t a valid PDF or it is damaged.');
    }
    throw error instanceof Error ? error : new Error('Could not read text from that PDF.');
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
}
