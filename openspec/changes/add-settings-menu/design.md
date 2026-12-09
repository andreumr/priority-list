## Context

`AccountMenu` renders the header trigger (an email button when signed in, "Sign in" otherwise) and a modal sheet with views: sign-in options, code entry, passkey creation, a signed-in menu and delete confirmation. The header (`.app-topbar`) holds the title, sync badge, account trigger and Today. See the related fix `fix-sync-badge-clipping` for header width constraints.

## Goals / Non-Goals

**Goals:**
- A compact header at 360 px with a gear when signed in.
- Keep all account behavior and tests' intent unchanged.
- A sheet layout where further sections can be added later.

**Non-Goals:**
- Language, theme or any other preference; settings while signed out; renaming API or auth code.

## Decisions

- **Reuse the existing sheet.** The signed-in `menu` view becomes the settings sheet: heading "Settings", an "Account" section (signed in as, add passkey, sign out, delete account). The sign-in views keep their current heading and flow. Alternative considered: a separate Settings component. Rejected for now as it would duplicate the sheet shell, state and delete flow; extract a section helper when a second section exists.
- **Trigger swap only.** Signed in renders an icon button (inline SVG gear, `aria-label="Settings"`, `aria-haspopup="dialog"`, at least 32 px tap target) instead of the email button. Signed out keeps the "Sign in" button as is.
- **Email only in the sheet.** The sheet's first line is "Signed in as <email>"; long emails wrap inside the sheet rather than truncate.
- **Section structure.** Sections are a small heading plus content block using the existing `sheet-section-title` style, so a future "Appearance" or "Language" section is a drop-in addition.
- **Keep the component name `AccountMenu`.** It still owns sign-in and account flows; renaming adds churn without behavior value.

## Risks / Trade-offs

- A gear is less informative than seeing the email, so you can no longer glance at which account is active. The sheet shows it, and the sync status still reflects signed-in state.
- Tests and the manual e2e scripts that look up the button by email must change to the Settings button.
