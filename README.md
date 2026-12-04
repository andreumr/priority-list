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

## Cloudflare Workers Deployment (Git Builds)

Configured via `wrangler.jsonc` to serve `./dist` using Workers Static Assets with SPA fallback and custom domain routing for `https://prioritycalendar.andreumoran.dev`.

In **Cloudflare Dashboard -> Workers & Pages -> Create -> Import a repository** (`andreumr/priority-list`):
- **Production branch:** `main`
- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`

Validate the build and Worker configuration locally before pushing:

```bash
npm run build && npx wrangler deploy --dry-run
```

> **Note:** Entries are persisted locally in browser IndexedDB per origin (`https://prioritycalendar.andreumoran.dev`).
