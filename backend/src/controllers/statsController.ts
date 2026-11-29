// Controller de estatísticas públicas do catálogo Music Galaxy.
// Endpoint GET /api/stats — resume cobertura do acervo e fontes ativas.

import { Request, Response, NextFunction } from 'express';
import { RowDataPacket } from 'mysql2';
import pool from '../config/database';
import { downloadCache } from '../services/downloadCache';

export async function obterEstatisticasCatalogo(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [totaisRows] = await pool.execute<RowDataPacket[]>(
      `SELECT
         (SELECT COUNT(*) FROM artists) AS total_artists,
         (SELECT COUNT(*) FROM works) AS total_works,
         (SELECT COUNT(*) FROM releases) AS total_releases,
         (SELECT COUNT(*) FROM releases WHERE audio_source_url IS NOT NULL) AS releases_with_audio,
         (SELECT COUNT(*) FROM releases WHERE audio_source_url IS NOT NULL AND cover_url IS NOT NULL) AS releases_with_cover,
         (SELECT COUNT(*) FROM release_types) AS release_types_count`
    );

    const [porCategoriaRows] = await pool.execute<RowDataPacket[]>(
      `SELECT rt.category, COUNT(*) AS total
         FROM releases r
         JOIN release_types rt ON rt.id = r.release_type_id
        WHERE r.audio_source_url IS NOT NULL
        GROUP BY rt.category`
    );

    // A lista de fontes vem do que realmente está gravado no acervo. Uma lista
    // fixa faria o painel anunciar provedores que nunca entregaram áudio.
    const [provedoresRows] = await pool.execute<RowDataPacket[]>(
      `SELECT DISTINCT audio_source_provider
         FROM releases
        WHERE audio_source_url IS NOT NULL AND audio_source_provider IS NOT NULL
        ORDER BY audio_source_provider`
    );

    const linha = totaisRows[0] ?? {};
    const porCategoria: Record<string, number> = {
      release_format: 0,
      mix_edit: 0,
      instrumental: 0,
      playback: 0,
    };
    for (const item of porCategoriaRows) {
      const cat = String(item['category'] ?? '');
      if (cat in porCategoria) {
        porCategoria[cat] = Number(item['total'] ?? 0);
      }
    }

    const provedoresAudio = provedoresRows
      .map((linha) => String(linha['audio_source_provider'] ?? '').trim())
      .filter((nome) => nome.length > 0);

    res.json({
      success: true,
      data: {
        total_artists:       Number(linha['total_artists'] ?? 0),
        total_works:         Number(linha['total_works'] ?? 0),
        total_releases:      Number(linha['total_releases'] ?? 0),
        releases_with_audio: Number(linha['releases_with_audio'] ?? 0),
        releases_with_cover: Number(linha['releases_with_cover'] ?? 0),
        release_types_count: Number(linha['release_types_count'] ?? 0),
        categories_with_audio: porCategoria,
        audio_providers:     provedoresAudio,
        cache:               downloadCache.getStats(),
      },
    });
  } catch (err) {
    next(err);
  }
}
