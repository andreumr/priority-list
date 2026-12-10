-- Passkey details shown in Settings: a coarse device label and when it was last used to sign in.
ALTER TABLE credentials ADD COLUMN label TEXT;
ALTER TABLE credentials ADD COLUMN last_used_at INTEGER;
