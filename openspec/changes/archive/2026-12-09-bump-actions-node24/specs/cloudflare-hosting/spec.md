## MODIFIED Requirements

### Requirement: GitHub Actions CI/CD pipeline for Cloudflare Workers
The repository SHALL include a GitHub Actions workflow that runs automated tests, production build, and Wrangler dry-run verification on pull requests, and deploys `./dist` to Cloudflare Workers on pushes to `main` using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets. The workflow SHALL use only action versions that run on a supported Node.js runtime, so that runs raise no runtime-deprecation warnings.

#### Scenario: Pull request runs verification without deploying
- **WHEN** a pull request targets `main`
- **THEN** the workflow installs dependencies, runs `npm test`, runs `npm run build`, and runs `npx wrangler deploy --dry-run` without publishing to Cloudflare

#### Scenario: Push to main verifies and deploys
- **WHEN** commits are pushed to `main`
- **THEN** the workflow runs tests and production build and deploys the Worker via Wrangler using repository secrets

#### Scenario: No runtime deprecation warning
- **WHEN** the workflow runs
- **THEN** its run annotations contain no warning that an action targets a deprecated Node.js runtime
