# Development

## Requirements

- Node.js 24 (the version CI uses)
- npm

## Front end only

```bash
npm install
npm run dev          # Vite on http://localhost:5173
```

Entries are kept in the browser's IndexedDB, so the app works fully without the Worker. Sign-in and sync need the Worker below.

## Full app: Worker, API and local database

```bash
cp .dev.vars.example .dev.vars              # once: trusts the localhost origins, on your machine only
npm run build
npx wrangler d1 migrations apply DB --local
npm run dev:worker                          # app + API on http://localhost:8787
```

- `wrangler dev` reads `.dev.vars` (git-ignored), which overrides `vars` in `wrangler.jsonc`. Production trusts only its own origin.
- With no `SMTP2GO_API_KEY` set, one-time codes are printed in the `wrangler dev` console instead of being emailed.
- `SIGNUP_ALLOWLIST` is unset by default, so anyone can sign up locally. To try invite-only mode, run `npm run dev:worker -- --var SIGNUP_ALLOWLIST:you@example.com`.
- `npm run dev` (Vite) proxies `/api` to port 8787, so you can use hot reload while the Worker runs.
- `dev:worker` passes `--local-upstream localhost:8787`. Without it, `wrangler dev` rewrites the request origin to the production domain and the passkey origin checks fail.
- Passkeys work on `localhost`. Chrome DevTools (**More tools → WebAuthn**) can create a virtual authenticator for testing.

## Tests and checks

```bash
npm test                                   # Vitest, once
npm run test:watch                         # Vitest, watch mode
npm test && npm run build && npx wrangler deploy --dry-run   # what CI runs on a pull request
```

- UI tests run in jsdom with Testing Library. `src/accessibility.test.tsx` runs axe-core on the main screens.
- Worker tests (`src/worker/*.test.ts`) run in Node, against an in-memory SQLite database (`node:sqlite`) that stands in for D1.
- Do the manual checks in [accessibility-checklist.md](accessibility-checklist.md) when you change the UI.

## Project layout

```
src/
  App.tsx, main.tsx        app shell
  components/              Timeline, DayEditorSheet, AccountMenu, Dialog, ...
  lib/                     IndexedDB repository, sync engine, auth client, dates, zoom, theme
  worker/                  Cloudflare Worker: router, auth (webauthn, codes, sessions), sync, MCP, rate limits
migrations/                D1 schema, applied in order
public/                    icons and _headers (security headers for static assets)
openspec/                  specs and the archived history of every change
scripts/render-icons.mjs   renders the PNG icons from public/icon.svg
```

## Icons

The PNG icons are rendered from `public/icon.svg`:

```bash
npx -p playwright-core node scripts/render-icons.mjs
```

## Workflow

Features follow the [OpenSpec](https://github.com/Fission-AI/OpenSpec) spec-driven workflow: propose a change in `openspec/changes/<name>/` (proposal, spec changes, design, tasks), implement the tasks, then archive it into `openspec/specs/`. Each change runs on its own branch and reaches `main` through a pull request. `main` is protected and needs the `verify` check to pass.
