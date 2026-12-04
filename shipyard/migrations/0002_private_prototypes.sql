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
