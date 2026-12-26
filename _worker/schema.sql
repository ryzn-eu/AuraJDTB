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
