-- LEON's own visitor statistics (no cookies, no personal data):
-- a visitor is a daily-changing hash of IP + browser, so the same person counts once per day
-- and cannot be followed from one day to the next.

CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,          -- ms since 1970 (UTC)
  day TEXT NOT NULL,            -- YYYY-MM-DD in India time
  path TEXT NOT NULL,
  vid TEXT NOT NULL,            -- anonymous daily visitor id
  sid TEXT NOT NULL DEFAULT '', -- browser-tab session
  ref TEXT NOT NULL DEFAULT '', -- referring site (host only)
  country TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_visits_at ON visits (at);
CREATE INDEX IF NOT EXISTS idx_visits_day ON visits (day);

-- who is on the site right now (one row per open tab, refreshed every minute)
CREATE TABLE IF NOT EXISTS live (
  sid TEXT PRIMARY KEY,
  vid TEXT NOT NULL,
  path TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_live_at ON live (at);
