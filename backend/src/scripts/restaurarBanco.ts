// Restauração e verificação do banco de dados Music Galaxy.
// Roda o schema canônico (tabelas + catálogos iniciais), remove somente os
// registros de teste identificados por marqueiras verificadas e confere o
// resultado final. Pode ser executado com --verificar para apenas inspecionar.

import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2';
import dotenv from 'dotenv';

dotenv.config();

const modoVerificacao = process.argv.includes('--verificar');

// O arquivo fica fora do backend, então a pasta muda quando o código é
// compilado. Tentamos os caminhos conhecidos em ordem, em vez de adivinhar.
function localizarSchema(): string {
  const candidatos = [
    path.resolve(__dirname, '../../../database/schema.sql'),
    path.resolve(__dirname, '../../database/schema.sql'),
    path.resolve(process.cwd(), '../database/schema.sql'),
    path.resolve(process.cwd(), 'database/schema.sql'),
  ];

  const encontrado = candidatos.find((caminho) => fs.existsSync(caminho));
  if (!encontrado) {
    throw new Error(`Não foi possível localizar database/schema.sql. Tentados: ${candidatos.join(', ')}`);
  }
  return encontrado;
}

// Remove exclusivamente os dados de teste confirmados no banco em 27/11/2026.
// Nenhum dado de catálogo real é tocado: os tipos de versão e as fontes de
// metadados são catálogos fixos e permanecem intactos.
async function removerDadosDeTeste(conexao: mysql.Connection): Promise<void> {
  const exclusoes = [
    'DELETE FROM releases WHERE external_id = ?',
    'DELETE FROM works WHERE title = ?',
    'DELETE FROM artists WHERE name = ?',
    'DELETE FROM external_api_cache WHERE request_key LIKE ?',
    'DELETE FROM ingestion_log WHERE request_query LIKE ?',
  ];
  const parametros = [
    ['testaudio-mb-id'],
    ['Música de Teste'],
    ['Artista de Teste'],
    ['%zzzo%'],
    ['%zzzo%'],
  ];

  for (let indice = 0; indice < exclusoes.length; indice += 1) {
    await conexao.execute(exclusoes[indice], parametros[indice]);
  }
}

interface EstadoBanco extends RowDataPacket {
  artistas: number;
  obras: number;
  versoes: number;
  versoes_com_audio: number;
  tipos: number;
  fontes: number;
  artistas_teste: number;
  obras_teste: number;
  versoes_teste: number;
  cache_teste: number;
  logs_teste: number;
  fontes_proibidas: number;
  tabelas: number;
  tabelas_utf8mb4: number;
}

async function inspecionar(conexao: mysql.Connection): Promise<EstadoBanco> {
  const [linhas] = await conexao.execute<EstadoBanco[]>(
    `SELECT
       (SELECT COUNT(*) FROM artists) AS artistas,
       (SELECT COUNT(*) FROM works) AS obras,
       (SELECT COUNT(*) FROM releases) AS versoes,
       (SELECT COUNT(*) FROM releases
          WHERE audio_source_url IS NOT NULL AND audio_source_url <> '') AS versoes_com_audio,
       (SELECT COUNT(*) FROM release_types) AS tipos,
       (SELECT COUNT(*) FROM metadata_sources) AS fontes,
       (SELECT COUNT(*) FROM artists WHERE name = 'Artista de Teste') AS artistas_teste,
       (SELECT COUNT(*) FROM works WHERE title = 'Música de Teste') AS obras_teste,
       (SELECT COUNT(*) FROM releases WHERE external_id = 'testaudio-mb-id') AS versoes_teste,
       (SELECT COUNT(*) FROM external_api_cache WHERE request_key LIKE '%zzzo%') AS cache_teste,
       (SELECT COUNT(*) FROM ingestion_log WHERE request_query LIKE '%zzzo%') AS logs_teste,
       (SELECT COUNT(*) FROM releases
          WHERE audio_source_url REGEXP 'youtube|spotify|deezer|itunes|soundcloud') AS fontes_proibidas,
       (SELECT COUNT(*) FROM information_schema.TABLES
          WHERE TABLE_SCHEMA = DATABASE()) AS tabelas,
       (SELECT COUNT(*) FROM information_schema.TABLES
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_COLLATION = 'utf8mb4_unicode_ci') AS tabelas_utf8mb4`
  );

  return linhas[0];
}

async function main(): Promise<void> {
  const caminhoSchema = localizarSchema();
  const conexao = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3307', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    if (modoVerificacao) {
      console.log('[BANCO] Modo verificação — nenhuma alteração será feita.');
    } else {
      const sql = fs.readFileSync(caminhoSchema, 'utf8');
      await conexao.query(sql);
      console.log(`[BANCO] Schema aplicado a partir de ${caminhoSchema}.`);
      await removerDadosDeTeste(conexao);
      console.log('[BANCO] Registros de teste identificados foram removidos.');
    }

    await conexao.query(`USE \`${(process.env.DB_NAME || 'musicgalaxy').replace(/[^a-zA-Z0-9_]/g, '')}\``);
    const estado = await inspecionar(conexao);

    console.log('\n===== ESTADO DO BANCO musicgalaxy =====');
    console.log(`Tabelas:              ${estado.tabelas} (${estado.tabelas_utf8mb4} em utf8mb4_unicode_ci)`);
    console.log(`Artistas:             ${estado.artistas}`);
    console.log(`Obras:                ${estado.obras}`);
    console.log(`Versões:              ${estado.versoes} (${estado.versoes_com_audio} com áudio)`);
    console.log(`Tipos de versão:      ${estado.tipos}`);
    console.log(`Fontes de metadados:  ${estado.fontes}`);
    console.log(`Resíduos de teste:    ${estado.artistas_teste + estado.obras_teste + estado.versoes_teste + estado.cache_teste + estado.logs_teste}`);
    console.log(`Fontes proibidas:     ${estado.fontes_proibidas}`);

    const problemas: string[] = [];
    if (estado.tabelas < 7) problemas.push(`Esperadas ao menos 7 tabelas, encontradas ${estado.tabelas}.`);
    if (estado.tabelas_utf8mb4 !== estado.tabelas) problemas.push('Nem todas as tabelas usam utf8mb4_unicode_ci.');
    if (estado.tipos !== 99) problemas.push(`Esperados 99 tipos de versão, encontrados ${estado.tipos}.`);
    if (estado.fontes !== 3) problemas.push(`Esperadas 3 fontes de metadados, encontradas ${estado.fontes}.`);
    if (estado.artistas_teste + estado.obras_teste + estado.versoes_teste + estado.cache_teste + estado.logs_teste > 0) {
      problemas.push('Ainda existem registros de teste no banco.');
    }
    if (estado.fontes_proibidas > 0) {
      problemas.push('Existem fontes de áudio de plataformas proibidas pela Regra 3.');
    }

    if (problemas.length > 0) {
      console.error('\n[VERIFICAÇÃO] Falhas encontradas:');
      problemas.forEach((problema) => console.error(` - ${problema}`));
      process.exitCode = 1;
      return;
    }

    console.log('\n[VERIFICAÇÃO] Banco íntegro, sem dados de teste e conforme o schema do projeto.');
  } finally {
    await conexao.end();
  }
}

main().catch((erro) => {
  console.error('[BANCO] Falha na restauração/verificação:', erro);
  process.exit(1);
});
