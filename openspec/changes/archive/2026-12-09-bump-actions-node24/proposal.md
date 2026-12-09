## Why

The CI/CD run prints a warning: `actions/setup-node@v4` targets the deprecated Node.js 20 runtime and is being forced onto Node 24 by GitHub. Today this is harmless, but once GitHub removes the Node 20 runtime the workflow could break on deploy. Fixing it now is a one-line change.

## What Changes

- Bump `actions/setup-node` from `v4` to `v6`, which runs on the Node 24 runtime (verified from each tag's `action.yml`).
- `actions/checkout@v6` is already on Node 24; no other actions are used, so nothing else changes.
- The app's own Node version (`node-version: 24`) and the `npm` cache setting stay as they are.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `cloudflare-hosting`: the CI/CD pipeline requirement gains a rule that the workflow uses only action versions that run on a supported Node runtime.

## Impact

- `.github/workflows/deploy.yml` (one line).
- No application, API, database or deployment-behavior change. Verified by the PR's own CI run showing no Node 20 deprecation annotation.
