/**
 * Seed de dados de teste para o Music Galaxy.
 * Insere um artista, obra, tipo de release e uma release com áudio aberto.
 * Utilizado pelos testes de API que exigem `audio_source_url` preenchido.
 */

import pool from '../config/database';

async function main() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1️⃣ Artista
    const [artistResult] = await connection.query(
      `INSERT INTO artists (name, country) VALUES (?, ?) 
       ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)`,
      ['Artista de Teste', 'Brasil']
    );
    const artistId = (artistResult as any).insertId;

    // 2️⃣ Obra (work)
    const [workResult] = await connection.query(
      `INSERT INTO works (title, artist_id) VALUES (?, ?) 
       ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)`,
      ['Música de Teste', artistId]
    );
    const workId = (workResult as any).insertId;

    // 3️⃣ Tipo de release (ex.: Single)
    const [typeResult] = await connection.query(
      `INSERT INTO release_types (name, category) VALUES (?, 'release_format')
       ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)`,
      ['Single']
    );
    const releaseTypeId = (typeResult as any).insertId;

    // 4️⃣ Fonte de metadados (MusicBrainz – placeholder)
    const [sourceResult] = await connection.query(
      `INSERT INTO metadata_sources (name) VALUES (?) 
       ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)`,
      ['MusicBrainz']
    );
    const metadataSourceId = (sourceResult as any).insertId;

    // 5️⃣ Release com áudio aberto (ex.: arquivo no Internet Archive)
    await connection.query(
      `INSERT INTO releases
        (work_id, release_type_id, version_name, album_name, release_year,
         label, country, quality, cover_url, metadata_source_id,
         audio_source_url, audio_source_provider, audio_source_page_url, external_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        workId,
        releaseTypeId,
        'Teste Versão',          // version_name
        'Álbum de Teste',        // album_name
        2023,                    // release_year
        'Label Teste',           // label
        'Brasil',                // country
        '320kbps',               // quality
        null,                    // cover_url (sem capa oficial)
        metadataSourceId,
        // URL de áudio aberto – exemplo de um arquivo .mp3 no Internet Archive
        'https://archive.org/download/testaudio/testaudio.mp3',
        'InternetArchive',
        'https://archive.org/details/testaudio',
        'testaudio-mb-id'        // external_id (qualquer string única)
      ]
    );

    await connection.commit();
    console.log('✅ Dados de teste inseridos com sucesso.');
  } catch (err) {
    await connection.rollback();
    console.error('❌ Falha ao inserir dados de teste:', err);
    process.exit(1);
  } finally {
    connection.release();
    // O pool permanece aberto para os testes seguintes na mesma execução.
  }
}

main();
