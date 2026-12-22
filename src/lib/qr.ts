import QRCode from 'qrcode';

export type QrEcc = 'L' | 'M' | 'Q' | 'H';
export type QrModuleStyle = 'square' | 'rounded' | 'dots';
export type QrContentType = 'link' | 'text' | 'wifi' | 'email' | 'contact';

export interface QrMatrix {
  size: number;
  data: Uint8Array | number[];
}

export interface QrRenderOptions {
  fg: string;
  bg: string;
  margin: number;
  size: number;
  style: QrModuleStyle;
}

export interface QrTemplate {
  id: string;
  name: string;
  fg: string;
  bg: string;
}

export const QR_TEMPLATES: QrTemplate[] = [
  { id: 'pine', name: 'Pine', fg: '#13261F', bg: '#FFFEF8' },
  { id: 'classic', name: 'Classic', fg: '#000000', bg: '#FFFFFF' },
  { id: 'cobalt', name: 'Cobalt', fg: '#1E37D6', bg: '#EDF3FF' },
  { id: 'berry', name: 'Berry', fg: '#8B1E4B', bg: '#FFF0F6' },
  { id: 'night', name: 'Night', fg: '#F2F6EE', bg: '#13261F' },
  { id: 'persimmon', name: 'Persimmon', fg: '#B9310D', bg: '#FFF4E8' },
];

export interface QrContentFields {
  link: string;
  text: string;
  wifiSsid: string;
  wifiPassword: string;
  wifiEncryption: 'WPA' | 'WEP' | 'nopass';
  wifiHidden: boolean;
  emailTo: string;
  emailSubject: string;
  emailBody: string;
  contactName: string;
  contactOrg: string;
  contactPhone: string;
  contactEmail: string;
  contactUrl: string;
}

export function escapeWifi(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

function escapeVcard(value: string): string {
  return value.replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
}

export function buildQrPayload(type: QrContentType, fields: QrContentFields): string {
  if (type === 'link') return fields.link.trim();
  if (type === 'text') return fields.text;

  if (type === 'wifi') {
    const ssid = fields.wifiSsid.trim();
    if (!ssid) return '';
    const parts = [`T:${fields.wifiEncryption}`, `S:${escapeWifi(ssid)}`];
    if (fields.wifiEncryption !== 'nopass' && fields.wifiPassword) {
      parts.push(`P:${escapeWifi(fields.wifiPassword)}`);
    }
    if (fields.wifiHidden) parts.push('H:true');
    return `WIFI:${parts.join(';')};;`;
  }

  if (type === 'email') {
    const to = fields.emailTo.trim();
    if (!to) return '';
    const params: string[] = [];
    if (fields.emailSubject.trim()) params.push(`subject=${encodeURIComponent(fields.emailSubject.trim())}`);
    if (fields.emailBody.trim()) params.push(`body=${encodeURIComponent(fields.emailBody.trim())}`);
    return `mailto:${to}${params.length ? `?${params.join('&')}` : ''}`;
  }

  const name = fields.contactName.trim();
  const org = fields.contactOrg.trim();
  const phone = fields.contactPhone.trim();
  const email = fields.contactEmail.trim();
  const url = fields.contactUrl.trim();
  if (!name && !org && !phone && !email && !url) return '';
  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  if (name) {
    lines.push(`FN:${escapeVcard(name)}`);
    lines.push(`N:${escapeVcard(name)};;;;`);
  }
  if (org) lines.push(`ORG:${escapeVcard(org)}`);
  if (phone) lines.push(`TEL;TYPE=CELL:${escapeVcard(phone)}`);
  if (email) lines.push(`EMAIL:${escapeVcard(email)}`);
  if (url) lines.push(`URL:${escapeVcard(url)}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

export function createQrMatrix(text: string, ecc: QrEcc): QrMatrix {
  const created = QRCode.create(text, { errorCorrectionLevel: ecc });
  return { size: created.modules.size, data: created.modules.data };
}

function isFinderCell(row: number, col: number, size: number): boolean {
  const top = row < 7;
  const bottom = row >= size - 7;
  const left = col < 7;
  const right = col >= size - 7;
  return (top && (left || right)) || (bottom && left);
}

function roundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function drawModule(context: CanvasRenderingContext2D, x: number, y: number, cell: number, style: QrModuleStyle) {
  if (style === 'dots') {
    context.beginPath();
    context.arc(x + cell / 2, y + cell / 2, cell * 0.5, 0, Math.PI * 2);
    context.fill();
    return;
  }
  if (style === 'rounded') {
    roundedRectPath(context, x + cell * 0.03, y + cell * 0.03, cell * 0.94, cell * 0.94, cell * 0.28);
    context.fill();
    return;
  }
  const x0 = Math.round(x);
  const y0 = Math.round(y);
  const x1 = Math.round(x + cell);
  const y1 = Math.round(y + cell);
  context.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
}

function drawFinder(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: number,
  style: QrModuleStyle,
  fg: string,
  bg: string,
) {
  const outer = cell * 7;
  if (style === 'dots') {
    const centerX = x + outer / 2;
    const centerY = y + outer / 2;
    context.fillStyle = fg;
    context.beginPath();
    context.arc(centerX, centerY, outer * 0.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = bg;
    context.beginPath();
    context.arc(centerX, centerY, cell * 2.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = fg;
    context.beginPath();
    context.arc(centerX, centerY, cell * 1.5, 0, Math.PI * 2);
    context.fill();
    return;
  }
  const outerRadius = style === 'rounded' ? cell * 1.45 : 0;
  const innerRadius = style === 'rounded' ? cell * 0.85 : 0;
  const coreRadius = style === 'rounded' ? cell * 0.5 : 0;
  context.fillStyle = fg;
  roundedRectPath(context, x, y, outer, outer, outerRadius);
  context.fill();
  context.fillStyle = bg;
  roundedRectPath(context, x + cell, y + cell, cell * 5, cell * 5, innerRadius);
  context.fill();
  context.fillStyle = fg;
  roundedRectPath(context, x + cell * 2, y + cell * 2, cell * 3, cell * 3, coreRadius);
  context.fill();
}

function drawLogo(
  context: CanvasRenderingContext2D,
  logo: HTMLImageElement,
  size: number,
  bg: string,
) {
  const box = size * 0.2;
  const x = (size - box) / 2;
  const y = (size - box) / 2;
  const pad = box * 0.11;
  const inner = box - pad * 2;
  context.save();
  context.fillStyle = bg;
  roundedRectPath(context, x, y, box, box, box * 0.2);
  context.fill();
  context.strokeStyle = 'rgba(19, 38, 31, 0.16)';
  context.lineWidth = Math.max(1, size / 512);
  context.stroke();
  roundedRectPath(context, x + pad, y + pad, inner, inner, box * 0.12);
  context.clip();
  const naturalWidth = logo.naturalWidth || logo.width || 1;
  const naturalHeight = logo.naturalHeight || logo.height || 1;
  const scale = Math.min(inner / naturalWidth, inner / naturalHeight);
  const width = naturalWidth * scale;
  const height = naturalHeight * scale;
  context.drawImage(logo, x + pad + (inner - width) / 2, y + pad + (inner - height) / 2, width, height);
  context.restore();
}

export function drawQrToCanvas(
  canvas: HTMLCanvasElement,
  matrix: QrMatrix,
  options: QrRenderOptions,
  logo?: HTMLImageElement | null,
) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { fg, bg, margin, size, style } = options;
  canvas.width = size;
  canvas.height = size;
  context.clearRect(0, 0, size, size);
  context.fillStyle = bg;
  context.fillRect(0, 0, size, size);

  const total = matrix.size + margin * 2;
  const cell = size / total;
  const offset = margin * cell;
  context.fillStyle = fg;
  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (!matrix.data[row * matrix.size + col]) continue;
      if (isFinderCell(row, col, matrix.size)) continue;
      drawModule(context, offset + col * cell, offset + row * cell, cell, style);
    }
  }
  drawFinder(context, offset, offset, cell, style, fg, bg);
  drawFinder(context, offset + (matrix.size - 7) * cell, offset, cell, style, fg, bg);
  drawFinder(context, offset, offset + (matrix.size - 7) * cell, cell, style, fg, bg);

  if (logo) drawLogo(context, logo, size, bg);
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function svgFinder(col: number, row: number, style: QrModuleStyle, fg: string, bg: string): string {
  if (style === 'dots') {
    const cx = col + 3.5;
    const cy = row + 3.5;
    return (
      `<circle cx="${cx}" cy="${cy}" r="3.5" fill="${fg}"/>` +
      `<circle cx="${cx}" cy="${cy}" r="2.5" fill="${bg}"/>` +
      `<circle cx="${cx}" cy="${cy}" r="1.5" fill="${fg}"/>`
    );
  }
  const outerRadius = style === 'rounded' ? 1.45 : 0;
  const innerRadius = style === 'rounded' ? 0.85 : 0;
  const coreRadius = style === 'rounded' ? 0.5 : 0;
  return (
    `<rect x="${col}" y="${row}" width="7" height="7" rx="${outerRadius}" fill="${fg}"/>` +
    `<rect x="${col + 1}" y="${row + 1}" width="5" height="5" rx="${innerRadius}" fill="${bg}"/>` +
    `<rect x="${col + 2}" y="${row + 2}" width="3" height="3" rx="${coreRadius}" fill="${fg}"/>`
  );
}

export function buildQrSvg(
  matrix: QrMatrix,
  options: QrRenderOptions,
  logoDataUrl?: string | null,
): string {
  const { fg, bg, margin, size, style } = options;
  const total = matrix.size + margin * 2;
  const shapes: string[] = [];
  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (!matrix.data[row * matrix.size + col]) continue;
      if (isFinderCell(row, col, matrix.size)) continue;
      const x = margin + col;
      const y = margin + row;
      if (style === 'dots') {
        shapes.push(`<circle cx="${(x + 0.5).toFixed(2)}" cy="${(y + 0.5).toFixed(2)}" r="0.5" fill="${fg}"/>`);
      } else if (style === 'rounded') {
        shapes.push(
          `<rect x="${(x + 0.03).toFixed(2)}" y="${(y + 0.03).toFixed(2)}" width="0.94" height="0.94" rx="0.28" fill="${fg}"/>`,
        );
      } else {
        shapes.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${fg}"/>`);
      }
    }
  }
  const finders =
    svgFinder(margin, margin, style, fg, bg) +
    svgFinder(margin + matrix.size - 7, margin, style, fg, bg) +
    svgFinder(margin, margin + matrix.size - 7, style, fg, bg);

  let logoPart = '';
  if (logoDataUrl) {
    const box = total * 0.2;
    const x = (total - box) / 2;
    const y = (total - box) / 2;
    const pad = box * 0.11;
    const inner = box - pad * 2;
    const clipId = 'qr-logo-clip';
    const href = escapeXml(logoDataUrl);
    logoPart =
      `<defs><clipPath id="${clipId}"><rect x="${(x + pad).toFixed(3)}" y="${(y + pad).toFixed(3)}" width="${inner.toFixed(3)}" height="${inner.toFixed(3)}" rx="${(box * 0.12).toFixed(3)}"/></clipPath></defs>` +
      `<rect x="${x.toFixed(3)}" y="${y.toFixed(3)}" width="${box.toFixed(3)}" height="${box.toFixed(3)}" rx="${(box * 0.2).toFixed(3)}" fill="${bg}" stroke="rgba(19, 38, 31, 0.16)" stroke-width="${(1 / (size / total)).toFixed(3)}"/>` +
      `<image href="${href}" x="${(x + pad).toFixed(3)}" y="${(y + pad).toFixed(3)}" width="${inner.toFixed(3)}" height="${inner.toFixed(3)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${clipId})"/>`;
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" shape-rendering="geometricPrecision">` +
    `<rect width="${total}" height="${total}" fill="${bg}"/>` +
    shapes.join('') +
    finders +
    logoPart +
    '</svg>'
  );
}
