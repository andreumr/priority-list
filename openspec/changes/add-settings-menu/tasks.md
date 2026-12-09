## 1. Header

- [ ] 1.1 Replace the signed-in email button with a gear Settings button (accessible name, dialog popup, adequate tap target); keep the Sign in button when signed out
- [ ] 1.2 Adjust header spacing so title, sync status, Today and the account button fit at 360 px

## 2. Settings sheet

- [ ] 2.1 Retitle the signed-in sheet "Settings" with an Account section showing "Signed in as <email>" and the add passkey, sign out and delete account actions
- [ ] 2.2 Keep the sign-in, code, passkey and delete-confirmation views working unchanged

## 3. Tests and verification

- [ ] 3.1 Update `AccountMenu` and `App` tests to find the Settings button instead of the email button, and assert the email is not in the header
- [ ] 3.2 README one-line mention
- [ ] 3.3 Run `npm test`, `npm run build` and `npx wrangler deploy --dry-run`
- [ ] 3.4 In real Chromium at 360, 390 and 412 px: signed-out header shows Sign in, signed-in header shows the gear and no email, the sheet shows the email and all account actions work
