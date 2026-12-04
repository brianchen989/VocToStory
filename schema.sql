PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY NOT NULL,
  gemini_api_key TEXT,
  draw_mode TEXT NOT NULL DEFAULT 'random' CHECK (draw_mode IN ('random', 'alphabetical')),
  selected_tags TEXT NOT NULL DEFAULT '[]'
    CHECK (json_valid(selected_tags) AND json_type(selected_tags) = 'array' AND json_array_length(selected_tags) <= 3),
  style_prompt TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vocab (
  user_id TEXT NOT NULL,
  word TEXT NOT NULL,
  stage INTEGER NOT NULL DEFAULT 0 CHECK (stage BETWEEN 0 AND 5),
  last_reviewed TEXT,
  next_review_date TEXT
    CHECK (next_review_date IS NULL OR (length(next_review_date) = 10 AND date(next_review_date) = next_review_date)),
  random_key REAL NOT NULL DEFAULT 0 CHECK (random_key >= 0 AND random_key < 1),
  deck TEXT NOT NULL DEFAULT 'default',
  PRIMARY KEY (user_id, word),
  CHECK (stage != 5 OR next_review_date IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_vocab_user_due
  ON vocab (user_id, next_review_date);

CREATE TABLE IF NOT EXISTS stories (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  study_set_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_stories_user_created
  ON stories (user_id, created_at DESC);
