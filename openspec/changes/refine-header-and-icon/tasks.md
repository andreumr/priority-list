## 1. Dividers and spacing

- [ ] 1.1 Add the Day to Due / Events divider to day rows and mirror both dividers in the column header row; verify alignment at several zoom levels
- [ ] 1.2 Add vertical space and a hairline between settings sections, scoped to the settings view, and check the signed-in and signed-out sheets

## 2. Header

- [ ] 2.1 Add the app mark next to the title and reorder the right-hand items to sync status, Today, Settings or Sign in
- [ ] 2.2 Show the title text only from the chosen breakpoint (visually hidden below it, still the page `h1`); measure at 360, 390, 420 and 720 px against every sync label and both signed-in states
- [ ] 2.3 Update tests that depend on header order or title visibility and add coverage for the order and the title staying accessible

## 3. Icons

- [ ] 3.1 Create `public/favicon.svg` (and a PNG fallback only if needed), link it in `index.html`, keep install icons untouched, and confirm it is precached for offline use
- [ ] 3.2 Look at the tab icon at 16 and 32 px (screenshot) to confirm it reads clearly

## 4. Verification

- [ ] 4.1 Run `npm test`, `npm run build` and `npx wrangler deploy --dry-run`
- [ ] 4.2 In a real browser at 360 px and desktop widths: no overflow or truncated sync label, dividers aligned, header order correct, settings spacing visible, tab icon legible
