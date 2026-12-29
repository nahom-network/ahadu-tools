import type { ReactNode } from 'react';

interface GlyphProps {
  slug: string;
  size?: number;
  className?: string;
}

function Frame({ children, size = 48, className }: { children: ReactNode; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const glyphs: Record<string, ReactNode> = {
  'ebook-to-pdf': (
    <>
      <path d="M6 13.5c6-2.1 11.4-1.2 18 2.8 6.6-4 12-4.9 18-2.8v22.8c-6-2.1-11.4-1.2-18 2.8-6.6-4-12-4.9-18-2.8z" />
      <path d="M24 16.3v22.8" />
      <path d="M11.5 21.5h6.5M11.5 27h6.5M30 21.5h6.5M30 27h4" />
      <rect x="29" y="30.5" width="12" height="12" rx="4" fill="var(--glyph-accent, var(--lime))" />
      <path d="M35 33.5v6m0 0-2.4-2.4m2.4 2.4 2.4-2.4" strokeWidth="2.2" />
    </>
  ),
  'merge-pdf': (
    <>
      <rect x="5.5" y="7" width="16" height="14" rx="3.2" />
      <rect x="5.5" y="27" width="16" height="14" rx="3.2" />
      <path d="M22 14h5c4 0 5 3 5 7v6" />
      <path d="M22 34h5c4 0 5-3 5-7v-6" />
      <path d="m28.5 23 3.5 4 3.5-4" />
      <rect x="33" y="12" width="10.5" height="12" rx="2.6" fill="var(--glyph-accent, var(--lime))" />
    </>
  ),
  'image-converter': (
    <>
      <rect x="7" y="10" width="30" height="25" rx="4.5" />
      <circle cx="16.5" cy="19" r="2.6" fill="currentColor" stroke="none" />
      <path d="m9.5 30 7.6-6.6 5.4 4.6 4.6-4 6 6.2" />
      <path d="M35.5 6.5A5.5 5.5 0 0 1 42 11.5" />
      <path d="m38.9 8.2 3.2 3.6.3-4.8" strokeWidth="2.2" />
      <path d="M12.5 41.5A5.5 5.5 0 0 1 6 36.5" />
      <path d="m9.1 39.8-3.2-3.6-.3 4.8" strokeWidth="2.2" />
      <rect x="30" y="33" width="11" height="9" rx="3" fill="var(--glyph-accent, var(--paper))" />
    </>
  ),
  'qr-studio': (
    <>
      <rect x="6" y="6" width="14" height="14" rx="3" />
      <rect x="10" y="10" width="6" height="6" rx="1" fill="currentColor" stroke="none" />
      <rect x="28" y="6" width="14" height="14" rx="3" />
      <rect x="32" y="10" width="6" height="6" rx="1" fill="currentColor" stroke="none" />
      <rect x="6" y="28" width="14" height="14" rx="3" />
      <rect x="10" y="32" width="6" height="6" rx="1" fill="var(--glyph-accent, var(--lime))" />
      <path d="M28 28h5v5h-5zM37 28h5v5h-5zM28 37h5v5h-5z" fill="currentColor" stroke="none" />
      <rect x="36" y="36" width="6" height="6" rx="1.5" fill="var(--glyph-accent, var(--lime))" />
    </>
  ),
  'doodle-qr': (
    <>
      <rect x="6" y="6" width="13" height="13" rx="3" />
      <rect x="10" y="10" width="5" height="5" rx="1" fill="currentColor" stroke="none" />
      <rect x="29" y="6" width="13" height="13" rx="3" />
      <rect x="33" y="10" width="5" height="5" rx="1" fill="currentColor" stroke="none" />
      <rect x="6" y="29" width="13" height="13" rx="3" />
      <rect x="10" y="33" width="5" height="5" rx="1" fill="var(--glyph-accent, var(--lime))" />
      <path d="M24 22c3-4 7-4 9 0s6 4 9 0M24 30c3-4 7-4 9 0s6 4 9 0M18 42c2-3 5-3 7 0" strokeWidth="2.2" />
      <path d="m35 27 5-5 3 3-5 5-4 1z" fill="var(--glyph-accent, var(--lime))" strokeWidth="2" />
    </>
  ),
  'color-lab': (
    <>
      <circle cx="18" cy="18" r="11" fill="var(--glyph-accent, var(--paper))" />
      <circle cx="30" cy="18" r="11" />
      <circle cx="24" cy="29.5" r="11" />
      <path d="M24 24.5c2.5 0 4.5 2 4.5 4.5" strokeWidth="2.2" />
    </>
  ),
  'color-wheel': (
    <>
      <circle cx="24" cy="24" r="17" />
      <path d="M24 7a17 17 0 0 1 14.7 8.5L24 24Z" fill="var(--glyph-accent, var(--lime))" />
      <path d="M38.7 32.5A17 17 0 0 1 24 41V24Z" fill="var(--orange)" opacity="0.92" />
      <circle cx="24" cy="24" r="5" fill="var(--glyph-accent, var(--lime))" />
      <circle cx="24" cy="24" r="17" />
    </>
  ),
  'password-generator': (
    <>
      <rect x="4.5" y="11" width="33" height="18" rx="6" fill="var(--glyph-accent, var(--paper))" />
      <circle cx="13" cy="20" r="2.3" fill="currentColor" stroke="none" />
      <circle cx="21" cy="20" r="2.3" fill="currentColor" stroke="none" />
      <circle cx="29" cy="20" r="2.3" fill="currentColor" stroke="none" />
      <circle cx="32.5" cy="33" r="6.5" fill="var(--glyph-accent, var(--lime))" />
      <path d="M36.2 36.8 43 43.6M39.2 39.8l2.8-2.8" strokeWidth="2.3" />
    </>
  ),
  'file-base64': (
    <>
      <path d="M8.5 5.5h17l9 9v28h-26z" />
      <path d="M25.5 5.5v9h9" />
      <path d="M14.5 22.5h5.5M14.5 28h5.5M14.5 33.5h5.5M26 22.5h5.5M26 28h5.5" strokeWidth="2.2" />
      <circle cx="35.5" cy="35" r="7" fill="var(--glyph-accent, var(--lime))" />
      <path d="M32.5 35h6m-3-3v6" strokeWidth="2.1" />
    </>
  ),
  'image-to-ascii': (
    <>
      <rect x="5.5" y="6.5" width="37" height="23" rx="4.5" />
      <circle cx="14.5" cy="14.5" r="2.2" fill="currentColor" stroke="none" />
      <path d="m8.5 25.5 7.5-6.5 5 4.2 4.2-3.2 6.3 5.5" />
      <rect x="22.5" y="31" width="20" height="13" rx="4" fill="var(--glyph-accent, var(--lime))" />
      <path d="M29 33.5v8m6-8v8m-8.5-5h11m-11 3h11" strokeWidth="1.8" />
    </>
  ),
  'text-to-ascii': (
    <>
      {[
        [2, 0],
        [1, 1],
        [3, 1],
        [0, 2],
        [4, 2],
        [0, 3],
        [1, 3],
        [2, 3],
        [3, 3],
        [4, 3],
        [0, 4],
        [4, 4],
        [0, 5],
        [4, 5],
      ].map(([col, row]) => (
        <rect
          key={`${col}-${row}`}
          x={8.5 + col * 6.4}
          y={7 + row * 6.4}
          width="5.2"
          height="5.2"
          rx="1.2"
          fill={row === 3 ? 'var(--glyph-accent, var(--lime))' : 'none'}
          strokeWidth="1.8"
        />
      ))}
    </>
  ),
  'code-to-image': (
    <>
      <rect x="4.5" y="8" width="39" height="28" rx="6.5" />
      <path d="M4.5 16h39" />
      <circle cx="10" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <path d="m17 22-4 5 4 5M29.5 22l4 5-4 5M25 21l-3 12" strokeWidth="2.2" />
      <rect x="34.5" y="31.5" width="11" height="11" rx="3.5" fill="var(--glyph-accent, var(--lime))" />
      <circle cx="40" cy="37" r="2" fill="currentColor" stroke="none" />
    </>
  ),
  'markdown-studio': (
    <>
      <rect x="5" y="9" width="38" height="30" rx="7" />
      <path d="M12 30V18l5.2 6.2L22.4 18v12" />
      <path d="M31 17v13m0 0-4-4m4 4 4-4" />
      <circle cx="37.5" cy="12.5" r="2.2" fill="var(--glyph-accent, currentColor)" stroke="none" />
    </>
  ),
  'text-tidy': (
    <>
      <path d="M8 14h30M8 22h22M8 30h27M8 38h15" />
      <path d="m35 32 1.5 3.7L40 37l-3.5 1.3L35 42l-1.5-3.7L30 37l3.5-1.3z" fill="var(--glyph-accent, currentColor)" strokeWidth="2" />
    </>
  ),
  'share-snippet': (
    <>
      <rect x="6" y="7" width="28" height="24" rx="6" />
      <path d="M12 15h14M12 21h9" />
      <path d="m25 30 7.5 7.5a5 5 0 0 0 7-7L34 25" />
      <path d="m28 33-3 3" />
      <rect x="33" y="9" width="10" height="12" rx="3.5" fill="var(--glyph-accent, var(--paper))" />
    </>
  ),
  'base64-url': (
    <>
      <path d="m14 14-8 10 8 10M34 14l8 10-8 10" />
      <path d="m27.5 11-7 26" />
      <rect x="17" y="28" width="14" height="13" rx="4" fill="var(--glyph-accent, var(--paper))" />
      <path d="M21 34.5h6" strokeWidth="2.2" />
    </>
  ),
  'file-checksum': (
    <>
      <path d="M11 6h17l9 9v27H11z" />
      <path d="M28 6v9h9" />
      <path d="M18 22h12M18 28h12M22 19v13M27 19v13" />
      <circle cx="35" cy="36" r="7" fill="var(--glyph-accent, var(--lime))" />
      <path d="m32 36 2 2 3.5-4" strokeWidth="2.2" />
    </>
  ),
  'passphrase-forge': (
    <>
      <circle cx="17" cy="18" r="10" fill="var(--glyph-accent, var(--paper))" />
      <circle cx="17" cy="18" r="3.4" fill="currentColor" stroke="none" />
      <path d="m24 25 17 17M34 35l5-5M28 29l4-4" />
      <path d="m37 9 1.5 4.2L43 15l-4.5 1.8L37 21l-1.5-4.2L31 15l4.5-1.8z" fill="var(--glyph-accent, currentColor)" strokeWidth="2" />
    </>
  ),
  'jwt-decoder': (
    <>
      <rect x="5" y="11" width="38" height="26" rx="7" />
      <circle cx="16" cy="24" r="5" fill="var(--glyph-accent, var(--lime))" />
      <path d="M25 19h11M25 24h8M25 29h11" />
      <path d="M16 21v6M13 24h6" strokeWidth="1.8" />
    </>
  ),
  'regex-tester': (
    <>
      <path d="M11 19c-4 0-6 2.5-6 5s2 5 6 5h4M10 12l5 24M24 12l-2 12M28 17l11-5M32 14l5 10M38 15l-8 12" />
      <circle cx="35" cy="33" r="7" fill="var(--glyph-accent, var(--lime))" />
    </>
  ),
  'yaml-json': (
    <>
      <path d="M13 9 6 19l7 10M23 9l7 10-7 10M29 12l-4 14" />
      <rect x="27" y="24" width="16" height="16" rx="4" fill="var(--glyph-accent, var(--paper))" />
      <path d="M32 30h6M32 35h4" strokeWidth="2" />
    </>
  ),
  'sql-formatter': (
    <>
      <rect x="5" y="6" width="38" height="36" rx="8" />
      <path d="M11 15h26M11 22h17M11 29h22M11 36h12" />
      <rect x="30" y="28" width="12" height="12" rx="3.5" fill="var(--glyph-accent, var(--lime))" />
    </>
  ),
  'cron-expression-generator': (
    <>
      <circle cx="24" cy="25" r="16" fill="var(--glyph-accent, var(--paper))" />
      <path d="M24 15v10l6 4" />
      <path d="M24 5v5M10 9l4 4M38 9l-4 4" />
      <circle cx="24" cy="25" r="2.2" fill="currentColor" stroke="none" />
    </>
  ),
  'diff-checker': (
    <>
      <rect x="5" y="7" width="17" height="34" rx="4" />
      <rect x="26" y="7" width="17" height="34" rx="4" fill="var(--glyph-accent, var(--blush))" />
      <path d="M10 16h7M10 23h7M10 30h5M31 16h7M31 23h4M31 30h7" strokeWidth="2.1" />
    </>
  ),
  'html-entity-encoder': (
    <>
      <path d="M16 14 6 24l10 10M32 14l10 10-10 10" />
      <path d="M27 10 21 38" />
      <circle cx="35" cy="35" r="7" fill="var(--glyph-accent, var(--lime))" />
      <path d="M32 35h6M35 32v6" strokeWidth="2" />
    </>
  ),
  'unix-timestamp-converter': (
    <>
      <circle cx="20" cy="24" r="13" fill="var(--glyph-accent, var(--paper))" />
      <path d="M20 15v9l5 4M6 9l4 4M34 9l-4 4" />
      <rect x="31" y="28" width="12" height="13" rx="3.5" fill="var(--glyph-accent, var(--butter))" />
      <path d="M34 35h6" strokeWidth="2" />
    </>
  ),
  'hash-generator': (
    <>
      <path d="M18 8 12 40M34 8l-6 32M8 19h34M6 30h34" />
      <circle cx="36" cy="35" r="7" fill="var(--glyph-accent, var(--lime))" />
    </>
  ),
  'color-converter': (
    <>
      <rect x="7" y="8" width="15" height="15" rx="4" fill="var(--glyph-accent, var(--orange))" />
      <rect x="26" y="8" width="15" height="15" rx="4" />
      <rect x="7" y="27" width="15" height="15" rx="4" />
      <rect x="26" y="27" width="15" height="15" rx="4" fill="currentColor" stroke="none" />
    </>
  ),
  'color-camera': (
    <>
      <path d="M6 17v-6a5 5 0 0 1 5-5h6M31 6h6a5 5 0 0 1 5 5v6M42 31v6a5 5 0 0 1-5 5h-6M17 42h-6a5 5 0 0 1-5-5v-6" />
      <rect x="11" y="16" width="26" height="20" rx="5" fill="var(--glyph-accent, var(--lime))" />
      <path d="M19 16l1.8-4h6.4L29 16" />
      <circle cx="24" cy="26" r="5.2" fill="var(--paper)" />
      <circle cx="24" cy="26" r="2.2" fill="currentColor" stroke="none" />
      <rect x="33" y="33.5" width="9" height="9" rx="3" fill="var(--glyph-accent, var(--lime))" />
    </>
  ),
  'json-to-typescript': (
    <>
      <path d="M14 8c-4 0-4 4-4 8s-1 6-4 8c3 2 4 4 4 8s0 8 4 8M34 8c4 0 4 4 4 8s1 6 4 8c-3 2-4 4-4 8s0 8-4 8" />
      <path d="M18 23h3l4 10 4-10h3" />
      <rect x="19" y="14" width="10" height="5" rx="2" fill="var(--glyph-accent, var(--ice))" />
    </>
  ),
  'qr-code-reader': (
    <>
      <path d="M6 18v-8a4 4 0 0 1 4-4h8M30 6h8a4 4 0 0 1 4 4v8M42 30v8a4 4 0 0 1-4 4h-8M18 42h-8a4 4 0 0 1-4-4v-8" />
      <rect x="16" y="16" width="6" height="6" rx="1" fill="currentColor" stroke="none" />
      <rect x="26" y="16" width="6" height="6" rx="1" fill="currentColor" stroke="none" />
      <rect x="16" y="26" width="6" height="6" rx="1" fill="var(--glyph-accent, var(--lime))" />
      <rect x="26" y="26" width="6" height="6" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  'wifi-qr-generator': (
    <>
      <path d="M7 19a25 25 0 0 1 34 0M13 26a16 16 0 0 1 22 0M19 33a7 7 0 0 1 10 0" />
      <circle cx="24" cy="39" r="2.6" fill="var(--glyph-accent, var(--lime))" stroke="none" />
      <rect x="4" y="4" width="10" height="10" rx="2.5" fill="var(--glyph-accent, var(--paper))" />
    </>
  ),
  'age-calculator': (
    <>
      <rect x="9" y="12" width="30" height="29" rx="5" fill="var(--glyph-accent, var(--paper))" />
      <path d="M9 21h30M17 8v8M31 8v8" />
      <path d="M19 31h10M24 26v10" strokeWidth="2.2" />
    </>
  ),
  'percentage-calculator': (
    <>
      <circle cx="15" cy="15" r="5" />
      <circle cx="33" cy="33" r="5" fill="var(--glyph-accent, var(--lime))" />
      <path d="M36 10 12 38" />
    </>
  ),
  'loan-calculator': (
    <>
      <rect x="6" y="11" width="36" height="26" rx="5" fill="var(--glyph-accent, var(--paper))" />
      <circle cx="24" cy="24" r="7" />
      <path d="M24 20v8M21 22h4.5a2 2 0 0 1 0 4H21" strokeWidth="2" />
    </>
  ),
  'date-calculator': (
    <>
      <rect x="6" y="9" width="36" height="32" rx="6" />
      <path d="M6 19h36M16 6v6M32 6v6" />
      <path d="M14 27h6M21 27h6M28 27h6M14 34h6M21 34h6" strokeWidth="2" />
      <rect x="28" y="31" width="9" height="6" rx="2" fill="var(--glyph-accent, var(--lime))" />
    </>
  ),
  'currency-converter': (
    <>
      <circle cx="18" cy="22" r="13" fill="var(--glyph-accent, var(--paper))" />
      <circle cx="31" cy="28" r="12" />
      <path d="M15 17v10M15 18h5M15 23h4M29 23v10M29 24h5M29 28h4" strokeWidth="2" />
    </>
  ),
  'unit-converter': (
    <>
      <rect x="5" y="15" width="38" height="20" rx="5" fill="var(--glyph-accent, var(--paper))" />
      <path d="M12 15v7M18 15v11M24 15v7M30 15v11M36 15v7" strokeWidth="2" />
    </>
  ),
  'invoice-generator': (
    <>
      <path d="M11 6h26v36l-4-3-4 3-4-3-4 3-4-3-6 3z" />
      <path d="M17 15h14M17 22h14M17 29h8" />
      <circle cx="36" cy="35" r="7" fill="var(--glyph-accent, var(--lime))" />
    </>
  ),
  'ethiopian-tax-calculator': (
    <>
      <rect x="6" y="8" width="36" height="32" rx="7" fill="var(--glyph-accent, var(--paper))" />
      <path d="M13 17h22M13 25h9M13 33h6" />
      <path d="M29 21v15M25 24h5.5a3 3 0 0 1 0 6H25" strokeWidth="2.1" />
      <circle cx="38" cy="38" r="6" fill="var(--glyph-accent, var(--lime))" />
    </>
  ),
  'pdf-compressor': (
    <>
      <path d="M10 6h18l10 10v26H10z" />
      <path d="M28 6v10h10" />
      <path d="M24 21v12M19 28l5 5 5-5" />
      <rect x="31" y="31" width="12" height="11" rx="3" fill="var(--glyph-accent, var(--lime))" />
    </>
  ),
  'pdf-to-word': (
    <>
      <rect x="5" y="7" width="17" height="34" rx="4" />
      <rect x="26" y="7" width="17" height="34" rx="4" fill="var(--glyph-accent, var(--ice))" />
      <path d="M10 16h7M10 23h7M10 30h5M31 16l3 12 3-12M33 28v6" strokeWidth="2.1" />
    </>
  ),
  'word-to-pdf': (
    <>
      <rect x="5" y="7" width="17" height="34" rx="4" fill="var(--glyph-accent, var(--ice))" />
      <rect x="26" y="7" width="17" height="34" rx="4" />
      <path d="M10 16h7M10 23h7M31 16h7M31 23h7M31 30h5" strokeWidth="2.1" />
    </>
  ),
  'pdf-password-protector': (
    <>
      <path d="M10 6h18l10 10v26H10z" />
      <path d="M28 6v10h10" />
      <rect x="16" y="22" width="16" height="13" rx="3" fill="var(--glyph-accent, var(--lime))" />
      <path d="M20 22v-4a4 4 0 0 1 8 0v4M24 27v4" strokeWidth="2.2" />
    </>
  ),
  'pdf-page-organizer': (
    <>
      <rect x="6" y="8" width="15" height="19" rx="3" />
      <rect x="27" y="8" width="15" height="19" rx="3" fill="var(--glyph-accent, var(--paper))" />
      <rect x="6" y="31" width="15" height="11" rx="3" fill="var(--glyph-accent, var(--lime))" />
      <rect x="27" y="31" width="15" height="11" rx="3" />
      <path d="M11 14h5M11 18h4M32 14h5M32 18h4" strokeWidth="2" />
    </>
  ),
  'pdf-form-filler': (
    <>
      <path d="M10 6h18l10 10v26H10z" />
      <path d="M28 6v10h10" />
      <rect x="15" y="22" width="18" height="5" rx="2" fill="var(--glyph-accent, var(--paper))" />
      <rect x="15" y="30" width="12" height="5" rx="2" fill="var(--glyph-accent, var(--paper))" />
      <path d="M31 32l6-6 3 3-6 6-4 1z" fill="var(--glyph-accent, var(--lime))" strokeWidth="2" />
    </>
  ),
};

export function ToolGlyph({ slug, size = 48, className }: GlyphProps) {
  return (
    <Frame size={size} className={className}>
      {glyphs[slug] ?? glyphs['ebook-to-pdf']}
    </Frame>
  );
}
