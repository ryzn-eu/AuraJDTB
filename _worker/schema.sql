CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  movies TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0,
  auto INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL,
  checked INTEGER NOT NULL,
  issue TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS film_plays (
  day INTEGER NOT NULL,
  film_id TEXT NOT NULL,
  plays INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day,film_id)
);

CREATE TABLE IF NOT EXISTS stream_checks (
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  play_id TEXT NOT NULL,
  episode TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'staff',
  checked INTEGER NOT NULL,
  attempts TEXT NOT NULL,
  PRIMARY KEY(source_id, play_id, episode, scope)
);

CREATE TABLE IF NOT EXISTS aura_access (
  account TEXT PRIMARY KEY, digest TEXT NOT NULL, expires INTEGER NOT NULL, checked INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS video_ready (
  play_id TEXT NOT NULL, episode TEXT NOT NULL, mode TEXT NOT NULL, url TEXT NOT NULL,
  checked INTEGER NOT NULL, failures INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(play_id,episode)
);
CREATE TABLE IF NOT EXISTS video_queue (
  play_id TEXT PRIMARY KEY, touched INTEGER NOT NULL, cursor INTEGER NOT NULL DEFAULT 0
);

-- Shared index for the published GuardaPlay root. Staff lists keep their own IDs.
CREATE TABLE IF NOT EXISTS gp_movies (
  post INTEGER PRIMARY KEY, slug TEXT NOT NULL, card TEXT NOT NULL, changed INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS gp_scan (
  num INTEGER PRIMARY KEY, total INTEGER NOT NULL, checked INTEGER NOT NULL
);
