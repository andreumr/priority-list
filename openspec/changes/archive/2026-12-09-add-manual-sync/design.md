## Context

The sync engine coalesces `requestSync()` calls into one run plus one follow-up, and retries failures on an exponential backoff timer (`scheduleRetry`). `SyncStatusBadge` renders a `<span role="status">`. The engine only exists while signed in; `App` holds it in a ref and already calls `requestSync()` after edits and on focus/online events.

## Goals / Non-Goals

**Goals:**
- One click forces a sync now, including during a backoff wait.
- Accessible, unobtrusive control that keeps the header layout at phone width.

**Non-Goals:**
- Polling or live push, progress details, a separate "Sync" menu item, or changing the conflict rules.

## Decisions

- **`syncNow()` on the engine, not just `requestSync()`.** Calling `requestSync()` alone would run immediately but leave the pending retry timer and failure count, so a later failure would back off from a stale count and the old timer could fire a redundant run. `syncNow()` clears the retry timer, resets the failure count, then calls `requestSync()`. Coalescing already makes a click during a run collapse into the follow-up run, so no extra guard is needed beyond that.
- **Offline click still tries.** The click bypasses the wait, and a failed attempt returns to "Offline · pending" or "Sync error" as usual.
- **Badge as a button only when signed in.** Same element keeps `role="status"` semantics for the label via an inner live region; the button gets the label text, `title` "Click to sync now" (with the state when useful) and a focus ring. When signed out it stays the existing non-interactive span. Alternative: always a button that opens sign-in when signed out. Rejected as scope creep: the account button already does that.
- **Layout.** Reuse the existing small text style and the narrow-screen ellipsis rule; no new element in the header.

## Risks / Trade-offs

- Button-in-status semantics can double-announce to screen readers; keep one live region and test the markup.
- A user hammering the button during failure resets backoff each time, which can hit the server more often. Coalescing bounds this to one request pair at a time and the account endpoints are already rate-limit friendly for a single user.
