## Why

When signed in, the header shows the account email as a button. It takes a large share of a phone's header, squeezes the title and sync status, and gets truncated anyway. Account actions (add a passkey, sign out, delete account) also deserve a proper home, and a settings sheet gives future preferences (for example language or theme) somewhere to live without crowding the header again.

## What Changes

- Signed in: the email button in the header is replaced by a small gear (Settings) button. It opens a settings sheet whose first section is Account: who you are signed in as, add a passkey, sign out, delete account.
- Signed out: the header keeps a Sign in button, which opens the existing sign-in sheet.
- The email appears only inside the settings sheet, never in the header.
- The sheet is organized in titled sections so later settings can be added as further sections. No other settings are added now.
- No change to how signing in, signing out, passkeys or account deletion work.

## Capabilities

### New Capabilities
- `settings-menu`: the header entry points (Sign in when signed out, Settings when signed in) and the settings sheet that hosts account actions.

### Modified Capabilities
<!-- none: account behavior itself is unchanged -->

## Impact

- `src/components/AccountMenu.tsx/.css/.test.tsx` (trigger button and sheet layout), `src/App.test.tsx`, a small gear icon, and header spacing in `src/styles/global.css`.
- README one-line mention. No server, protocol or storage change.
