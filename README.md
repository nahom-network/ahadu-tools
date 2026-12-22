# Ahadu Tools

**Everyday tools, minus the fuss.** A 16-tool workbench that runs in your browser — anchored by an on-device **Ebook to PDF** converter (MOBI + EPUB), plus ASCII art (English and Amharic), a password generator, file/Base64 conversion, a Carbon-style code-to-image maker, and a suggestion box for what to build next.

- **Live site:** <https://ahadutools.pages.dev>
- **API Worker:** <https://ahadu-tools-api.nahomdereje321.workers.dev> ([health check](https://ahadu-tools-api.nahomdereje321.workers.dev/api/health))
- **Frontend hosting:** Cloudflare Pages (`ahadutools`, direct upload from `dist/`)
- **Backend:** Cloudflare Worker (`ahadu-tools-api`) + Workers KV (`SNIPPETS`)

> Free to use, no account, no cookies, no analytics. **15 of the 16 tools** keep your files and text in the tab. **Share Snippet** is the one shelf tool that uses the cloud, and the **suggestion box** also posts to the same Worker — both are clearly labelled.

---

## The toolbox (16 tools)

| Tool | Category | Where it runs | What it does |
| --- | --- | --- | --- |
| **Ebook to PDF** | Files | On-device (WASM + local unzip) | Unpacks DRM-free MOBI/PRC/AZW via a Rust/WebAssembly core or EPUB 2/3 via JSZip, then typesets a real PDF with cover, chapters, images, headers, and page numbers. |
| **Merge PDFs** | Files | On-device | Reorder and combine PDFs with pdf-lib; pages are copied, not rasterised. |
| **Image Converter** | Design | On-device | Resize and convert PNG/JPEG/WebP and more using Canvas. |
| **Password Generator** | Security | On-device | Cryptographically random passwords with length, character-type, and look-alike controls plus real entropy and a 5-step strength meter. |
| **File & Base64** | Developer | On-device | Encode any file (≤25 MB) as raw Base64 or a `data:` URL, and decode Base64/data URLs back into downloadable files with type sniffing and previews. |
| **QR Studio** | Design | On-device | Live QR preview with colours, error correction, quiet zone, PNG + SVG export. |
| **Color Lab** | Design | On-device | Five-colour palette, tint/shade ramp, and copy-ready CSS from one base colour. |
| **Image to ASCII** | Design | On-device | Turn a photo into text art — classic/detailed ramps, shade blocks, minimal, or high-detail Braille dots. |
| **Text to ASCII** | Text | On-device | Banner-style text art in solid blocks, Braille, shade characters, or pure 7-bit `#` ASCII. **Amharic / Ge’ez works** through bundled Noto Sans Ethiopic. |
| **Code to Image** | Developer | On-device | Carbon-style code screenshots: 15 languages, four themes, window chrome, line numbers, adjustable padding/font size, 2× PNG export (1760 px wide). |
| **Markdown Studio** | Text | On-device | Split-pane Markdown editor with live, DOMPurify-sanitised preview; exports HTML and `.md`. |
| **Text Tidy** | Text | On-device | Whitespace and case cleanup with one-step undo, live counts, copy, and `.txt` export. |
| **Share Snippet** | Cloud | **Worker + KV** | Posts a text/code snippet to `ahadu-tools-api`, stores it in Workers KV with a 7/30/90-day TTL, and serves it at `/s/:id`. |
| **Base64 & URL** | Developer | On-device | UTF-8-safe text Base64 encode/decode (standard or URL-safe) and a tracking-parameter URL cleaner. |
| **File Checksum** | Developer | On-device | MD5, SHA-1, SHA-256, and SHA-512 for text or files (Web Crypto + local JS MD5). |
| **Passphrase Forge** | Security | On-device | EFF Short Wordlist passphrases from `crypto.getRandomValues` with entropy and strength meters. |

Also on the site: a searchable shelf with category filters, a `Ctrl/⌘ + K` command palette, and the **suggestion box** at `/#suggest` for proposing the next tool.

---

## What makes Ebook to PDF interesting

### MOBI → PDF (Rust → WebAssembly)

`wasm/mobi_core` is a dependency-free Rust crate compiled to a **~70 KB `.wasm` binary** (no wasm-bindgen, no JS glue):

- Parses the PalmDB record table, MOBI/PalmDOC headers, and EXTH metadata.
- Strips MOBI trailing data entries (multibyte overlap, TBS entries).
- Decompresses **uncompressed**, **PalmDOC (LZ77)**, and **HUFF/CDIC** text records.
- Extracts embedded JPEG, PNG, GIF, WebP, and BMP images with correct `recindex` mapping.
- Detects DRM-protected and damaged files and returns a clear error instead of garbage.

The parser runs in a short-lived module Web Worker. Memory is copied in, the JSON result is copied out through a tiny raw ABI (`alloc`, `parse_mobi`, `free_result`), and the worker is terminated after each book so WASM memory is reclaimed.

### EPUB → PDF (local unzip)

`src/lib/epubEngine.ts` (loaded on demand with JSZip) runs entirely in the tab:

- Reads `META-INF/container.xml` → OPF package (EPUB 2 and 3).
- Resolves manifest, spine, guide, cover metadata, and paths (including `../` and URL-encoded names).
- Rewrites `<img>` and SVG `<image>` references to embedded images; rasterises SVG illustrations and covers to PNG.
- Skips remote images (conversions stay private/offline) and refuses DRM-protected EPUBs.
- Joins spine documents with page breaks for the shared PDF engine.

### Typesetting the PDF (in-browser, no server)

`src/lib/mobiPdf.ts` uses jsPDF (lazy-loaded):

- Embeds **Spectral** (regular, bold, italic, bold-italic) for real, selectable text.
- Builds a designed cover from extracted cover art, or a typographic cover when none exists.
- Lays out chapters, headings with a persimmon accent rule, justified body text, poetry/line breaks, lists, blockquotes, tables, and inline images.
- Adds running headers and page numbers, and drops trailing blank pages.
- Supports **A4**, **US Letter**, and **A5**, with an optional cover page.

Automated tests confirm 70+ page PDFs for *Alice in Wonderland* (plain and illustrated) in both MOBI and EPUB forms.

---

## What makes the other new tools interesting

- **Password Generator** uses rejection-sampled `crypto.getRandomValues`, guarantees at least one character from every enabled set, shuffles with Fisher–Yates, and reports entropy against the real pool size. It is separate from **Passphrase Forge** (memorable word phrases).
- **File & Base64** streams file bytes through chunked `btoa`/`atob`, detects types from magic bytes (PNG, JPEG, GIF, WebP, PDF, ZIP, text, etc.), and previews decoded images/text before download.
- **Text to ASCII** renders text to a Canvas using **Bricolage Grotesque** plus bundled **Noto Sans Ethiopic**, samples the pixels, and converts them into blocks, Braille dots, shade ramps, or 7-bit `#` ASCII. Amharic phrases such as `ሰላም ዓለም` and `ኢትዮጵያ` are first-class examples; the fonts are also in the global fallback stack so Amharic renders throughout the UI.
- **Image to ASCII** samples images on a Canvas at character resolution, with an aspect-corrected grid, 0.5 alpha white backdrop, optional inversion, and five styles including 2×4-dot Braille.
- **Code to Image** uses `prism-react-renderer` for syntax highlighting and `html-to-image` for PNG capture. The preview scales via CSS transform to fit small screens while the export node stays at its full 880 px layout (1760 px at 2×).
- **Suggestion box** is a no-account form on the home page (`#suggest`) that posts ideas to the Worker's `POST /api/suggestions` endpoint; a live counter shows how many ideas are in the box.

---

## Architecture

```text
┌──────────────────────────── Browser ─────────────────────────────┐
│  Cloudflare Pages — https://ahadutools.pages.dev                 │
│                                                                   │
│  React 19 + React Router + Vite (lazy-loaded tool chunks)         │
│    ├── Home / shelf / command palette / suggestion box / 404      │
│    ├── On-device tools                                            │
│    │     • Password Generator (Web Crypto)                        │
│    │     • File & Base64 (File API + Blob)                        │
│    │     • Image to ASCII / Text to ASCII (Canvas + bundled fonts)│
│    │     • Code to Image (prism-react-renderer + html-to-image)   │
│    │     • Merge PDFs, QR, Image Converter, Color Lab, Markdown,  │
│    │       Text Tidy, Base64 & URL, File Checksum, Passphrase     │
│    └── Ebook to PDF workbench                                     │
│          ├── MOBI → Web Worker + mobi_core.wasm (Rust)            │
│          ├── EPUB → JSZip + XHTML/image extraction               │
│          └── PDF  → jsPDF + embedded Spectral fonts → Blob        │
│                                                                   │
│  Share Snippet + suggestion box ── HTTPS/CORS ──┐                 │
└─────────────────────────────────────────────────┼─────────────────┘
                                                  ▼
                         ┌─────────────────────────────────────────┐
                         │ Cloudflare Worker: ahadu-tools-api      │
                         │  v1.0.1                                  │
                         │  • origin allowlist + CORS preflight    │
                         │  • validation & body-size limits        │
                         │  • per-IP hourly buckets: 40 snippets,  │
                         │    10 ideas                               │
                         │  • GET /api/health, GET /api/stats      │
                         │  • POST /api/snippets, GET /s/:id via   │
                         │    GET /api/snippets/:id                 │
                         │  • POST /api/suggestions                 │
                         └──────────────────┬──────────────────────┘
                                            ▼
                         ┌─────────────────────────────────────────┐
                         │ Workers KV binding SNIPPETS             │
                         │  snippet:<id>      JSON, TTL 7/30/90 d  │
                         │  suggestion:<id>   JSON, TTL 180 days   │
                         │  stats:created / stats:suggestions      │
                         │  rl:<bucket>:<ip>:<hour> rate buckets   │
                         └─────────────────────────────────────────┘
```

### Project layout

```text
.
├── index.html                  Meta, OG/Twitter tags
├── public/
│   ├── _headers                CSP (allows 'wasm-unsafe-eval'), security + cache rules
│   ├── _redirects              SPA fallback for Pages
│   ├── samples/                Sample books (Alice, MOBI + EPUB)
│   ├── wasm/mobi_core.wasm     Prebuilt WASM (worker imports from src/wasm)
│   ├── favicon.svg, og.png, og.svg, robots.txt, sitemap.xml
├── src/
│   ├── components/             Header, footer, palette, dropzone, converters, SuggestionBox
│   ├── context/                Toast + command-palette providers
│   ├── data/tools.ts           Registry for all 16 tools
│   ├── data/wordlist.ts        EFF Short Wordlist 1 (1,296 words)
│   ├── lib/
│   │   ├── mobiPdf.ts          In-browser PDF layout/typography engine
│   │   ├── mobiEngine.ts       Worker bridge for MOBI WASM
│   │   ├── epubEngine.ts       EPUB 2/3 unzip + extraction
│   │   ├── api.ts              Typed Worker client (snippets, suggestions, stats)
│   │   ├── md5.ts, color.ts, format.ts
│   ├── pages/                  Home, Tool, Snippet (/s/:id), 404
│   ├── tools/                  Sixteen lazy-loaded tool components
│   ├── workers/mobi.worker.ts  Module worker that runs the WASM core
│   ├── styles/                 base, site, home, tool, tools, converter
│   └── assets/fonts/           Spectral TTFs + OFL licence
├── wasm/mobi_core/             Rust source, Cargo.toml, unit tests
├── backend/
│   ├── src/index.ts            Cloudflare Worker (snippets + suggestions + stats)
│   ├── wrangler.toml           Worker config, KV binding, vars
│   └── tsconfig.json
├── scripts/
│   ├── build-wasm.sh           cargo build → public/wasm + src/wasm
│   └── deploy-worker.sh        typecheck + wrangler deploy
├── tests/
│   ├── unit.test.ts            15 pure unit checks
│   ├── worker.test.ts          10 Worker API tests with in-memory KV
│   ├── e2e.mjs                 29 real-browser checks against a built site
│   └── fixtures/               Books, SVG EPUB, sample image (see its README)
├── .env.production             VITE_API_BASE_URL for Pages builds
└── pnpm-lock.yaml
```

---

## Local development

Requires **Node 22+** and **pnpm 12+** (pinned to `pnpm@12.15.0`).

```bash
pnpm install
pnpm dev            # http://localhost:5173
```

In dev, Vite proxies `/api/*` to `http://127.0.0.1:8787`. To run the Worker + KV locally beside the site:

```bash
cd backend
pnpm exec wrangler dev --port 8787   # uses the KV binding in wrangler.toml
```

Or point the dev server at the deployed Worker:

```bash
VITE_API_BASE_URL=https://ahadu-tools-api.nahomdereje321.workers.dev pnpm dev
```

### Build & preview

```bash
pnpm build          # tsc -b && vite build → dist/
pnpm preview        # serves dist/ at http://localhost:4173
```

`.env.production` points production builds at `https://ahadu-tools-api.nahomdereje321.workers.dev`.

### Rebuilding the WebAssembly core

```bash
rustup target add wasm32-unknown-unknown   # one-time
pnpm build:wasm
cd wasm/mobi_core && cargo test
```

`build:wasm` copies the output to both `public/wasm/mobi_core.wasm` and `src/wasm/mobi_core.wasm`; the worker imports the latter with Vite's `?url` loader so it gets a content hash in production.

---

## Tests

```bash
pnpm typecheck      # app + backend TypeScript
pnpm test           # 15 unit tests + 10 Worker tests (in-memory KV)
pnpm build
pnpm preview &      # serves dist/ on :4173
pnpm test:e2e       # 29 checks against http://localhost:4173
```

The end-to-end suite uses `playwright-core` with the system Chromium. Override with `BASE_URL` and `CHROMIUM_PATH`:

```bash
BASE_URL=https://ahadutools.pages.dev CHROMIUM_PATH=/usr/bin/chromium pnpm test:e2e
```

The 29 checks cover:

- Home, shelf search/filter, command palette, 404, mobile menu and no-overflow at 390 px; all 16 tool routes render without horizontal overflow.
- Password Generator length, presets, entropy, character-type guarantees, and the empty-selection guard.
- File & Base64 PNG encode, data-URL toggle, byte-for-byte round-trip decode, and download equality with the original file.
- Image to ASCII classic + Braille rendering and `.txt` download; Text to ASCII Latin default, Amharic `ሰላም ዓለም` rendering with Noto Sans Ethiopic loaded, pure `#` Classic ASCII mode, and Braille mode.
- Code to Image syntax preview, line numbers, theme switch, and a 2× PNG export (verified as 1760 px wide via the PNG header).
- Suggestion box short-idea guard, live POST through the Worker, success state, and reset for another idea.
- Share Snippet live Worker/KV round-trip and unknown-snippet 404 state.
- Ebook to PDF: MOBI via WebAssembly, EPUB 2 plain, EPUB with inline images, and a crafted SVG/nested-path EPUB (3 pages, remote image skipped); a non-book file is rejected cleanly.
- All remaining on-device tools: PDF merge, image resize/convert, QR PNG/SVG, colour palette CSS, Markdown sanitisation + exports, Base64/URL codec, checksums, Text Tidy, Passphrase Forge.
- Zero browser console or runtime errors (only the deliberate unknown-snippet 404 response is filtered).

> The e2e run creates a few snippets (7-day expiry) and one suggestion (180-day expiry) in production Workers KV, and saves downloaded artifacts under `test-results/` (git-ignored).

---

## Deploying

### 1. Worker + KV (backend)

```bash
pnpm deploy:worker      # typecheck + wrangler deploy from backend/
```

`backend/wrangler.toml`:

```toml
name = "ahadu-tools-api"
main = "src/index.ts"
compatibility_date = "2026-12-01"
workers_dev = true

[vars]
ALLOWED_ORIGINS = "https://ahadutools.pages.dev,https://*.ahadutools.pages.dev,http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
RATE_LIMIT_PER_HOUR = "40"
SUGGESTION_RATE_LIMIT_PER_HOUR = "10"

[[kv_namespaces]]
binding = "SNIPPETS"
id = "9e22ec4ab6474f2a8588b7837206a358"
```

If you fork this under another Cloudflare account, create a KV namespace and replace the id and Worker URL in `.env.production` / `backend/wrangler.toml` / `public/_headers`.

### 2. Pages (frontend)

```bash
pnpm deploy:pages       # pnpm build && wrangler pages deploy dist --project-name ahadutools --branch main
```

The Pages project `ahadutools` serves <https://ahadutools.pages.dev>. `_headers` adds CSP and security headers — including `script-src 'self' 'wasm-unsafe-eval'` so the WebAssembly core can compile; `_redirects` provides SPA fallback so `/tools/:slug` and `/s/:id` deep links work.

If `ALLOWED_ORIGINS` changes, redeploy the Worker afterwards. To redeploy both pieces:

```bash
pnpm deploy:all
```

---

## Worker API reference

Base URL: `https://ahadu-tools-api.nahomdereje321.workers.dev` (version `1.0.1`)

All responses are JSON, `Cache-Control: no-store`, with `Vary: Origin`. Browser requests are accepted only from origins matching `ALLOWED_ORIGINS` (exact origins, `*`, and `https://*.domain` wildcard subdomains).

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Tiny API index. |
| `GET` | `/api/health` | `{ ok, service, version, storage, time }` — used by the site footer. |
| `GET` | `/api/stats` | `{ ok, snippetsCreated, activeSnippets, suggestionsCreated, suggestionsInBox }` — counters for Share Snippet and the suggestion box. |
| `POST` | `/api/snippets` | Create a snippet. Returns `201`. |
| `GET` | `/api/snippets/:id` | Fetch a stored snippet; `404` if missing/expired. |
| `POST` | `/api/suggestions` | Send a tool suggestion to the suggestion box. Returns `201`. |

### Create a snippet

```bash
curl -X POST https://ahadu-tools-api.nahomdereje321.workers.dev/api/snippets \
  -H 'Origin: https://ahadutools.pages.dev' \
  -H 'Content-Type: application/json' \
  --data '{
    "title": "Deploy notes",
    "language": "JavaScript",
    "content": "console.log(\"hello\");",
    "expiresIn": 30
  }'
```

```json
{
  "ok": true,
  "id": "mxve6ytg",
  "path": "/s/mxve6ytg",
  "expiresAt": "2027-01-21T11:55:03.093Z"
}
```

Rules:

- `title`: optional, ≤100 characters, control characters stripped; defaults to `Untitled snippet`.
- `language`: optional; allowlist of common languages (Plain text, JavaScript, TypeScript, JSON, HTML, CSS, Python, Bash, SQL, Markdown, Rust, Go, YAML, C, C++, Java, PHP, Ruby, Swift, Kotlin, Shell).
- `content`: required, non-blank, ≤100,000 characters; NULs stripped. Max request body 400 KB.
- `expiresIn`: `7`, `30`, or `90` days (default 30). Stored with KV `expirationTtl`.
- IDs are 8 characters from an unambiguous lowercase alphabet (`abcdefghjkmnpqrstuvwxyz23456789`).
- Write rate limit: 40/IP/hour by default (`RATE_LIMIT_PER_HOUR`).
- Snippet text is rendered as plain text only. The `/s/:id` page never injects snippet HTML into the DOM.
- There is no edit/delete endpoint in v1; snippets expire automatically. The UI says so explicitly before sharing.

### Get a snippet

```bash
curl https://ahadu-tools-api.nahomdereje321.workers.dev/api/snippets/mxve6ytg
```

```json
{
  "ok": true,
  "snippet": {
    "id": "mxve6ytg",
    "title": "Deploy notes",
    "language": "JavaScript",
    "content": "console.log(\"hello\");",
    "createdAt": "2026-12-22T11:55:03.093Z",
    "expiresAt": "2027-01-21T11:55:03.093Z"
  }
}
```

### Send a tool suggestion

```bash
curl -X POST https://ahadu-tools-api.nahomdereje321.workers.dev/api/suggestions \
  -H 'Origin: https://ahadutools.pages.dev' \
  -H 'Content-Type: application/json' \
  --data '{
    "idea": "A CSV to JSON converter that handles huge files locally",
    "name": "Selam"
  }'
```

```json
{
  "ok": true,
  "id": "yrehmdmt",
  "createdAt": "2026-12-22T12:35:32.368Z"
}
```

Rules:

- `idea`: required, 5–600 characters after whitespace cleanup; newlines are preserved (three or more collapse to two). Max request body 400 KB.
- `name`: optional, ≤60 characters, control characters stripped.
- Stored in Workers KV as `suggestion:<id>` with a **180-day TTL**; the counter `stats:suggestions` tracks created ideas and `GET /api/stats` lists `suggestion:` keys for the live “ideas in the box” count.
- Separate write bucket: 10 suggestions/IP/hour by default (`SUGGESTION_RATE_LIMIT_PER_HOUR`), so ideas and snippets don’t consume each other’s limits.
- There is deliberately **no public read endpoint** for suggestions — ideas go to the builders, not onto a public wall. Do not submit secrets.
- Suggestions are not shown to the sender as a public page; the UI shows a confirmation and returns to an empty form.

Errors use `{ "ok": false, "error": "…" }` with `400` (validation), `403` (origin), `404` (missing), `405` (method), `413` (too large), `415` (content type), `429` (rate limit, includes `Retry-After`), or `500`.

---

## Limits & known behaviours

- **DRM:** Kindle and Adobe DRM are not circumvented. DRM-protected MOBI/PalmDOC and EPUB files are detected and rejected with a readable message. DRM-free `.mobi`, `.prc`, `.azw`/`.azw3` (basic KF8 compatibility text mode), and EPUB 2/3 are supported.
- **Book size:** up to 100 MB per book. Total embedded image bytes are capped around 32 MB; extra-large images are skipped with a visible note.
- **EPUB extras:** remote images are deliberately not fetched; audio/video are not embedded in the PDF; JavaScript in EPUB XHTML is stripped. SVG images are rasterised to PNG (up to 1400 px on the long edge, capped at 3×).
- **PDF typography:** the layout engine is built for reflowable books. Complex fixed-layout EPUBs, comics, and heavily styled tables are rendered in a simplified reading layout rather than pixel-perfectly.
- **Code to Image:** up to 8,000 characters per snippet; exports are 880 px wide layout at 2× (1760 px PNG). Syntax languages are those bundled with `prism-react-renderer` (JavaScript, TypeScript, JSX, TSX, Python, JSON, HTML, CSS, Bash, SQL, Go, YAML, Markdown, C, C++).
- **ASCII tools:** Text to ASCII accepts up to 120 characters and wraps lines around 16 characters. Amharic/Ge’ez, Latin, and other scripts render through the bundled fonts; complex scripts outside those fonts fall back to the browser’s system fonts. Image to ASCII accepts images up to 30 MB.
- **File & Base64:** files up to 25 MB; decoded data is sniffed from magic bytes, but exotic formats may download as `.bin` with `application/octet-stream` unless a `data:` MIME type is supplied.
- **Password Generator:** length 6–64; all randomness is client-side `crypto.getRandomValues`; entropy assumes the password is used as generated.
- **Share Snippet:** public-by-link and unlisted (IDs are random, not secret-grade). Snippets expire; there is no delete key. Workers KV is eventually consistent, so the approximate `snippetsCreated` counter can lag a few seconds behind.
- **Suggestion box:** stored up to 180 days; public counter only; rate-limited; nothing is emailed to the sender. The Workers KV namespace is the source of truth — add an admin exporter if you need to review ideas outside the Cloudflare dashboard.
- **Browser support:** modern evergreen browsers (Chromium, Firefox, Safari) with WebAssembly, Web Crypto, and Canvas.

---

## Design notes

- **Palette:** chalk `#F2F4ED`, pine `#13261F`, persimmon `#FF5B2F`, cobalt `#2B49FF`, citron `#D8F06A`, plus per-tool category pastels (butter, blush, ice, lilac, mint, sand, berry, sky, moss, plum, steel).
- **Type:** Bricolage Grotesque Variable for display, Public Sans Variable for UI/body, IBM Plex Mono for data and code, and **Noto Sans Ethiopic Variable** as the Ethiopic fallback across the whole site. PDF interiors embed **Spectral** (regular/bold/italic/bold-italic).
- **Motif:** the converter sits on a stack of offset paper sheets; tool tiles are colour-coded cabinet drawers with bespoke SVG glyphs; the footer closes with an oversized outlined wordmark.
- **Accessibility:** semantic landmarks, skip link, keyboard-operable dropzones and dialogs, visible `:focus-visible` rings, `aria-live` regions for progress/results, reduced-motion support, no horizontal overflow down to 390 px.

## Licences & credits

- Project code: MIT (see `LICENSE`).
- **Spectral** font: SIL Open Font License 1.1 (`src/assets/fonts/licenses/Spectral-OFL.txt`).
- **EFF Short Wordlist 1**: © Electronic Frontier Foundation, CC BY 3.0 US (`src/data/WORDLIST-NOTICE.md`).
- UI fonts via Fontsource: Bricolage Grotesque, Public Sans, Noto Sans Ethiopic, IBM Plex Mono (SIL OFL 1.1).
- Test books from Project Gutenberg (#11 and #19033, public domain in the USA) — see `tests/fixtures/README.md`.
- Built with React, Vite, jsPDF, pdf-lib, JSZip, QRCode, marked, DOMPurify, Lucide icons, `prism-react-renderer`, and `html-to-image`.
