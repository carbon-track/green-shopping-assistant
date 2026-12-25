-- Only the authenticated review decision can set this array. Normal product
-- submissions cannot write evidence. Reopening a record clears its public sources.
ALTER TABLE submission ADD COLUMN claim_evidence TEXT NOT NULL DEFAULT '[]'
  CHECK (json_valid(claim_evidence) AND json_type(claim_evidence) = 'array');
