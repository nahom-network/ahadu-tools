import { describe, expect, it } from 'vitest';
import { md5 } from '../src/lib/md5';
import {
  contrastRatio,
  hexToRgb,
  hslToHex,
  normalizeHex,
  readableTextColor,
  relativeLuminance,
  rgbToHex,
  rgbToHsl,
} from '../src/lib/color';
import { formatBytes, formatLargeCount, sanitizeFilename } from '../src/lib/format';
import { CATEGORIES, TOOLS, getTool, searchTools } from '../src/data/tools';
import { WORDLIST, WORDLIST_SIZE } from '../src/data/wordlist';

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
  it('has sixteen unique tools across the expected categories', () => {
    expect(TOOLS).toHaveLength(16);
    expect(new Set(TOOLS.map((tool) => tool.slug)).size).toBe(16);
    expect(new Set(TOOLS.map((tool) => tool.category))).toEqual(
      new Set(['Files', 'Design', 'Text', 'Developer', 'Security', 'Cloud']),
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
    expect(searchTools('', 'Design').map((tool) => tool.slug)).toEqual([
      'image-converter',
      'qr-studio',
      'color-lab',
      'image-to-ascii',
    ]);
    expect(searchTools('', 'Security').map((tool) => tool.slug)).toEqual(['password-generator', 'passphrase-forge']);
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
