-- SiteCare D1: one row per completed inspection.
-- A NULL score/alert count means GitHub did not provide verifiable data.
CREATE TABLE IF NOT EXISTS repository_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  repository TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  security_state TEXT NOT NULL,
  security_http_status INTEGER,
  alerts INTEGER,
  is_partial INTEGER NOT NULL DEFAULT 0 CHECK (is_partial IN (0, 1)),
  critical INTEGER NOT NULL DEFAULT 0,
  high INTEGER NOT NULL DEFAULT 0,
  medium INTEGER NOT NULL DEFAULT 0,
  low INTEGER NOT NULL DEFAULT 0,
  score INTEGER CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  workflow_state TEXT NOT NULL,
  latest_commit_at TEXT,
  error_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_repository_checks_repo_time
  ON repository_checks (repository, checked_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_repository_checks_checked_at
  ON repository_checks (checked_at DESC);
