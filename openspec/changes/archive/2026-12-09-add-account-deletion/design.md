## Context

Every account-owned table (`credentials`, `sessions`, `days`, `sync_cursors`) references `users(id)` with `ON DELETE CASCADE`, and D1 enforces foreign keys. Not covered by the cascade: `email_codes` (keyed by email), `challenges` (loose `email`/`user_id` columns) and `rate_limits` (keyed by action/IP/email). The client already handles a 401 during sync by signing out and keeping local data, and tracks the last synced account in IndexedDB `meta` (`syncAccountId`, `syncCursor`).

## Goals / Non-Goals

**Goals:**
- One call removes the account and everything the server holds for it.
- Accidental deletion is hard: explicit email confirmation, checked on the server too.
- Local entries are never touched.

**Non-Goals:**
- Soft delete, undo or a grace period.
- Deleting local data or offering a combined "wipe everything".
- Emailing a deletion notice.
- Re-authenticating with a passkey before deletion.

## Decisions

- **Single endpoint with email confirmation.** `POST /api/account/delete` with `{ confirmEmail }`, auth required, CSRF header and origin checks as for other mutations. The server compares it (case-insensitive) to the session's account email. Alternative considered: requiring a fresh passkey assertion. Rejected as heavier than the risk warrants for a personal planning app: the session is already a 30-day HttpOnly cookie guarded by CSRF and origin checks.
- **Delete in one D1 batch.** Delete the `users` row (cascades to credentials, sessions, days, sync_cursors), plus `email_codes` for the email and `challenges` rows by `user_id` or `email`, in a single `batch()` so deletion is all or nothing. `rate_limits` rows expire on their own and are left.
- **Clear the session cookie in the response**, same as logout, so the device is signed out immediately.
- **Client clears sync binding.** After success, remove `syncAccountId` and `syncCursor` from `meta` and mark nothing dirty-from-scratch beyond what first sign-in already does. Local days stay. A later sign-in (new or same email) then runs the first-sign-in path and uploads local entries to the new account.
- **Other devices** need no new mechanism: their session rows are gone, so the next sync returns 401 and the existing handler signs them out.
- **UI:** "Delete account" in the account menu opens an inline confirmation that explains what is deleted and what is kept, requires typing the email, and has a destructive-styled confirm button disabled until it matches.

## Risks / Trade-offs

- A stolen session can delete the account. Same exposure as already being able to read/overwrite the synced data; the email confirmation guards accidental, not malicious, use.
- Deleted data is not recoverable. The confirmation text says so.
- Local entries on other devices will re-upload if their owner signs in again; that is intended, and is what makes re-registration useful.
