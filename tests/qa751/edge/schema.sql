CREATE TABLE IF NOT EXISTS qa751_reports (
  fingerprint TEXT PRIMARY KEY,
  request_id TEXT UNIQUE NOT NULL,
  layer TEXT NOT NULL,
  object_id TEXT NOT NULL,
  photos TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending','ready')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
