# Design

## Context

The Priority Calendar application is a static Vite + React + TypeScript SPA outputting to `./dist` (`npm run build`). See `proposal.md` for motivation and `specs/cloudflare-hosting/spec.md` for behavioral requirements.

The domain `andreumoran.dev` is already managed in the user's Cloudflare account, and the GitHub repository (`andreumr/priority-list`) will be connected to **Cloudflare Workers Git Builds**.

## Goals / Non-Goals

**Goals:**
- Serve `./dist` as static assets on Cloudflare Workers with zero custom Worker script needed for v1.
- Declaratively configure `prioritycalendar.andreumoran.dev` via `wrangler.jsonc` so Cloudflare Workers Git Builds handles DNS, SSL, and asset deployment automatically on `git push`.
- Keep the setup ready for future server-side sync bindings (D1, KV, Durable Objects) without changing hosting architecture.

**Non-Goals:**
- Writing custom Worker API handlers, authentication, or sync endpoints in this change.
- Configuring Cloudflare Access policies (can be added in the Cloudflare dashboard without code changes).
- Changing Vite's `/` base path (unnecessary on a dedicated subdomain).

## Decisions

### 1. Workers Static Assets (`wrangler.jsonc`) over Cloudflare Pages
- **Choice**: Configure `wrangler.jsonc` with `assets: { directory: "./dist", not_found_handling: "single-page-application" }` and no `main` Worker entrypoint.
- **Rationale**: Workers Static Assets is Cloudflare's recommended unified hosting model and avoids maintaining a separate Pages setup when future sync features need Worker routes or D1/KV bindings. Omitting `main` serves static assets directly at the edge with zero Worker compute billed for asset fetches.
- **Alternatives considered**: Cloudflare Pages (simpler zero-file dashboard setup, but separates static hosting from Workers runtime primitives).

### 2. Declarative Custom Domain in `wrangler.jsonc`
- **Choice**: Add `"routes": [{ "pattern": "prioritycalendar.andreumoran.dev", "custom_domain": true }]` in `wrangler.jsonc`.
- **Rationale**: Keeps the target subdomain version-controlled and lets `wrangler deploy` (and Workers Git Builds) manage the DNS record and edge certificate under `andreumoran.dev` automatically.
- **Note on `compatibility_date`**: Set to a valid current Wrangler runtime date (verified against the installed `wrangler` CLI during `dry-run`).

### 3. Pin `wrangler` in `devDependencies` + `deploy` script
- **Choice**: Install `wrangler` as a `devDependency` and add `"deploy": "wrangler deploy"` (plus `"deploy:dry-run": "wrangler deploy --dry-run"` or similar verification) in `package.json`.
- **Rationale**: Ensures Cloudflare Workers Git Builds (`npm run build` + `npx wrangler deploy`) uses a deterministic local Wrangler version and allows local configuration validation via `npx wrangler deploy --dry-run` without requiring Cloudflare API credentials in CI/local tests.

## Risks / Trade-offs

- **IndexedDB origin affinity**: Browser IndexedDB storage is scoped to `https://prioritycalendar.andreumoran.dev`. Changing this subdomain later without export/sync will isolate prior local data on the old origin -> **Mitigation**: Keep `prioritycalendar.andreumoran.dev` stable once live, or add export/sync before migrating domains.
- **Cloudflare Git Builds dashboard setup**: Connecting `andreumr/priority-list` in the Cloudflare dashboard (build command `npm run build`, deploy command `npx wrangler deploy`) is a one-time account action outside git -> **Mitigation**: Document exact Cloudflare Workers Git Builds settings in `README.md` / deployment notes.
- **`compatibility_date` validation**: Wrangler rejects a future `compatibility_date` relative to the installed `wrangler` package -> **Mitigation**: Verify `wrangler deploy --dry-run` locally against the installed `wrangler` version.
