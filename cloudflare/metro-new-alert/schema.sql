PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  feed_url TEXT NOT NULL UNIQUE,
  official_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (official_status IN ('official','independent','unverified')),
  enabled INTEGER NOT NULL DEFAULT 1,
  last_checked_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(id),
  external_id TEXT,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'other',
  source_url TEXT NOT NULL,
  source_published_at TEXT,
  status TEXT NOT NULL DEFAULT 'NEW'
    CHECK (status IN ('NEW','REVIEW','APPROVED','REJECTED','PUBLISHED','EXPIRED')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  reviewed_at TEXT,
  published_at TEXT,
  published_until TEXT,
  reviewed_by TEXT,
  rejection_reason TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS events_source_external
  ON events(source_id, external_id) WHERE external_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS events_status_created
  ON events(status, created_at DESC);
CREATE INDEX IF NOT EXISTS events_published_until
  ON events(published_until);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT,
  action TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'admin',
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT OR IGNORE INTO settings(key,value) VALUES
 ('overlay_duration_seconds','60'),
 ('sound_enabled','true');
