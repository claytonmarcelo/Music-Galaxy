// Ponto de entrada do servidor Music Galaxy Backend.
// Carrega o ambiente, valida a configuração essencial, testa o banco,
// agenda manutenções periódicas e garante encerramento gracioso.
// Regra 3: áudio servido pela API vem apenas de sites abertos.

import dotenv from 'dotenv';
import type { Server } from 'http';

import { criarApp, marcarServidorEncerrando } from './app';
import pool, { CONFIG_BANCO, testarConexaoBanco } from './config/database';
import {
  provedorDisponivel,
  tokenEmDemonstracao,
} from './services/recognition/recognitionService';
import { iniciarPreenchimentoDeCapas } from './services/covers/coverResolver';
import { limparTemporariosAntigos } from './services/downloadCache';
import { limparCacheExpirado } from './services/cache/externalApiCache';

dotenv.config();

const app = criarApp();

function validarAmbiente(): string[] {
  const avisos: string[] = [];
  const porta = parseInt(process.env['PORT'] || '3001', 10);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
    throw new Error(`PORT inválida: ${process.env['PORT']}`);
  }

  for (const chave of [
    'RATE_LIMIT_WINDOW_MS',
    'RATE_LIMIT_MAX_REQUESTS',
    'RECOGNITION_RATE_LIMIT_WINDOW_MS',
    'RECOGNITION_RATE_LIMIT_MAX_REQUESTS',
  ]) {
    const valor = process.env[chave];
    if (valor !== undefined && (!Number.isFinite(Number(valor)) || Number(valor) <= 0)) {
      throw new Error(`${chave} inválida: ${valor}`);
    }
  }

  if (process.env['NODE_ENV'] === 'production') {
    if (!process.env['CORS_ORIGIN']) {
      avisos.push('CORS_ORIGIN não definida em produção: nenhuma origem de navegador será aceita.');
    }
    if (!process.env['DB_PASSWORD']) {
      avisos.push('DB_PASSWORD vazia em produção — use uma senha para o MariaDB.');
    }
    if (!process.env['ADMIN_API_KEY']) {
      avisos.push('ADMIN_API_KEY não definida em produção — rotas administrativas ficarão desabilitadas.');
    }
  }

  return avisos;
}

function registrarEncerramentoGracioso(servidor: Server): void {
  let encerrando = false;

  const encerrar = async (sinal: string): Promise<void> => {
    if (encerrando) return;
    encerrando = true;
    marcarServidorEncerrando();
    console.log(`[SERVER] Sinal ${sinal} recebido. Encerrando conexões com segurança...`);

    const forcarSaida = setTimeout(() => {
      console.error('[SERVER] Tempo limite de encerramento atingido. Forçando saída.');
      process.exit(1);
    }, 10_000);
    forcarSaida.unref();

    await new Promise<void>((resolve) => {
      servidor.close((err) => {
        if (err) {
          console.error('[SERVER] Erro ao fechar servidor HTTP:', err.message);
        }
        resolve();
      });
    });

    try {
      await pool.end();
      console.log('[DB] Pool MariaDB encerrado.');
    } catch (err) {
      console.error('[DB] Erro ao encerrar pool MariaDB:', err);
    }

    clearTimeout(forcarSaida);
    process.exit(0);
  };

  process.on('SIGTERM', () => void encerrar('SIGTERM'));
  process.on('SIGINT', () => void encerrar('SIGINT'));
}

process.on('unhandledRejection', (motivo) => {
  console.error('[SERVER] Rejeição assíncrona não tratada:', motivo);
});

process.on('uncaughtException', (erro) => {
  console.error('[SERVER] Exceção não capturada:', erro);
});

async function iniciar(): Promise<void> {
  try {
    const avisos = validarAmbiente();
    avisos.forEach((aviso) => console.warn(`[SERVER] Aviso: ${aviso}`));

    await testarConexaoBanco();
    await limparTemporariosAntigos();

    // Limpeza periódica do cache de API externa no MariaDB (a cada 6 horas).
    const intervaloCache = setInterval(() => {
      void limparCacheExpirado().catch((err) => {
        console.warn('[CACHE] Falha ao limpar cache expirado:', err);
      });
    }, 6 * 60 * 60 * 1000);
    intervaloCache.unref();

    // Regra 1: busca em segundo plano a capa oficial das versões que o
    // aplicativo exibe e ainda estão sem imagem. Não bloqueia a subida.
    iniciarPreenchimentoDeCapas();

    const porta = parseInt(process.env['PORT'] || '3001', 10);
    const servidor = app.listen(porta, '0.0.0.0', () => {
      console.log(`[SERVER] Music Galaxy API rodando em http://0.0.0.0:${porta}`);
      console.log(`[SERVER] Acesso local: http://localhost:${porta}`);
      console.log(`[SERVER] Ambiente: ${process.env['NODE_ENV'] || 'development'}`);
      console.log(`[SERVER] Banco: ${CONFIG_BANCO.host}:${CONFIG_BANCO.port}/${CONFIG_BANCO.database}`);

      // Estado do reconhecimento sonoro na subida: o aplicativo funciona sem
      // nenhuma configuração (token público de demonstração). O dono vê aqui
      // se já existe credencial própria; a credencial nunca é impressa.
      if (!provedorDisponivel()) {
        console.warn(
          '[RECOGNITION] Provedor desligado: AUDD_TOKEN vazio e AUDD_DEMO_MODE=off.'
        );
      } else if (tokenEmDemonstracao()) {
        console.log(
          '[RECOGNITION] Pronto — modo de demonstração (nenhuma configuração necessária).'
        );
      } else {
        console.log('[RECOGNITION] Pronto — credencial própria configurada.');
      }
    });

    registrarEncerramentoGracioso(servidor);
  } catch (err) {
    console.error('[SERVER] Falha ao iniciar — verifique a conexão com o banco:', err);
    process.exit(1);
  }
}

void iniciar();

export default app;
