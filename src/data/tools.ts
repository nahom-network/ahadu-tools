export type ToolCategory = 'Files' | 'Design' | 'Text' | 'Developer' | 'Security' | 'Everyday' | 'Cloud';

export type ToolColor =
  | 'pine'
  | 'cobalt'
  | 'butter'
  | 'lime'
  | 'blush'
  | 'ice'
  | 'paper'
  | 'orange'
  | 'lilac'
  | 'mint'
  | 'sand'
  | 'berry'
  | 'sky'
  | 'moss'
  | 'plum'
  | 'steel';

export interface ToolMeta {
  slug: string;
  name: string;
  category: ToolCategory;
  tagline: string;
  description: string;
  color: ToolColor;
  badge: string;
  cloud?: boolean;
  flagship?: boolean;
  keywords: string[];
  shelfLabel: string;
  goodToKnow: string[];
}

export const TOOLS: ToolMeta[] = [
  {
    slug: 'ebook-to-pdf',
    name: 'Ebook to PDF',
    category: 'Files',
    tagline: 'Turn DRM-free MOBI and EPUB books into tidy, print-ready PDFs — right in this tab.',
    description:
      'Drop in a DRM-free .mobi or .epub book and get a properly typeset PDF: cover, chapters, images, and page numbers. The WebAssembly core unpacks MOBI on your device, while EPUB is unzipped and parsed locally. Your book never leaves the tab.',
    color: 'pine',
    badge: 'On-device · WASM + ZIP',
    flagship: true,
    keywords: ['ebook', 'mobi', 'epub', 'epub3', 'kindle', 'azw', 'prc', 'convert', 'pdf', 'book', 'wasm', 'webassembly'],
    shelfLabel: 'The flagship',
    goodToKnow: [
      'MOBI files are parsed by a hand-written WebAssembly core (PalmDOC + HUFF/CDIC). EPUB files are unzipped and read in the browser with JSZip — both stay on-device.',
      'The PDF is typeset locally with embedded Spectral type, a generated cover, chapter breaks, and real selectable text.',
      'Works with DRM-free MOBI, PRC, basic AZW, and standard EPUB 2/3 files. Books locked with DRM are detected and refused with a clear message.',
      'Inline images and covers are preserved; SVG illustrations are rasterised to PNG automatically. A 100 MB book takes a few seconds on a typical laptop.',
    ],
  },
  {
    slug: 'merge-pdf',
    name: 'Merge PDFs',
    category: 'Files',
    tagline: 'Combine PDFs in the order you want. Drag, arrange, done.',
    description:
      'Pick two or more PDFs, put them in the right order, and download one clean file. Pages are copied directly, so text stays selectable and nothing is re-rendered.',
    color: 'cobalt',
    badge: 'On-device',
    keywords: ['combine', 'join', 'pdf', 'documents', 'pages'],
    shelfLabel: 'Files',
    goodToKnow: [
      'Every file is read locally with pdf-lib; nothing is sent to a server.',
      'Use the up and down buttons to set the order before merging.',
      'Encrypted or damaged PDFs are flagged before you merge.',
    ],
  },
  {
    slug: 'image-converter',
    name: 'Image Converter',
    category: 'Design',
    tagline: 'Crop, resize, and convert JPG, PNG, and WebP without an upload.',
    description:
      'Crop to a region or aspect ratio, resize, and convert images in one place. Pick a format, quality, and optional maximum width — your browser does the rest with Canvas.',
    color: 'butter',
    badge: 'On-device · Crop',
    keywords: ['jpg', 'jpeg', 'png', 'webp', 'resize', 'compress', 'crop', 'cut', 'aspect ratio', 'photo', 'picture'],
    shelfLabel: 'Design',
    goodToKnow: [
      'Open the crop tool and drag the box or its corner handles; choose Free, 1:1, 4:3, 3:2, 16:9, or portrait presets.',
      'Crop, resize, and conversion run through the browser’s own image decoder and Canvas encoder — nothing is uploaded.',
      'JPEG exports get a white background so transparent PNGs never turn black.',
      'The preview and size estimate update after each conversion; reset the crop at any time.',
    ],
  },
  {
    slug: 'password-generator',
    name: 'Password Generator',
    category: 'Security',
    tagline: 'Make strong random passwords with the length and mix you want.',
    description:
      'Generate a unique password with cryptographically secure randomness. Choose the length, pick uppercase, lowercase, numbers, and symbols, and see the entropy as you tune it.',
    color: 'berry',
    badge: 'On-device',
    keywords: ['password', 'generator', 'random', 'secure', 'strong', 'symbols', 'numbers', 'crypto', 'login'],
    shelfLabel: 'Security',
    goodToKnow: [
      'Characters are selected with crypto.getRandomValues and every enabled character type is guaranteed to appear.',
      'Entropy is calculated as length × log₂(pool size), so the strength meter reflects real search space.',
      'Passwords are generated in this tab and are never stored, logged, or sent anywhere.',
      'For a memorable alternative, try Passphrase Forge with the EFF wordlist.',
    ],
  },
  {
    slug: 'file-base64',
    name: 'File & Base64',
    category: 'Developer',
    tagline: 'Turn any file into Base64 text — or decode Base64 back into a file.',
    description:
      'Encode an image, document, or any other file as raw Base64 or a ready-to-paste data URL. Paste Base64 in the other tab to rebuild the file and download it.',
    color: 'sky',
    badge: 'On-device',
    keywords: ['base64', 'file', 'encode', 'decode', 'data url', 'convert', 'binary', 'attachment', 'image'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'Files are read with the browser’s File API and encoded locally in chunks — up to 25 MB.',
      'The Base64 → File tab accepts raw Base64, whitespace-wrapped Base64, or a full data: URL.',
      'Decoded files are sniffed by magic bytes so images, PDFs, ZIPs, and text get sensible types and extensions.',
    ],
  },
  {
    slug: 'qr-studio',
    name: 'QR Studio',
    category: 'Design',
    tagline: 'Design a custom QR code for links, Wi-Fi, contacts, or messages.',
    description:
      'Turn a link, Wi-Fi network, email, contact card, or message into a designed QR code. Pick a content type, colour template, module style, and optional centre logo, then download a crisp PNG or scalable SVG.',
    color: 'lime',
    badge: 'On-device · Templates + logo',
    keywords: ['qr', 'code', 'barcode', 'link', 'url', 'wifi', 'vcard', 'contact', 'email', 'logo', 'template', 'share'],
    shelfLabel: 'Design',
    goodToKnow: [
      'Encode a link, plain text, Wi-Fi credentials, an email draft, or a vCard contact card without leaving the tab.',
      'Square, rounded, and dot modules plus colour templates and an optional centre logo make the code unmistakably yours.',
      'Generated locally with the qrcode library — the encoded content and any logo are never sent anywhere.',
      'Keep strong contrast between foreground and background, and leave a generous quiet zone for reliable scanning. With a logo, use high error correction (H).',
    ],
  },
  {
    slug: 'doodle-qr',
    name: 'Doodle QR',
    category: 'Design',
    tagline: 'Turn your words into a hand-drawn QR code — classic letter doodle or handwriting with emoji stickers.',
    description:
      'Pick a doodle style, paste a link, and write up to 120 characters. Classic mode fits handwritten words around the QR modules with six fonts, five noise styles, and custom ink/noise/paper colours. Emoji mode draws your words as vector strokes and fills the rest with cute stickers, with a reshuffle seed and SVG export.',
    color: 'plum',
    badge: 'On-device · Classic + emoji',
    keywords: [
      'qr',
      'doodle',
      'handwriting',
      'hand-drawn',
      'font',
      'noise',
      'squiggles',
      'stars',
      'hearts',
      'crosses',
      'emoji',
      'stickers',
      'art',
      'draw',
      'sketch',
      'svg',
      'png',
      'seed',
      'scan',
    ],
    shelfLabel: 'Design',
    goodToKnow: [
      'Use the Doodle style dropdown to switch between Classic letter doodle (six handwriting fonts, five noise styles, ink/noise/paper colours, canvas output) and Handwriting + emoji stickers (bespoke vector lettering with emoji fill and SVG export).',
      'Classic mode centres short notes, shrinks long notes automatically, and nudges each glyph over the QR modules deterministically from the link, words, font, and noise.',
      'Emoji mode runs a fully standalone offline Web Worker: your link is validated and encoded locally, every letter is a hand-drawn vector stroke, and built-in emoji stickers fill the remaining modules.',
      'Both modes verify the result locally with jsQR before reporting that it scans. Draw it again in emoji mode advances a deterministic seed; nothing you type or export leaves this tab.',
    ],
  },
  {
    slug: 'color-lab',
    name: 'Color Lab',
    category: 'Design',
    tagline: 'Build a palette from one colour and copy the CSS.',
    description:
      'Start with a hex colour or pick a fresh one. Color Lab builds a balanced five-colour palette, a tint-and-shade ramp, and copy-ready CSS custom properties.',
    color: 'blush',
    badge: 'On-device',
    keywords: ['palette', 'hex', 'css', 'design', 'swatch', 'colour', 'color'],
    shelfLabel: 'Design',
    goodToKnow: [
      'Palettes are derived from colour-wheel relationships, so every result stays harmonious.',
      'Click any swatch to copy its hex value.',
      'The CSS export includes five palette tokens and a ten-step tint ramp.',
    ],
  },
  {
    slug: 'color-wheel',
    name: 'Color Wheel',
    category: 'Design',
    tagline: 'Pick on a colour wheel and see compatible colours from colour theory.',
    description:
      'Drag around an interactive colour wheel to choose a hue and saturation. Switch between complementary, analogous, triadic, split-complementary, tetradic, and monochromatic harmonies, then copy the hex values or CSS custom properties.',
    color: 'ice',
    badge: 'On-device · Color theory',
    keywords: ['color wheel', 'colour wheel', 'color theory', 'harmony', 'complementary', 'analogous', 'triadic', 'tetradic', 'split complementary', 'palette', 'contrast', 'design'],
    shelfLabel: 'Design',
    goodToKnow: [
      'Click or drag on the wheel to set hue and saturation; the lightness slider repaints the whole wheel at that level.',
      'Harmony modes plot their companion colours directly on the wheel and list each swatch with a WCAG contrast badge.',
      'Tap any swatch to rotate the harmony around that colour, or copy a single hex or the whole CSS block.',
      'All colour maths runs locally in this tab; nothing is uploaded.',
    ],
  },
  {
    slug: 'image-to-ascii',
    name: 'Image to ASCII',
    category: 'Design',
    tagline: 'Turn a photo into text art with blocks, shades, classic ASCII, or Braille.',
    description:
      'Drop in a picture and watch it dissolve into characters. Choose the width, character set, and inversion, then copy the art or download it as a .txt file.',
    color: 'moss',
    badge: 'On-device',
    keywords: ['ascii', 'image', 'art', 'photo', 'convert', 'braille', 'text art', 'pixel', 'picture'],
    shelfLabel: 'Design',
    goodToKnow: [
      'Images are drawn to a Canvas at the chosen character resolution and sampled locally.',
      'Classic, detailed, blocks, and Braille styles trade detail for different kinds of text art.',
      'Transparent PNGs get a white backdrop so the art stays readable in dark mode.',
    ],
  },
  {
    slug: 'text-to-ascii',
    name: 'Text to ASCII',
    category: 'Text',
    tagline: 'Bend words into ASCII art — Latin, Amharic, and other scripts included.',
    description:
      'Type a word or phrase and get banner-style text art. The renderer uses bundled Bricolage Grotesque and Noto Sans Ethiopic fonts, so Amharic and other scripts work alongside English.',
    color: 'plum',
    badge: 'On-device · Ethiopic',
    keywords: ['ascii', 'text', 'art', 'banner', 'amharic', 'ethiopic', 'geez', 'braille', 'font', 'figlet'],
    shelfLabel: 'Text',
    goodToKnow: [
      'Text is drawn with Canvas using Bricolage Grotesque and Noto Sans Ethiopic, then sampled into characters.',
      'Choose solid blocks, Braille dots, shade characters, or pure 7-bit classic ASCII (# and spaces).',
      'Amharic / Ge’ez fidels such as ሰላም ዓለም and ኢትዮጵያ render through the bundled Ethiopic font — no upload needed.',
      'Short phrases work best: keep each line under about 18 characters for crisp results.',
    ],
  },
  {
    slug: 'code-to-image',
    name: 'Code to Image',
    category: 'Developer',
    tagline: 'Turn a code snippet into a sharp, shareable screenshot.',
    description:
      'Paste code, pick a language and theme, and export a polished PNG with a window frame, syntax highlighting, and optional line numbers — a little like Carbon, right in your browser.',
    color: 'steel',
    badge: 'On-device',
    keywords: ['code', 'image', 'screenshot', 'carbon', 'snippet', 'pretty', 'png', 'share', 'syntax'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'Syntax highlighting uses prism-react-renderer; the PNG is captured locally with html-to-image at 2× resolution.',
      'The preview is scaled to fit smaller screens, while downloads keep the full 880 px composition.',
      'Code, colours, and the exported image never leave the browser.',
    ],
  },
  {
    slug: 'markdown-studio',
    name: 'Markdown Studio',
    category: 'Text',
    tagline: 'Write Markdown, see the page, export clean HTML.',
    description:
      'A distraction-free editor with a live preview. Format with the toolbar or type Markdown directly, then copy the HTML or download a styled standalone document.',
    color: 'ice',
    badge: 'On-device',
    keywords: ['md', 'markdown', 'editor', 'preview', 'html', 'write'],
    shelfLabel: 'Text',
    goodToKnow: [
      'Preview HTML is sanitised with DOMPurify before it touches the page.',
      'Your draft is kept in this browser tab only; closing the page clears it.',
      'The HTML export is self-contained and includes readable default typography.',
    ],
  },
  {
    slug: 'text-tidy',
    name: 'Text Tidy',
    category: 'Text',
    tagline: 'Squash stray spaces, line breaks, and messy casing.',
    description:
      'Paste text from anywhere and clean it up in a click: collapse spaces, remove empty lines, fix curly quotes, or change the case. Live counts show the difference.',
    color: 'paper',
    badge: 'On-device',
    keywords: ['clean', 'spaces', 'case', 'word count', 'copy', 'text'],
    shelfLabel: 'Text',
    goodToKnow: [
      'Every operation is reversible with Undo (one step) or by pasting again.',
      'Counts for words, characters, sentences, and reading time update as you type.',
      'Everything stays in the textarea on your device.',
    ],
  },
  {
    slug: 'share-snippet',
    name: 'Share Snippet',
    category: 'Cloud',
    tagline: 'Turn a block of text or code into a short, expiring link.',
    description:
      'Paste text, pick a language, and get a link anyone can open. Snippets are stored in Cloudflare Workers KV through a Worker API and expire automatically.',
    color: 'orange',
    badge: 'Worker + KV',
    cloud: true,
    keywords: ['paste', 'link', 'code', 'share', 'cloud', 'worker', 'snippet'],
    shelfLabel: 'Cloud',
    goodToKnow: [
      'This is the only shelf tool that sends content to the cloud: a POST to the ahadu-tools-api Cloudflare Worker.',
      'The Worker validates the payload, rate-limits writes, and stores the snippet in Workers KV with a 7, 30, or 90 day expiry.',
      'Share links open on /s/:id and render text safely — no HTML or scripts are executed.',
    ],
  },
  {
    slug: 'base64-url',
    name: 'Base64 & URL',
    category: 'Developer',
    tagline: 'Encode, decode, and clean tracking junk out of links.',
    description:
      'A two-in-one utility: safely encode or decode UTF-8 text as Base64 (standard or URL-safe), and strip utm_ and click-tracking parameters from a URL.',
    color: 'lilac',
    badge: 'On-device',
    keywords: ['base64', 'encode', 'decode', 'url', 'utm', 'tracking', 'query', 'developer', 'text'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'UTF-8 text is handled correctly, including emoji and non-Latin scripts.',
      'URL cleaning removes known tracking parameters and shows exactly what changed.',
      'Need to encode an actual file instead of text? Use File & Base64.',
    ],
  },
  {
    slug: 'file-checksum',
    name: 'File Checksum',
    category: 'Developer',
    tagline: 'Get MD5, SHA-1, SHA-256, and SHA-512 for text or files.',
    description:
      'Verify a download or fingerprint a string. Pick a file or type text and get four checksums at once, ready to copy.',
    color: 'mint',
    badge: 'On-device',
    keywords: ['hash', 'sha256', 'sha1', 'md5', 'sha512', 'checksum', 'verify'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'SHA hashes use the browser’s built-in Web Crypto API.',
      'MD5 is computed in JavaScript for compatibility; use SHA-256 for anything security-related.',
      'Files are read with FileReader and never leave your device.',
    ],
  },
  {
    slug: 'passphrase-forge',
    name: 'Passphrase Forge',
    category: 'Security',
    tagline: 'Generate memorable passphrases with real randomness.',
    description:
      'Build a passphrase from the EFF’s short wordlist using the browser’s cryptographic random source. See the entropy and strength as you adjust the recipe.',
    color: 'sand',
    badge: 'On-device',
    keywords: ['password', 'passphrase', 'random', 'entropy', 'security', 'diceware', 'wordlist'],
    shelfLabel: 'Security',
    goodToKnow: [
      'Words are drawn with crypto.getRandomValues — not Math.random.',
      'Every word in the EFF Short Wordlist 1 is unique and easy to spell; each adds about 10.34 bits of entropy.',
      'Passphrases are generated in your browser and are never stored or sent anywhere.',
    ],
  },
  {
    slug: 'jwt-decoder',
    name: 'JWT Decoder',
    category: 'Developer',
    tagline: 'Peel apart a JSON Web Token and read its claims in a click.',
    description:
      'Paste a JWT to decode its Base64URL header and payload, inspect time claims, and copy clean JSON. Everything happens in your browser.',
    color: 'cobalt',
    badge: 'On-device',
    keywords: ['jwt', 'json web token', 'decode', 'base64', 'auth', 'claims', 'bearer', 'developer'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'Header and payload are decoded as UTF-8 Base64URL without any network request.',
      'Expiry, issued-at, and not-before claims are translated into readable dates and statuses.',
      'A JWT is only encoded, not encrypted — and this tool shows the signature without verifying it.',
    ],
  },
  {
    slug: 'regex-tester',
    name: 'Regex Tester',
    category: 'Developer',
    tagline: 'Test regular expressions live with highlighted matches and groups.',
    description:
      'Write a pattern, toggle flags, and see every match highlighted as you type. Inspect capture groups and preview replacements instantly.',
    color: 'lilac',
    badge: 'On-device',
    keywords: ['regex', 'regular expression', 'pattern', 'test', 'match', 'replace', 'developer'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'Patterns compile in the browser with the native JavaScript RegExp engine.',
      'Matches, capture groups, zero-length matches, and replacement previews update live.',
      'Invalid patterns show a clear error instead of failing silently.',
    ],
  },
  {
    slug: 'yaml-json',
    name: 'YAML ↔ JSON',
    category: 'Developer',
    tagline: 'Convert configuration between YAML and JSON in either direction.',
    description:
      'Paste YAML to get clean JSON, or paste JSON to get readable YAML. Errors point straight at the problem and the output is ready to copy or download.',
    color: 'sky',
    badge: 'On-device',
    keywords: ['yaml', 'yml', 'json', 'convert', 'config', 'developer', 'kubernetes'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'Parsing and serialisation use the YAML library locally in this tab.',
      'Switch direction or send the output straight back as the next input with one click.',
      'Download the result as a .json or .yaml file.',
    ],
  },
  {
    slug: 'sql-formatter',
    name: 'SQL Formatter',
    category: 'Developer',
    tagline: 'Turn cramped SQL into readable, indented clauses.',
    description:
      'Paste a query and get uppercase keywords, one clause per line, and indented condition blocks — while strings and comments stay untouched.',
    color: 'steel',
    badge: 'On-device',
    keywords: ['sql', 'query', 'format', 'pretty', 'database', 'select', 'developer'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'The formatter understands quoted strings, comments, joins, subqueries, and common clauses.',
      'It is a formatting helper rather than a SQL parser — check unusual dialect syntax before production use.',
      'Copy the formatted query with one click.',
    ],
  },
  {
    slug: 'cron-expression-generator',
    name: 'Cron Expression Generator',
    category: 'Developer',
    tagline: 'Build cron schedules and see them explained in plain English.',
    description:
      'Type or pick a five-field cron expression to get a readable explanation and the next five run times in your local timezone.',
    color: 'mint',
    badge: 'On-device',
    keywords: ['cron', 'schedule', 'crontab', 'generator', 'expression', 'developer', 'time'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'Supports lists, ranges, steps, month names (JAN–DEC), and weekday names (SUN–SAT).',
      'The next five run times are computed locally from your device clock.',
      'Use the recipe cards to start from common schedules such as weekdays at 09:00.',
    ],
  },
  {
    slug: 'diff-checker',
    name: 'Diff Checker',
    category: 'Text',
    tagline: 'Compare two texts line by line and see exactly what changed.',
    description:
      'Paste two versions of a document or code snippet. Added and removed lines are highlighted side by side, with counts and a copyable diff.',
    color: 'butter',
    badge: 'On-device',
    keywords: ['diff', 'compare', 'changes', 'text', 'code', 'merge', 'checker'],
    shelfLabel: 'Text',
    goodToKnow: [
      'A longest-common-subsequence pass aligns lines intelligently, not just side by side.',
      'Added and removed lines are colour-coded with line numbers from both sides.',
      'Everything stays in the tab; nothing is uploaded.',
    ],
  },
  {
    slug: 'html-entity-encoder',
    name: 'HTML Entity Encoder',
    category: 'Developer',
    tagline: 'Escape HTML safely or decode entities back into plain text.',
    description:
      'Convert &, <, >, quotes, and non-ASCII characters into HTML entities — named or numeric — and decode pasted entities back to readable text.',
    color: 'blush',
    badge: 'On-device',
    keywords: ['html', 'entity', 'encode', 'decode', 'escape', 'ampersand', 'developer'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'Both named entities like &copy; and numeric references like &#169; are supported.',
      'Use “Numeric only” when every special character should become a numeric reference.',
      'The output is updated live and can be copied or sent back as input.',
    ],
  },
  {
    slug: 'unix-timestamp-converter',
    name: 'Unix Timestamp Converter',
    category: 'Developer',
    tagline: 'Convert Unix timestamps to dates and dates back to timestamps.',
    description:
      'Paste a timestamp in seconds or milliseconds to see ISO, UTC, local time, and a relative label — or pick a date to get its Unix value.',
    color: 'orange',
    badge: 'On-device',
    keywords: ['unix', 'timestamp', 'epoch', 'date', 'time', 'convert', 'developer'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'Seconds and milliseconds are detected automatically from the number’s magnitude.',
      'A live clock shows the current Unix time and lets you copy it with one click.',
      'Date conversions use your device’s local timezone and clock.',
    ],
  },
  {
    slug: 'hash-generator',
    name: 'Hash Generator',
    category: 'Security',
    tagline: 'Generate MD5, SHA-1, SHA-256, SHA-384, and SHA-512 digests.',
    description:
      'Hash typed text or an entire file with five algorithms at once. Copy any digest to verify downloads or fingerprint data.',
    color: 'berry',
    badge: 'On-device',
    keywords: ['hash', 'sha256', 'sha512', 'sha384', 'sha1', 'md5', 'checksum', 'digest', 'security'],
    shelfLabel: 'Security',
    goodToKnow: [
      'SHA-1, SHA-256, SHA-384, and SHA-512 use the browser’s Web Crypto API.',
      'MD5 is computed in JavaScript for legacy compatibility; prefer SHA-256 for security.',
      'Text and files are processed locally and never leave the tab.',
    ],
  },
  {
    slug: 'color-converter',
    name: 'Color Converter',
    category: 'Design',
    tagline: 'Convert HEX, RGB, HSL, HSV, and CMYK with a live preview.',
    description:
      'Type or pick a colour to see its HEX, RGB, HSL, HSV, CMYK, and CSS formats side by side, plus a quick tint and shade strip.',
    color: 'sand',
    badge: 'On-device',
    keywords: ['color', 'colour', 'hex', 'rgb', 'hsl', 'hsv', 'cmyk', 'convert', 'css'],
    shelfLabel: 'Design',
    goodToKnow: [
      'Accepts #hex, rgb(...), and hsl(...) inputs and normalises them instantly.',
      'Each format has its own copy button for quick pasting into CSS or design tools.',
      'Tints and shades are generated from the same hue using exact sRGB maths.',
    ],
  },
  {
    slug: 'color-camera',
    name: 'Color Camera',
    category: 'Design',
    tagline: 'Turn your camera into a live colour picker — point, tap, compare, copy.',
    description:
      'Aim your phone or webcam at an object and read its colour live. Tap the preview to sample, freeze the frame for a precise pick, or upload a photo. Copy HEX, RGB, HSL, HSV, CMYK, and CSS values, compare the colour against any reference for contrast and difference, save swatches, and send it straight to the other colour tools.',
    color: 'berry',
    badge: 'On-device · Live camera',
    keywords: ['camera', 'color picker', 'colour picker', 'eyedropper', 'live', 'scan', 'compare', 'contrast', 'wcag', 'hex', 'rgb', 'hsl', 'cmyk', 'swatch', 'palette', 'photo'],
    shelfLabel: 'Design',
    goodToKnow: [
      'Point your phone or webcam at an object and tap or drag the preview to move the target. The centre target also samples live as the scene changes.',
      'Freeze the frame for pixel-precise picking, switch between front and back cameras, use the torch where supported, or upload a photo when no camera is available.',
      'Choose a 1 px point or a 5×5 / 15×15 average to smooth out sensor noise, then copy HEX, RGB, HSL, HSV, CMYK, or CSS in one click.',
      'Compare the sampled colour with any reference, quick preset, or saved swatch to see WCAG contrast grade, a suggested text pairing, CIE76 colour difference, and RGB channel shift.',
      'Save up to 12 swatches for a palette and hand the current colour straight to Color Converter, Color Lab, or Color Wheel. Frames and photos never leave the tab.',
    ],
  },
  {
    slug: 'json-to-typescript',
    name: 'JSON to TypeScript',
    category: 'Developer',
    tagline: 'Turn a JSON sample into ready-to-paste TypeScript interfaces.',
    description:
      'Paste JSON and get interfaces for nested objects and arrays, with nullable fields marked optional. Rename the root type and copy or download the .ts file.',
    color: 'cobalt',
    badge: 'On-device',
    keywords: ['json', 'typescript', 'interface', 'type', 'generate', 'developer', 'ts'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'Nested objects and arrays of objects become their own named interfaces.',
      'Nullable fields are optional by default, with a toggle for strict null unions.',
      'Invalid JSON shows the parser error immediately.',
    ],
  },
  {
    slug: 'qr-code-reader',
    name: 'QR Code Reader',
    category: 'Design',
    tagline: 'Scan a QR code from an image without uploading it.',
    description:
      'Drop a QR code screenshot or photo and decode its content locally. Copy the text or open the link directly.',
    color: 'lime',
    badge: 'On-device',
    keywords: ['qr', 'reader', 'scanner', 'decode', 'scan', 'image', 'barcode'],
    shelfLabel: 'Design',
    goodToKnow: [
      'Decoding uses the jsQR library in the browser canvas — images stay on your device.',
      'Works with PNG, JPEG, WebP, and screenshots, including inverted codes.',
      'No camera permission is needed; upload the image you already have.',
    ],
  },
  {
    slug: 'wifi-qr-generator',
    name: 'WiFi QR Generator',
    category: 'Design',
    tagline: 'Make a scannable QR code guests can use to join your Wi-Fi.',
    description:
      'Enter your network name, password, and security type to generate a Wi-Fi QR code. Download a crisp PNG or SVG for printing.',
    color: 'mint',
    badge: 'On-device',
    keywords: ['wifi', 'wi-fi', 'qr', 'network', 'password', 'share', 'guest'],
    shelfLabel: 'Design',
    goodToKnow: [
      'The standard WIFI: QR payload is built locally and escaped correctly for special characters.',
      'Choose WPA/WPA2/WPA3, WEP, or open networks, and mark hidden SSIDs.',
      'Passwords are never uploaded — the QR code is generated in the tab.',
    ],
  },
  {
    slug: 'age-calculator',
    name: 'Age Calculator',
    category: 'Everyday',
    tagline: 'Work out exact age in years, months, and days.',
    description:
      'Pick a birth date and any “as of” date to see an exact age, total days, weeks, hours, and how long until the next birthday.',
    color: 'butter',
    badge: 'On-device',
    keywords: ['age', 'birthday', 'calculator', 'date', 'years', 'months', 'days'],
    shelfLabel: 'Everyday',
    goodToKnow: [
      'Uses calendar months and leap years rather than dividing by 365.',
      'The “as of” date defaults to today so you can also plan future ages.',
      'Works for birthdays, milestones, and date-of-birth form checks.',
    ],
  },
  {
    slug: 'percentage-calculator',
    name: 'Percentage Calculator',
    category: 'Everyday',
    tagline: 'Three percentage answers that update as you type.',
    description:
      'Find X% of a number, work out what percent one number is of another, or measure percentage increase and decrease.',
    color: 'lime',
    badge: 'On-device',
    keywords: ['percentage', 'percent', 'calculator', 'change', 'increase', 'decrease', 'math'],
    shelfLabel: 'Everyday',
    goodToKnow: [
      'All three common percentage questions sit side by side with live results.',
      'Results use readable thousands separators and sensible rounding.',
      'Handles zero and negative values without breaking.',
    ],
  },
  {
    slug: 'loan-calculator',
    name: 'Loan Calculator',
    category: 'Everyday',
    tagline: 'Estimate monthly payments, interest, and an amortisation table.',
    description:
      'Enter an amount, annual rate, and term to get the monthly payment, total interest, total repaid, and a full month-by-month schedule.',
    color: 'sand',
    badge: 'On-device',
    keywords: ['loan', 'mortgage', 'payment', 'interest', 'amortisation', 'finance', 'calculator'],
    shelfLabel: 'Everyday',
    goodToKnow: [
      'Uses the standard reducing-balance annuity formula with optional 0% interest.',
      'Choose from common currencies including ETB, USD, EUR, and KES.',
      'The amortisation table shows each month’s interest, principal, and balance.',
    ],
  },
  {
    slug: 'date-calculator',
    name: 'Date Calculator',
    category: 'Everyday',
    tagline: 'Measure the gap between dates or add and subtract time.',
    description:
      'Find the difference between two dates in years, months, days, and weekdays — or add/subtract years, months, weeks, and days from any date.',
    color: 'ice',
    badge: 'On-device',
    keywords: ['date', 'days', 'difference', 'duration', 'add', 'subtract', 'calculator'],
    shelfLabel: 'Everyday',
    goodToKnow: [
      'Difference results include total days, weeks, and Monday–Friday business days.',
      'Month arithmetic clamps to month-end safely (for example Jan 31 + 1 month).',
      'All date maths runs locally with no timezone server involved.',
    ],
  },
  {
    slug: 'currency-converter',
    name: 'Currency Converter',
    category: 'Everyday',
    tagline: 'Convert 20+ currencies with offline reference rates.',
    description:
      'Convert between major world currencies including USD, ETB, EUR, GBP, and regional African currencies. Override the rate for an exact bank figure.',
    color: 'moss',
    badge: 'On-device',
    keywords: ['currency', 'exchange', 'rate', 'money', 'convert', 'etb', 'usd', 'finance'],
    shelfLabel: 'Everyday',
    goodToKnow: [
      'Reference rates are bundled so the converter keeps working offline.',
      'Enter your own rate in the override box for bank or market-specific conversions.',
      'No external exchange-rate request is made from this page.',
    ],
  },
  {
    slug: 'unit-converter',
    name: 'Unit Converter',
    category: 'Everyday',
    tagline: 'Convert length, weight, temperature, data, and more.',
    description:
      'Pick a category, choose units, and convert instantly across length, weight, temperature, area, volume, speed, time, and digital data.',
    color: 'sky',
    badge: 'On-device',
    keywords: ['unit', 'converter', 'length', 'weight', 'temperature', 'area', 'volume', 'speed', 'data'],
    shelfLabel: 'Everyday',
    goodToKnow: [
      'Temperature handles Celsius, Fahrenheit, and Kelvin offsets correctly.',
      'A live table shows the value in every unit in the category.',
      'Exact factors are bundled, so results are instant and offline.',
    ],
  },
  {
    slug: 'invoice-generator',
    name: 'Invoice Generator',
    category: 'Everyday',
    tagline: 'Create a professional PDF invoice with live totals.',
    description:
      'Fill in your business and client details, add line items, tax, and discount, preview the invoice, and download a typeset PDF.',
    color: 'orange',
    badge: 'On-device',
    keywords: ['invoice', 'pdf', 'billing', 'receipt', 'business', 'tax', 'generator'],
    shelfLabel: 'Everyday',
    goodToKnow: [
      'Totals for subtotal, discount, tax, and grand total update live.',
      'Supports ETB, USD, EUR, GBP, KES, AED, and CAD.',
      'The PDF is generated locally with jsPDF; client details never leave the tab.',
    ],
  },
  {
    slug: 'ethiopian-tax-calculator',
    name: 'Ethiopian Tax Calculator',
    category: 'Everyday',
    tagline: 'PAYE, pension, corporate tax, VAT, and 15% withholding — ETB.',
    description:
      'Calculate Ethiopian employment income tax using the 2025 amended monthly brackets, pension contributions, corporate income tax with the 2.5% floor, VAT, and flat 15% capital gains or dividend tax.',
    color: 'pine',
    badge: 'On-device · 2025 rules',
    keywords: ['ethiopia', 'tax', 'paye', 'income tax', 'pension', 'vat', 'corporate', 'birr', 'etb'],
    shelfLabel: 'Everyday',
    goodToKnow: [
      'Reflects the Income Tax Proclamation (Amendment) No. 1395/2025 brackets: 0% up to ETB 2,000, then 15%, 20%, 25%, 30%, and 35%.',
      'Employee pension is 7% of basic salary and employer pension 11%, deducted before PAYE as shown.',
      'Corporate tax uses the higher of 30% of assessable profit and a 2.5% turnover minimum, subject to exemptions.',
      'Guidance only — confirm filing positions with the Ministry of Revenue or a qualified adviser.',
    ],
  },
  {
    slug: 'pdf-compressor',
    name: 'PDF Compressor',
    category: 'Files',
    tagline: 'Re-pack a PDF and strip metadata to slim it down.',
    description:
      'Drop a PDF to re-save it with compressed object streams and optional metadata removal, then compare before and after sizes and download.',
    color: 'cobalt',
    badge: 'On-device',
    keywords: ['pdf', 'compress', 'optimise', 'optimize', 'shrink', 'reduce', 'size'],
    shelfLabel: 'Files',
    goodToKnow: [
      'Re-packing compacts the PDF structure with object streams and removes hidden metadata.',
      'Already-compressed images and fonts are left untouched; if a file cannot shrink, the original is kept.',
      'Everything is processed locally with pdf-lib.',
    ],
  },
  {
    slug: 'pdf-to-word',
    name: 'PDF to Word',
    category: 'Files',
    tagline: 'Extract a PDF’s text into an editable .docx file.',
    description:
      'Choose a text-based PDF and get a downloadable Word document with paragraphs preserved — plus a preview of the extracted text.',
    color: 'ice',
    badge: 'On-device',
    keywords: ['pdf', 'word', 'docx', 'convert', 'extract', 'text', 'document'],
    shelfLabel: 'Files',
    goodToKnow: [
      'Text is extracted page by page with font Unicode maps where present.',
      'A real .docx Word package is assembled locally with JSZip.',
      'Scanned image PDFs have no selectable text and are flagged instead of producing a blank file.',
    ],
  },
  {
    slug: 'word-to-pdf',
    name: 'Word to PDF',
    category: 'Files',
    tagline: 'Turn a .docx Word document into a clean A4 PDF.',
    description:
      'Drop a Word .docx file (or a .txt/.md draft) to typeset it into a paginated PDF with bold headings and page numbers.',
    color: 'blush',
    badge: 'On-device',
    keywords: ['word', 'docx', 'pdf', 'convert', 'document', 'typeset', 'office'],
    shelfLabel: 'Files',
    goodToKnow: [
      'Reads word/document.xml straight from the .docx zip with JSZip.',
      'Preserves paragraph breaks and heading styles as bold larger text.',
      'Generates an A4 PDF locally with jsPDF — no Office or server required.',
    ],
  },
  {
    slug: 'pdf-password-protector',
    name: 'PDF Password Protector',
    category: 'Security',
    tagline: 'Encrypt a PDF with a password and reader permissions.',
    description:
      'Add a required open password plus optional owner password and printing, copying, editing, annotation, and form-filling permissions.',
    color: 'berry',
    badge: 'On-device',
    keywords: ['pdf', 'password', 'protect', 'encrypt', 'security', 'lock', 'permissions'],
    shelfLabel: 'Security',
    goodToKnow: [
      'Uses standard PDF encryption with AES, generated locally in the browser.',
      'Permissions let you allow printing or form filling while blocking copying or editing.',
      'There is no password recovery — keep the password somewhere safe.',
    ],
  },
  {
    slug: 'pdf-page-organizer',
    name: 'PDF Page Organizer',
    category: 'Files',
    tagline: 'Reorder, rotate, duplicate, or delete PDF pages visually.',
    description:
      'Open a PDF, arrange its pages in a visual grid, rotate or remove what you do not need, then download the reorganised file.',
    color: 'plum',
    badge: 'On-device',
    keywords: ['pdf', 'pages', 'organise', 'organize', 'reorder', 'rotate', 'delete', 'split'],
    shelfLabel: 'Files',
    goodToKnow: [
      'Pages are copied directly with pdf-lib, keeping vectors and links intact.',
      'Move pages with the arrow buttons, rotate in 90° steps, duplicate, or remove them.',
      'Changes are only written when you download the new PDF.',
    ],
  },
  {
    slug: 'pdf-form-filler',
    name: 'PDF Form Filler',
    category: 'Files',
    tagline: 'Open a fillable PDF, complete its fields, and save it.',
    description:
      'Detects AcroForm text fields, checkboxes, dropdowns, and radio groups. Fill them in and download an interactive or flattened copy.',
    color: 'butter',
    badge: 'On-device',
    keywords: ['pdf', 'form', 'fill', 'acroform', 'fields', 'checkbox', 'document'],
    shelfLabel: 'Files',
    goodToKnow: [
      'Reads the PDF’s real form fields with pdf-lib and shows matching controls.',
      'Choose flattened if you want the answers baked into the page appearance.',
      'Flat scanned forms are detected and explained instead of failing silently.',
    ],
  },
];

export const CATEGORIES: Array<'All' | ToolCategory> = [
  'All',
  'Files',
  'Design',
  'Text',
  'Developer',
  'Security',
  'Everyday',
  'Cloud',
];

export function getTool(slug: string | undefined): ToolMeta | undefined {
  return TOOLS.find((tool) => tool.slug === slug);
}

export function searchTools(query: string, category: 'All' | ToolCategory = 'All'): ToolMeta[] {
  const q = query.trim().toLowerCase();
  return TOOLS.filter((tool) => {
    if (category !== 'All' && tool.category !== category) return false;
    if (!q) return true;
    const haystack = [tool.name, tool.category, tool.tagline, tool.badge, ...tool.keywords]
      .join(' ')
      .toLowerCase();
    return q.split(/\s+/).every((word) => haystack.includes(word));
  });
}
