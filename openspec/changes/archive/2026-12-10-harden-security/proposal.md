## Why

A security review found no serious holes, but several cheap gaps: the site sends no security headers (no CSP, HSTS or frame blocking), production trusts `localhost` origins, a determined attacker gets about 25 code guesses per hour against one email address (roughly a 20% chance over a year) and can make the app email any inbox five times an hour, the rate limiter can overshoot under parallel requests, and the deploy workflow runs third-party actions referenced by movable tags while holding the Cloudflare deploy key.

## What Changes

- Serve security headers on the site: Content-Security-Policy (own origin only, inline theme script allowed by hash, no framing), Strict-Transport-Security, X-Content-Type-Options, Referrer-Policy and Permissions-Policy.
- Production accepts only its own origin; the localhost origins move to local-only configuration.
- Cap failed code attempts per email address across codes (about 10 per 24 hours, then codes for that address are refused for the rest of the window), and add a daily cap on codes sent per address on top of the hourly one.
- Make rate-limit counting atomic so parallel requests cannot exceed a limit.
- Pin GitHub Actions to exact commit hashes and let Dependabot propose updates.

Out of scope: Turnstile bot checks (held in reserve), alert emails, passkey/session management, and agent change history or token expiry (later changes).

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `cloudflare-hosting`: adds security headers, an own-origin-only production configuration, and pinned CI actions with automated update proposals.
- `user-accounts`: adds limits on code guessing and on code emails per address, holding under parallel requests.

## Impact

- New `public/_headers`; `wrangler.jsonc` vars; new git-ignored `.dev.vars` with a committed `.dev.vars.example`; README note for local development.
- Worker: `rateLimit.ts` (atomic upsert), `codes.ts` and `router.ts` (failure and daily caps). No database migration (the existing `rate_limits` table holds the new counters).
- CI: `.github/workflows/deploy.yml` pinned by SHA; new `.github/dependabot.yml`.
- Tests: rate limiter concurrency, code caps, CSP hash matches the inline script.
- No change to the app's look or features. A side effect: someone who knows your email can block email-code recovery for that address for a day by entering wrong codes; passkey sign-in is unaffected.
