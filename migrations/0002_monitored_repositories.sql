CREATE TABLE IF NOT EXISTS monitored_repositories (
  repository TEXT PRIMARY KEY NOT NULL,
  default_branch TEXT NOT NULL,
  next_check_at TEXT NOT NULL DEFAULT '1970-01-01T00:00:00.000Z',
  last_checked_at TEXT,
  last_error TEXT
);
CREATE INDEX IF NOT EXISTS idx_monitored_next_check ON monitored_repositories(next_check_at);
