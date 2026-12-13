-- Expiring private bearer links, independently authorised by an administrator.
CREATE TABLE IF NOT EXISTS shipyard_prototype_releases (
 prototype_id TEXT PRIMARY KEY REFERENCES shipyard_prototypes(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE,
 review_revision INTEGER NOT NULL,
 digest TEXT NOT NULL,
 issued_by TEXT NOT NULL,
 issued_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 drift_url TEXT NOT NULL DEFAULT ''
);
