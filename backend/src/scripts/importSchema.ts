// Script para recriar o esquema do banco de dados Music Galaxy
// Executa o arquivo schema.sql usando a conexão pool do mysql2
import fs from 'fs';
import path from 'path';
import pool from '../config/database';

async function importSchema() {
  const connection = await pool.getConnection();
  try {
    const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf-8').replace(/CREATE DATABASE IF NOT EXISTS musicgalaxy[\s\S]*?USE musicgalaxy;\s*/i, '');
    // o banco já foi criado no próprio schema.sql (CREATE DATABASE ...)
    // portanto usamos a conexão padrão (sem usar USE) e deixamos o MySQL criar se necessário
    await connection.query(sql);
    await connection.commit();
    console.log('✅ Esquema do banco importado com sucesso.');
  } catch (err) {
    await connection.rollback();
    console.error('❌ Falha ao importar esquema:', err);
    process.exit(1);
  } finally {
    connection.release();
    // não fechar pool para manter conexão viva
  }
}

importSchema();
