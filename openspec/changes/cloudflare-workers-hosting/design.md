# Design

## Context

The Priority Calendar application is a static Vite + React + TypeScript SPA outputting to `./dist` (`npm run build`). See `proposal.md` for motivation and `specs/cloudflare-hosting/spec.md` for behavioral requirements.

The domain `andreumoran.dev` is already managed in the user's Cloudflare account, and **GitHub Actions** (`andreumr/priority-list`) will run CI checks and deploy to Cloudflare Workers.

## Goals / Non-Goals

**Goals:**
- Serve `./dist` as static assets on Cloudflare Workers with zero custom Worker script needed for v1.
- Declaratively configure `prioritycalendar.andreumoran.dev` via `wrangler.jsonc` so `wrangler deploy` handles DNS, SSL, and asset deployment automatically.
- Automate test/build verification on pull requests and deployment on pushes to `main` via GitHub Actions.
- Keep the setup ready for future server-side sync bindings (D1, KV, Durable Objects) without changing hosting architecture.

**Non-Goals:**
- Writing custom Worker API handlers, authentication, or sync endpoints in this change.
- Connecting the repository in the Cloudflare Workers Git Builds dashboard.
- Configuring Cloudflare Access policies (can be added in the Cloudflare dashboard without code changes).
- Changing Vite's `/` base path (unnecessary on a dedicated subdomain).

## Decisions

### 1. Workers Static Assets (`wrangler.jsonc`) over Cloudflare Pages
- **Choice**: Configure `wrangler.jsonc` with `assets: { directory: "./dist", not_found_handling: "single-page-application" }` and no `main` Worker entrypoint.
- **Rationale**: Workers Static Assets is Cloudflare's recommended unified hosting model and avoids maintaining a separate Pages setup when future sync features need Worker routes or D1/KV bindings. Omitting `main` serves static assets directly at the edge with zero Worker compute billed for asset fetches.
- **Alternatives considered**: Cloudflare Pages (separates static hosting from Workers runtime primitives).

### 2. Declarative Custom Domain in `wrangler.jsonc`
- **Choice**: Add `"routes": [{ "pattern": "prioritycalendar.andreumoran.dev", "custom_domain": true }]` in `wrangler.jsonc`.
- **Rationale**: Keeps the target subdomain version-controlled and lets `wrangler deploy` manage the DNS record and edge certificate under `andreumoran.dev` automatically.
- **Note on `compatibility_date`**: Set to `"2026-12-01"`, validated against the installed `wrangler` CLI via `--dry-run`.

### 3. Pin `wrangler` in `devDependencies` + GitHub Actions Workflow
- **Choice**: Install `wrangler` as a `devDependency`, add `"deploy": "wrangler deploy"` in `package.json`, and run `npm ci`, `npm test`, `npm run build`, and `npx wrangler deploy` (or `--dry-run` on PRs) inside `.github/workflows/deploy.yml` with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
- **Rationale**: Running `npx wrangler deploy` directly uses the exact lockfile-pinned `wrangler` version, keeps PR checks credential-free via `--dry-run`, and avoids connecting Cloudflare's GitHub App.

## Risks / Trade-offs

- **IndexedDB origin affinity**: Browser IndexedDB storage is scoped to `https://prioritycalendar.andreumoran.dev`. Changing this subdomain later without export/sync will isolate prior local data on the old origin -> **Mitigation**: Keep `prioritycalendar.andreumoran.dev` stable once live, or add export/sync before migrating domains.
- **Missing or under-scoped GitHub secrets**: Initial `main` deploys will fail if `CLOUDFLARE_API_TOKEN` lacks Workers/Zone DNS permissions on `andreumoran.dev` or if `CLOUDFLARE_ACCOUNT_ID` is unset -> **Mitigation**: Document exact token permissions and secret names in `README.md`.
- **Concurrent pushes to `main`**: Rapid consecutive pushes could race deployments -> **Mitigation**: Configure GitHub Actions `concurrency` group (`cancel-in-progress: false`) on `main` deploys so deployments finish cleanly in order.
