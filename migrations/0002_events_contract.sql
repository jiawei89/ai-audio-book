-- Reshape shipsite_events to the measurement contract: id TEXT, name, path,
-- props JSON text, occurred_at ISO timestamp, sid. Rows already there are
-- kept: their integer id becomes the same value as text and ts_ms becomes an
-- ISO occurred_at. Names, props and sids are not rewritten — history is not
-- retagged, and no legacy table's rows are copied in.
ALTER TABLE shipsite_events RENAME TO shipsite_events_old;
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);
INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid)
SELECT CAST(id AS TEXT),
       name,
       path,
       props,
       strftime('%Y-%m-%dT%H:%M:%fZ', ts_ms / 1000.0, 'unixepoch'),
       sid
FROM shipsite_events_old;
DROP TABLE shipsite_events_old;
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name_time ON shipsite_events(name, occurred_at);
