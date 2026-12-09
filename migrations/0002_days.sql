-- Day records synced per account. Deletions are kept as tombstones (deleted = 1).

CREATE TABLE days (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,                -- canonical YYYY-MM-DD
  due_items TEXT NOT NULL,           -- JSON array of strings
  priorities TEXT NOT NULL,          -- JSON array of at most 2 strings
  updated_at INTEGER NOT NULL,       -- ms epoch, last-write-wins key
  deleted INTEGER NOT NULL DEFAULT 0,
  seq INTEGER NOT NULL,              -- per-user change counter value of the last accepted write
  PRIMARY KEY (user_id, date)
);
CREATE INDEX days_user_seq ON days(user_id, seq);

-- Per-user monotonically increasing change counter.
CREATE TABLE sync_cursors (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL DEFAULT 0
);
