# Deployment

The app runs as one Cloudflare Worker. It serves the built front end (`./dist`) as Static Assets, handles `/api/*` and `/mcp`, and stores accounts and synced days in a D1 database. GitHub Actions deploys it on every push to `main`.

To deploy your own copy, replace the domain (`prioritycalendar.andreumoran.dev`) and the sender address in `wrangler.jsonc` with your own.

## 1. Cloudflare

1. Create the D1 database and copy the printed `database_id` into `wrangler.jsonc` (`d1_databases[0].database_id`). Wrangler may also add a second binding to the file; delete it and keep the one named `DB`.
   ```bash
   npx wrangler d1 create priority-calendar
   ```
2. In `wrangler.jsonc`, set:
   - `routes[0].pattern`: your hostname. The domain's zone must be on Cloudflare.
   - `vars.ALLOWED_ORIGINS`: `https://<your hostname>`. Passkeys are tied to this hostname, so changing it later makes existing passkeys stop working.
   - `vars.EMAIL_FROM`: a sender on a domain you have verified in SMTP2GO.

## 2. Worker secrets

```bash
npx wrangler secret put SMTP2GO_API_KEY     # an SMTP2GO API key that can only send email
npx wrangler secret put SIGNUP_ALLOWLIST    # optional, see below
```

| Secret | Purpose |
| --- | --- |
| `SMTP2GO_API_KEY` | Sends one-time codes and security alerts through [SMTP2GO](https://www.smtp2go.com/). |
| `SIGNUP_ALLOWLIST` | Optional. Email addresses allowed to create accounts, separated by commas or spaces. When it is unset or empty, anyone can sign up. When it is set, other addresses get the same response but are never sent a code. Existing accounts can always sign in and recover. To change it, run `secret put` again with the whole list. |

The allowlist is a secret so the addresses never appear in the repository.

## 3. GitHub Actions

Under **Settings → Secrets and variables → Actions**, add:

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | An API token with **Workers Scripts: Edit** and **D1: Edit** (account), plus **DNS: Edit** and **Zone: Read** on your zone (needed for the custom domain). |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account ID, shown on the Workers & Pages overview page. |

`.github/workflows/deploy.yml` runs:

- **Pull requests to `main`:** `npm ci`, `npm test`, `npm run build` and `npx wrangler deploy --dry-run`. No credentials are needed and nothing is published.
- **Pushes to `main`:** the same tests and build, then `npx wrangler d1 migrations apply DB --remote` (any new files in `migrations/`) and `npx wrangler deploy`. Deploys run one at a time, in order.

Actions are pinned to commit SHAs. Dependabot opens weekly pull requests to update them.

## 4. Security headers

`public/_headers` sets the Content-Security-Policy, HSTS and other headers for the static assets. The CSP allows the inline theme script in `index.html` by its SHA-256 hash. If you edit that script, update the hash in `_headers`; `src/worker/securityConfig.test.ts` fails when they do not match.

## Operations

- **Deploy manually:** `npm run build && npx wrangler deploy`.
- **Apply migrations manually:** `npx wrangler d1 migrations apply DB --remote`.
- **Check which secrets are set:** `npx wrangler secret list`.
- **Logs:** `npx wrangler tail`. Failed alert emails are logged as `failed to send security alert`.
