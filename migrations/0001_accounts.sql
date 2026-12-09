-- Accounts: users, passkeys, sessions, emailed codes, short-lived challenges, rate limits.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE credentials (
  id TEXT PRIMARY KEY,               -- base64url credential id
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,          -- base64url COSE public key
  counter INTEGER NOT NULL DEFAULT 0,
  transports TEXT,                   -- JSON array or NULL
  created_at INTEGER NOT NULL
);
CREATE INDEX credentials_user_id ON credentials(user_id);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,       -- sha256 hex of the cookie token
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX sessions_user_id ON sessions(user_id);

CREATE TABLE email_codes (
  email TEXT PRIMARY KEY,            -- one active code per address
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);

-- Enrollment tokens and WebAuthn challenges (single use, short lived).
CREATE TABLE challenges (
  key TEXT PRIMARY KEY,              -- challenge value, or sha256 of an enrollment token
  kind TEXT NOT NULL,                -- 'enroll' | 'reg' | 'auth'
  email TEXT,
  user_id TEXT,
  data TEXT,                         -- for 'reg': key of the enrollment row it belongs to
  expires_at INTEGER NOT NULL
);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
