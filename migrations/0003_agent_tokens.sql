-- Personal access tokens for MCP clients. Only the SHA-256 hash of the secret is stored.

CREATE TABLE agent_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('read', 'write')),
  token_hash TEXT NOT NULL UNIQUE,
  prefix TEXT NOT NULL,              -- first characters of the secret, to recognise it in a list
  created_at INTEGER NOT NULL,
  last_used_at INTEGER
);
CREATE INDEX agent_tokens_user_id ON agent_tokens(user_id);
