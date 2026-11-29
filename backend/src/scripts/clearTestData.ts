// Remove somente os registros de teste criados por seedTestData.ts.
// Nunca apaga catálogos fixos: "Single" e "MusicBrainz" são registros
// legítimos usados pela ingestão e devem permanecer no banco.

import pool from '../config/database';

async function limpar(): Promise<void> {
  const conexao = await pool.getConnection();
  try {
    await conexao.beginTransaction();

    // A ordem respeita as chaves estrangeiras: versão → obra → artista.
    await conexao.query(`DELETE FROM releases WHERE external_id = ?`, ['testaudio-mb-id']);
    await conexao.query(`DELETE FROM works WHERE title = ?`, ['Música de Teste']);
    await conexao.query(`DELETE FROM artists WHERE name = ?`, ['Artista de Teste']);
    await conexao.query(`DELETE FROM external_api_cache WHERE request_key LIKE ?`, ['%zzzo%']);
    await conexao.query(`DELETE FROM ingestion_log WHERE request_query LIKE ?`, ['%zzzo%']);

    await conexao.commit();
    console.log('[TESTE] Dados de teste removidos sem tocar nos catálogos fixos.');
  } catch (erro) {
    await conexao.rollback();
    console.error('[TESTE] Falha ao remover dados de teste:', erro);
    process.exitCode = 1;
  } finally {
    conexao.release();
  }
}

void limpar();
