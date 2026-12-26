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

-- Only browser-confirmed inline movies enter the Home recommendations.
CREATE TABLE IF NOT EXISTS gp_players (
  post INTEGER PRIMARY KEY REFERENCES gp_movies(post) ON DELETE CASCADE,
  url TEXT NOT NULL, verified INTEGER NOT NULL, checked INTEGER NOT NULL,
  attempted INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0
);
-- Opening a cross-origin frame is an interest signal, never proof of playback.
CREATE TABLE IF NOT EXISTS gp_opens (
  day INTEGER NOT NULL, post INTEGER NOT NULL, opens INTEGER NOT NULL,
  PRIMARY KEY(day,post)
);

CREATE TABLE IF NOT EXISTS gp_details (
 post INTEGER PRIMARY KEY, slug TEXT NOT NULL, detail TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS daily_jobs (
 job TEXT PRIMARY KEY, claimed INTEGER NOT NULL
);

-- Published Italian AVOD catalogue. Batch 0 commits one complete snapshot.
CREATE TABLE IF NOT EXISTS rakuten_it (
 stamp INTEGER NOT NULL, batch INTEGER NOT NULL, total INTEGER NOT NULL,
 cards TEXT NOT NULL CHECK(json_valid(cards)), PRIMARY KEY(stamp,batch)
);
