## Context

The app is a Vite + React SPA served by Cloudflare Workers Static Assets (`dist/`, SPA fallback, `/api/*` handled by the Worker first). Entries live in IndexedDB and sync in the background when signed in. There is no manifest, service worker or icon. `auth.restore()` returns `null` on any failure, so an offline launch shows "Sign in" even when the device has a valid session. The `pc_signed_in` indicator cookie (readable by the SPA) already tells a never-signed-in visitor from a returning one without a request.

## Goals / Non-Goals

**Goals:**
- Installable on Android/desktop, with a proper icon and standalone window.
- Opens offline after one online visit, with sync, auth and entries behaving correctly.
- Updates that never reload a session mid-edit.

**Non-Goals:**
- Push notifications, install button, update banner, offline sign-in, iOS-specific install polish.

## Decisions

- **`vite-plugin-pwa` in `generateSW` mode.** Precaches `index.html` and every hashed asset from the build, so the cache list can never drift from the build. A hand-written worker was considered and rejected: its asset list would have to be discovered at runtime and the first load would not be offline-ready.
- **No forced activation.** `registerType: 'prompt'` and no `skipWaiting`/`clientsClaim`, with no UI calling the update function. The new worker waits and takes over once every tab is closed. Cost: the very first visit is not controlled by the worker, so offline use starts from the second load.
- **Navigation fallback to `index.html`, denylist `/api/`.** The shell serves every client route offline; API paths are never intercepted, so sync and auth always hit the network and fail loudly offline.
- **Manifest from the plugin config.** `name`/`short_name` "Priority Calendar", `display: standalone`, `start_url`/`scope` `/`, `theme_color` and `background_color` `#fcfcfb` (the existing `--color-bg`). Icons: 192, 512 and 512 maskable PNGs plus a 180 Apple touch icon, all rendered from one SVG source (red crosshair on a calendar) kept in the repo.
- **Offline-aware restore.** `restore()` keeps today's no-request behavior without the indicator cookie. With it, it asks `/api/me`: success stores the user in localStorage and returns it; a 401 clears the stored user and returns null; a network failure or 5xx returns the stored user if there is one. Sign-in stores it; sign-out and account deletion clear it. The sync engine then starts as usual and reports "Offline · pending" until the network is back.
- **Durable storage.** Call `navigator.storage.persist()` once at startup when available, ignoring the result and showing nothing.
- **Asset headers.** Cloudflare serves assets with revalidating cache headers, so the worker script is always re-checked; no wrangler change is planned. The manifest's served content type is verified after deploy.

## Risks / Trade-offs

- A broken worker can pin people to an old shell. Mitigation: the shell is precached by content hash, the worker file itself is revalidated, and a later deploy replaces it on the next full open.
- Stale shell against a newer API: the sync protocol is unchanged and versionless today, so a future breaking API change must be handled deliberately (for example by bumping the endpoint), not assumed away.
- The stored user could outlive a server-side deletion made from another device; the next online launch gets a 401 and clears it.
- On iOS an installed copy has storage separate from Safari. Accepted: data arrives by signing in and syncing.
