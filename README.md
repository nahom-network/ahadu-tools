# Ahadu Tools

**Everyday tools, minus the fuss.** A general-purpose toolbox that runs in your browser — anchored by an on-device **MOBI & EPUB → PDF** converter, and rounded out with ten more sharp utilities for files, images, text, and code.

- **Live site:** <https://ahadutools.pages.dev>
- **API Worker:** <https://ahadu-tools-api.nahomdereje321.workers.dev> ([health check](https://ahadu-tools-api.nahomdereje321.workers.dev/api/health))
- **Frontend hosting:** Cloudflare Pages (`ahadutools`, direct upload)
- **Backend:** Cloudflare Worker (`ahadu-tools-api`) + Workers KV (`SNIPPETS`)

> The site is free to use, needs no account, sets no cookies, and runs no analytics. Ten of the eleven tools never send your content anywhere; Share Snippet is the clearly labelled, cloud-backed exception.

---

## The toolbox

| Tool | Category | Where it runs | What it does |
| --- | --- | --- | --- |
| **MOBI & EPUB to PDF** | Files | On-device (WASM + local unzip) | Unpacks DRM-free MOBI via a Rust/WebAssembly core or EPUB via JSZip, then typesets a real PDF with cover, chapters, images, headers, and page numbers. |
| **Merge PDFs** | Files | On-device | Reorder and combine PDFs with pdf-lib; pages are copied, not rasterised. |
| **Image Converter** | Design | On-device | Resize and convert PNG/JPEG/WebP and more using Canvas. |
| **QR Studio** | Design | On-device | Live QR preview with colours, error correction, quiet zone, PNG + SVG export. |
| **Color Lab** | Design | On-device | Five-colour palette, tint/shade ramp, and copy-ready CSS from one base colour. |
| **Markdown Studio** | Text | On-device | Split-pane Markdown editor with live, DOMPurify-sanitised preview; exports HTML and `.md`. |
| **Text Tidy** | Text | On-device | Whitespace and case cleanup with one-step undo, live counts, copy, and `.txt` export. |
| **Share Snippet** | Cloud | **Worker + KV** | Posts a text/code snippet to `ahadu-tools-api`, stores it in Workers KV with a 7/30/90-day TTL, and serves it at `/s/:id`. |
| **Base64 & URL** | Developer | On-device | UTF-8-safe Base64 encode/decode (standard or URL-safe) and a tracking-parameter URL cleaner. |
| **File Checksum** | Developer | On-device | MD5, SHA-1, SHA-256, and SHA-512 for text or files (Web Crypto + local JS MD5). |
| **Passphrase Forge** | Security | On-device | EFF Short Wordlist passphrases from `crypto.getRandomValues` with entropy and strength meters. |

Plus a `Ctrl/⌘ + K` command palette, live shelf search and category filters, and a responsive mobile layout.

---

## What makes the ebook converter interesting

### MOBI → PDF (Rust → WebAssembly)

`wasm/mobi_core` is a dependency-free Rust crate compiled to a **~70 KB `.wasm` binary** (no wasm-bindgen, no JS glue):

- Parses the PalmDB record table and MOBI/PalmDOC headers + EXTH metadata.
- Strips MOBI trailing data entries (multibyte overlap, TBS entries).
- Decompresses **uncompressed**, **PalmDOC (LZ77)**, and **HUFF/CDIC** text records.
- Extracts embedded JPEG, PNG, GIF, WebP, and BMP images with correct `recindex` mapping.
- Detects DRM-protected and damaged files and returns a clear error instead of garbage.

The parser runs in a short-lived module Web Worker. Memory is transferred in and the JSON result is copied out through a tiny raw ABI (`alloc`, `parse_mobi`, `free_result`). The worker is terminated after each book so WASM memory is reclaimed.

### EPUB → PDF (local unzip)

`src/lib/epubEngine.ts` (loaded on demand, ~32 KB gzipped with JSZip) runs entirely in the tab:

- Reads `META-INF/container.xml` → OPF package (EPUB 2 and 3).
- Resolves manifest, spine, guide, cover metadata, and paths (including `../` and URL-encoded names).
- Rewrites `<img>` and SVG `<image>` references to embedded images; rasterises SVG illustrations and covers to PNG.
- Skips remote images (so conversions stay private/offline) and refuses DRM-protected EPUBs.
- Joins spine documents with page breaks into one book document for the shared PDF engine.

### Typesetting the PDF (in-browser, no server)

`src/lib/mobiPdf.ts` uses jsPDF (lazy-loaded):

- Embeds the **Spectral** typeface (regular, bold, italic, bold-italic) so text is real, selectable, and works across Latin-1/extended text.
- Generates a designed cover (extracted cover art when available, otherwise a typographic cover).
- Lays out chapters, headings with a persimmon accent rule, justified body text, poetry/line breaks, lists, blockquotes, tables, and inline images.
- Adds running headers and page numbers, and removes trailing blank pages.
- Supports **A4**, **US Letter**, and **A5**, with an option to include or skip the cover page.
- Output is a standard PDF Blob; nothing is uploaded.

All fixtures used by the automated tests confirm 70+ page output for *Alice in Wonderland* (plain and illustrated) in both MOBI and EPUB forms.

---

## Architecture

```text
┌──────────────────────────── Browser ─────────────────────────────┐
│  Cloudflare Pages — https://ahadutools.pages.dev                 │
│                                                                   │
│  React 19 + React Router + Vite (lazy-loaded tool chunks)         │
│    ├── Home / shelf / command palette / 404                       │
│    ├── 10 on-device tools                                         │
│    └── Ebook to PDF workbench                                     │
│          ├── MOBI → Web Worker + mobi_core.wasm (Rust)            │
│          ├── EPUB → JSZip + XHTML/image extraction               │
│          └── PDF  → jsPDF + embedded Spectral fonts → Blob        │
│                                                                   │
│  Share Snippet page ── JSON over HTTPS + CORS ──┐                 │
└─────────────────────────────────────────────────┼─────────────────┘
                                                  ▼
                         ┌─────────────────────────────────────────┐
                         │ Cloudflare Worker: ahadu-tools-api      │
                         │  • origin allowlist + CORS preflight    │
                         │  • payload validation & size limits     │
                         │  • per-IP hourly write rate limit       │
                         │  • GET /api/health, GET /api/stats      │
                         │  • POST /api/snippets, GET /:id         │
                         └──────────────────┬──────────────────────┘
                                            ▼
                         ┌─────────────────────────────────────────┐
                         │ Workers KV binding SNIPPETS             │
                         │  snippet:<id>  JSON, TTL 7/30/90 days   │
                         │  stats:created approximate counter      │
                         │  rl:<ip>:<hour> rate-limit buckets      │
                         └─────────────────────────────────────────┘
```

### Project layout

```text
.
├── index.html                  Meta, fonts, OG/Twitter tags
├── public/
│   ├── _headers                CSP, security headers, cache rules
│   ├── _redirects              SPA fallback for Pages
│   ├── samples/                Sample books (Alice, MOBI + EPUB)
│   ├── wasm/mobi_core.wasm     Prebuilt WASM (also imported from src/wasm)
│   ├── favicon.svg, og.png, og.svg, robots.txt, sitemap.xml
├── src/
│   ├── components/             Header, footer, palette, dropzone, MobibConverter…
│   ├── context/                Toast + command-palette providers
│   ├── data/tools.ts           Registry for all 11 tools
│   ├── data/wordlist.ts        EFF Short Wordlist 1 (1,296 words)
│   ├── lib/
│   │   ├── mobiPdf.ts          In-browser PDF layout/typography engine
│   │   ├── mobiEngine.ts       Worker bridge for MOBI
│   │   ├── epubEngine.ts       EPUB 2/3 unzip + extraction
│   │   ├── api.ts              Typed Worker client
│   │   ├── md5.ts, color.ts, format.ts
│   ├── pages/                  Home, Tool, Snippet (/s/:id), 404
│   ├── tools/                  Eleven lazy-loaded tool components
│   ├── workers/mobi.worker.ts  Module worker that runs the WASM core
│   ├── styles/                 base, site, home, tool, tools, converter
│   └── assets/fonts/           Spectral TTFs + OFL licence
├── wasm/mobi_core/             Rust source, Cargo.toml, unit tests
├── backend/
│   ├── src/index.ts            Cloudflare Worker source
│   ├── wrangler.toml           Worker config + KV binding + vars
│   └── tsconfig.json
├── scripts/
│   ├── build-wasm.sh           cargo build → public/wasm + src/wasm
│   └── deploy-worker.sh        typecheck + wrangler deploy
├── tests/
│   ├── unit.test.ts            13 pure unit checks (md5, colour, registry…)
│   ├── worker.test.ts          8 Worker API tests with an in-memory KV
│   ├── e2e.mjs                 23 real-browser end-to-end checks
│   └── fixtures/               Books + test image (see fixtures README)
├── .env.production             VITE_API_BASE_URL for Pages builds
└── pnpm-lock.yaml
```

---

## Local development

Requires **Node 22+** and **pnpm 12+** (the repo is pinned to `pnpm@12.15.0`).

```bash
pnpm install
pnpm dev            # http://localhost:5173
```

In dev, Vite proxies `/api/*` to `http://127.0.0.1:8787`. To run the real Worker + KV locally beside the site:

```bash
cd backend
pnpm exec wrangler dev --port 8787   # uses the KV binding in wrangler.toml
```

Or point the dev server at the deployed Worker instead:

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

One-time setup:

```bash
rustup target add wasm32-unknown-unknown
```

Then:

```bash
pnpm build:wasm          # cargo build --release --target wasm32-unknown-unknown
cd wasm/mobi_core && cargo test
```

The build script copies the `.wasm` to both `public/wasm/mobi_core.wasm` and `src/wasm/mobi_core.wasm`; the worker imports the latter with Vite's `?url` loader so it gets a content hash in production.

---

## Tests

```bash
pnpm typecheck      # app + backend TypeScript
pnpm test           # 13 unit tests + 8 Worker tests (in-memory KV)
pnpm build
pnpm preview &      # serves dist/ on :4173
pnpm test:e2e       # 23 checks against http://localhost:4173
```

The end-to-end suite uses `playwright-core` with the system Chromium. Override with `BASE_URL` and `CHROMIUM_PATH`:

```bash
BASE_URL=https://ahadutools.pages.dev CHROMIUM_PATH=/usr/bin/chromium pnpm test:e2e
```

It was also run directly against the live Pages deployment and passed all 23 checks, including:

- converting MOBI (`alice.mobi`, 74 PDF pages) via WebAssembly;
- converting EPUB 2 (plain and illustrated, inline images) locally;
- converting a crafted EPUB with SVG cover + inline SVG, nested `../` paths, and a remote image that must not be fetched;
- merging PDFs, image resize/convert, QR PNG/SVG export, Markdown/HTML export, checksums, Base64/URL cleaning, text cleanup, passphrase variety;
- creating a real snippet through the live Worker, reading it back at `/s/:id`, and checking a 404 link;
- mobile overflow checks, command palette navigation, 404 handling, and zero unexpected console/runtime errors.

> The e2e run creates a handful of snippets in Workers KV (7-day expiry) and writes downloaded artifacts to `test-results/` (git-ignored).

---

## Deploying

### 1. Worker + KV (backend)

```bash
pnpm deploy:worker      # typecheck + wrangler deploy from backend/
```

`backend/wrangler.toml` contains the KV namespace id (`9e22ec4ab6474f2a8588b7837206a358`), CORS allowlist, and rate limit:

```toml
[vars]
ALLOWED_ORIGINS = "https://ahadutools.pages.dev,https://*.ahadutools.pages.dev,http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
RATE_LIMIT_PER_HOUR = "40"

[[kv_namespaces]]
binding = "SNIPPETS"
id = "9e22ec4ab6474f2a8588b7837206a358"
```

If you fork this under another Cloudflare account, create a KV namespace and replace the id and Worker URL in `.env.production` / `backend/wrangler.toml` / `public/_headers`.

### 2. Pages (frontend)

```bash
pnpm deploy:pages       # pnpm build && wrangler pages deploy dist --project-name ahadutools --branch main
```

The Pages project `ahadutools` serves <https://ahadutools.pages.dev>. `_headers` adds CSP and security headers (including `'wasm-unsafe-eval'` so the WebAssembly core can compile), and `_redirects` provides SPA fallback so `/tools/:slug` and `/s/:id` deep links work.

If `ALLOWED_ORIGINS` changes, redeploy the Worker afterwards.

To redeploy both pieces in one go, run `pnpm deploy:all` from the repository root.

---

## Worker API reference

Base URL: `https://ahadu-tools-api.nahomdereje321.workers.dev`

All responses are JSON, `Cache-Control: no-store`, with `Vary: Origin`. Browser requests are accepted only from the origins in `ALLOWED_ORIGINS` (wildcard subdomains such as Pages preview deployments are supported).

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Tiny API index. |
| `GET` | `/api/health` | `{ ok, service, version, storage, time }` — used by the site footer. |
| `GET` | `/api/stats` | `{ ok, snippetsCreated, activeSnippets }` — counters for Share Snippet. |
| `POST` | `/api/snippets` | Create a snippet. Validates payload, enforces per-IP hourly limit, stores in KV with TTL, returns `201`. |
| `GET` | `/api/snippets/:id` | Fetch a stored snippet; `404` if missing/expired. |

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
- Rate limit: 40 writes per IP per hour (configurable via `RATE_LIMIT_PER_HOUR`); over-limit responses include `Retry-After`.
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

Errors use `{ "ok": false, "error": "…" }` with `400` (validation), `403` (origin), `404` (missing), `405` (method), `413` (too large), `415` (content type), `429` (rate limit), or `500`.

---

## Limits & known behaviours

- **DRM:** Kindle and Adobe DRM are not circumvented. DRM-protected MOBI/PalmDOC and EPUB files are detected and rejected with a readable message. DRM-free `.mobi`, `.prc`, `.azw`/`.azw3` (basic KF8 compatibility text mode), and EPUB 2/3 are supported.
- **Book size:** up to 100 MB per book. Total embedded image bytes are capped around 32 MB; extra-large images are skipped with a visible note.
- **EPUB extras:** remote images are deliberately not fetched; audio/video are not embedded in the PDF; JavaScript in EPUB XHTML is stripped. SVG images are rasterised to PNG (up to 1400 px on the long edge, capped at 3×).
- **PDF typography:** the layout engine is built for reflowable books. Complex fixed-layout EPUBs, comics, and heavily styled tables are rendered in a simplified reading layout rather than pixel-perfect.
- **Fonts:** PDF body text is embedded Spectral (Latin). Text in scripts not covered by the embedded font may fall back to missing glyphs in the PDF; the HTML/markdown preview matches the browser’s fonts.
- **Share Snippet:** public-by-link and unlisted (IDs are random, not secret-grade). Snippets expire; there is no delete key. Workers KV is eventually consistent, so the approximate `snippetsCreated` counter can lag a few seconds behind.
- **Browser support:** modern evergreen browsers (Chromium, Firefox, Safari) with WebAssembly, Web Crypto, and Canvas.

---

## Design notes

- **Palette:** chalk `#F2F4ED`, pine `#13261F`, persimmon `#FF5B2F`, cobalt `#2B49FF`, citron `#D8F06A`, plus category pastels (butter, blush, ice, lilac, mint, sand).
- **Type:** Bricolage Grotesque Variable for display, Public Sans Variable for UI/body, IBM Plex Mono for data and code; Spectral (embedded TTFs) for PDF interiors.
- **Motif:** the converter sits on a stack of offset paper sheets; tool tiles are colour-coded cabinet drawers with custom glyphs; the footer closes with an oversized outlined wordmark.
- **Accessibility:** semantic landmarks, skip link, keyboard-operable dropzones and dialogs, visible `:focus-visible` rings, `aria-live` regions for progress/results, reduced-motion support, no horizontal overflow down to 390 px.

## Licences & credits

- Project code: MIT (see `LICENSE`).
- **Spectral** font: SIL Open Font License 1.1 (`src/assets/fonts/licenses/Spectral-OFL.txt`).
- **EFF Short Wordlist 1**: © Electronic Frontier Foundation, CC BY 3.0 US (see `src/data/WORDLIST-NOTICE.md`).
- UI fonts via Fontsource: Bricolage Grotesque, Public Sans, IBM Plex Mono (SIL OFL 1.1).
- Test books from Project Gutenberg (#11 and #19033, public domain in the USA) — see `tests/fixtures/README.md`.
- Built with React, Vite, jsPDF, pdf-lib, JSZip, QRCode, marked, DOMPurify, and Lucide icons.
