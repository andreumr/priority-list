# Tasks

## 1. Security headers

- [x] 1.1 Add `public/_headers` with CSP (theme script hash), HSTS, nosniff, Referrer-Policy and Permissions-Policy for all paths
- [x] 1.2 Add a test that hashes the inline script in `index.html` and checks the hash appears in `_headers`
- [x] 1.3 Add `x-content-type-options: nosniff` to the Worker's JSON responses
- [x] 1.4 Verify with `wrangler dev` and Playwright: headers present, no CSP violations while loading, editing a day, opening dialogs and registering the service worker

## 2. Origins

- [x] 2.1 Production `ALLOWED_ORIGINS` = only the production origin in `wrangler.jsonc`
- [x] 2.2 Add git-ignored `.dev.vars` with the localhost origins, commit `.dev.vars.example`, add a README note
- [x] 2.3 Test: a localhost Origin is refused with the production configuration

## 3. Code and rate limits

- [x] 3.1 Make `allowHit` a single atomic upsert with `RETURNING`; add a check-only helper; test parallel calls never exceed the limit
- [x] 3.2 Count wrong codes per address (10 per 24h) and refuse codes while exhausted, with the same answer as a wrong code
- [x] 3.3 Add the daily cap of 10 codes per address on top of the hourly 5
- [x] 3.4 Tests: lockout after 10 wrong codes even with the correct code, daily cap sends no email, identical responses

## 4. CI supply chain

- [x] 4.1 Pin `actions/checkout` and `actions/setup-node` to commit hashes with version comments
- [x] 4.2 Add `.github/dependabot.yml` for `github-actions`, weekly

## 5. Verify

- [x] 5.1 Run `npm test`, build and `openspec validate harden-security`
- [ ] 5.2 After deploy: `curl -I` shows the headers, the app works signed in, and a localhost Origin gets 403
