-- Private immutable demonstration artefacts. No public delivery or release token.
CREATE TABLE IF NOT EXISTS shipyard_prototypes (
  id TEXT PRIMARY KEY,
  idea_id TEXT REFERENCES shipyard_ideas(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  spec_json TEXT NOT NULL,
  digest TEXT NOT NULL,
  model TEXT NOT NULL,
  renderer_version TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipyard_prototypes_idea ON shipyard_prototypes(idea_id,created_at DESC);

-- Prototype approval is independent of any quote and bound to the exact artefact.
-- Append-only decisions; an expected revision prevents stale approval/revocation.
CREATE TABLE IF NOT EXISTS shipyard_prototype_review_events (
  prototype_id TEXT NOT NULL REFERENCES shipyard_prototypes(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK(revision>0),
  digest TEXT NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('approved','revoked')),
  reviewer TEXT NOT NULL,
  decided_at TEXT NOT NULL,
  PRIMARY KEY(prototype_id,revision)
);
