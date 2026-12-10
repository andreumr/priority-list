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

## Install and offline use

The app is an installable web app (manifest, icons and a service worker via `vite-plugin-pwa`). After one online visit it opens with no connection, using the entries stored on the device; a signed-in device stays signed in offline and syncs when the connection returns. `/api/*` is never cached. A new version downloads in the background and takes effect the next time the app is fully closed and reopened, so a session in progress is never reloaded.

The icons are rendered from `public/icon.svg`; to regenerate them run `npx -p playwright-core node scripts/render-icons.mjs`.

## Cloudflare Workers Deployment (GitHub Actions)

Configured via `wrangler.jsonc` to serve `./dist` using Workers Static Assets with SPA fallback and custom domain routing for `https://prioritycalendar.andreumoran.dev`.

The workflow in `.github/workflows/deploy.yml` runs:
- **Pull requests to `main`:** `npm ci`, `npm test`, `npm run build`, and `npx wrangler deploy --dry-run` (no credentials needed, nothing is published).
- **Pushes to `main`:** `npm ci`, `npm test`, `npm run build`, then `npx wrangler d1 migrations apply DB --remote` (pending database migrations) and `npx wrangler deploy`. Deploys run one at a time, in order.

### Required GitHub Actions secrets

Add these under **GitHub -> Settings -> Secrets and variables -> Actions**:

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | API token with **Workers Scripts: Edit** and **D1: Edit** (account) and **DNS: Edit** + **Zone: Read** on the `andreumoran.dev` zone (needed for the custom domain) |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID (Workers & Pages overview page) |

## Accounts backend (Worker + D1)

Sign-in uses email one-time codes plus passkeys, served by the Worker under `/api/*` with a Cloudflare D1 database. One-time setup:

1. Create the database and copy the printed `database_id` into `wrangler.jsonc` (`d1_databases[0].database_id`). Wrangler may also append a duplicate binding to the file; remove it and keep the `DB` one:
   ```bash
   npx wrangler d1 create priority-calendar
   ```
2. Create an [SMTP2GO](https://www.smtp2go.com/) API key with permission to send only, and store it as a Worker secret:
   ```bash
   npx wrangler secret put SMTP2GO_API_KEY
   ```
   Codes are sent from `EMAIL_FROM` in `wrangler.jsonc` (a sender address on a domain verified in SMTP2GO).
3. Make sure the GitHub token above also has **D1: Edit**. Migrations in `migrations/` are applied automatically before each deploy.

Passkeys are bound to the hostname in `ALLOWED_ORIGINS`; changing the domain later invalidates existing passkeys.

### Sync

Entries always live in the browser's IndexedDB; the UI never waits on the network. While signed in, changes are pushed to the account in the background and remote changes are pulled on launch, when the tab regains focus, when the connection returns, and after each edit. For a given day the newer edit wins; clearing a day syncs as a deletion. The header shows `Local only`, `Syncing…`, `Synced`, `Offline · pending` or `Sync error`. Click the status in the header to sync right away (it also skips any waiting retry). Signing in on a device that already has entries merges them into the account.

### Deleting an account

While signed in, the gear in the header opens **Settings**, whose Account section shows who you are signed in as and offers adding a passkey, signing out and **Delete account** (signed out, the header shows **Sign in** instead). After typing your email to confirm, the account, its passkeys and everything synced to the server are permanently removed. Entries stored on your devices are kept, and other signed-in devices are signed out the next time they sync. Signing up again with the same email creates a fresh, empty account.

### Connect an AI agent (MCP)

The Worker also serves a [Model Context Protocol](https://modelcontextprotocol.io) endpoint at `/mcp`, so your own agents can read and edit your entries. In **Settings -> Agent access** create a token (read only, or read and write); the secret is shown once and only its hash is stored. Then add the server to your MCP client, for example in Claude Code:

```bash
claude mcp add --transport http priority-calendar https://prioritycalendar.andreumoran.dev/mcp --header "Authorization: Bearer <token>"
```

Any client that can send an `Authorization: Bearer` header works. Tools: `get_day`, `list_entries` (all tokens) and `add_due_item`, `remove_due_item`, `set_priorities`, `clear_day`, `update_days` (read and write tokens). `update_days` plans up to 31 days in one call (per day: clear, remove items by text, add items, set priorities); each day succeeds or fails on its own and the reply lists every day, so prefer it whenever more than one change is needed. Writes change only what you ask for, follow the same limits as the app, and reach your devices through the normal sync. Tokens work only on `/mcp` (never on the account API), are rate limited, can be revoked at any time, and are deleted with the account. Anything an agent reads is sent to that agent's model provider. An agent write and a device edit to the same day made within moments of each other follow the usual rule: the later one wins.

### Local development

```bash
cp .dev.vars.example .dev.vars   # once: trusts the localhost origins on your machine only
npm run build
npx wrangler d1 migrations apply DB --local
npm run dev:worker           # app + API on http://localhost:8787
```

With no `SMTP2GO_API_KEY` set, one-time codes are printed in the `wrangler dev` console instead of being emailed. `npm run dev` (Vite) proxies `/api` to port 8787. (`dev:worker` passes `--local-upstream localhost:8787`; without it `wrangler dev` rewrites the request origin to the production domain and passkey origin checks fail.)

Validate the build and Worker configuration locally before pushing:

```bash
npm test && npm run build && npx wrangler deploy --dry-run
```

> **Note:** Entries are persisted locally in browser IndexedDB per origin (`https://prioritycalendar.andreumoran.dev`).
