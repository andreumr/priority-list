# Design

## Context

The app is a static SPA served by Cloudflare Workers Static Assets (no Worker script yet). UI code talks only to `DayRepository` (`loadRange`, `saveDay`, `subscribe`), implemented over IndexedDB (db version 1, key `date`) with a localStorage fallback. Records are `{ date, dueItems, priorities (max 2), updatedAt }`; clearing a day currently deletes the row. Domain: `prioritycalendar.andreumoran.dev`, so passkeys can use that as the relying-party ID. See proposal.md for scope and the user's decisions: email+passkey accounts, Worker + D1, local-first with last-write-wins.

## Goals / Non-Goals

**Goals:**
- Second device sees the same entries within seconds of a sync trigger; offline use keeps working.
- No data loss on upgrade or on first sign-in.
- Keep the UI unaware of the network: it still only uses the repository.

**Non-Goals:**
- Real-time push (websockets/Durable Objects), sharing, per-item merge, export/import, social login.

## Decisions

### 1. Worker + D1, REST-style JSON API under `/api`
`wrangler.jsonc` gains `main`, a `d1_databases` binding, and `assets.run_worker_first: ["/api/*"]` so only API paths run Worker code and everything else stays free static serving. Tables: `users(id, email unique, created_at)`, `credentials(id, user_id, public_key, counter, transports, created_at)`, `sessions(token_hash, user_id, expires_at)`, `email_codes(email, code_hash, purpose, expires_at, attempts)`, `days(user_id, date, due_items json, priorities json, updated_at, deleted, seq)`. Alternatives: Durable Object per user (nicer live sync, harder to query/migrate); external BaaS (moves data off Cloudflare). Rejected per user choice.

### 2. Auth: passkeys via SimpleWebAuthn, email code for registration and recovery
Registration and recovery start with a 6-digit code emailed to the address (hashed in D1, 10-minute expiry, max 5 attempts, per-email and per-IP rate limit); a verified code authorizes a single WebAuthn registration. Sign-in is a passkey assertion only. Sessions are random 256-bit tokens stored hashed in D1, sent as `HttpOnly; Secure; SameSite=Lax` cookies with a 30-day sliding expiry. Same-origin cookies make CSRF risk small; mutating endpoints also require a custom header. Email delivery uses Resend's HTTPS API with an API key stored as a Worker secret. Alternatives: password (weaker, more to secure); magic-link-only (no passkey benefit, worse on mobile); a different mail provider (swappable behind one `sendEmail` function).

### 3. Sync protocol: change cursor + batch upsert
Each `days` write on the server gets a monotonically increasing per-user `seq`. `GET /api/sync?since=<seq>` returns records (including tombstones) with `seq > since` and the new cursor. `POST /api/sync` accepts a batch of changed local records; for each date the server keeps the incoming record only if its `updatedAt` is greater than the stored one (ties keep the server copy), validates every record first, applies the batch in one transaction, and returns the winning record for each date so the client can adopt it. The client stores the cursor locally. Alternatives: full-state diff per sync (simple, but cost grows with history); CRDTs (unneeded for last-write-wins per day).

### 4. Local schema v2: tombstones and dirty flag
IndexedDB version 2 adds `deleted` (bool) and `dirty` (bool) to rows and a `meta` store for the sync cursor and signed-in account id. `saveDay` writing an empty day stores a tombstone instead of deleting. `loadRange` filters tombstones out so the UI is unchanged. The upgrade copies existing rows with `deleted=false, dirty=false` and, on first sign-in, marks all existing rows dirty so they upload. The localStorage fallback keeps working signed-out only. Alternative: a separate outbox store; rejected because a dirty flag per day is enough with last-write-wins.

### 5. Sync engine as a layer over the repository
`src/lib/sync.ts` wraps a `DayRepository`: after local writes it schedules a push; it also runs on launch, `visibilitychange`, and `online`. Triggers are coalesced and failures use capped exponential backoff. Applied remote records notify repository subscribers, so the existing App refresh path updates the timeline. Account switching or sign-out leaves local data in place; signing in to a different account than the one last synced asks before merging (the account id is stored in `meta`).

### 6. Deploy and migrations
CI deploy step runs `npx wrangler d1 migrations apply <db> --remote` before `npx wrangler deploy`; PR runs only do the existing dry-run. Local development uses `wrangler dev` with a local D1 and `.dev.vars` for the email key (logged to console instead of sent when no key is set).

## Risks / Trade-offs

- Lost every passkey and lost email access → account unrecoverable; accepted, noted in the UI copy at registration.
- Last-write-wins can overwrite a concurrent edit to the same day → accepted per user choice; clock skew between devices could pick the wrong winner → use the device clock but cap `updatedAt` at server time plus a small allowance so a far-future clock cannot dominate.
- Emailed codes can be abused for spam or guessing → rate limits, attempt cap, short expiry, and identical responses for known and unknown emails.
- Cookie-based sessions on a custom domain only; `localhost` dev needs a separate RP ID → read RP ID/origin from the request host with an allowlist.
- Free-tier D1/Worker limits → one user's data is tiny; polling is only on triggers, not timers.
- Migration `v1→v2` runs on every existing install → covered by an upgrade test with a populated v1 database.

## Migration Plan

1. Create the D1 database and Resend key; add `CLOUDFLARE_*` secrets already present plus the D1 database id in `wrangler.jsonc` and the email key as a Worker secret.
2. Merge: CI applies migrations, then deploys. Signed-out users see no change; the IndexedDB upgrade runs silently.
3. Rollback: redeploy the previous Worker; the extra D1 tables are harmless, and local v2 rows remain readable by re-deploying the new SPA only (an older SPA would not open a v2 database), so rollback is forward-fix rather than downgrade.

## Open Questions

- Visual design of the sign-in/status UI (resolved during implementation within the existing header style).
