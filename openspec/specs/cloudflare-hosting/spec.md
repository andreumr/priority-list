# cloudflare-hosting Specification

## Purpose

Defines the static asset hosting, single-page-application fallback routing, custom subdomain configuration, and GitHub Actions CI/CD workflow for deploying the Priority Calendar web application to Cloudflare Workers.

## Requirements

### Requirement: Static SPA asset serving on Cloudflare Workers
The system SHALL package and serve the built static web application assets from `./dist` with single-page-application fallback routing so root and arbitrary client paths resolve to the application shell without 404 errors.

#### Scenario: Serving the root application shell
- **WHEN** a user requests `https://prioritycalendar.andreumoran.dev/`
- **THEN** Cloudflare Workers serves the built `index.html` and static asset bundle from `./dist`

#### Scenario: Fallback for unknown client paths
- **WHEN** a user visits an unknown subpath under the hosted origin
- **THEN** single-page-application asset handling serves `index.html` cleanly rather than an unhandled 404 page

### Requirement: Declarative custom subdomain routing
The Workers deployment configuration SHALL declaratively bind the custom domain `prioritycalendar.andreumoran.dev` to the Worker so Cloudflare provisions and updates the DNS record and TLS certificate under the `andreumoran.dev` zone.

#### Scenario: Custom domain bound during deployment
- **WHEN** the Worker is deployed in the Cloudflare account managing `andreumoran.dev`
- **THEN** `prioritycalendar.andreumoran.dev` is routed as a Custom Domain to the Worker with HTTPS enabled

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

### Requirement: Worker API alongside static assets
The Worker SHALL handle requests under `/api/` with application code and SHALL continue serving all other paths from the static asset bundle with SPA fallback.

#### Scenario: API and page requests
- **WHEN** a request is made to `/api/...` and another to `/`
- **THEN** the first is answered by the Worker API and the second by the built `index.html`

### Requirement: D1 database binding with versioned migrations
The Worker SHALL read and write account data through a Cloudflare D1 database binding whose schema is created by versioned SQL migrations committed in the repository.

#### Scenario: Fresh environment
- **WHEN** migrations are applied to an empty D1 database
- **THEN** all tables needed by accounts exist

### Requirement: Deploy applies migrations before the new Worker
The deploy workflow on pushes to `main` SHALL apply pending D1 migrations before publishing the Worker, and pull requests SHALL NOT touch the production database.

#### Scenario: Merge to main with a new migration
- **WHEN** a push to `main` includes a new migration
- **THEN** it is applied to the production database before the Worker is deployed

#### Scenario: Pull request
- **WHEN** a pull request workflow runs
- **THEN** it performs no database change and no deployment

### Requirement: Security headers on the site
Every page and static file SHALL be served with a Content-Security-Policy that allows code, styles, images and connections only from the site's own origin (the inline theme script by its hash), forbids framing by other sites and blocks plugins, plus Strict-Transport-Security, `nosniff`, a `strict-origin-when-cross-origin` referrer policy and a Permissions-Policy disabling camera, microphone and geolocation. The app MUST work with no policy violations.

#### Scenario: Headers present
- **WHEN** the home page is requested
- **THEN** the response includes the Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options, Referrer-Policy and Permissions-Policy headers

#### Scenario: Framing refused
- **WHEN** another site tries to show the app in a frame
- **THEN** the browser refuses to render it

#### Scenario: App works under the policy
- **WHEN** the app loads, a day is edited, the user signs in with a passkey, and the service worker registers
- **THEN** the browser reports no Content-Security-Policy violations

### Requirement: Production trusts only its own origin
The production deployment SHALL accept browser API requests, passkey ceremonies and MCP requests carrying an Origin only from its own public origin. Development origins such as `localhost` SHALL be configured only for local development and MUST NOT be part of the production configuration.

#### Scenario: Localhost origin in production
- **WHEN** a request to the production API carries `Origin: http://localhost:5173`
- **THEN** it is refused as from a disallowed origin

#### Scenario: Local development still works
- **WHEN** the app runs locally with the local configuration
- **THEN** sign-in and sync work from the localhost origins

### Requirement: Pinned CI actions with update proposals
The CI workflow SHALL reference every third-party action by an exact commit hash (with the version noted alongside), and the repository SHALL have automated update proposals for those actions, so the deploy job only runs action code that was reviewed in a pull request.

#### Scenario: Action reference
- **WHEN** the workflow file is read
- **THEN** every `uses:` line names a 40-character commit hash

#### Scenario: New action release
- **WHEN** a pinned action publishes a new release
- **THEN** a pull request proposing the updated hash is opened automatically
