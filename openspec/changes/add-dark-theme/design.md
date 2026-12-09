## Context

All colours already live in `src/styles/tokens.css` (about 20 tokens, used about 127 times), but several are hardcoded: the danger red `#b91c1c` in five places, the warning `#b45309`, `#fff` on buttons, and the sheet backdrop. `--color-today-accent` (blue) does four jobs: Today stripe and date text, the editor's Today badge, the primary button background and the keyboard focus rings. Rows use `:hover` tints (`--color-surface-subtle`, `#f7f7f5`) that are almost the weekend colour (`#f8f8f6`) and stick on touch screens. The day editor's Delete buttons use `--color-text-muted`. The settings button shows only when signed in, and a signed-out person only has a Sign in button. The manifest and `index.html` use a fixed light `theme-color` (`#fcfcfb`). No stylesheet uses `--color-text-faint`.

## Goals / Non-Goals

**Goals:** two complete themes, system-following by default with a per-device override, no flash, red Today, neutral controls, fixed hover and Delete buttons, readable contrast in both themes (text pairs at least 4.5:1).

**Non-Goals:** syncing the choice, user-picked accents or more themes, changing the installed-app manifest colours, layout changes, new dependencies.

## Decisions

- **One definition per token with `light-dark()`.** Tokens become `--color-bg: light-dark(#fcfcfb, #0f0f11)` and so on, driven by `color-scheme`: `:root { color-scheme: light dark }` follows the device, and `:root[data-theme='light']` / `[data-theme='dark']` force one. This avoids writing every value twice (once in a media query, once in an attribute selector), and `color-scheme` also makes native inputs, selects and scrollbars follow the theme. Support: Chrome and Edge 123, Safari 17.5, Firefox 120 (all 2024). That is acceptable for this app; a browser without it would drop the declarations, so if a measured need appears an `@supports not (color: light-dark(#000, #fff))` block can restate the light values.
- **Palette.** Light stays as today. Dark candidates (text pairs checked, all at least 4.5:1): bg `#0f0f11`, surface `#18181b`, subtle `#1f1f23`, weekend `#1b1b1f`, border `#2e2e33`, strong border `#3f3f46`, text `#f4f4f5`, muted `#a1a1aa`; due lane `#3b2a0a` / `#fde68a` / border `#5b4510`; priority lane `#1e2250` / `#c7d2fe` / border `#33397a`; danger `#f87171`; warning `#fbbf24`. Exact values are confirmed with a contrast script while applying.
- **Token changes.** Remove the blue `--color-today-accent`. Today becomes red: `--color-today-stripe` (`#dc2626` light, `#ef4444` dark), `--color-today-text` (`#b91c1c` / `#fca5a5`), `--color-today-bg` (`#fef2f2` / `#2a1517`), `--color-today-border`; the editor badge uses text, bg and border. Controls become neutral: `--color-primary-bg` / `--color-primary-text` (text colour on surface, inverted in dark) and `--color-focus` (the text colour). New `--color-danger`, `--color-danger-bg` (hover tint), `--color-warning`, `--color-hover-bg` (distinct from weekend), `--color-scrim`. Hardcoded colours in component CSS are replaced by these tokens.
- **Preference storage and apply.** `src/lib/theme.ts` holds `ThemePreference = 'system' | 'light' | 'dark'`, read/save in `localStorage` (key `pc_theme`; missing, invalid or unavailable storage means `system`), `applyTheme(pref)` which sets or removes `data-theme` on `<html>` and updates the `theme-color` meta to the resolved theme (`#fcfcfb` light, `#18181b` dark), and a `matchMedia('(prefers-color-scheme: dark)')` listener while the preference is `system`. The preference is per device and never sent to the server.
- **No flash.** A tiny inline script at the top of `<head>` in `index.html` reads `pc_theme` and sets `data-theme` and the meta before CSS and React run. It duplicates only that few lines of logic; `theme.ts` keeps the same keys and values (a test asserts they match). For `system` it sets nothing, so `color-scheme: light dark` handles the first paint, and a `theme-color` meta pair with `media="(prefers-color-scheme: ...)"` covers the address bar until JS takes over.
- **Settings reachable without an account.** The Settings (gear) button is always shown; Sign in stays beside it while signed out, in the order sync status, Today, Sign in, gear. This extends the header requirement from `refine-header-and-icon`. Width check: signed-out status is always "Local only", so at 360 px the five items fit with the mark and the title hidden; verified by measuring while applying. A signed-out sheet shows only Appearance. `AccountMenu` renders both buttons; the sections inside the sheet keep their `user` conditions and Appearance is unconditional, placed after Account and before Agent access.
- **Appearance UI.** A titled section with a three-option radio group (System, Light, Dark) using native radios styled as a segmented control, so keyboard and screen-reader behaviour comes for free. Choosing applies immediately.
- **Hover fix.** Move every `:hover` rule inside `@media (hover: hover)`. For touch, `@media (hover: none)` gives `:active` the pressed tint on rows and buttons (browsers clear `:active` when scrolling starts or the finger lifts). `--color-hover-bg` differs visibly from `--color-weekend-bg` in both themes. `-webkit-tap-highlight-color` is set to transparent so the platform flash does not double up.
- **Delete buttons.** `.sheet-remove-button` uses `--color-danger` text with `--color-border-strong`, and a danger tint on hover/active; disabled controls keep their dimming (`opacity`) so they stay distinguishable.
- **Icons and manifest.** `favicon.svg`, `icon.svg` and the install icons keep their dark tile and work on both themes. The manifest `theme_color` and `background_color` stay light (a manifest cannot change at runtime); only the live `theme-color` meta follows the theme.

## Risks / Trade-offs

- `light-dark()` needs a 2024-or-newer browser. Mitigated by the optional `@supports` fallback noted above.
- Red is both the Today colour and the danger colour. They are separated by use (a row highlight versus destructive controls and errors), but it is a deliberate overlap to keep in mind when adding red elsewhere.
- Showing the gear while signed out adds one control to a tight header. Mitigated by measuring 360 px for the longest signed-out layout; if it does not fit, the Sign in button yields first (icon-only) before anything truncates.
- The inline pre-paint script means a strict CSP (none today) would need a hash or nonce later.
- Many CSS files change at once; mitigated by screenshots of every screen in both themes at 360 px and desktop widths.

## Migration Plan

None. Static assets and CSS only. Existing devices have no saved preference and so follow the system. The new theme and red Today appear after the next full open of the app.
