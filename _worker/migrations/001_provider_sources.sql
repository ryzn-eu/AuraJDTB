-- Additive. Apply before enabling the provider. Never replace the staff or archive tables.
CREATE TABLE IF NOT EXISTS movie_sources (
 provider TEXT NOT NULL,
 provider_content_id TEXT NOT NULL,
 catalog_identifier TEXT NOT NULL,
 country TEXT NOT NULL,
 aura_movie_id TEXT,
 match_reason TEXT NOT NULL,
 tmdb_id INTEGER,
 imdb_id TEXT,
 official_url TEXT NOT NULL,
 official_playback_url TEXT NOT NULL,
 playback_type TEXT NOT NULL,
 availability_status TEXT NOT NULL,
 playback_status TEXT NOT NULL,
 is_free INTEGER NOT NULL CHECK(is_free IN (0,1)),
 priority INTEGER NOT NULL DEFAULT 2,
 metadata TEXT NOT NULL CHECK(json_valid(metadata)),
 metadata_hash TEXT NOT NULL,
 first_seen_at INTEGER NOT NULL,
 last_synced_at INTEGER NOT NULL,
 expires_at INTEGER,
 missing_since INTEGER, last_seen_at INTEGER NOT NULL,
 error_count INTEGER NOT NULL DEFAULT 0,
 last_error TEXT,
 PRIMARY KEY(provider,catalog_identifier,country,provider_content_id),
 UNIQUE(aura_movie_id,provider,catalog_identifier,country)
);
CREATE INDEX IF NOT EXISTS provider_visible ON movie_sources(provider,country,is_free,availability_status);
CREATE TABLE IF NOT EXISTS provider_sync_history (
 provider TEXT NOT NULL, catalog_identifier TEXT NOT NULL, country TEXT NOT NULL,
 started INTEGER NOT NULL, snapshot TEXT, status TEXT NOT NULL, total INTEGER,
 changed INTEGER, missing INTEGER, disabled INTEGER, review INTEGER, error TEXT,
 PRIMARY KEY(provider,catalog_identifier,country,started),
 UNIQUE(provider,catalog_identifier,country,snapshot)
);
-- One heartbeat per complete snapshot instead of N writes for unchanged movies.
CREATE VIEW IF NOT EXISTS provider_availability AS
 WITH checks AS (
   SELECT provider,catalog_identifier,country,MAX(started) verified
   FROM provider_sync_history WHERE status='complete' GROUP BY provider,catalog_identifier,country
 )
 SELECT s.*,json_extract(s.metadata,'$.audio') language,json_extract(s.metadata,'$.quality') quality,
   CASE WHEN missing_since IS NOT NULL THEN last_seen_at
     ELSE max(last_synced_at,coalesce(verified,0)) END last_verified_at
 FROM movie_sources s LEFT JOIN checks USING(provider,catalog_identifier,country);
