# Proposal

## Why

The Priority Calendar web application is built locally as static files (`dist/`), and needs to be publicly accessible on mobile at `https://prioritycalendar.andreumoran.dev` under the user's Cloudflare-managed domain. Configuring Cloudflare Workers Static Assets with Git Builds provides automatic push-to-deploy hosting now while keeping a direct path to Cloudflare bindings (such as D1 or KV) if remote sync is added later.

## What Changes

- Add Cloudflare Workers Static Assets configuration (`wrangler.jsonc`) serving the Vite build output (`./dist`) with single-page-application fallback routing.
- Declare the custom domain route `prioritycalendar.andreumoran.dev` in `wrangler.jsonc` so Cloudflare Workers Git Builds manages DNS and TLS under `andreumoran.dev`.
- Add `wrangler` development tooling and deployment validation support (`package.json` / documentation for connecting Cloudflare Workers Git Builds to `andreumr/priority-list`).

## Capabilities

### New Capabilities
- `cloudflare-hosting`: Static asset hosting, SPA fallback routing, and custom subdomain (`prioritycalendar.andreumoran.dev`) configuration for Cloudflare Workers Git Builds.

### Modified Capabilities
<!-- None: existing timeline, planning, and browser-persistence specs are unchanged. -->

## Impact

- Adds `wrangler.jsonc` and deployment documentation/scripts in the repository.
- Adds `wrangler` as a dev dependency in `package.json` so Cloudflare Workers Git Builds and local dry-run checks execute deterministically without runtime impact on the client bundle.
- Establishes `https://prioritycalendar.andreumoran.dev` as the canonical browser origin for IndexedDB persistence.
