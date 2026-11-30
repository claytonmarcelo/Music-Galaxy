// Aplicação Express do Music Galaxy.
// Separada do ponto de entrada (index.ts) para que os testes de integração
// possam montar a aplicação em uma porta efêmera sem iniciar o servidor real
// nem duplicar o registro de rotas e middlewares.

import express, { Express, Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';


import rateLimit from 'express-rate-limit';

import routes from './routes';
import pool from './config/database';
import { downloadCache } from './services/downloadCache';
import { middlewareErros } from './middleware/errorHandler';
import { criarLimiteReconhecimento } from './middleware/limiteReconhecimento';

let encerrandoServidor = false;

export function marcarServidorEncerrando(): void {
  encerrandoServidor = true;
}

export function servidorEstaEncerrando(): boolean {
  return encerrandoServidor;
}

function configurarTrustProxy(app: Express): void {
  const valor = (process.env['TRUST_PROXY'] || '').trim();
  if (!valor) {
    if (process.env['NODE_ENV'] === 'production') {
      app.set('trust proxy', 1);
    }
    return;
  }
  if (valor === 'true') {
    app.set('trust proxy', 1);
  } else if (valor === 'false') {
    app.set('trust proxy', false);
  } else if (/^\d+$/.test(valor)) {
    app.set('trust proxy', parseInt(valor, 10));
  } else {
    app.set('trust proxy', valor);
  }
}

function middlewareRequestId(req: Request, res: Response, next: NextFunction): void {
  const recebido = req.get('x-request-id');
  const id = recebido && /^[a-zA-Z0-9_-]{8,64}$/.test(recebido) ? recebido : randomUUID();
  res.setHeader('X-Request-Id', id);
  next();
}

// ============================================================
// Configuração de CORS
// ============================================================
// Em desenvolvimento aceita qualquer origem para facilitar o Expo web e o
// Expo Go no celular. Em produção, somente as origens de CORS_ORIGIN.
function origemPermitida(origin: string | undefined): boolean {
  if (!origin) return true; // apps nativos, curl e testes não enviam Origin
  if (process.env['NODE_ENV'] !== 'production') return true;

  const permitidas = (process.env['CORS_ORIGIN'] || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  // Sem lista configurada em produção, nega qualquer origem de navegador.
  return permitidas.includes(origin);
}

// ============================================================
// Fábrica da aplicação
// ============================================================
export function criarApp(): Express {
  const app = express();

  configurarTrustProxy(app);
  app.use(middlewareRequestId);

  app.use(compression());
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));

  app.use(cors({
    origin: (origin, callback) => {
      if (origemPermitida(origin)) return callback(null, true);
      return callback(new Error(`Origem não permitida: ${origin}`));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  }));

  // O reconhecimento sonoro recebe uma amostra de áudio em base64 — o limite
  // padrão de 10kb não serviria. Este parser é registrado ANTES do parser
  // geral: o body-parser marca o corpo como já lido (`req._body`) e o parser
  // geral o ignora, evitando o erro 413 em rotas normais.
  //
  // O limite de requisições da rota vem ANTES do parser: recusar a tentativa
  // antes de receber e decodificar o corpo inteiro da amostra evita trabalho
  // desperdiçado e pressão de memória quando o limite é atingido.
  app.use('/api/recognize', criarLimiteReconhecimento());
  app.use('/api/recognize', express.json({ limit: '3mb' }));

  // Corpo pequeno: a API só recebe termos de busca e URLs de fonte.
  app.use(express.json({ limit: '10kb' }));
  app.use(express.urlencoded({ extended: true, limit: '10kb' }));

  // Rate limit geral — configurável por ambiente.
  const limiteGeral = rateLimit({
    windowMs: parseInt(process.env['RATE_LIMIT_WINDOW_MS'] || '900000', 10),
    max:      parseInt(process.env['RATE_LIMIT_MAX_REQUESTS'] || '100', 10),
    standardHeaders: true,
    legacyHeaders:   false,
    message: {
      success: false,
      error: 'Muitas requisições. Tente novamente em alguns minutos.',
    },
    // A atualização automática da busca (`leve=1`) roda a cada 10 s enquanto
    // o backend procura as fontes de áudio, até 24 tentativas por termo. Ela
    // não dispara ingestão nem escreve nada — são duas consultas ao banco.
    // Contá-la no limite geral de 100 requisições/15 min fazia o próprio
    // aplicativo ser bloqueado após poucas buscas, justamente quando a lista
    // precisava continuar se atualizando. As buscas normais (com ingestão)
    // continuam limitadas.
    skip: (req) =>
      req.method === 'GET' &&
      req.path === '/api/search' &&
      req.query['leve'] === '1',
  });
  app.use(limiteGeral);

  // Health check — não consulta o banco para continuar respondendo mesmo
  // durante uma indisponibilidade do MariaDB.
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
    });
  });

  // Sonda de prontidão — verifica se o servidor está ativo e conectado ao MariaDB.
  app.get('/health/ready', async (_req, res) => {
    if (encerrandoServidor) {
      res.status(503).json({
        status: 'shutting_down',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    try {
      const conn = await pool.getConnection();
      try {
        await conn.ping();
      } finally {
        conn.release();
      }
      res.json({
        status: 'ready',
        database: 'connected',
        uptimeSeconds: Math.round(process.uptime()),
        cache: downloadCache.getStats(),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        status: 'unavailable',
        database: 'disconnected',
        error: process.env.NODE_ENV === 'production'
          ? 'Falha na conexão com o banco'
          : err instanceof Error ? err.message : 'Falha na conexão com o banco',
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.get('/', (_req, res) => {
    res.json({
      name: 'Music Galaxy API',
      version: '1.0.0',
      description: 'API de busca musical com precisão de dados',
      // Este mapa é a vitrine da API: tem que refletir as rotas realmente
      // registradas em routes/index.ts. Ficou sete rotas atrasado (stream,
      // download, fonte de áudio, artistas, obra por década e versões recentes)
      // até 29/11/2026. O teste de integração confere a lista completa.
      endpoints: {
        busca:          'GET /api/search?q={termo}',
        buscaLeve:      'GET /api/search?q={termo}&leve=1',
        ingestao:       'POST /api/search/ingest',
        work:           'GET /api/works/:id',
        workReleases:   'GET /api/works/:id/releases',
        worksByDecade:  'GET /api/works/by-decade/{decade}',
        artist:         'GET /api/artists/:id',
        artistWorks:    'GET /api/artists/:id/works',
        release:        'GET /api/releases/:id',
        releasesByDate: 'GET /api/releases/by-date',
        releaseTypes:   'GET /api/release-types',
        stream:         'GET /api/releases/:id/stream',
        download:       'GET /api/releases/:id/download?format=mp3|flac',
        audioSource:    'POST /api/releases/:id/audio-source',
        stats:          'GET /api/stats',
        reconhecer:     'POST /api/recognize',
        versaoApp:      'GET /api/app/versao',
        health:         'GET /health',
        ready:          'GET /health/ready',
      },
    });
  });

  app.use('/api', routes);

  // Middleware de erros sempre por último.
  app.use(middlewareErros);

  return app;
}
