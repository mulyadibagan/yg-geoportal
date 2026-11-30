CREATE TABLE IF NOT EXISTS prepost_sessions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  activity_date TEXT NOT NULL DEFAULT '',
  target INTEGER NOT NULL DEFAULT 0 CHECK(target >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','open','closed','archived')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS prepost_questions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES prepost_sessions(id),
  phase TEXT NOT NULL CHECK(phase IN ('pre','post')),
  position INTEGER NOT NULL,
  prompt TEXT NOT NULL,
  choices_json TEXT NOT NULL,
  answer_index INTEGER NOT NULL CHECK(answer_index >= 0),
  UNIQUE(session_id, phase, position)
);
CREATE TABLE IF NOT EXISTS prepost_responses (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES prepost_sessions(id),
  phase TEXT NOT NULL CHECK(phase IN ('pre','post')),
  participant_key TEXT,
  participant_code TEXT NOT NULL DEFAULT '',
  participant_name TEXT NOT NULL DEFAULT '',
  participant_email TEXT NOT NULL DEFAULT '',
  participant_gender TEXT NOT NULL DEFAULT '',
  participant_age_category TEXT NOT NULL DEFAULT '',
  participant_delegate TEXT NOT NULL DEFAULT '',
  total_score REAL NOT NULL,
  score_percent REAL NOT NULL,
  submitted_at TEXT NOT NULL,
  UNIQUE(session_id, phase, participant_key)
);
CREATE INDEX IF NOT EXISTS prepost_response_phase
  ON prepost_responses(session_id, phase, submitted_at DESC);
