# Spec Delta

## Purpose

Defines the static asset hosting, single-page-application fallback routing, and custom subdomain configuration for deploying the Priority Calendar web application via Cloudflare Workers Git Builds.

## ADDED Requirements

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

### Requirement: Reproducible Cloudflare Workers Git Builds configuration
The repository SHALL include reproducible build and deploy configuration (`wrangler.jsonc` and pinned `wrangler` tooling) so Cloudflare Workers Git Builds can build and deploy the application automatically on push.

#### Scenario: Automated build and dry-run validation
- **WHEN** `npm run build` followed by a Wrangler dry-run deployment validation executes
- **THEN** the static asset directory and Worker configuration validate with zero configuration errors
