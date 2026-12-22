# Contributing to Ahadu Tools

Thanks for helping improve Ahadu Tools. The project is a browser-first React + Vite toolbox with a Cloudflare Worker for snippets and suggestions. Most tools run entirely on-device, and the app is designed to work fully offline as an installable PWA.

## Requirements

- Node.js 22+
- pnpm 12+ (the repo pins `pnpm@12.15.0` via `packageManager`)
- Chromium at `/usr/bin/chromium` for the Playwright end-to-end suite (override with `CHROMIUM_PATH`)

## Local setup

```bash
pnpm install
pnpm dev          # http://localhost:5173
```

To run the Worker locally beside the site:

```bash
cd backend
pnpm exec wrangler dev --port 8787
```

## Verification before committing

Run these checks from the repository root after making changes:

```bash
pnpm typecheck
pnpm test          # unit tests + Worker tests
pnpm build
```

If your change touches UI, routing, tools, PWA, or offline behavior, also run the end-to-end suite against a production build:

```bash
pnpm preview &
pnpm test:e2e
```

Use `BASE_URL=...` and `CHROMIUM_PATH=...` to test another deployment or Chromium binary. Do not commit generated `dist/`, `node_modules/`, `test-results/`, or local Wrangler state.

## Making changes

- Keep tools browser-first and local unless the feature is explicitly a cloud-backed one. Preserve the on-device privacy messaging.
- Keep the app offline-capable:
  - New runtime assets should be precached by the service worker automatically via the Vite build plugin or placed under `public/` for static offline assets.
  - Persist user data and drafts in IndexedDB using `src/lib/idb.ts` rather than adding new storage mechanisms without discussion.
- Keep the UI accessible: semantic buttons, `aria-label`/`aria-pressed` for toggles, keyboard support, visible focus states, and responsive layouts that do not overflow at mobile widths.
- Keep CSP and `public/_headers` in sync with any new browser APIs (for example camera access uses `Permissions-Policy: camera=(self)`).
- Prefer small, focused changes that match existing naming, styling, and component patterns.

## Changelog

Every user-visible change must be recorded in `CHANGELOG.md` under `## [Unreleased]` before committing. Follow the Keep a Changelog sections (`Added`, `Changed`, `Fixed`, `Removed`, `Security`) and write concise entries describing behavior, not implementation trivia.

When releasing a version, move the relevant `[Unreleased]` entries into a new dated version section.

## Commit workflow

1. Implement the change.
2. Update `CHANGELOG.md`.
3. Run the required verification checks until they pass.
4. Commit your work with a clear conventional message, for example:

   ```bash
   git add -A
   git commit -m "feat: add pinned tools to the shelf"
   ```

If a check fails, fix it before committing. Do not commit secrets, credentials, or generated artifacts.

## Deployment

Deployments use Wrangler with an authenticated Cloudflare account:

```bash
pnpm deploy:pages   # build + deploy frontend to Cloudflare Pages
pnpm deploy:worker  # typecheck + deploy API Worker
pnpm deploy:all     # Worker then Pages
```

Only deploy when asked, and verify the live site after deploying.
