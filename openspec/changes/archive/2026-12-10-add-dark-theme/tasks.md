## 1. Tokens and neutral controls

- [x] 1.1 Rewrite `tokens.css` with `light-dark()` tokens and `color-scheme` (`light dark` by default, forced by `[data-theme]`); add today (red), primary, focus, danger, danger-bg, warning, hover-bg and scrim tokens; remove the blue accent
- [x] 1.2 Replace hardcoded colours (`#b91c1c`, `#b45309`, `#fff`, backdrop `rgba`) in the component CSS with tokens; make primary buttons and focus rings neutral
- [x] 1.3 Confirm the dark values with a contrast script: every text pair at least 4.5:1 in both themes (text, muted, today text on wash, due and priority lanes, danger, warning)

## 2. Today, hover and delete details

- [x] 2.1 Red Today highlight: stripe, weekday and date text, faint tint, and the editor's Today badge
- [x] 2.2 Move every `:hover` rule into `@media (hover: hover)`, add the `:active` pressed tint under `(hover: none)`, make `--color-hover-bg` differ from the weekend colour, and disable the platform tap highlight
- [x] 2.3 Restyle the day editor's Delete buttons (full-strength danger text, neutral border, danger hover tint) while leaving genuinely disabled controls dimmed

## 3. Theme preference

- [x] 3.1 Add `src/lib/theme.ts` (preference type, read and save with safe fallbacks, apply to `<html>` and the `theme-color` meta, follow device changes while on System) with unit tests
- [x] 3.2 Add the inline pre-paint script and the media-based `theme-color` metas to `index.html`; test that its key and values match `theme.ts`
- [x] 3.3 Wire the theme into `App.tsx` so the saved choice applies on load and live changes of the device setting are followed

## 4. Settings UI

- [x] 4.1 Always show the Settings button (Sign in stays beside it while signed out) and keep the header order sync, Today, Sign in, Settings; update header tests
- [x] 4.2 Add the Appearance section (System, Light, Dark radios, immediate apply) after Account; signed-out sheet shows only Appearance; component tests including keyboard use

## 5. Verification

- [x] 5.1 Run `npm test`, `npm run build` and `npx wrangler deploy --dry-run`
- [x] 5.2 Against `wrangler dev` with Playwright: screenshots of timeline, day editor, settings, sign-in and delete-account views in both themes at 360 px and desktop widths; emulate the device colour scheme, the manual override, and a reload with a saved choice (first frame already dark)
- [x] 5.3 Measure the header at 360 px signed out (Sign in plus Settings) with no truncation or overflow
- [x] 5.4 Emulate a touch device: press a row, scroll without lifting, release; confirm no lasting tint; confirm mouse hover still tints on a hover-capable context
- [ ] 5.5 After deploy, check on a real phone: dark and light follow the system, the override persists, no sticky tint after long-press and scroll
