import { describe, expect, it } from 'vitest';
import { md5 } from '../src/lib/md5';
import {
  averageRgbPatch,
  contrastGrade,
  contrastRatio,
  deltaE,
  harmonyColors,
  hexToRgb,
  hslToHex,
  normalizeHex,
  readableTextColor,
  relativeLuminance,
  rgbToHex,
  rgbToHsl,
} from '../src/lib/color';
import { buildQrPayload, buildQrSvg, createQrMatrix, escapeWifi } from '../src/lib/qr';
import {
  DOODLE_DEFAULT_URL,
  buildDoodleSvg,
  doodleFileName,
  parseDoodleLink,
} from '../src/lib/doodleQr';
import {
  DOODLE_MODULE,
  buildDoodleRows,
  createDoodleQrMatrix,
  createSeededRandom,
  doodleAlignmentCell,
  doodleFinderCell,
  doodleSeed,
  layoutDoodleWords,
} from '../src/lib/doodleQrClassic';
import { formatBytes, formatLargeCount, sanitizeFilename } from '../src/lib/format';
import { CATEGORIES, TOOLS, getTool, searchTools } from '../src/data/tools';
import { WORDLIST, WORDLIST_SIZE } from '../src/data/wordlist';
import {
  decodeHtmlEntities,
  decodeJwt,
  describeCron,
  diffLines,
  diffStats,
  encodeHtmlEntities,
  formatSql,
  jsonToTypeScript,
  nextCronRuns,
  parseUnixInput,
} from '../src/lib/devTools';
import {
  convertCurrency,
  convertUnit,
  dateDifference,
  ethiopianCorporateTax,
  ethiopianEmploymentTax,
  ethiopianPayroll,
  exactAge,
  loanSummary,
  parseColorInput,
  percentChange,
  percentOf,
  whatPercent,
} from '../src/lib/calcTools';
import { buildWifiPayload } from '../src/lib/wifi';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { buildDocx, extractDocxParagraphs, extractPdfText } from '../src/lib/pdfTools';

const encoder = new TextEncoder();

describe('md5', () => {
  it('matches the standard test vectors', () => {
    expect(md5(encoder.encode(''))).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5(encoder.encode('abc'))).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5(encoder.encode('The quick brown fox jumps over the lazy dog'))).toBe(
      '9e107d9d372bb6826bd81d3542a419d6',
    );
    expect(md5(encoder.encode('a'.repeat(1000)))).toBe('cabe45dcc9ae5b66ba86600cca6b8ba8');
  });

  it('handles multibyte and multi-block input', () => {
    expect(md5(encoder.encode('Ahadu Tools — small tools, minus the fuss.'))).toBe(
      '3bbfe4e4fc8463a85d30ff8cf8de9dcb',
    );
    expect(md5(encoder.encode('x'.repeat(200)))).toBe('30a83621ce5422fbdfdd539777458c78');
    expect(md5(encoder.encode('é'.repeat(64)))).toBe('1f2ed9663699c7e50c359ca883ea4d06');
  });
});

describe('color helpers', () => {
  it('normalises short and long hex values', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('13261f')).toBe('#13261F');
    expect(normalizeHex('nope')).toBeNull();
  });

  it('round-trips hex ↔ rgb', () => {
    expect(hexToRgb('#FF5B2F')).toEqual({ r: 255, g: 91, b: 47 });
    expect(rgbToHex({ r: 255, g: 91, b: 47 })).toBe('#FF5B2F');
  });

  it('round-trips rgb ↔ hsl', () => {
    const originals = ['#FF5B2F', '#2B49FF', '#D8F06A', '#13261F', '#FFFEF8'];
    for (const hex of originals) {
      const hsl = rgbToHsl(hexToRgb(hex));
      expect(hslToHex(hsl)).toBe(hex);
    }
  });

  it('computes WCAG contrast and readable text colours', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#123456', '#123456')).toBeCloseTo(1, 5);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
    expect(readableTextColor('#13261F')).toBe('#FFFEF8');
    expect(readableTextColor('#D8F06A')).toBe('#13261F');
    expect(contrastGrade(7.1)).toBe('AAA');
    expect(contrastGrade(4.6)).toBe('AA');
    expect(contrastGrade(3.1)).toBe('AA Large');
    expect(contrastGrade(2.9)).toBe('Low');
  });

  it('measures perceptual colour difference with CIE76 delta E', () => {
    expect(deltaE('#FF5B2F', '#FF5B2F')).toBe(0);
    expect(deltaE('#000000', '#FFFFFF')).toBeCloseTo(100, 1);
    expect(deltaE('#FF5B2F', '#FF5B30')).toBeLessThan(1);
    expect(deltaE('#FF5B2F', '#FF5B30')).toBeCloseTo(deltaE('#FF5B30', '#FF5B2F'), 5);
    expect(deltaE('#FF0000', '#0000FF')).toBeGreaterThan(100);
  });

  it('averages sampled pixel patches and clamps at image edges', () => {
    const pixels = new Uint8ClampedArray([
      255, 0, 0, 255,
      0, 255, 0, 255,
      0, 0, 255, 255,
    ]);
    expect(averageRgbPatch(pixels, 3, 1, 0, 0, 1)).toEqual({ r: 255, g: 0, b: 0 });
    expect(averageRgbPatch(pixels, 3, 1, 1, 0, 3)).toEqual({ r: 85, g: 85, b: 85 });
    expect(averageRgbPatch(pixels, 3, 1, 2, 0, 5)).toEqual({ r: 85, g: 85, b: 85 });
    expect(averageRgbPatch(pixels, 3, 1, -5, -5, 1)).toEqual({ r: 255, g: 0, b: 0 });
    expect(averageRgbPatch(new Uint8ClampedArray(0), 0, 0, 0, 0, 1)).toBeNull();
  });

  it('builds colour-theory harmonies around a base colour', () => {
    const hueDistance = (a: number, b: number) => {
      const diff = Math.abs(a - b) % 360;
      return Math.min(diff, 360 - diff);
    };
    const triadic = harmonyColors('#FF5B2F', 'triadic');
    expect(triadic).toHaveLength(3);
    expect(triadic[0].hex).toBe('#FF5B2F');
    expect(new Set(triadic.map((item) => item.hex)).size).toBe(3);
    expect(hueDistance(triadic[0].hsl.h, triadic[1].hsl.h)).toBeCloseTo(120, 4);
    expect(hueDistance(triadic[0].hsl.h, triadic[2].hsl.h)).toBeCloseTo(120, 4);

    const complementary = harmonyColors('#FF5B2F', 'complementary');
    expect(complementary).toHaveLength(2);
    expect(hueDistance(complementary[0].hsl.h, complementary[1].hsl.h)).toBeCloseTo(180, 4);
    expect(harmonyColors('#FF5B2F', 'analogous')).toHaveLength(3);
    expect(harmonyColors('#FF5B2F', 'split')).toHaveLength(3);
    expect(harmonyColors('#FF5B2F', 'tetradic')).toHaveLength(4);
    const mono = harmonyColors('#FF5B2F', 'monochromatic');
    expect(mono).toHaveLength(4);
    expect(mono.every((item) => Math.abs(item.hsl.h - mono[1].hsl.h) < 0.001)).toBe(true);
    expect(mono[0].hsl.l).toBeGreaterThan(mono[3].hsl.l);
  });
});

describe('QR helpers', () => {
  it('escapes Wi-Fi and builds link, Wi-Fi, email, and vCard payloads', () => {
    expect(escapeWifi('Cafe;Guest:1')).toBe('Cafe\\;Guest\\:1');
    const fields = {
      link: ' https://ahadutools.pages.dev ',
      text: 'Hello',
      wifiSsid: 'AhaduNet',
      wifiPassword: 'secret;123',
      wifiEncryption: 'WPA' as const,
      wifiHidden: true,
      emailTo: 'hello@example.com',
      emailSubject: 'Hello there',
      emailBody: 'Line one & two',
      contactName: 'Selam Bekele',
      contactOrg: 'Ahadu Tools',
      contactPhone: '+251911234567',
      contactEmail: 'selam@example.com',
      contactUrl: 'https://ahadutools.pages.dev',
    };
    expect(buildQrPayload('link', fields)).toBe('https://ahadutools.pages.dev');
    expect(buildQrPayload('wifi', fields)).toBe('WIFI:T:WPA;S:AhaduNet;P:secret\\;123;H:true;;');
    expect(buildQrPayload('email', fields)).toBe(
      'mailto:hello@example.com?subject=Hello%20there&body=Line%20one%20%26%20two',
    );
    const vcard = buildQrPayload('contact', fields);
    expect(vcard).toContain('BEGIN:VCARD');
    expect(vcard).toContain('FN:Selam Bekele');
    expect(vcard).toContain('ORG:Ahadu Tools');
    expect(vcard).toContain('TEL;TYPE=CELL:+251911234567');
    expect(vcard).toContain('END:VCARD');
  });

  it('builds a high-error-correction classic doodle matrix and layouts around finder markers', () => {
    const matrix = createDoodleQrMatrix('https://ahadutools.pages.dev');
    expect(matrix.version).toBeGreaterThanOrEqual(4);
    expect(matrix.version).toBeLessThanOrEqual(10);
    expect(matrix.size).toBe(17 + matrix.version * 4);
    expect(doodleFinderCell(0, 0, matrix.size)).toBe(true);
    expect(doodleFinderCell(matrix.size - 1, matrix.size - 1, matrix.size)).toBe(false);
    expect(doodleAlignmentCell(26, 26, 33)).toBe(true);
    expect(doodleAlignmentCell(22, 6, 45)).toBe(true);

    const rows = buildDoodleRows(33, 8);
    expect(rows[0]).toEqual({ y: 0.5, x0: 8.5, x1: 24.5 });
    expect(rows[rows.length - 1].x0).toBe(8.5);

    const measure = (text: string, h: number) => text.length * h * 0.5 * DOODLE_MODULE;
    const short = layoutDoodleWords(['Hi'], 33, measure);
    expect(short?.map((letter) => letter.ch).join('')).toBe('Hi');
    expect(short?.[0].h).toBeGreaterThan(8);
    expect(Math.abs((short?.[0].cy ?? 0) - 16.5)).toBeLessThan(0.01);
    const many = layoutDoodleWords(Array(30).fill('overflow'), 33, measure);
    expect(many).not.toBeNull();
    expect(many?.[0].h).toBeLessThan(short?.[0].h ?? 0);
    expect(() => createDoodleQrMatrix(`https://example.com/${'abcdefghij'.repeat(20)}`)).toThrow(/shorter link/i);

    const seed = doodleSeed({ url: 'https://ahadutools.pages.dev', text: 'Hello', font: 'patrick-hand', noise: 'dots' });
    const first = createSeededRandom(seed);
    const second = createSeededRandom(seed);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it('parses and validates doodle links and builds tinted SVG art', () => {
    const defaultLink = parseDoodleLink(DOODLE_DEFAULT_URL);
    expect(defaultLink.link).toEqual({
      content: 'https://ahadutools.pages.dev',
      host: 'ahadutools.pages.dev',
    });
    expect(parseDoodleLink('example.com/path?x=1').link).toEqual({
      content: 'https://example.com/path?x=1',
      host: 'example.com',
    });
    expect(parseDoodleLink('https://www.example.com/').link).toEqual({
      content: 'https://www.example.com',
      host: 'example.com',
    });
    expect(parseDoodleLink('').error).toBe('empty');
    expect(parseDoodleLink('not a link').error).toBe('invalid');
    expect(parseDoodleLink('ftp://example.com').error).toBe('unsupported');
    expect(parseDoodleLink(`https://example.com/${'a'.repeat(500)}`).error).toBe('too-long');

    const svg = buildDoodleSvg(
      {
        size: 21,
        paths: [
          { d: 'M0 0h1', width: 2 },
          { d: 'M0 0h2', paper: true, hole: true },
          { d: 'M1 1h1', at: 'translate(1 1)' },
        ],
      },
      600,
      '#123456',
      '#FFFFFF',
    );
    expect(svg).toContain('viewBox="-4 -4 29 29"');
    expect(svg).toContain('stroke="#123456"');
    expect(svg).toContain('fill-rule="evenodd"');
    expect(svg).toContain('transform="translate(1 1)"');
    expect(svg).toContain('fill="#FFFFFF"');
    expect(doodleFileName('ahadutools.pages.dev', 'png')).toBe('doodle-qr-ahadutools.pages.dev.png');
  });

  it('renders square, rounded, and dot modules to standalone SVG', () => {
    const matrix = createQrMatrix('https://ahadutools.pages.dev', 'M');
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    for (const style of ['square', 'rounded', 'dots'] as const) {
      const svg = buildQrSvg(matrix, {
        fg: '#1E37D6',
        bg: '#EDF3FF',
        margin: 4,
        size: 512,
        style,
      });
      expect(svg).toContain('<svg');
      expect(svg).toContain('width="512"');
      expect(svg).toContain('fill="#1E37D6"');
      expect(svg).toContain('fill="#EDF3FF"');
      if (style === 'dots') expect(svg).toContain('<circle');
      if (style === 'rounded') expect(svg).toContain('rx="0.28"');
    }
  });
});

describe('format helpers', () => {
  it('formats byte sizes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1024 * 1024 * 3.5)).toBe('3.5 MB');
    expect(formatBytes(1024 * 1024 * 150)).toBe('150 MB');
  });

  it('formats very large guess counts in readable scientific form', () => {
    expect(formatLargeCount(0)).toBe('0');
    expect(formatLargeCount(950)).toBe('950');
    expect(formatLargeCount(2_500_000)).toBe('2.5 million');
    expect(formatLargeCount(1.2e12)).toBe('1.2 trillion');
    expect(formatLargeCount(3.2e17)).toBe('3.2 × 10^17');
    expect(formatLargeCount(4.897e23)).toBe('4.9 × 10^23');
  });

  it('sanitises filenames', () => {
    expect(sanitizeFilename('Alice\'s Adventures in Wonderland.mobi')).toBe("Alice's Adventures in Wonderland");
    expect(sanitizeFilename('a/b:c*d?.epub')).toBe('a b c d');
    expect(sanitizeFilename('   ', 'book')).toBe('book');
  });
});

describe('tool registry', () => {
  it('has unique tools across the expected categories', () => {
    expect(TOOLS.length).toBeGreaterThanOrEqual(44);
    expect(new Set(TOOLS.map((tool) => tool.slug)).size).toBe(TOOLS.length);
    expect(new Set(TOOLS.map((tool) => tool.category))).toEqual(
      new Set(CATEGORIES.filter((category) => category !== 'All')),
    );
    for (const category of CATEGORIES.filter((item) => item !== 'All')) {
      expect(TOOLS.some((tool) => tool.category === category)).toBe(true);
    }
  });

  it('keeps the ebook converter as the on-device Ebook to PDF flagship', () => {
    const flagship = TOOLS.find((tool) => tool.flagship);
    expect(flagship?.slug).toBe('ebook-to-pdf');
    expect(flagship?.name).toBe('Ebook to PDF');
    expect(flagship?.badge).toMatch(/On-device/);
    expect(flagship?.cloud).toBeFalsy();
    const keywordBlob = flagship?.keywords.join(' ') ?? '';
    expect(keywordBlob).toContain('mobi');
    expect(keywordBlob).toContain('epub');
  });

  it('includes the requested new tools', () => {
    const bySlug = new Map(TOOLS.map((tool) => [tool.slug, tool]));
    expect(bySlug.get('password-generator')?.category).toBe('Security');
    expect(bySlug.get('file-base64')?.category).toBe('Developer');
    expect(bySlug.get('image-to-ascii')?.category).toBe('Design');
    expect(bySlug.get('text-to-ascii')?.category).toBe('Text');
    expect(bySlug.get('text-to-ascii')?.keywords).toContain('amharic');
    expect(bySlug.get('code-to-image')?.category).toBe('Developer');
    expect(bySlug.get('code-to-image')?.keywords).toContain('carbon');
    expect(bySlug.get('color-wheel')?.category).toBe('Design');
    expect(bySlug.get('color-wheel')?.keywords).toContain('color theory');
    expect(bySlug.get('color-camera')?.category).toBe('Design');
    expect(bySlug.get('color-camera')?.keywords).toContain('camera');
    expect(bySlug.get('color-camera')?.keywords).toContain('contrast');
    expect(bySlug.get('color-camera')?.badge).toMatch(/On-device/);
    expect(bySlug.get('image-converter')?.keywords).toContain('crop');
    expect(bySlug.get('qr-studio')?.keywords).toContain('wifi');
    expect(bySlug.get('doodle-qr')?.category).toBe('Design');
    expect(bySlug.get('doodle-qr')?.keywords).toContain('doodle');
    expect(bySlug.get('doodle-qr')?.badge).toMatch(/On-device/);
  });

  it('marks Share Snippet as the only cloud tool', () => {
    const cloudTools = TOOLS.filter((tool) => tool.cloud);
    expect(cloudTools).toHaveLength(1);
    expect(cloudTools[0].slug).toBe('share-snippet');
  });

  it('searches names, tags, and keywords', () => {
    expect(searchTools('epub').map((tool) => tool.slug)).toContain('ebook-to-pdf');
    expect(searchTools('ebook').map((tool) => tool.slug)).toContain('ebook-to-pdf');
    expect(searchTools('amharic').map((tool) => tool.slug)).toEqual(['text-to-ascii']);
    expect(searchTools('password').map((tool) => tool.slug)).toEqual(
      expect.arrayContaining(['password-generator', 'passphrase-forge']),
    );
    expect(searchTools('passphrase').map((tool) => tool.slug)).toEqual(['passphrase-forge']);
    expect(searchTools('', 'Design').map((tool) => tool.slug)).toEqual(
      expect.arrayContaining(['image-converter', 'qr-studio', 'doodle-qr', 'color-lab', 'color-wheel', 'color-camera', 'image-to-ascii', 'color-converter']),
    );
    expect(searchTools('camera colour').map((tool) => tool.slug)).toContain('color-camera');
    expect(searchTools('', 'Security').map((tool) => tool.slug)).toEqual(
      expect.arrayContaining(['password-generator', 'passphrase-forge', 'hash-generator', 'pdf-password-protector']),
    );
    expect(searchTools('zzzz-nothing')).toEqual([]);
    expect(getTool('ebook-to-pdf')?.name).toBe('Ebook to PDF');
    expect(getTool('missing')).toBeUndefined();
  });
});

describe('EFF wordlist', () => {
  it('contains 1,296 unique, lowercase entries', () => {
    expect(WORDLIST_SIZE).toBe(1296);
    expect(WORDLIST).toHaveLength(1296);
    expect(new Set(WORDLIST).size).toBe(1296);
    expect(WORDLIST.every((word) => /^[a-z-]+$/.test(word))).toBe(true);
    expect(WORDLIST).toContain('acorn');
    expect(WORDLIST).toContain('zoom');
  });
});

describe('developer tool helpers', () => {
  it('decodes a JWT header and payload', () => {
    const token =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMiLCJuYW1lIjoiQWhhZHUiLCJleHAiOjE5MDAwMDAwMDB9.sig';
    const decoded = decodeJwt(token);
    expect(decoded.header).toMatchObject({ alg: 'HS256', typ: 'JWT' });
    expect(decoded.payload).toMatchObject({ sub: '123', name: 'Ahadu' });
    expect(() => decodeJwt('not-a-token')).toThrow(/three/);
  });

  it('formats SQL into readable clauses', () => {
    const formatted = formatSql('select id, name from users where active = true and age > 18 order by name;');
    expect(formatted).toMatch(/SELECT/);
    expect(formatted).toMatch(/FROM/);
    expect(formatted).toMatch(/WHERE/);
    expect(formatted).toMatch(/ORDER BY/);
    expect(formatted.split('\n').length).toBeGreaterThan(4);
    expect(formatSql("select 'select from' as x from t")).toContain("'select from'");
  });

  it('parses cron schedules and finds the next runs', () => {
    expect(describeCron('0 9 * * 1-5')).toMatch(/weekday/i);
    expect(describeCron('*/5 * * * *')).toMatch(/5 minutes/);
    const runs = nextCronRuns('0 9 * * 1-5', 5, new Date(2026, 0, 5, 10, 0));
    expect(runs).toHaveLength(5);
    expect(runs.every((run) => run.getHours() === 9 && run.getMinutes() === 0)).toBe(true);
    expect(runs.every((run) => run.getDay() >= 1 && run.getDay() <= 5)).toBe(true);
    expect(() => describeCron('* * *')).toThrow();
  });

  it('diffs lines and infers TypeScript interfaces', () => {
    const rows = diffLines('a\nb\nc', 'a\nx\nc\nd');
    const stats = diffStats(rows);
    expect(stats.added).toBe(2);
    expect(stats.removed).toBe(1);
    expect(stats.unchanged).toBe(2);
    const ts = jsonToTypeScript({ id: 1, tags: ['a'], user: { name: 'N', email: null } }, 'Person');
    expect(ts).toContain('interface Person');
    expect(ts).toContain('id: number;');
    expect(ts).toContain('tags: string[];');
    expect(ts).toContain('email?: unknown | null;');
  });

  it('encodes and decodes HTML entities', () => {
    expect(encodeHtmlEntities('<a href="x">& café</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp; caf&eacute;'.replace('&eacute;', '&#233;') + '&lt;/a&gt;');
    expect(encodeHtmlEntities('é', true)).toBe('&#233;');
    expect(decodeHtmlEntities('&lt;b&gt; &amp; &#233; &#x1F44B;')).toBe('<b> & é 👋');
  });

  it('parses Unix timestamps in seconds and milliseconds', () => {
    expect(parseUnixInput('1760000000')?.unit).toBe('s');
    expect(parseUnixInput('1760000000000')?.unit).toBe('ms');
    expect(parseUnixInput('abc')).toBeNull();
  });
});

describe('calculator helpers', () => {
  it('handles percentage calculations', () => {
    expect(percentOf(15, 2400)).toBe(360);
    expect(whatPercent(45, 180)).toBe(25);
    expect(percentChange(120, 150)).toBe(25);
    expect(percentChange(150, 120)).toBe(-20);
  });

  it('computes loan payments and totals', () => {
    const loan = loanSummary(100000, 12, 1);
    expect(loan.months).toBe(12);
    expect(loan.payment).toBeCloseTo(8884.88, 2);
    expect(loan.totalInterest).toBeCloseTo(6618.55, 1);
    expect(loan.schedule.at(-1)?.balance).toBeCloseTo(0, 4);
    const zero = loanSummary(1200, 0, 1);
    expect(zero.payment).toBe(100);
  });

  it('calculates exact age and date differences', () => {
    const birth = new Date(2000, 0, 15);
    const asOf = new Date(2026, 2, 20);
    const age = exactAge(birth, asOf);
    expect(age?.years).toBe(26);
    expect(age?.months).toBe(2);
    expect(age?.days).toBe(5);
    const diff = dateDifference(new Date(2026, 0, 1), new Date(2026, 0, 15));
    expect(diff.totalDays).toBe(14);
    expect(diff.businessDays).toBe(10);
  });

  it('applies the 2025 Ethiopian PAYE brackets and pension rules', () => {
    // 10,000 gross, 7% pension = 700; taxable 9,300 -> 300 + 600 + 575 = 1,475
    const payroll = ethiopianPayroll(10000, 10000);
    expect(payroll.pensionEmployee).toBeCloseTo(700);
    expect(payroll.pensionEmployer).toBeCloseTo(1100);
    expect(payroll.taxable).toBeCloseTo(9300);
    expect(payroll.tax).toBeCloseTo(1475);
    expect(payroll.net).toBeCloseTo(7825);
    expect(ethiopianEmploymentTax(15000).tax).toBeCloseTo(3200);
    expect(ethiopianEmploymentTax(2000).tax).toBe(0);
  });

  it('applies the corporate minimum alternative tax floor', () => {
    const normal = ethiopianCorporateTax(100000, 1000000);
    expect(normal.tax).toBeCloseTo(30000);
    expect(normal.usedMinimum).toBe(false);
    const minimum = ethiopianCorporateTax(1000, 1000000);
    expect(minimum.minimum).toBeCloseTo(25000);
    expect(minimum.tax).toBeCloseTo(25000);
    expect(minimum.usedMinimum).toBe(true);
  });

  it('converts units and colours', () => {
    expect(convertUnit('length', 1, 'km', 'm')).toBe(1000);
    expect(convertUnit('temperature', 100, 'c', 'f')).toBeCloseTo(212);
    expect(convertUnit('temperature', 32, 'f', 'c')).toBeCloseTo(0);
    expect(convertUnit('data', 1, 'MB', 'KB')).toBe(1024);
    const color = parseColorInput('#FF5B2F');
    expect(color?.rgb).toEqual({ r: 255, g: 91, b: 47 });
    expect(color?.hex).toBe('#FF5B2F');
    expect(parseColorInput('rgb(255, 91, 47)')?.hex).toBe('#FF5B2F');
    expect(parseColorInput('hsl(14, 100%, 59%)')?.hsl.h).toBe(14);
    expect(parseColorInput('not a colour')).toBeNull();
  });

  it('converts currencies and builds Wi-Fi QR payloads', () => {
    expect(convertCurrency(1, 'USD', 'ETB')).toBe(155);
    expect(convertCurrency(155, 'ETB', 'USD')).toBeCloseTo(1);
    expect(buildWifiPayload({ ssid: 'Café;Guest', password: 'p:a,s"s', security: 'WPA', hidden: true })).toBe(
      'WIFI:T:WPA;S:Café\\;Guest;P:p\\:a\\,s\\"s;H:true;;',
    );
    expect(buildWifiPayload({ ssid: 'Open', password: '', security: 'nopass', hidden: false })).toBe('WIFI:T:nopass;S:Open;;');
  });
});

describe('PDF and Word helpers', () => {
  it('extracts text from a generated PDF', async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([400, 300]);
    page.drawText('Hello Ahadu PDF', { x: 40, y: 220, size: 18, font });
    page.drawText('Second line', { x: 40, y: 190, size: 12, font });
    const bytes = await doc.save();
    const extracted = await extractPdfText(bytes);
    expect(extracted.pages).toHaveLength(1);
    expect(extracted.text).toContain('Hello Ahadu PDF');
    expect(extracted.text).toContain('Second line');
  });

  it('builds and reads back a DOCX package', async () => {
    const bytes = await buildDocx([{ text: 'Title', heading: 1 }, { text: 'Body paragraph' }]);
    const paragraphs = await extractDocxParagraphs(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    expect(paragraphs[0]).toEqual({ text: 'Title', heading: 1 });
    expect(paragraphs[1].text).toBe('Body paragraph');
  });
});
