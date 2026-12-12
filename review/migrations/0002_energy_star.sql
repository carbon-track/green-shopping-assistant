-- A single atomic replacement preserves the last complete source on failed syncs.
CREATE TABLE air_source (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  source_updated INTEGER NOT NULL,
  fetched_at TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_type(payload) = 'array')
) STRICT;
