-- Each decision preserves the exact input reviewed. A stale editor cannot replace it.
CREATE TABLE review_revision (
  asin TEXT NOT NULL CHECK (length(asin) = 10),
  revision INTEGER NOT NULL CHECK (revision > 0),
  saved_at TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  PRIMARY KEY (asin, revision)
) STRICT;

CREATE VIEW current_review AS
SELECT r.* FROM review_revision AS r
WHERE r.revision = (SELECT MAX(v.revision) FROM review_revision v WHERE v.asin = r.asin);
