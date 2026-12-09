# Spec Delta

## ADDED Requirements

### Requirement: Worker API alongside static assets
The Worker SHALL handle requests under `/api/` with application code and SHALL continue serving all other paths from the static asset bundle with SPA fallback.

#### Scenario: API and page requests
- **WHEN** a request is made to `/api/...` and another to `/`
- **THEN** the first is answered by the Worker API and the second by the built `index.html`

### Requirement: D1 database binding with versioned migrations
The Worker SHALL read and write account and day-record data through a Cloudflare D1 database binding whose schema is created by versioned SQL migrations committed in the repository.

#### Scenario: Fresh environment
- **WHEN** migrations are applied to an empty D1 database
- **THEN** all tables needed by accounts and sync exist

### Requirement: Deploy applies migrations before the new Worker
The deploy workflow on pushes to `main` SHALL apply pending D1 migrations before publishing the Worker, and pull requests SHALL NOT touch the production database.

#### Scenario: Merge to main with a new migration
- **WHEN** a push to `main` includes a new migration
- **THEN** it is applied to the production database before the Worker is deployed

#### Scenario: Pull request
- **WHEN** a pull request workflow runs
- **THEN** it performs no database change and no deployment
