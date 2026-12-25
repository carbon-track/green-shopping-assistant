-- Private hints for the review queue. A refresh replaces all shards in a single batch.
CREATE TABLE evidence_candidate_bucket (
  bucket INTEGER PRIMARY KEY,
  snapshot TEXT NOT NULL,
  version TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_type(payload) = 'object')
) STRICT;
