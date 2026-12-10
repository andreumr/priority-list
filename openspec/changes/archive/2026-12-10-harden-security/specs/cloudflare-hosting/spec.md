# Spec Delta

## ADDED Requirements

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
