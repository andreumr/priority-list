# Proposal

## Why

The Priority Calendar web application is built locally as static files (`dist/`), and needs to be publicly accessible on mobile at `https://prioritycalendar.andreumoran.dev` under the user's Cloudflare-managed domain. Configuring Cloudflare Workers Static Assets with GitHub Actions CI/CD provides automated testing and push-to-deploy hosting on `main` while keeping a direct path to Cloudflare bindings (such as D1 or KV) if remote sync is added later.

## What Changes

- Add Cloudflare Workers Static Assets configuration (`wrangler.jsonc`) serving the Vite build output (`./dist`) with single-page-application fallback routing.
- Declare the custom domain route `prioritycalendar.andreumoran.dev` in `wrangler.jsonc` so Wrangler manages DNS and TLS under `andreumoran.dev`.
- Add `wrangler` development tooling (`package.json`), a GitHub Actions CI/CD workflow (`.github/workflows/deploy.yml`) that tests/builds on pull requests and deploys on `main`, and setup documentation for GitHub repository secrets.

## Capabilities

### New Capabilities
- `cloudflare-hosting`: Static asset hosting, SPA fallback routing, custom subdomain (`prioritycalendar.andreumoran.dev`) configuration, and GitHub Actions CI/CD deployment to Cloudflare Workers.

### Modified Capabilities
<!-- None: existing timeline, planning, and browser-persistence specs are unchanged. -->

## Impact

- Adds `wrangler.jsonc`, `.github/workflows/deploy.yml`, and deployment documentation in `README.md`.
- Adds `wrangler` as a dev dependency in `package.json` so GitHub Actions and local dry-run checks execute deterministically without runtime impact on the client bundle.
- Requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` GitHub Actions repository secrets (no Cloudflare Git integration required).
- Establishes `https://prioritycalendar.andreumoran.dev` as the canonical browser origin for IndexedDB persistence.
