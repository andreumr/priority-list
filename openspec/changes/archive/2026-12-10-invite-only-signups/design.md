# Design

## Context

Registration and recovery share one path: `/api/auth/email/start` issues a code (rate limited per address and per IP, always answering `{ ok: true }`), `/api/auth/email/verify` exchanges it for an enrollment token, and `/api/auth/register/*` creates the account if the email is new or adds a passkey to the existing one. Worker configuration comes from `vars` in `wrangler.jsonc`, secrets (`SMTP2GO_API_KEY`) and, locally, `.dev.vars`. The sign-in view of AccountMenu ("choose") offers passkey sign-in and an "Email me a code" form under "New here, or lost your passkeys?".

## Goals / Non-Goals

**Goals:**
- Only listed addresses can create accounts in production; the list is never in the repository.
- Strangers cannot use the app to send email to arbitrary addresses or to probe the list.
- Visitors understand why and can still use the app.

**Non-Goals:**
- Invite codes, a request form, an admin UI for the list, or changes to existing accounts.

## Decisions

1. **`SIGNUP_ALLOWLIST` as a Worker secret** (comma- or newline-separated addresses), read through `Env` as an optional string. A secret, not a `var`, so it never appears in `wrangler.jsonc` or deploy logs; updating it with `wrangler secret put` takes effect without a code change. Parsing uses the existing `normalizeEmail`, so case and spaces do not matter.
2. **`canCreateAccount(env, email)`**: true when the list is unset or empty, or when the normalized email is on it. Unset means open, so local development and self-hosted copies work without configuration.
3. **Check at code issue**: in `/api/auth/email/start`, if the address has no account and `canCreateAccount` is false, skip `issueCode` but still count the per-IP limit and return the same `{ ok: true }`. The address check (does an account exist) happens server-side only and is not reflected in the answer.
4. **Second check at registration**: in `/api/auth/register/verify` (and `/options`), when the email has no account and `canCreateAccount` is false, refuse with the existing `invalid_enrollment` error. This covers enrollment tokens issued before the list was set.
5. **Notice in the sign-in view**: a short paragraph below the email form: "New accounts are invite-only for now. You can use everything on this device without an account. Want one? Get in touch at andreu@andreumoran.dev" with a `mailto:` link. Shown regardless of configuration, because it describes the production deployment; the contact address is a constant in the component. The heading "New here, or lost your passkeys?" stays, since recovery still uses this form.
6. **`.dev.vars.example`** gets a commented `SIGNUP_ALLOWLIST=` line explaining it; production setup is documented later with the README work.

## Risks / Trade-offs

- **Silent no-code for unlisted visitors** may confuse someone who misses the notice; accepted to avoid email abuse and list probing.
- **A forgotten secret** leaves production open; mitigated by a post-deploy task to set it and verify that an unlisted address receives no code.
- **Notice shown on self-hosted copies** names the owner's contact; acceptable for now, easy to make configurable later.
