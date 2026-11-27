CREATE TABLE scoring_profile (
    id TEXT NOT NULL,
    version TEXT NOT NULL,
    payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
    PRIMARY KEY (id, version),
    UNIQUE (id, version, payload_json)
) STRICT;

CREATE TABLE catalog_generation (
    id TEXT PRIMARY KEY NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('synthetic', 'approved')),
    created_at_ms INTEGER NOT NULL,
    profile_id TEXT NOT NULL,
    profile_version TEXT NOT NULL,
    profile_json TEXT NOT NULL CHECK (json_valid(profile_json)),
    FOREIGN KEY (profile_id, profile_version, profile_json) REFERENCES scoring_profile (id, version, payload_json)
) STRICT;

CREATE TABLE catalog_head (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    generation_id TEXT REFERENCES catalog_generation (id)
) STRICT;

INSERT INTO catalog_head (singleton, generation_id) VALUES (1, NULL);

CREATE TABLE catalog_product (
    generation_id TEXT NOT NULL REFERENCES catalog_generation (id),
    id TEXT NOT NULL,
    evidence_json TEXT NOT NULL CHECK (json_valid(evidence_json)),
    PRIMARY KEY (generation_id, id)
) STRICT;

CREATE TABLE catalog_listing (
    generation_id TEXT NOT NULL REFERENCES catalog_generation (id),
    asin TEXT NOT NULL CHECK (length(asin) = 10 AND asin NOT GLOB '*[^A-Z0-9]*'),
    product_id TEXT NOT NULL,
    payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
    packaging_evidence_json TEXT NOT NULL CHECK (json_valid(packaging_evidence_json)),
    PRIMARY KEY (generation_id, asin),
    FOREIGN KEY (generation_id, product_id) REFERENCES catalog_product (generation_id, id)
) STRICT;

CREATE TABLE catalog_offer (
    generation_id TEXT NOT NULL,
    asin TEXT NOT NULL,
    payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
    PRIMARY KEY (generation_id, asin),
    FOREIGN KEY (generation_id, asin) REFERENCES catalog_listing (generation_id, asin)
) STRICT;

CREATE TABLE catalog_example (
    generation_id TEXT NOT NULL,
    ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
    asin TEXT NOT NULL,
    label TEXT NOT NULL,
    PRIMARY KEY (generation_id, ordinal),
    UNIQUE (generation_id, asin),
    FOREIGN KEY (generation_id, asin) REFERENCES catalog_listing (generation_id, asin)
) STRICT;

CREATE TABLE telemetry_daily (
    day TEXT NOT NULL,
    surface TEXT NOT NULL CHECK (surface IN ('web', 'extension')),
    event TEXT NOT NULL CHECK (event IN ('pilot-session', 'rated-pilot-session', 'recommendations-shown', 'recommendation-click')),
    count INTEGER NOT NULL CHECK (count > 0),
    PRIMARY KEY (day, surface, event)
) STRICT;
