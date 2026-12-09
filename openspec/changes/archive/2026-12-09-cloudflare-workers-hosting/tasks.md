# Tasks

## 1. Wrangler Tooling & Worker Configuration

- [x] 1.1 Add `wrangler` to `devDependencies` and add `"deploy": "wrangler deploy"` in `package.json`, verifying `npm install` and `npx wrangler --version` succeed
- [x] 1.2 Create `wrangler.jsonc` configured for static assets (`directory: "./dist"`, `not_found_handling: "single-page-application"`) and custom domain `prioritycalendar.andreumoran.dev` (`custom_domain: true`), verifying `npm run build && npx wrangler deploy --dry-run` succeeds cleanly

## 2. GitHub Actions CI/CD & Deployment Documentation

- [x] 2.1 Create `.github/workflows/deploy.yml` to run `npm ci`, `npm test`, `npm run build`, and `npx wrangler deploy --dry-run` on pull requests, and deploy via `npx wrangler deploy` on pushes to `main` using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, verifying workflow YAML syntax and steps match `package.json` scripts
- [x] 2.2 Update `README.md` with GitHub Actions secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) and CI/CD instructions for `prioritycalendar.andreumoran.dev`, and verify `npm test && npm run build && npx wrangler deploy --dry-run` passes cleanly
