-- ============================================================
-- REGISTRO HISTÓRICO — índices já presentes no schema canônico
-- ------------------------------------------------------------
-- Os três índices abaixo foram verificados no banco em 29/11/2026 e já estão
-- em database/schema.sql (idx_releases_year, idx_releases_audio_created e
-- idx_releases_work_audio). Não é necessário executar esta migração: ela fica
-- apenas como registro da decisão de desempenho, sem alterar colunas ou FKs.
-- ============================================================

USE musicgalaxy;

-- ALTER TABLE releases
--   ADD INDEX IF NOT EXISTS idx_releases_year (release_year),
--   ADD INDEX IF NOT EXISTS idx_releases_audio_created (audio_source_url(191), created_at),
--   ADD INDEX IF NOT EXISTS idx_releases_work_audio (work_id, audio_source_url(191));
