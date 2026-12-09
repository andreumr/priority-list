# Design

## Context

The app is a static SPA served by Cloudflare Workers Static Assets (no Worker script yet) at `prioritycalendar.andreumoran.dev`, so that host can be the WebAuthn relying-party ID. `andreumoran.dev` is already verified in SMTP2GO for the owner's professional mail. This change adds identity only; syncing day records is the follow-up change `add-cross-device-sync`, which depends on the sessions and `users` table created here. See proposal.md for scope.

## Goals / Non-Goals

**Goals:**
- A person can register, sign in on several devices with passkeys, recover access, and sign out.
- Establish the Worker + D1 + migrations pipeline the sync change will reuse.
- Signed-out use is untouched.

**Non-Goals:**
- Any syncing of day records, sharing, social login, passwords.

## Decisions

### 1. Worker + D1, JSON API under `/api`
`wrangler.jsonc` gains `main`, a `d1_databases` binding, and `assets.run_worker_first: ["/api/*"]` so only API paths run Worker code while everything else stays free static serving. Tables: `users(id, email unique, created_at)`, `credentials(id, user_id, public_key, counter, transports, created_at)`, `sessions(token_hash, user_id, expires_at)`, `email_codes(email, purpose, code_hash, expires_at, attempts)`. Alternatives: Durable Object per user, or an external BaaS; rejected per the owner's choice of Worker + D1.

### 2. Passkeys via SimpleWebAuthn; email code for registration and recovery
A 6-digit code emailed to the address (hashed in D1, 10-minute expiry, max 5 attempts, rate-limited per email and per IP) authorizes a single WebAuthn registration. Sign-in is a passkey assertion only. RP ID and origin come from an allowlist (production host and `localhost`). Alternatives: passwords (weaker, more to secure); magic-link-only (no passkey benefit, awkward on mobile).

### 3. Sessions: hashed random tokens in HttpOnly cookies
256-bit random token, stored hashed in D1, sent as `HttpOnly; Secure; SameSite=Lax`, 30-day sliding expiry. Mutating endpoints also require a custom request header as CSRF defence in depth. Alternative: signed JWTs; rejected because server-side revocation (sign-out, lost device) is simpler with stored sessions.

### 4. Email via SMTP2GO's HTTP API
Cloudflare Workers are a poor fit for raw SMTP, so the Worker calls SMTP2GO's REST endpoint (`POST https://api.smtp2go.com/v3/email/send`) with an API key stored as a Worker secret. The key is created restricted to sending, and codes are sent from a dedicated address such as `no-reply@andreumoran.dev` so account mail is separate from the professional mailbox and the already-configured SPF/DKIM apply with no DNS changes. Everything goes through one `sendEmail` function, so the provider is swappable. In local dev with no key set, the code is logged to the console. Alternative: Resend; rejected because it adds a new vendor and domain verification when SMTP2GO is already set up for this domain.

### 5. Deploy and migrations
The deploy job runs `npx wrangler d1 migrations apply <db> --remote` before `npx wrangler deploy`, only on pushes to `main`; PR runs keep the dry-run and never touch production. Local development uses `wrangler dev` with a local D1 and `.dev.vars`.

### 6. Client
A small auth module wraps the API and `@simplewebauthn/browser`; the header shows "Sign in" or the account email with a menu (add passkey, sign out). Account state is held in React state and refreshed from a `GET /api/me` call on launch, made only if a session indicator cookie/flag exists so signed-out users make no API request.

## Risks / Trade-offs

- Losing every passkey and email access makes the account unrecoverable → accepted; stated in the registration UI.
- Emailed codes can be abused for spam or guessing → rate limits, attempt cap, short expiry, identical responses for known and unknown emails, and the SMTP2GO key limited to the sender address.
- Sharing the SMTP2GO account with professional mail means a spam incident could affect its reputation → mitigated by rate limits and a dedicated sender address; revisit with a separate provider if volume grows.
- SMTP2GO free-tier volume is small (about 1,000 emails/month, from memory; verify) → sufficient for personal use, a cap on sign-ups otherwise.
- Rate-limit counters need storage → use a D1 table (`rate_limits`) now; revisit with Cloudflare's rate limiting if traffic grows.
- WebAuthn RP ID is tied to the hostname → changing the domain later invalidates passkeys.

## Migration Plan

1. Create the D1 database and the SMTP2GO API key; put the database id in `wrangler.jsonc` and the key as a Worker secret.
2. Merge: CI applies migrations, then deploys. Signed-out users see no change.
3. Rollback: redeploy the previous Worker; the extra tables are harmless.
