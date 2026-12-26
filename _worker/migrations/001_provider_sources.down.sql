-- Disable the binding and flag first. Retain all associations and history for recovery.
DROP VIEW IF EXISTS provider_availability;
DROP INDEX IF EXISTS provider_visible;
ALTER TABLE movie_sources RENAME TO movie_sources_001_saved;
ALTER TABLE provider_sync_history RENAME TO provider_sync_history_001_saved;
