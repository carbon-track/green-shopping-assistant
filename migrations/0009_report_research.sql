-- Keep prior guidance counts intact. Research never consumes an installation's quota.
ALTER TABLE ai_budget ADD COLUMN research INTEGER NOT NULL DEFAULT 0 CHECK(research >= 0);
-- Null for every historical submission and for clients without research disclosure.
ALTER TABLE submission ADD COLUMN research_key TEXT;
CREATE INDEX pending_research ON submission(research_key) WHERE status='pending' AND research_key IS NOT NULL;
CREATE TABLE report_research (
  model_key TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK(state IN ('running','candidate','missing','failed','indexed')),
  lease TEXT NOT NULL,
  updated INTEGER NOT NULL,
  retry_at INTEGER NOT NULL,
  payload TEXT CHECK(payload IS NULL OR json_valid(payload)),
  CHECK ((state='candidate') = (payload IS NOT NULL))
) STRICT;
