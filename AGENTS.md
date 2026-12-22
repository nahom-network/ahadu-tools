# AGENTS.md — Ahadu Tools agent instructions

This file tells coding agents how to work in this repository. Follow it for every task.

## Project context

- Ahadu Tools is a React 19 + Vite browser-first toolbox with 44 tools, a Cloudflare Worker API, and an installable offline PWA.
- Read `README.md` for architecture, tool behavior, deployment, and API details.
- Read `CONTRIBUTING.md` for setup, verification, and contribution conventions.

## Mandatory workflow

Every implementation task MUST follow this sequence:

1. **Understand and implement** the requested change using the existing patterns and styles.
   - Prefer on-device/browser APIs; keep cloud use limited to the labelled Worker-backed features.
   - Persist user data in IndexedDB via `src/lib/idb.ts` (drafts, snippets, outbox, meta) rather than adding ad-hoc storage.
   - Keep the PWA offline-capable: new assets must be reachable by the service worker precache or bundled under `public/`.
   - Keep `public/_headers` CSP/Permissions-Policy aligned with any new browser API.
2. **Verify the implementation.** Run, as applicable:
   ```bash
   pnpm typecheck
   pnpm test
   pnpm build
   pnpm preview &
   pnpm test:e2e
   ```
   Fix failures before proceeding. Never commit with failing checks.
3. **Write or update the changelog.** ALWAYS edit `CHANGELOG.md` under `## [Unreleased]` before committing. Add concise entries in the appropriate Keep a Changelog section (`Added`, `Changed`, `Fixed`, `Removed`, `Security`) describing the user-visible change. Do not leave the changelog stale.
4. **Commit everything after successful implementation.** Once implementation and verification succeed, stage all intended changes and create a git commit:
   ```bash
   git add -A
   git commit -m "feat: concise description of the change"
   ```
   Use a clear conventional commit message (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`). Do not leave completed work uncommitted. Do not commit `dist/`, `node_modules/`, `test-results/`, logs, or secrets.

## Behavioral rules

- The user expects work to be committed after it succeeds; do not wait for a separate “commit” request when the task is complete and verified.
- The changelog is part of every completed task; update it in the same commit as the implementation unless the change is purely internal and invisible to users, and even then prefer a concise entry when behavior or docs change.
- Only deploy (`pnpm deploy:pages`, `pnpm deploy:worker`, or `pnpm deploy:all`) when explicitly asked. After deploying, verify the live production URL and report the deployment URL/ID.
- Keep docs current: update `README.md` when adding tools, scripts, architecture, storage, PWA behavior, or security-header changes.
- Preserve the existing visual language and accessibility: semantic controls, `aria-label`/`aria-pressed` for toggles, mobile layouts without horizontal overflow, and no console errors.
- Never log, print, or commit secrets, API keys, tokens, or credentials.

## Useful commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start Vite dev server on port 5173 |
| `pnpm typecheck` | Type-check app and Worker |
| `pnpm test` | Unit + Worker tests |
| `pnpm test:e2e` | Playwright end-to-end suite against a running preview/production build |
| `pnpm build` | Production build into `dist/` (also generates `dist/sw.js`) |
| `pnpm icons` | Regenerate PWA PNG icons from SVG |
| `pnpm deploy:pages` | Build and deploy frontend to Cloudflare Pages |
| `pnpm deploy:worker` | Deploy Cloudflare Worker API |
| `pnpm deploy:all` | Deploy Worker then Pages |
