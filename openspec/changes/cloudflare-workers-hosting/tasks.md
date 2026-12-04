# Tasks

## 1. Wrangler Tooling & Worker Configuration

- [ ] 1.1 Add `wrangler` to `devDependencies` and add `"deploy": "wrangler deploy"` in `package.json`, verifying `npm install` and `npx wrangler --version` succeed
- [ ] 1.2 Create `wrangler.jsonc` configured for static assets (`directory: "./dist"`, `not_found_handling: "single-page-application"`) and custom domain `prioritycalendar.andreumoran.dev` (`custom_domain: true`), verifying `npm run build && npx wrangler deploy --dry-run` succeeds cleanly

## 2. Deployment Documentation & Verification

- [ ] 2.1 Add concise Cloudflare Workers Git Builds setup notes (build command `npm run build`, deploy command `npx wrangler deploy`, branch `main`, and subdomain `prioritycalendar.andreumoran.dev`) in `README.md` and verify `npm test && npm run build` still passes cleanly
