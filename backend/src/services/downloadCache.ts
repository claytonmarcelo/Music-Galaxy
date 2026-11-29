// Cache de Downloads — Evita processamento repetido do mesmo áudio.
// Armazena arquivos MP3 e FLAC já processados em um diretório PERMANENTE
// (backend/cache/audio). O set() MOVE o arquivo para o cache e devolve o
// caminho definitivo — assim o chamador pode apagar apenas os temporários,
// sem quebrar a entrada recém-criada (correção do ciclo set/unlink).
//
// Em produção, aplica limite máximo em disco (DOWNLOAD_CACHE_MAX_MB) com
// remoção das entradas menos usadas recentemente (LRU) e grava o índice de
// forma atômica (.tmp → rename) para não corromper em reinícios.

import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

interface CacheEntry {
  filePath: string;
  format: string;
  size: number;
  createdAt: number;
  lastAccessedAt: number;
  expiresAt: number;
  // Indica se o áudio entregue é realmente sem perdas. Um FLAC gerado a
  // partir de fonte lossy continua sendo FLAC, mas NÃO é lossless.
  lossless?: boolean;
}

const MB = 1024 * 1024;
const LIMITE_PADRAO_CACHE_MB = 2048; // 2 GB padrão em disco

class DownloadCache {
  private cacheDir: string;
  private maxAge: number; // em milissegundos
  private maxBytes: number;
  private entries: Map<string, CacheEntry> = new Map();
  private limpezaAgendada: NodeJS.Timeout | null = null;
  private inicializacao: Promise<void>;

  constructor() {
    // Diretório permanente fora de temp/ — sobrevive à limpeza dos temporários
    this.cacheDir = path.join(__dirname, '../../cache/audio');
    this.maxAge = 24 * 60 * 60 * 1000; // 24 horas
    const limiteMb = Math.max(
      64,
      parseInt(process.env['DOWNLOAD_CACHE_MAX_MB'] || String(LIMITE_PADRAO_CACHE_MB), 10) ||
        LIMITE_PADRAO_CACHE_MB
    );
    this.maxBytes = limiteMb * MB;
    this.inicializacao = this.initialize();

    // Limpeza periódica de entradas expiradas (a cada hora).
    // unref() evita impedir o encerramento do processo.
    this.limpezaAgendada = setInterval(() => {
      this.clearExpired().catch((err) =>
        console.error('[DownloadCache] Erro na limpeza agendada:', err)
      );
    }, 60 * 60 * 1000);
    this.limpezaAgendada.unref();
  }

  private async initialize(): Promise<void> {
    try {
      await fs.mkdir(this.cacheDir, { recursive: true });
      await this.loadEntries();
    } catch (error) {
      console.error('[DownloadCache] Erro ao inicializar cache:', error);
    }
  }

  private getCacheKey(releaseId: number, format: string): string {
    return crypto.createHash('md5').update(`${releaseId}-${format}`).digest('hex');
  }

  private async loadEntries(): Promise<void> {
    try {
      const indexPath = path.join(this.cacheDir, 'index.json');
      const data = await fs.readFile(indexPath, 'utf-8');
      const entries = JSON.parse(data) as Record<string, CacheEntry>;

      // Limpar entradas expiradas
      const now = Date.now();
      for (const [key, entry] of Object.entries(entries)) {
        if (entry.expiresAt > now) {
          this.entries.set(key, {
            ...entry,
            lastAccessedAt: entry.lastAccessedAt ?? entry.createdAt ?? now,
          });
        } else {
          // Remover arquivo expirado
          try {
            await fs.unlink(entry.filePath);
          } catch {
            // Arquivo já não existe
          }
        }
      }
      await this.evictIfNeeded();
    } catch {
      // Índice não existe ou inválido — cache vazio
      this.entries.clear();
    }
  }

  private async saveEntries(): Promise<void> {
    try {
      const indexPath = path.join(this.cacheDir, 'index.json');
      const tempPath = `${indexPath}.${process.pid}.tmp`;
      const entriesObj = Object.fromEntries(this.entries);
      await fs.writeFile(tempPath, JSON.stringify(entriesObj), 'utf-8');
      await fs.rename(tempPath, indexPath);
    } catch (error) {
      console.error('[DownloadCache] Erro ao salvar índice:', error);
    }
  }

  // Garante que o cache em disco não ultrapasse `maxBytes`, removendo primeiro
  // os arquivos com acesso mais antigo (LRU).
  private async evictIfNeeded(): Promise<void> {
    let totalSize = 0;
    for (const entry of this.entries.values()) {
      totalSize += entry.size;
    }
    if (totalSize <= this.maxBytes) return;

    const ordenadas = Array.from(this.entries.entries()).sort(
      (a, b) => (a[1].lastAccessedAt || a[1].createdAt) - (b[1].lastAccessedAt || b[1].createdAt)
    );

    let removidas = 0;
    for (const [key, entry] of ordenadas) {
      if (totalSize <= this.maxBytes) break;
      await fs.unlink(entry.filePath).catch(() => undefined);
      this.entries.delete(key);
      totalSize -= entry.size;
      removidas++;
    }

    if (removidas > 0) {
      console.log(`[DownloadCache] Limite de disco atingido: ${removidas} entrada(s) antigas removidas.`);
      await this.saveEntries();
    }
  }

  async get(releaseId: number, format: string): Promise<CacheEntry | null> {
    await this.inicializacao;
    const key = this.getCacheKey(releaseId, format);
    const entry = this.entries.get(key);

    if (!entry) {
      return null;
    }

    // Verificar se expirou
    if (Date.now() > entry.expiresAt) {
      await this.invalidate(releaseId, format);
      return null;
    }

    // Verificar se o arquivo ainda existe
    try {
      await fs.access(entry.filePath);
      entry.lastAccessedAt = Date.now();
      return entry;
    } catch {
      // Arquivo não existe — invalidar entrada
      await this.invalidate(releaseId, format);
      return null;
    }
  }

  // Move o arquivo para o diretório permanente do cache e registra a entrada.
  // Devolve o caminho DEFINITIVO dentro do cache (ou null em falha) — o
  // chamador deve usar esse caminho para servir o cliente e pode apagar com
  // segurança qualquer arquivo temporário que tenha restado.
  async set(
    releaseId: number,
    format: string,
    filePath: string,
    lossless?: boolean
  ): Promise<string | null> {
    await this.inicializacao;
    try {
      const stats = await fs.stat(filePath);
      const key = this.getCacheKey(releaseId, format);
      const destino = path.join(this.cacheDir, `${key}.${format}`);

      // Se já existia outra entrada para a chave, remove o arquivo antigo
      const anterior = this.entries.get(key);
      if (anterior && anterior.filePath !== destino) {
        await fs.unlink(anterior.filePath).catch(() => undefined);
      }

      // rename funciona dentro do mesmo volume; senão, copia e apaga a origem
      if (path.resolve(filePath) !== path.resolve(destino)) {
        try {
          await fs.rename(filePath, destino);
        } catch {
          await fs.copyFile(filePath, destino);
          await fs.unlink(filePath).catch(() => undefined);
        }
      }

      const agora = Date.now();
      const entry: CacheEntry = {
        filePath: destino,
        format,
        size: stats.size,
        createdAt: agora,
        lastAccessedAt: agora,
        expiresAt: agora + this.maxAge,
        ...(lossless !== undefined ? { lossless } : {}),
      };

      this.entries.set(key, entry);
      await this.evictIfNeeded();
      await this.saveEntries();

      console.log(`[DownloadCache] Cache set: releaseId=${releaseId} format=${format} size=${stats.size} path=${destino}`);
      return destino;
    } catch (error) {
      console.error('[DownloadCache] Erro ao adicionar entrada:', error);
      return null;
    }
  }

  async invalidate(releaseId: number, format: string): Promise<void> {
    const key = this.getCacheKey(releaseId, format);
    const entry = this.entries.get(key);

    if (entry) {
      try {
        await fs.unlink(entry.filePath);
      } catch {
        // Arquivo já não existe
      }

      this.entries.delete(key);
      await this.saveEntries();
    }
  }

  async clearExpired(): Promise<void> {
    const now = Date.now();
    const expiredKeys: string[] = [];

    for (const [key, entry] of this.entries.entries()) {
      if (entry.expiresAt <= now) {
        expiredKeys.push(key);
        try {
          await fs.unlink(entry.filePath);
        } catch {
          // Arquivo já não existe
        }
      }
    }

    for (const key of expiredKeys) {
      this.entries.delete(key);
    }

    if (expiredKeys.length > 0) {
      await this.saveEntries();
      console.log(`[DownloadCache] Limpos ${expiredKeys.length} arquivos expirados`);
    }
  }

  async clearAll(): Promise<void> {
    for (const entry of this.entries.values()) {
      try {
        await fs.unlink(entry.filePath);
      } catch {
        // Arquivo já não existe
      }
    }

    this.entries.clear();
    await this.saveEntries();
    console.log('[DownloadCache] Cache limpo completamente');
  }

  getStats(): { entries: number; totalSize: number; maxBytes: number } {
    let totalSize = 0;
    for (const entry of this.entries.values()) {
      totalSize += entry.size;
    }

    return {
      entries: this.entries.size,
      totalSize,
      maxBytes: this.maxBytes,
    };
  }
}

// Limpa arquivos órfãos em backend/temp/audio deixados por quedas abruptas.
export async function limparTemporariosAntigos(idadeMaxMs: number = 60 * 60 * 1000): Promise<number> {
  const tempDir = path.join(__dirname, '../../temp/audio');
  let removidos = 0;
  try {
    const arquivos = await fs.readdir(tempDir);
    const limite = Date.now() - idadeMaxMs;
    for (const arquivo of arquivos) {
      const caminho = path.join(tempDir, arquivo);
      try {
        const stats = await fs.stat(caminho);
        if (stats.isFile() && stats.mtimeMs < limite) {
          await fs.unlink(caminho);
          removidos++;
        }
      } catch {
        // Ignora arquivo já removido em paralelo
      }
    }
    if (removidos > 0) {
      console.log(`[DownloadCache] Limpeza inicial removeu ${removidos} arquivo(s) temporário(s) antigo(s).`);
    }
  } catch {
    // Diretório temp/audio ainda não existe — comportamento normal
  }
  return removidos;
}

export const downloadCache = new DownloadCache();
