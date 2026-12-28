-- Daily random Chrome profile token. No IP, product ID or account fields.
CREATE TABLE ai_install_usage (
  day TEXT NOT NULL,
  token TEXT NOT NULL,
  calls INTEGER NOT NULL CHECK(calls > 0),
  automatic INTEGER NOT NULL CHECK(automatic BETWEEN 0 AND calls),
  PRIMARY KEY(day,token)
) STRICT;
