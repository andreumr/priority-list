## Why

The app already keeps your entries on the device, but the app itself cannot be installed and does not open without a network: there is no manifest, service worker or icon, and static assets are revalidated on every load. A planner you use from a phone should live on the home screen and open instantly, signal or not.

## What Changes

- Make the app installable: web app manifest (name "Priority Calendar", standalone display, theme and background color from the existing design tokens) and icons showing a red crosshair on a calendar, in the sizes browsers and phones need, including a maskable and an Apple touch icon.
- Add a service worker via `vite-plugin-pwa` that precaches the built shell (`index.html` and hashed assets) so the app opens with no network after one online visit. `/api/*` is never cached.
- New versions install in the background and take effect on the next full open; there is no forced reload, so text typed in the day editor is never lost.
- Fix offline launch for signed-in people: when the session check fails because the network is unreachable, keep the last known signed-in user locally instead of showing "Sign in"; only an explicit rejection (401) signs the device out.
- Ask the browser for durable storage so local entries are less likely to be evicted.
- Out of scope: push notifications, a custom "Install" button, an in-app "update available" banner, offline sign-in (signing in itself still needs the network).

## Capabilities

### New Capabilities
- `installable-app`: installability, offline launch of the app shell, update behavior and durable storage.

### Modified Capabilities
- `user-accounts`: a signed-in person who launches the app offline stays signed in locally.

## Impact

- `package.json` (dev dependency `vite-plugin-pwa`), `vite.config.ts`, `index.html` (manifest/theme/icon links), new icon assets under `public/`, `src/main.tsx` (service worker registration, storage persistence).
- `src/lib/auth.ts` and `src/App.tsx` (restore behavior), with tests.
- README note. No server, database or wrangler change expected; the deploy's static assets already include everything under `dist/`.
