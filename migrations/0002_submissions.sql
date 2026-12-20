-- Extension observations are never joined into the published paper catalog.
CREATE TABLE submission (
  asin TEXT PRIMARY KEY,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  status TEXT NOT NULL CHECK (status IN ('pending','verified','rejected')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  updated TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE INDEX submission_queue ON submission(status, asin);

-- Version-checked snapshots, partitioned to keep individual rows small.
CREATE TABLE energy_bucket (
  category TEXT NOT NULL,
  bucket TEXT NOT NULL,
  updated INTEGER NOT NULL,
  fetched INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  PRIMARY KEY(category, bucket)
) STRICT;
