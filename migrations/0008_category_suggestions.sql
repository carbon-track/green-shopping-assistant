-- Private triage. No join to approved identifiers, claims, or scoring.
CREATE TABLE category_suggestion (
  asin TEXT PRIMARY KEY,
  label TEXT NOT NULL CHECK(length(label) BETWEEN 2 AND 48),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','dismissed')),
  created TEXT NOT NULL
) STRICT;
CREATE INDEX category_queue ON category_suggestion(status,asin);
