// A fila de resolução de áudio não pode ficar girando em círculo: cada
// atualização leve da tela consulta as pendentes e as reenfileira. Sem um
// intervalo, as mesmas faixas sem fonte eram tentadas de 10 em 10 segundos
// para sempre (medido em 29/11/2026 com "Queen").

import assert from 'node:assert/strict';
import test from 'node:test';

import { tentativaExpirou } from '../../src/controllers/searchController';

const TRINTA_MINUTOS = 30 * 60 * 1000;

test('faixa nunca tentada entra na fila na primeira atualização', () => {
  assert.equal(tentativaExpirou(undefined, 1_000_000), true);
});

test('faixa tentada agora não volta na atualização seguinte', () => {
  const agora = 1_000_000;
  assert.equal(tentativaExpirou(agora, agora + 10_000), false);
  assert.equal(tentativaExpirou(agora, agora + 60_000), false);
});

test('faixa volta a ser tentada quando expira o cache negativo', () => {
  const agora = 1_000_000;
  assert.equal(tentativaExpirou(agora, agora + TRINTA_MINUTOS - 1), false);
  assert.equal(tentativaExpirou(agora, agora + TRINTA_MINUTOS), true);
  assert.equal(tentativaExpirou(agora, agora + TRINTA_MINUTOS * 2), true);
});
