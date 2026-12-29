# Changelog

All notable changes to Ahadu Tools are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Doodle QR tool: turn a link and handwritten words into a scannable artistic QR code rendered by a fully standalone, offline-bundled Web Worker — bespoke vector handwriting strokes, emoji sticker fill, URL validation and normalisation, deterministic seed with Draw it again, ink/paper colours, automatic local `jsQR` verification, IndexedDB-persisted settings, and 1600 px PNG + scalable SVG export. No external fonts, scripts, or network imports are used.
- Installable PWA with `manifest.webmanifest`, maskable/standard app icons, Apple touch icon, install button, offline fallback page, and standalone display support.
- Service worker generated at build time with a hashed precache manifest covering the app shell, lazy tool chunks, fonts, WASM, PDF.js assets, samples, and icons, plus offline navigation fallback and stale-while-revalidate runtime caching.
- IndexedDB-backed offline support (`ahadu-tools` database) with `drafts`, `snippets`, `outbox`, and `meta` stores.
- Offline queuing and automatic sync for Share Snippet links and suggestion-box ideas, including local `/s/local-…` snippet pages.
- Persistent tool drafts in IndexedDB for Markdown Studio, Text Tidy, Text to ASCII, Code to Image, Share Snippet, and the suggestion box.
- Pinned/favorite tools: pin or unpin from shelf cards or tool pages; pinned tools appear in a **Pinned tools** shelf section, sort first in the command palette, and persist in IndexedDB.
- Camera-based QR scanning in QR Code Reader with live preview, front/back camera flip, local `jsQR` decoding, automatic camera release after decoding, and clear permission/device error handling.
- Color Camera tool: turn a phone or webcam into a live colour picker with a movable target, tap/drag sampling, freeze-frame precision, front/back camera flip, torch where supported, photo upload and drag/drop fallback, 1 px / 5×5 / 15×15 averaging, copy-ready HEX/RGB/HSL/HSV/CMYK/CSS values, up to 12 IndexedDB-backed saved swatches with CSS export, and one-click handoff to Color Converter, Color Lab, and Color Wheel.
- Color Camera colour comparer: compare the sampled colour against an editable reference, quick presets, or saved swatches with a live contrast ratio, WCAG grade, suggested text pairing, CIE76 ΔE difference, RGB channel shift, and a copyable comparison summary.
- Colour-tool handoff: Color Converter, Color Lab, and Color Wheel now accept a `?color=` value, and Color Converter links directly to Color Camera.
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
