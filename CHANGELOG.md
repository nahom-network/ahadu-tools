# Changelog

All notable changes to Ahadu Tools are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Doodle QR tool: two styles in a Doodle style dropdown — Classic letter doodle (six bundled handwriting fonts, five noise styles, ink/noise/paper colours, centred auto-fitting text, deterministic canvas rendering) and Handwriting + emoji stickers (fully standalone offline Web Worker with vector handwriting strokes, emoji sticker fill, URL validation preserving case, deterministic seed with Draw it again, ink/paper colours, and 1600 px PNG + scalable SVG export). Both modes verify scans locally with `jsQR`, persist settings in IndexedDB, and need no external fonts, scripts, or network imports.
- `CHANGELOG.md`, `CONTRIBUTING.md`, and `AGENTS.md` contributor/agent workflow documentation.

### Changed

- PDF to Word now uses Mozilla PDF.js in a dedicated worker instead of the previous hand-written PDF parser.
- PDF text extraction now reconstructs paragraphs and wrapped lines, preserves reading order in multi-column layouts, detects headings by font size, handles hyphenation, and supports Unicode/Amharic text.
- DOCX export now uses real Word page breaks, heading styles, list indentation, and safe XML escaping instead of inserting artificial “Page N” headings.
- Bundled PDF.js CMaps, standard fonts, and WASM helpers under `public/pdfjs/` for fully offline PDF conversion.
- Updated README architecture, PWA/offline notes, project layout, and deployment/security documentation.
- CSP now includes `media-src 'self' blob:` and `Permissions-Policy` allows `camera=(self)` for the QR camera scanner.

### Fixed

- PDF to Word failed or produced garbled text on compressed streams, embedded/Unicode fonts, ligatures, Form XObjects, and multi-column PDFs; these are now handled by PDF.js.
- Cloud actions now degrade gracefully offline instead of failing: snippets and suggestions are stored in IndexedDB and published when connectivity returns.
- Offline routes and lazy-loaded tools now work after the service worker precaches the full build.
- Pinned tools no longer get lost on reload or when the app is offline.

### Security

- Service worker caches same-origin responses with `ignoreVary` handling for hosts that add `Vary: Origin`.
- Camera access remains local; no frames or uploaded images leave the device, and camera tracks are stopped after scanning or unmount.
