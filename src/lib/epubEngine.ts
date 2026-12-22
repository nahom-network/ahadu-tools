import JSZip from 'jszip';
import type { JSZipObject } from 'jszip';
import type { MobiBook, MobiImage } from './mobiTypes';
import { toArrayBuffer } from './format';

const MAX_IMAGE_BYTES = 32 * 1024 * 1024;
const MAX_TEXT_FILE_BYTES = 24 * 1024 * 1024;
const MAX_SPINE_DOCS = 1500;

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jpe: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
};

interface ManifestItem {
  id: string;
  href: string;
  path: string;
  mediaType: string;
  properties: string;
}

export interface ParsedEpub extends MobiBook {
  elapsedMs: number;
  sourceType: 'epub';
}

function decodeUriSafely(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\.?\//, '');
}

function resolvePath(baseFile: string, href: string): string {
  const clean = decodeUriSafely(href.split('#')[0].split('?')[0].trim());
  if (!clean) return '';
  const baseDir = baseFile.includes('/') ? baseFile.slice(0, baseFile.lastIndexOf('/')) : '';
  const parts = (clean.startsWith('/') ? '' : baseDir).split('/').filter(Boolean);
  for (const segment of clean.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (parts.length) parts.pop();
    } else {
      parts.push(segment);
    }
  }
  return parts.join('/');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function xmlElements(root: Document | Element, localName: string): Element[] {
  try {
    return Array.from(root.getElementsByTagNameNS('*', localName));
  } catch {
    return [];
  }
}

function xmlFirst(root: Document | Element, localName: string): Element | null {
  return xmlElements(root, localName)[0] ?? null;
}

function xmlText(root: Document | Element, localName: string): string {
  return xmlFirst(root, localName)?.textContent?.trim() ?? '';
}

function parseXml(source: string): Document {
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('An XML file inside this EPUB is damaged.');
  }
  return doc;
}

function stripMarkup(input: string): string {
  if (!input) return '';
  try {
    const parsed = new DOMParser().parseFromString(input, 'text/html');
    return (parsed.body.textContent ?? '').replace(/\s+/g, ' ').trim();
  } catch {
    return input.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

function readImageHref(element: Element): string | null {
  for (const attr of Array.from(element.attributes)) {
    const name = attr.name.toLowerCase();
    if (name === 'src' || name === 'href' || name.endsWith(':href')) {
      const value = attr.value.trim();
      if (value) return value;
    }
  }
  return null;
}

function guessMime(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return IMAGE_MIME_BY_EXT[ext] ?? '';
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = url;
  });
}

async function rasterizeSvg(bytes: Uint8Array): Promise<Uint8Array | null> {
  let width = 600;
  let height = 800;
  try {
    const text = new TextDecoder().decode(bytes);
    const viewBox = /viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i.exec(text);
    if (viewBox) {
      const w = Number.parseFloat(viewBox[1]);
      const h = Number.parseFloat(viewBox[2]);
      if (w > 0 && h > 0) {
        width = w;
        height = h;
      }
    }
  } catch {
    // Keep the default canvas size.
  }
  const url = URL.createObjectURL(new Blob([toArrayBuffer(bytes)], { type: 'image/svg+xml' }));
  try {
    const image = await loadHtmlImage(url);
    const naturalW = image.naturalWidth || width;
    const naturalH = image.naturalHeight || height;
    // Vector art can be rasterised above its intrinsic size; render at up to
    // 1400px on the long edge (capped at 3× to keep memory reasonable).
    const scale = Math.min(1400 / Math.max(naturalW, naturalH), 3);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(naturalW * scale));
    canvas.height = Math.max(1, Math.round(naturalH * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function parseEpubFile(file: File): Promise<ParsedEpub> {
  const startedAt = performance.now();
  if (file.size === 0) throw new Error('That EPUB file is empty.');
  if (file.size > 100 * 1024 * 1024) {
    throw new Error('That EPUB is larger than 100 MB, which is beyond what this browser tab can handle comfortably.');
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error('That file couldn’t be opened as an EPUB. It may be damaged or not a ZIP-based EPUB.');
  }

  // Build a tolerant lookup for paths (URL-encoded names, odd casing).
  const exactFiles = new Map<string, JSZipObject>();
  const lowerIndex = new Map<string, string>();
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const normalized = normalizePath(name);
    exactFiles.set(normalized, entry);
    lowerIndex.set(normalized.toLowerCase(), normalized);
  }
  const locate = (path: string): JSZipObject | null => {
    const normalized = normalizePath(path);
    const exact = exactFiles.get(normalized);
    if (exact) return exact;
    const mapped = lowerIndex.get(normalized.toLowerCase());
    return mapped ? exactFiles.get(mapped) ?? null : null;
  };
  const readText = async (path: string): Promise<string | null> => {
    const entry = locate(path);
    if (!entry) return null;
    const text = await entry.async('string');
    return text.replace(/^\uFEFF/, '');
  };

  if (!locate('META-INF/container.xml')) {
    throw new Error('This file isn’t a valid EPUB: its META-INF/container.xml is missing.');
  }

  // Cheap DRM check: font obfuscation is fine, content locks are not.
  if (locate('META-INF/rights.xml')) {
    throw new Error(
      'This EPUB appears to be DRM-protected. Ahadu can only convert DRM-free EPUB files.',
    );
  }
  const encryptionXml = await readText('META-INF/encryption.xml');
  if (encryptionXml) {
    const methods = Array.from(encryptionXml.matchAll(/<(?:\w+:)?EncryptionMethod[^>]*Algorithm\s*=\s*["']([^"']+)["']/gi)).map(
      (match) => match[1],
    );
    const knownFontOnly = methods.every(
      (method) =>
        /idpf\.org\/2008\/embedding/i.test(method) || /ns\.adobe\.com\/pdf\/enc#RC/i.test(method),
    );
    if (methods.length > 0 && !knownFontOnly) {
      throw new Error(
        'This EPUB appears to be DRM-protected. Ahadu can only convert DRM-free EPUB files.',
      );
    }
  }

  // 1. Container -> OPF package path
  const containerXml = await readText('META-INF/container.xml');
  let opfPath = '';
  if (containerXml) {
    try {
      const containerDoc = parseXml(containerXml);
      const rootfile = xmlFirst(containerDoc, 'rootfile');
      opfPath = rootfile?.getAttribute('full-path') ?? '';
    } catch {
      const match = /full-path\s*=\s*["']([^"']+)["']/i.exec(containerXml);
      if (match) opfPath = match[1];
    }
  }
  opfPath = normalizePath(decodeUriSafely(opfPath));
  if (!opfPath || !locate(opfPath)) {
    const anyOpf = Array.from(exactFiles.keys()).find((name) => name.toLowerCase().endsWith('.opf'));
    if (!anyOpf) throw new Error('This EPUB doesn’t contain a package (.opf) file.');
    opfPath = anyOpf;
  }

  const opfXml = await readText(opfPath);
  if (!opfXml) throw new Error('This EPUB’s package file could not be read.');
  const opfDoc = parseXml(opfXml);
  const packageElement = opfDoc.documentElement;
  const version = packageElement.getAttribute('version') ?? '2.0';
  const formatLabel = version.trim().startsWith('3') ? 'EPUB 3' : 'EPUB 2';

  // 2. Metadata
  const title = xmlText(opfDoc, 'title') || file.name.replace(/\.epub$/i, '') || 'Untitled book';
  const creators = xmlElements(opfDoc, 'creator')
    .map((element) => element.textContent?.trim() ?? '')
    .filter(Boolean);
  const contributors = xmlElements(opfDoc, 'contributor')
    .map((element) => element.textContent?.trim() ?? '')
    .filter(Boolean);
  const author = creators.length > 0 ? Array.from(new Set(creators)).join(', ') : Array.from(new Set(contributors)).join(', ');
  const publisher = xmlText(opfDoc, 'publisher');
  const description = stripMarkup(xmlText(opfDoc, 'description'));
  const language = xmlText(opfDoc, 'language');
  const rights = xmlText(opfDoc, 'rights');
  let isbn = '';
  for (const identifier of xmlElements(opfDoc, 'identifier')) {
    const candidate = (identifier.textContent ?? '').trim();
    if (/isbn/i.test(candidate) || /^[\dXx-]{10,17}$/.test(candidate)) {
      isbn = candidate.replace(/^isbn[:\s-]*/i, '');
      break;
    }
  }

  // 3. Manifest
  const manifestById = new Map<string, ManifestItem>();
  const manifestByPath = new Map<string, ManifestItem>();
  for (const element of xmlElements(opfDoc, 'item')) {
    const id = element.getAttribute('id') ?? '';
    const href = element.getAttribute('href') ?? '';
    if (!id || !href) continue;
    const item: ManifestItem = {
      id,
      href,
      path: resolvePath(opfPath, href),
      mediaType: (element.getAttribute('media-type') ?? '').toLowerCase(),
      properties: (element.getAttribute('properties') ?? '').toLowerCase(),
    };
    manifestById.set(id, item);
    manifestByPath.set(item.path.toLowerCase(), item);
  }

  // 4. Spine + guide
  const spine: ManifestItem[] = [];
  for (const itemref of xmlElements(opfDoc, 'itemref')) {
    if ((itemref.getAttribute('linear') ?? '').toLowerCase() === 'no') continue;
    const idref = itemref.getAttribute('idref') ?? '';
    const item = manifestById.get(idref);
    if (item) spine.push(item);
  }
  if (spine.length === 0) {
    throw new Error('This EPUB doesn’t list any readable spine documents.');
  }

  const guide = xmlElements(opfDoc, 'reference').map((element) => ({
    type: (element.getAttribute('type') ?? '').toLowerCase(),
    href: element.getAttribute('href') ?? '',
    path: resolvePath(opfPath, element.getAttribute('href') ?? ''),
  }));
  const coverGuide = guide.find((entry) => entry.type === 'cover');

  // 5. Cover candidate from EPUB3 properties, EPUB2 <meta name="cover">, or guide.
  let coverImagePath: string | null = null;
  let coverXhtmlPath: string | null = null;
  const metaCoverId = xmlElements(opfDoc, 'meta').find(
    (element) => (element.getAttribute('name') ?? '').toLowerCase() === 'cover',
  )?.getAttribute('content');
  if (metaCoverId) {
    const item = manifestById.get(metaCoverId);
    if (item?.mediaType.startsWith('image/') || guessMime(item?.path ?? '')) {
      coverImagePath = item?.path ?? null;
    } else if (item) {
      coverXhtmlPath = item.path;
    }
  }
  if (!coverImagePath) {
    const coverItem = Array.from(manifestById.values()).find(
      (item) =>
        item.properties.split(/\s+/).includes('cover-image') ||
        (item.mediaType.startsWith('image/') && /(?:^|[/_-])cover(?:[/_.-]|$)/i.test(item.path) && !/thumb|_th\./i.test(item.path)),
    );
    if (coverItem) coverImagePath = coverItem.path;
  }
  if (!coverImagePath && coverGuide) {
    if (guessMime(coverGuide.path) || manifestByPath.get(coverGuide.path.toLowerCase())?.mediaType.startsWith('image/')) {
      coverImagePath = coverGuide.path;
    } else {
      coverXhtmlPath = coverGuide.path;
    }
  }
  if (coverXhtmlPath && !manifestByPath.has(coverXhtmlPath.toLowerCase())) {
    coverXhtmlPath = null;
  }

  // 6. Images + spine processing
  const images: MobiImage[] = [];
  const imageIndexByPath = new Map<string, number | null>();
  const warnings: string[] = [];
  let imageBytesTotal = 0;
  let skippedSvg = 0;
  let skippedLarge = false;
  let skippedExternal = false;
  let coverIndex: number | null = null;

  const reserveImageBytes = (count: number): boolean => {
    if (imageBytesTotal + count > MAX_IMAGE_BYTES) {
      skippedLarge = true;
      return false;
    }
    imageBytesTotal += count;
    return true;
  };

  async function getImageIndex(rawPath: string): Promise<number | null> {
    const path = normalizePath(rawPath);
    const key = path.toLowerCase();
    if (imageIndexByPath.has(key)) return imageIndexByPath.get(key) ?? null;
    imageIndexByPath.set(key, null);
    const entry = locate(path);
    if (!entry) return null;
    const manifest = manifestByPath.get(key);
    let mime = manifest?.mediaType?.startsWith('image/') ? manifest.mediaType : guessMime(path);
    if (!mime) mime = 'image/jpeg';
    const ext = path.split('.').pop()?.toLowerCase() ?? '';
    if (mime === 'image/svg+xml' || ext === 'svg') {
      const raw = await entry.async('uint8array');
      const png = await rasterizeSvg(raw);
      if (!png) {
        skippedSvg += 1;
        return null;
      }
      if (!reserveImageBytes(png.length)) return null;
      const index = images.length + 1;
      images.push({ index, rec: 0, mime: 'image/png', data: bytesToBase64(png) });
      imageIndexByPath.set(key, index);
      return index;
    }
    const bytes = await entry.async('uint8array');
    if (!bytes.length) return null;
    if (mime === 'image/jpg') mime = 'image/jpeg';
    if (!reserveImageBytes(bytes.length)) return null;
    const index = images.length + 1;
    images.push({ index, rec: 0, mime, data: bytesToBase64(bytes) });
    imageIndexByPath.set(key, index);
    return index;
  }

  async function processSpineDocument(docPath: string, source: string): Promise<string> {
    const htmlDoc = new DOMParser().parseFromString(source, 'text/html');
    htmlDoc.querySelectorAll('script, style, link, title, base').forEach((node) => node.remove());
    const body = htmlDoc.body;
    if (!body) return '';

    const imageElements = Array.from(body.querySelectorAll('img, image'));
    for (const element of imageElements) {
      const href = readImageHref(element);
      if (!href) continue;
      if (/^(https?:)?\/\//i.test(href) || /^data:/i.test(href)) {
        if (!/^data:/i.test(href)) skippedExternal = true;
        continue;
      }
      const target = resolvePath(docPath, href);
      const index = await getImageIndex(target);
      if (index == null) {
        element.remove();
        continue;
      }
      if (element.tagName.toLowerCase() === 'image') {
        const replacement = htmlDoc.createElement('img');
        replacement.setAttribute('recindex', String(index));
        const alt = element.getAttribute('alt');
        if (alt) replacement.setAttribute('alt', alt);
        if (element.parentNode) element.replaceWith(replacement);
      } else {
        element.setAttribute('recindex', String(index));
        element.removeAttribute('src');
        element.removeAttribute('srcset');
        element.removeAttribute('loading');
      }
    }

    if (
      coverXhtmlPath &&
      docPath.toLowerCase() === coverXhtmlPath.toLowerCase() &&
      coverIndex == null
    ) {
      const firstWithImage = body.querySelector('img[recindex]');
      if (firstWithImage) {
        const parsed = Number.parseInt(firstWithImage.getAttribute('recindex') ?? '', 10);
        if (Number.isFinite(parsed) && parsed > 0) coverIndex = parsed;
      }
    }

    return body.innerHTML;
  }

  const parts: string[] = [];
  let processedDocs = 0;

  for (const item of spine.slice(0, MAX_SPINE_DOCS)) {
    const isHtml =
      /html|xhtml/i.test(item.mediaType) || /\.x?html?$/i.test(item.path);
    if (!isHtml) continue;
    const source = await readText(item.path);
    if (!source) continue;
    if (source.length > MAX_TEXT_FILE_BYTES) {
      warnings.push(`“${item.href}” was skipped because it’s unusually large.`);
      continue;
    }
    const content = await processSpineDocument(item.path, source);
    if (!content.trim()) continue;
    const hasText = (content.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().length > 0);
    const hasImage = content.includes('recindex=');
    if (!hasText && !hasImage) continue;
    if (parts.length > 0) parts.push('<mbp:pagebreak></mbp:pagebreak>');
    parts.push(content);
    processedDocs += 1;
  }

  if (processedDocs === 0) {
    throw new Error('No readable chapters were found inside this EPUB.');
  }

  // Cover image is loaded last so spine images get first claim on the image budget.
  if (coverImagePath) {
    const index = await getImageIndex(coverImagePath);
    if (index != null) coverIndex = index;
  }
  if (coverIndex == null) {
    const fallback = Array.from(manifestById.values()).find(
      (item) =>
        item.mediaType.startsWith('image/') &&
        /cover/i.test(item.path) &&
        !/thumb|_th\./i.test(item.path),
    );
    if (fallback) {
      const index = await getImageIndex(fallback.path);
      if (index != null) coverIndex = index;
    }
  }

  if (spine.length > MAX_SPINE_DOCS) {
    warnings.push(`Only the first ${MAX_SPINE_DOCS} spine documents were converted.`);
  }
  if (skippedLarge) {
    warnings.push('Some large images were left out so the conversion could stay within memory limits.');
  }
  if (skippedSvg > 0) {
    warnings.push(`${skippedSvg} SVG ${skippedSvg === 1 ? 'image' : 'images'} couldn’t be rasterised and were skipped.`);
  }
  if (skippedExternal) {
    warnings.push('Remote images weren’t fetched, keeping the conversion private and offline.');
  }

  const html = `<html><body>${parts.join('')}</body></html>`;
  const audioVideo = Array.from(manifestById.values()).filter((item) =>
    /^(audio|video)\//.test(item.mediaType),
  ).length;
  if (audioVideo > 0) {
    warnings.push('Audio and video aren’t included in the PDF; the book’s text and images are.');
  }

  return {
    ok: true,
    sourceType: 'epub',
    title,
    author,
    publisher,
    description,
    isbn,
    language,
    rights,
    html,
    coverIndex,
    images,
    stats: {
      format: formatLabel,
      compression: 'ZIP / Deflate',
      encoding: 'UTF-8',
      textRecords: processedDocs,
      images: images.length,
    },
    warnings,
    elapsedMs: performance.now() - startedAt,
  };
}
