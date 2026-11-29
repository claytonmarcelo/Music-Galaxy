-- ============================================================================
-- REGISTRO HISTÓRICO — MIGRAÇÃO OBSOLETA, NÃO EXECUTAR
-- ----------------------------------------------------------------------------
-- Esta migração pertence à fase em que o projeto ainda usava plataformas de
-- música. A Regra 3 proíbe YouTube, Spotify, Deezer e qualquer plataforma
-- como fonte de áudio, e o schema canônico (database/schema.sql) já mantém
-- "youtube_video_id" apenas como coluna legada, sempre NULL e somente leitura.
--
-- O índice idx_releases_youtube_video_id NÃO faz parte do schema definitivo
-- e não deve ser criado. Os comandos abaixo ficam comentados exclusivamente
-- para registrar o que existia antes; execute apenas o schema.sql.
-- ============================================================================

-- ALTER TABLE releases
--   ADD COLUMN IF NOT EXISTS youtube_video_id VARCHAR(20) NULL
--     AFTER download_url;

-- CREATE INDEX IF NOT EXISTS idx_releases_youtube_video_id
--   ON releases (youtube_video_id);
