-- Unverified purchase guidance is never published as product evidence.
CREATE TABLE ai_guidance (
  fingerprint TEXT PRIMARY KEY,
  lease TEXT NOT NULL,
  expires INTEGER NOT NULL,
  payload TEXT CHECK(payload IS NULL OR json_valid(payload))
) STRICT;
CREATE INDEX ai_expiry ON ai_guidance(expires);
CREATE TABLE ai_budget (
  day TEXT PRIMARY KEY,
  calls INTEGER NOT NULL
) STRICT;
