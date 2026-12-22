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
  'color-lab': (
    <>
      <circle cx="18" cy="18" r="11" fill="var(--glyph-accent, var(--paper))" />
      <circle cx="30" cy="18" r="11" />
      <circle cx="24" cy="29.5" r="11" />
      <path d="M24 24.5c2.5 0 4.5 2 4.5 4.5" strokeWidth="2.2" />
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
};

export function ToolGlyph({ slug, size = 48, className }: GlyphProps) {
  return (
    <Frame size={size} className={className}>
      {glyphs[slug] ?? glyphs['ebook-to-pdf']}
    </Frame>
  );
}
