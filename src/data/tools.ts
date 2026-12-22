export type ToolCategory = 'Files' | 'Design' | 'Text' | 'Developer' | 'Security' | 'Cloud';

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
  | 'sand';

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
    name: 'MOBI & EPUB to PDF',
    category: 'Files',
    tagline: 'Turn DRM-free Kindle and EPUB books into tidy, print-ready PDFs — right in this tab.',
    description:
      'Drop in a DRM-free .mobi or .epub book and get a properly typeset PDF: cover, chapters, images, and page numbers. The WebAssembly core unpacks MOBI on your device, while EPUB is unzipped and parsed locally. Your book never leaves the tab.',
    color: 'pine',
    badge: 'On-device · WASM + ZIP',
    flagship: true,
    keywords: ['mobi', 'epub', 'epub3', 'kindle', 'ebook', 'azw', 'prc', 'convert', 'pdf', 'book', 'wasm', 'webassembly'],
    shelfLabel: 'The flagship',
    goodToKnow: [
      'MOBI files are parsed by a hand-written WebAssembly core (PalmDOC + Huff/CDIC). EPUB files are unzipped and read in the browser with JSZip — both stay on-device.',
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
    tagline: 'Resize and convert JPG, PNG, and WebP without an upload.',
    description:
      'Make a photo lighter for the web or turn a PNG into a JPEG. Pick a format, quality, and optional maximum width — your browser does the rest with Canvas.',
    color: 'butter',
    badge: 'On-device',
    keywords: ['jpg', 'jpeg', 'png', 'webp', 'resize', 'compress', 'photo', 'picture'],
    shelfLabel: 'Design',
    goodToKnow: [
      'Conversion runs through the browser’s own image decoder and Canvas encoder.',
      'JPEG exports get a white background so transparent PNGs never turn black.',
      'The preview and size estimate update after each conversion; nothing is uploaded.',
    ],
  },
  {
    slug: 'qr-studio',
    name: 'QR Studio',
    category: 'Design',
    tagline: 'Make a crisp, scannable QR code in the colours you actually want.',
    description:
      'Turn a link or a message into a QR code. Tune the colours, error correction, and quiet zone, then download a sharp PNG or a scalable SVG.',
    color: 'lime',
    badge: 'On-device',
    keywords: ['qr', 'code', 'barcode', 'link', 'url', 'share'],
    shelfLabel: 'Design',
    goodToKnow: [
      'Generated locally with the qrcode library — the text you encode is never sent anywhere.',
      'Keep strong contrast between the foreground and background for reliable scanning.',
      'SVG output stays razor sharp at any print size.',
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
      'This is the one Ahadu tool that sends content to the cloud: a POST to the ahadu-tools-api Cloudflare Worker.',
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
    keywords: ['base64', 'encode', 'decode', 'url', 'utm', 'tracking', 'query', 'developer'],
    shelfLabel: 'Developer',
    goodToKnow: [
      'UTF-8 text is handled correctly, including emoji and non-Latin scripts.',
      'URL cleaning removes known tracking parameters and shows exactly what changed.',
      'Nothing is sent over the network; all conversions happen in the page.',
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
    keywords: ['password', 'passphrase', 'random', 'entropy', 'security', 'diceware'],
    shelfLabel: 'Security',
    goodToKnow: [
      'Words are drawn with crypto.getRandomValues — not Math.random.',
      'Every word in the EFF Short Wordlist 1 is unique and easy to spell; each adds about 10.34 bits of entropy.',
      'Passphrases are generated in your browser and are never stored or sent anywhere.',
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
