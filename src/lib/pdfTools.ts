import JSZip from 'jszip';

// ------------------------- PDF text extraction ----------------------------

import type { ExtractedPdfText, PdfParagraph } from './pdfText';

export type { ExtractedPdfText, PdfParagraph };

/**
 * Extract text with Mozilla's PDF.js engine (the same parser used by Firefox).
 * PDF.js handles compressed streams, font encodings/CMaps, Form XObjects,
 * inherited resources and Unicode correctly, and runs in a dedicated worker.
 */
export async function extractPdfText(input: Uint8Array): Promise<ExtractedPdfText> {
  const { extractPdfTextWithPdfJs } = await import('./pdfText');
  return extractPdfTextWithPdfJs(input);
}

// ---------------------------- DOCX read & write ----------------------------

export interface DocParagraph {
  text: string;
  heading?: number;
  bullet?: boolean;
  pageBreakBefore?: boolean;
}

function escapeXml(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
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
      const paragraphProps: string[] = [];
      if (heading) paragraphProps.push(`<w:pStyle w:val="Heading${heading}"/>`);
      if (paragraph.pageBreakBefore) paragraphProps.push('<w:pageBreakBefore/>');
      if (paragraph.bullet) paragraphProps.push('<w:ind w:left="720" w:hanging="360"/>');
      const props = paragraphProps.length ? `<w:pPr>${paragraphProps.join('')}</w:pPr>` : '';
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
