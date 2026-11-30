// Configuração da conexão com o banco de dados MariaDB.
// Usa pool de conexões para eficiência em requisições concorrentes.
// A porta 3307 é definitiva para o ambiente WampServer64 — não alterar.

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// Pool de conexões — reutiliza conexões abertas em vez de abrir uma nova por requisição.
const limiteConexoes = Math.max(2, parseInt(process.env.DB_POOL_LIMIT || '15', 10) || 15);

// Configuração efetiva da conexão, com os padrões do ambiente local.
// Fica exportada para o log de subida mostrar o que está sendo usado de
// verdade (antes o log imprimia "undefined" quando não havia .env).
export const CONFIG_BANCO = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3307', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'musicgalaxy',
};

const pool = mysql.createPool({
  host: CONFIG_BANCO.host,
  port: CONFIG_BANCO.port,
  user: CONFIG_BANCO.user,
  password: CONFIG_BANCO.password,
  database: CONFIG_BANCO.database,
  waitForConnections: true,
  connectionLimit: limiteConexoes, // Máximo de conexões simultâneas no pool
  queueLimit: 0,                   // Sem limite de fila de espera por conexão
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  charset: 'utf8mb4',
  timezone: 'local',
});

// Evita queda silenciosa do processo por erro em conexão ociosa do pool.
pool.on('connection', (connection) => {
  connection.on('error', (err) => {
    console.error('[DB] Erro em conexão do pool MariaDB:', err.message);
  });
});

// Verifica se a conexão com o banco está funcionando ao iniciar o servidor.
export async function testarConexaoBanco(): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
    console.log('[DB] Conexão com MariaDB estabelecida com sucesso.');
  } finally {
    conn.release();
  }
}

export default pool;
