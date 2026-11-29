// Script legado de importação do schema. Prefira `npm run db:restore`, que
// aplica o schema canônico, remove resíduos de teste e verifica o resultado.
// Este arquivo permanece apenas como registro da abordagem anterior: lê
// database/schema.sql, separa as instruções por ';' e as executa em sequência.
import fs from 'fs';
import path from 'path';
import pool from '../config/database';

async function importSchema() {
  const connection = await pool.getConnection();
  try {
    const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
    const raw = fs.readFileSync(schemaPath, 'utf-8');
    // Remove line comments (-- ...) and block comments if any
    const withoutComments = raw.replace(/^--.*$/gm, '').trim();
    // Split on semicolon, keep statements that are not empty after trimming
    const statements = withoutComments
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0);
    for (const stmt of statements) {
      await connection.query(stmt + ';');
    }
    await connection.commit();
    console.log('✅ Esquema importado com sucesso (limpo).');
  } catch (err) {
    await connection.rollback();
    console.error('❌ Falha ao importar esquema:', err);
    process.exit(1);
  } finally {
    connection.release();
  }
}

importSchema();
