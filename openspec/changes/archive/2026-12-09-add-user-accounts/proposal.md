# Proposal

## Why

The calendar is local-only. Multi-device use needs a way to identify a person and keep their data private to them. Accounts and the server foundation are a self-contained first step; syncing data (a separate change, `add-cross-device-sync`) builds on top of it.

## What Changes

- Add email + passkey accounts: registration verified by an emailed one-time code, passkey sign-in, additional passkeys per account, email-code recovery, sessions, and sign-out.
- Add a Worker API (`/api/*`) on the existing Cloudflare Worker with a D1 database for accounts, credentials, sessions and email codes.
- Send one-time codes through SMTP2GO's HTTP API using the already-verified `andreumoran.dev` domain.
- Apply D1 migrations in the deploy workflow before publishing the Worker.
- Add a header control to register, sign in, add a passkey, recover, and sign out. Signed-out use is unchanged and remains fully local.

## Capabilities

### New Capabilities
- `user-accounts`: Email and passkey registration, sign-in, extra passkeys, recovery, sessions, sign-out, and the optional nature of accounts.

### Modified Capabilities
- `cloudflare-hosting`: The Worker gains an API entrypoint and a D1 binding, API routes bypass the SPA fallback, and deploys apply database migrations.

## Impact

- Code: new `src/worker/` (router, auth, email), `migrations/`, client auth module and header UI in `src/App.tsx`.
- Config: `wrangler.jsonc` (`main`, `d1_databases`, `run_worker_first`), Worker secret for the SMTP2GO API key, deploy workflow migration step.
- Dependencies: `@simplewebauthn/server`, `@simplewebauthn/browser`.
- External: an SMTP2GO API key restricted to sending, and a dedicated sender address on `andreumoran.dev`.
- No change to day records or local storage; signing in does not yet sync anything.
- Out of scope: syncing data (`add-cross-device-sync`), sharing between users, social login.
