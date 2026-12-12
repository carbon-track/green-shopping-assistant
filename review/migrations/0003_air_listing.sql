-- Observations are unapproved leads. Recompute candidates against the current snapshot.
CREATE TABLE air_listing (
  asin TEXT NOT NULL CHECK (length(asin) = 10),
  version INTEGER NOT NULL CHECK (version > 0),
  checked_at TEXT NOT NULL,
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  barcode TEXT NOT NULL,
  PRIMARY KEY (asin, version)
) STRICT;
