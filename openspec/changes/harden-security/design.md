# Design

## Context

The site is static assets plus a Worker on `/api/*` and `/mcp`. Live responses carry no security headers. `wrangler.jsonc` `vars.ALLOWED_ORIGINS` lists the production origin and `http://localhost:8787`, `http://localhost:5173`; the same value guards CSRF, WebAuthn RP origins and MCP Origin checks. `index.html` has one inline pre-paint theme script; the PWA registers its service worker through an external `registerSW.js`. Code emails are limited per address (5/hour) and per IP (20/hour); each code allows 5 attempts; code verification is limited to 30/hour per IP. `allowHit` reads then writes a fixed-window counter in `rate_limits`. `deploy.yml` uses `actions/checkout@v6` and `actions/setup-node@v6` and holds the Cloudflare API token.

## Goals / Non-Goals

**Goals:**
- Browser-enforced defence in depth with no visible change.
- Production configuration that trusts only production.
- Make guessing a code for a chosen address impractical and email flooding bounded.
- Deploy job runs only reviewed action code.

**Non-Goals:**
- Turnstile or other bot checks; alert emails; session and passkey management; agent history or token expiry.

## Decisions

1. **Headers via `public/_headers`** (copied into `dist`, applied by Workers Static Assets to asset and SPA-fallback responses). Policy: `default-src 'self'; script-src 'self' 'sha256-<theme>'; style-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`. React's `style` prop writes through the CSSOM, which `style-src 'self'` allows. HSTS `max-age=31536000; includeSubDomains` (no preload). The Worker's own JSON responses add `x-content-type-options: nosniff`. Alternative: setting headers in the Worker for every path (`run_worker_first: true`) costs a Worker invocation per asset; rejected.
2. **CSP hash kept honest by a test**: a unit test reads `index.html`, hashes the inline script and asserts `_headers` contains that hash, so editing the script without updating the policy fails CI.
3. **Origins**: production `vars.ALLOWED_ORIGINS` becomes only `https://prioritycalendar.andreumoran.dev`. Local origins go in `.dev.vars` (which `wrangler dev` reads to override `vars`), git-ignored because the file may later hold secrets; a committed `.dev.vars.example` and a README line explain the setup.
4. **Code limits reuse `rate_limits`** with new keys: `code-fail:<email>` (10 per 24h, counted on each wrong code), `code-email-day:<email>` (10 per 24h) alongside the existing hourly key. When `code-fail` is exhausted, `verifyCode` refuses without comparing and returns the ordinary `invalid_code`. No migration.
5. **Atomic limiter**: one statement, `INSERT ... ON CONFLICT(key) DO UPDATE SET window_start = CASE WHEN expired THEN now ELSE window_start END, count = CASE WHEN expired THEN 1 ELSE count + 1 END RETURNING count`; allowed when the returned count is at most the limit. A separate check-only helper reads the failure counter without incrementing.
6. **Actions pinned by SHA** with a `# vX.Y.Z` comment; `.github/dependabot.yml` with the `github-actions` ecosystem, weekly. npm dependencies are not added to Dependabot in this change.

## Risks / Trade-offs

- **Recovery lockout**: anyone knowing an address can block its email-code recovery for up to 24 hours. Accepted: passkey sign-in is unaffected and recovery is rare.
- **`_headers` support**: relies on Workers Static Assets applying `_headers`; verified against `wrangler dev` and after deploy with `curl -I`.
- **CSP breakage** in less-tested paths (passkey dialogs, service worker update): checked with a Playwright run collecting `securitypolicyviolation` events.
- **Fresh clones** without `.dev.vars` get 403 on local sign-in; mitigated by the example file and README.
- Dependabot adds occasional small PRs.
