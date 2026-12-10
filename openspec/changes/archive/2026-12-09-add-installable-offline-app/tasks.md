## 1. Icons and manifest

- [x] 1.1 Create the icon source SVG (red crosshair on a calendar) and render the 192, 512, maskable 512 and 180 Apple touch PNGs into `public/`, plus a favicon
- [x] 1.2 Add `vite-plugin-pwa` and configure the manifest (name, standalone, theme/background `#fcfcfb`, icons) and `index.html` links (`theme-color`, apple touch icon)

## 2. Service worker

- [x] 2.1 Configure precaching of the build output, navigation fallback with `/api/` denied, no forced activation, and register the worker in `src/main.tsx`
- [x] 2.2 Request durable storage once at startup when supported

## 3. Offline-aware sign-in state

- [x] 3.1 Update `auth.restore()` to keep the last known user on network failure or 5xx, clear it on 401, and store/clear it on sign-in, sign-out and account deletion
- [x] 3.2 Add unit tests for each restore outcome and an App test that an offline launch stays signed in and keeps entries

## 4. Verification and docs

- [x] 4.1 README note on installing and offline use
- [x] 4.2 Run `npm test`, `npm run build` and `npx wrangler deploy --dry-run`
- [x] 4.3 In real Chromium against `wrangler dev`: manifest is valid and installable, second load works offline, `/api` is never served from cache, a new build applies only on the next full open
- [x] 4.4 After deploy, check the manifest content type and icons on the live site
