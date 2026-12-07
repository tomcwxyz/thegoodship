-- Private factory jobs; no generated JavaScript stored or served by Pages.
CREATE TABLE IF NOT EXISTS shipyard_factory_jobs (
 id TEXT PRIMARY KEY,
 idea_id TEXT REFERENCES shipyard_ideas(id) ON DELETE CASCADE,
 brief TEXT NOT NULL,
 requested_by TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','ready','failed','cancelled')),
 phase TEXT NOT NULL DEFAULT 'queued',
 attempt INTEGER NOT NULL DEFAULT 0,
 started_at INTEGER,
 finished_at INTEGER,
 lease_token_hash TEXT,
 lease_until INTEGER,
 evidence_json TEXT,
 CHECK(attempt BETWEEN 0 AND 3)
);
CREATE INDEX IF NOT EXISTS idx_factory_queue ON shipyard_factory_jobs(state,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_factory_active_idea ON shipyard_factory_jobs(idea_id) WHERE idea_id IS NOT NULL AND state IN ('queued','running');
