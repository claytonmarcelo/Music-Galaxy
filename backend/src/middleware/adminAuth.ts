// Middleware opcional de proteção para rotas administrativas/internas.
// Quando ADMIN_API_KEY está definida no ambiente, exige o segredo no
// cabeçalho `Authorization: Bearer <chave>` ou `X-Admin-Key: <chave>`.
// Em desenvolvimento sem chave definida, mantém o acesso livre para testes
// e uso local. Em produção sem chave, recusa acesso externo por padrão.

import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

function comparacaoSegura(recebida: string, esperada: string): boolean {
  const bufA = Buffer.from(recebida, 'utf8');
  const bufB = Buffer.from(esperada, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function exigirChaveAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const chaveEsperada = (process.env['ADMIN_API_KEY'] || '').trim();

  if (!chaveEsperada) {
    if (process.env['NODE_ENV'] === 'production') {
      res.status(503).json({
        success: false,
        error: 'Rota administrativa desabilitada: configure ADMIN_API_KEY no servidor.',
      });
      return;
    }
    next();
    return;
  }

  const authHeader = req.get('authorization') || '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const headerKey = (req.get('x-admin-key') || '').trim();
  const chaveRecebida = bearer || headerKey;

  if (!chaveRecebida || !comparacaoSegura(chaveRecebida, chaveEsperada)) {
    res.status(401).json({
      success: false,
      error: 'Acesso administrativo não autorizado.',
    });
    return;
  }

  next();
}
