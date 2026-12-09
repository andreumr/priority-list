# Priority Calendar

Mobile-first continuous downwards calendar displaying daily due projects/events alongside up to two daily priorities, with uniform per-day height and pinch-to-zoom.

## Local Development

```bash
npm install
npm run dev
```

Run tests and production build:

```bash
npm test
npm run build
```

## Cloudflare Workers Deployment (GitHub Actions)

Configured via `wrangler.jsonc` to serve `./dist` using Workers Static Assets with SPA fallback and custom domain routing for `https://prioritycalendar.andreumoran.dev`.

The workflow in `.github/workflows/deploy.yml` runs:
- **Pull requests to `main`:** `npm ci`, `npm test`, `npm run build`, and `npx wrangler deploy --dry-run` (no credentials needed, nothing is published).
- **Pushes to `main`:** `npm ci`, `npm test`, `npm run build`, then `npx wrangler deploy`. Deploys run one at a time, in order.

### Required GitHub Actions secrets

Add these under **GitHub -> Settings -> Secrets and variables -> Actions**:

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | API token with **Workers Scripts: Edit** (account) and **DNS: Edit** + **Zone: Read** on the `andreumoran.dev` zone (needed for the custom domain) |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID (Workers & Pages overview page) |

Validate the build and Worker configuration locally before pushing:

```bash
npm test && npm run build && npx wrangler deploy --dry-run
```

> **Note:** Entries are persisted locally in browser IndexedDB per origin (`https://prioritycalendar.andreumoran.dev`).
