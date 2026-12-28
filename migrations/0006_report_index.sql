-- The manufacturer index is separate from observations and rated evidence.
CREATE TABLE report_sync (
  id INTEGER PRIMARY KEY CHECK (id=1),
  next_attempt INTEGER NOT NULL,
  fetched INTEGER,
  entries INTEGER NOT NULL DEFAULT 0,
  etag TEXT
) STRICT;
CREATE TABLE report_bucket (
  bucket INTEGER PRIMARY KEY,
  payload TEXT NOT NULL CHECK(json_valid(payload))
) STRICT;
ALTER TABLE submission ADD COLUMN reviewed_report TEXT CHECK(reviewed_report IS NULL OR json_valid(reviewed_report));
ALTER TABLE ai_budget ADD COLUMN automatic INTEGER NOT NULL DEFAULT 0;
