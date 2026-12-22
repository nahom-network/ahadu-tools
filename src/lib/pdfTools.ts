import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFPage,
  PDFRawStream,
  PDFStream,
  decodePDFRawStream,
} from 'pdf-lib';
import JSZip from 'jszip';

// ------------------------- PDF text extraction ----------------------------

interface ContentToken {
  type: 'string' | 'hex' | 'name' | 'number' | 'op' | '[' | ']' | '<<' | '>>' | 'other';
  value: string;
  bytes?: Uint8Array;
}

function decodeLiteralBytes(raw: Uint8Array): Uint8Array {
  return raw;
}

function readPdfContentTokens(bytes: Uint8Array): ContentToken[] {
  const tokens: ContentToken[] = [];
  let i = 0;
  const length = bytes.length;
  const isWs = (byte: number) => byte === 0 || byte === 9 || byte === 10 || byte === 12 || byte === 13 || byte === 32;
  const isDelimiter = (byte: number) =>
    byte === 0x28 || byte === 0x29 || byte === 0x3c || byte === 0x3e || byte === 0x5b || byte === 0x5d ||
    byte === 0x7b || byte === 0x7d || byte === 0x2f || byte === 0x25;

  while (i < length) {
    const byte = bytes[i];
    if (isWs(byte)) {
      i += 1;
      continue;
    }
    if (byte === 0x25) {
      while (i < length && bytes[i] !== 10 && bytes[i] !== 13) i += 1;
      continue;
    }
    if (byte === 0x28) {
      // Literal string with escapes and nested parentheses.
      i += 1;
      const out: number[] = [];
      let depth = 1;
      while (i < length && depth > 0) {
        const current = bytes[i];
        if (current === 0x5c) {
          i += 1;
          if (i >= length) break;
          const esc = bytes[i];
          if (esc === 0x6e) out.push(10);
          else if (esc === 0x72) out.push(13);
          else if (esc === 0x74) out.push(9);
          else if (esc === 0x62) out.push(8);
          else if (esc === 0x66) out.push(12);
          else if (esc === 0x28 || esc === 0x29 || esc === 0x5c) out.push(esc);
          else if (esc === 13) {
            if (bytes[i + 1] === 10) i += 1;
          } else if (esc === 10) {
            // line continuation
          } else if (esc >= 0x30 && esc <= 0x37) {
            let oct = esc - 0x30;
            let count = 1;
            while (count < 3 && i + 1 < length && bytes[i + 1] >= 0x30 && bytes[i + 1] <= 0x37) {
              i += 1;
              oct = oct * 8 + (bytes[i] - 0x30);
              count += 1;
            }
            out.push(oct & 0xff);
          } else {
            out.push(esc);
          }
          i += 1;
          continue;
        }
        if (current === 0x28) {
          depth += 1;
          out.push(current);
          i += 1;
          continue;
        }
        if (current === 0x29) {
          depth -= 1;
          if (depth > 0) out.push(current);
          i += 1;
          continue;
        }
        out.push(current);
        i += 1;
      }
      tokens.push({ type: 'string', value: '', bytes: decodeLiteralBytes(Uint8Array.from(out)) });
      continue;
    }
    if (byte === 0x3c) {
      if (bytes[i + 1] === 0x3c) {
        tokens.push({ type: '<<', value: '<<' });
        i += 2;
        continue;
      }
      // Hex string
      i += 1;
      let hex = '';
      while (i < length && bytes[i] !== 0x3e) {
        const ch = String.fromCharCode(bytes[i]);
        if (/[0-9a-fA-F]/.test(ch)) hex += ch;
        i += 1;
      }
      i += 1;
      if (hex.length % 2 === 1) hex += '0';
      const out = new Uint8Array(hex.length / 2);
      for (let j = 0; j < out.length; j += 1) out[j] = Number.parseInt(hex.slice(j * 2, j * 2 + 2), 16);
      tokens.push({ type: 'hex', value: '', bytes: out });
      continue;
    }
    if (byte === 0x3e && bytes[i + 1] === 0x3e) {
      tokens.push({ type: '>>', value: '>>' });
      i += 2;
      continue;
    }
    if (byte === 0x5b) {
      tokens.push({ type: '[', value: '[' });
      i += 1;
      continue;
    }
    if (byte === 0x5d) {
      tokens.push({ type: ']', value: ']' });
      i += 1;
      continue;
    }
    if (byte === 0x2f) {
      i += 1;
      let name = '';
      while (i < length && !isWs(bytes[i]) && !isDelimiter(bytes[i])) {
        name += String.fromCharCode(bytes[i]);
        i += 1;
      }
      tokens.push({ type: 'name', value: name });
      continue;
    }
    if (byte === 0x7b || byte === 0x7d || byte === 0x29) {
      i += 1;
      continue;
    }
    // Number or operator word
    let word = '';
    while (i < length && !isWs(bytes[i]) && !isDelimiter(bytes[i])) {
      word += String.fromCharCode(bytes[i]);
      i += 1;
    }
    if (!word) {
      i += 1;
      continue;
    }
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) tokens.push({ type: 'number', value: word });
    else tokens.push({ type: 'op', value: word });
  }
  return tokens;
}

function pdfStreamBytes(context: PDFDocument['context'], stream: PDFStream): Uint8Array {
  try {
    if (stream instanceof PDFRawStream) {
      return decodePDFRawStream(stream).decode();
    }
    return stream.getContents();
  } catch {
    if (stream instanceof PDFRawStream) {
      // Unsupported filter: fall back to raw bytes; text may still be readable.
      return stream.contents;
    }
    try {
      return stream.getContents();
    } catch {
      return context ? new Uint8Array() : new Uint8Array();
    }
  }
}

function parseToUnicodeCMap(text: string): Map<number, string> {
  const map = new Map<number, string>();
  const bytesToCode = (hex: string) => Number.parseInt(hex, 16);
  const decodeUtf16Hex = (hex: string): string => {
    const padded = hex.length % 2 === 1 ? `0${hex}` : hex;
    const bytes = new Uint8Array(padded.length / 2);
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Number.parseInt(padded.slice(i * 2, i * 2 + 2), 16);
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    try {
      return new TextDecoder('utf-16be').decode(bytes);
    } catch {
      return '';
    }
  };
  const bfcharRegex = /beginbfchar([\s\S]*?)endbfchar/g;
  let match: RegExpExecArray | null;
  while ((match = bfcharRegex.exec(text))) {
    const pairRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let pair: RegExpExecArray | null;
    while ((pair = pairRegex.exec(match[1]))) {
      map.set(bytesToCode(pair[1]), decodeUtf16Hex(pair[2]));
    }
  }
  const bfrangeRegex = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((match = bfrangeRegex.exec(text))) {
    const rangeRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]*)\])/g;
    let range: RegExpExecArray | null;
    while ((range = rangeRegex.exec(match[1]))) {
      const start = bytesToCode(range[1]);
      const end = bytesToCode(range[2]);
      if (range[3]) {
        const baseHex = range[3];
        const baseVal = bytesToCode(baseHex);
        const width = baseHex.length;
        for (let code = start; code <= end && code - start < 65536; code += 1) {
          const next = (baseVal + (code - start)).toString(16).padStart(width, '0');
          map.set(code, decodeUtf16Hex(next));
        }
      } else if (range[4]) {
        const values = range[4].match(/<([0-9a-fA-F]+)>/g) ?? [];
        values.forEach((item, index) => {
          const hex = item.slice(1, -1);
          map.set(start + index, decodeUtf16Hex(hex));
        });
      }
    }
  }
  return map;
}

function fontCMaps(page: PDFPage): Map<string, Map<number, string>> {
  const maps = new Map<string, Map<number, string>>();
  try {
    const node = page.node;
    const resources = node.Resources();
    if (!resources) return maps;
    const fontEntry = resources.get(PDFName.of('Font'));
    if (!fontEntry) return maps;
    const fonts = node.context.lookup(fontEntry);
    if (!(fonts instanceof PDFDict)) return maps;
    for (const key of fonts.keys()) {
      const font = fonts.lookup(key);
      if (!(font instanceof PDFDict)) continue;
      const toUnicode = font.get(PDFName.of('ToUnicode'));
      if (!toUnicode) continue;
      const stream = node.context.lookup(toUnicode);
      if (stream instanceof PDFStream) {
        const bytes = pdfStreamBytes(node.context, stream);
        const text = new TextDecoder('windows-1252').decode(bytes);
        const cmap = parseToUnicodeCMap(text);
        if (cmap.size) maps.set(key.decodeText(), cmap);
      }
    }
  } catch {
    // Missing or unusual font resources just fall back to WinAnsi decoding.
  }
  return maps;
}

function decodePdfBytes(bytes: Uint8Array, cmap?: Map<number, string>): string {
  if (!bytes.length) return '';
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  if (cmap && cmap.size) {
    let maxCode = 0;
    for (const code of cmap.keys()) maxCode = Math.max(maxCode, code);
    let output = '';
    if (maxCode <= 255) {
      for (const byte of bytes) {
        const mapped = cmap.get(byte);
        output += mapped ?? String.fromCharCode(byte);
      }
    } else {
      for (let i = 0; i + 1 < bytes.length; i += 2) {
        const code = (bytes[i] << 8) | bytes[i + 1];
        output += cmap.get(code) ?? '';
      }
    }
    return output;
  }
  // WinAnsi / Latin-1 covers the standard PDF fonts used by most generators.
  try {
    return new TextDecoder('windows-1252').decode(bytes);
  } catch {
    return Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  }
}

export async function extractPdfText(input: Uint8Array): Promise<{ pages: string[]; text: string }> {
  const doc = await PDFDocument.load(input, { ignoreEncryption: true, updateMetadata: false });
  const pages: string[] = [];
  for (let index = 0; index < doc.getPageCount(); index += 1) {
    const page = doc.getPage(index);
    const cMaps = fontCMaps(page);
    let currentCmap: Map<number, string> | undefined;
    const contentEntry = page.node.Contents();
    const streams: PDFStream[] = [];
    if (contentEntry) {
      const resolved = page.node.context.lookup(contentEntry);
      if (resolved instanceof PDFArray) {
        for (let i = 0; i < resolved.size(); i += 1) {
          const item = resolved.lookup(i);
          if (item instanceof PDFStream) streams.push(item);
        }
      } else if (resolved instanceof PDFStream) {
        streams.push(resolved);
      }
    }
    const combined: Uint8Array[] = [];
    for (const stream of streams) combined.push(pdfStreamBytes(page.node.context, stream));
    // Join streams with a newline to avoid gluing tokens together.
    const total = combined.reduce((sum, part) => sum + part.length + 1, 0);
    const content = new Uint8Array(total);
    let offset = 0;
    for (const part of combined) {
      content.set(part, offset);
      offset += part.length;
      content[offset] = 10;
      offset += 1;
    }
    const tokens = readPdfContentTokens(content);
    const operands: ContentToken[] = [];
    let inArray = false;
    let arrayItems: ContentToken[] = [];
    let output = '';
    let lastY = 0;
    let pendingNewline = false;

    const appendText = (text: string) => {
      if (!text) return;
      if (pendingNewline && output && !output.endsWith('\n')) output += '\n';
      pendingNewline = false;
      output += text;
    };
    const numberArg = (offsetFromEnd: number): number | null => {
      const item = operands[operands.length - offsetFromEnd];
      return item && item.type === 'number' ? Number(item.value) : null;
    };

    for (const token of tokens) {
      if (token.type === '[') {
        inArray = true;
        arrayItems = [];
        continue;
      }
      if (token.type === ']') {
        inArray = false;
        operands.push({ type: 'other', value: 'array' });
        // Keep array items accessible through a property on the operand token.
        (operands[operands.length - 1] as ContentToken & { items?: ContentToken[] }).items = arrayItems;
        continue;
      }
      if (inArray) {
        arrayItems.push(token);
        continue;
      }
      const textToken = token.type === 'string' || token.type === 'hex';
      if (textToken || token.type === 'name' || token.type === 'number' || token.type === 'other') {
        operands.push(token);
        continue;
      }
      if (token.type !== 'op') continue;
      const op = token.value;
      if (op === 'Tf') {
        const name = operands[operands.length - 2];
        if (name?.type === 'name') currentCmap = cMaps.get(name.value);
      } else if (op === 'Tj' || op === "'" || op === '"') {
        if (op !== 'Tj') pendingNewline = true;
        const value = operands[operands.length - 1];
        if (value?.bytes) appendText(decodePdfBytes(value.bytes, currentCmap));
      } else if (op === 'TJ') {
        const value = operands[operands.length - 1] as (ContentToken & { items?: ContentToken[] }) | undefined;
        if (value?.items) {
          let line = '';
          for (const item of value.items) {
            if (item.bytes) line += decodePdfBytes(item.bytes, currentCmap);
            else if (item.type === 'number' && Number(item.value) < -180) line += ' ';
          }
          appendText(line);
        }
      } else if (op === 'T*') {
        pendingNewline = true;
      } else if (op === 'Td' || op === 'TD') {
        const ty = numberArg(1);
        if (ty != null) {
          if (Math.abs(ty) > 0.5 && output && !pendingNewline) pendingNewline = true;
          lastY = ty;
        }
      } else if (op === 'Tm') {
        const ty = numberArg(1);
        if (ty != null) {
          if (Math.abs(ty - lastY) > 1 && output) pendingNewline = true;
          lastY = ty;
        }
      } else if (op === 'BT') {
        if (output && !output.endsWith('\n')) pendingNewline = true;
      } else if (op === 'ET') {
        if (output && !output.endsWith('\n')) pendingNewline = true;
      }
      operands.length = 0;
    }
    pages.push(output.trim());
  }
  return { pages, text: pages.map((page, i) => (pages.length > 1 ? `--- Page ${i + 1} ---\n${page}` : page)).join('\n\n') };
}

// ---------------------------- DOCX read & write ----------------------------

export interface DocParagraph {
  text: string;
  heading?: number;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&amp;/g, '&');
}

export async function buildDocx(paragraphs: DocParagraph[]): Promise<Uint8Array> {
  const body = paragraphs
    .map((paragraph) => {
      const heading = paragraph.heading && paragraph.heading > 0 ? Math.min(6, paragraph.heading) : 0;
      const props = heading
        ? `<w:pPr><w:pStyle w:val="Heading${heading}"/></w:pPr>`
        : '';
      const runProps = heading
        ? `<w:rPr><w:b/><w:sz w:val="${Math.max(24, 40 - heading * 3)}"/></w:rPr>`
        : '';
      const lines = (paragraph.text || '').split('\n');
      const runs = lines
        .map((line, index) => `${index > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
        .join('');
      return `<w:p>${props}<w:r>${runProps}${runs}</w:r></w:p>`;
    })
    .join('');
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${body || '<w:p><w:r><w:t></w:t></w:r></w:p>'}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body>
</w:document>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="22"/></w:rPr></w:style>
  ${[1, 2, 3, 4, 5, 6]
    .map((level) => `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="${Math.min(360, 420 - level * 50)}" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="${Math.max(24, 40 - level * 3)}"/></w:rPr></w:style>`)
    .join('\n  ')}
</w:styles>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypes);
  zip.file('_rels/.rels', rootRels);
  zip.file('word/document.xml', documentXml);
  zip.file('word/styles.xml', stylesXml);
  zip.file('word/_rels/document.xml.rels', docRels);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function extractDocxParagraphs(data: ArrayBuffer): Promise<DocParagraph[]> {
  const zip = await JSZip.loadAsync(data);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) throw new Error('That doesn’t look like a .docx file — word/document.xml is missing.');
  const xml = await documentFile.async('string');
  const paragraphs: DocParagraph[] = [];
  const paragraphRegex = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let match: RegExpExecArray | null;
  while ((match = paragraphRegex.exec(xml))) {
    const inner = match[1];
    const styleMatch = inner.match(/<w:pStyle[^>]*w:val="Heading([1-6])"/);
    const textParts: string[] = [];
    const textRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g;
    let part: RegExpExecArray | null;
    while ((part = textRegex.exec(inner))) {
      if (part[1] != null) textParts.push(decodeXmlEntities(part[1]));
      else if (part[0].startsWith('<w:tab')) textParts.push('\t');
      else textParts.push('\n');
    }
    const text = textParts.join('').trim();
    if (text) paragraphs.push({ text, heading: styleMatch ? Number(styleMatch[1]) : undefined });
  }
  return paragraphs;
}
