export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Comma-separated list of allowed browser origins (also determines the WebAuthn RP ID). */
  ALLOWED_ORIGINS: string;
  /** "Name <address>" used as the From of one-time-code emails. */
  EMAIL_FROM: string;
  /** SMTP2GO API key. When unset (local dev) codes are logged instead of emailed. */
  SMTP2GO_API_KEY?: string;
  /** Secret: comma- or newline-separated emails allowed to create accounts. Unset means anyone. */
  SIGNUP_ALLOWLIST?: string;
}

export interface SessionUser {
  id: string;
  email: string;
}
