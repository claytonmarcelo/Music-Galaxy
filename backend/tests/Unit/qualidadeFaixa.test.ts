// Testes do módulo de qualidade da faixa (Regra 10).
//
// A regra pede música inteira, sem vinheta, em todos os estilos. Aqui ficam
// travados dois fatos puros: quais textos anunciam conteúdo incompleto e a
// partir de que duração o candidato deixa de ser vinheta.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  DURACAO_MINIMA_MUSICA_SEGUNDOS,
  duracaoIndicaVinheta,
  temMarcadorDeVinheta,
} from '../../src/services/audioSource/qualidadeFaixa';

test('reconhece marcador de prévia e vinheta, inclusive plural e sem acento', () => {
  assert.equal(temMarcadorDeVinheta('One More Time (Preview)'), true);
  assert.equal(temMarcadorDeVinheta('Faixa - Previews'), true);
  assert.equal(temMarcadorDeVinheta('Vinheta da Rádio'), true);
  assert.equal(temMarcadorDeVinheta('Jingles'), true);
  assert.equal(temMarcadorDeVinheta('Sound Effects Vol. 2'), true);
  assert.equal(temMarcadorDeVinheta('Efeito sonoro'), true);
  assert.equal(temMarcadorDeVinheta('One More Time'), false);
  assert.equal(temMarcadorDeVinheta(undefined), false);
});

test('duração desconhecida não é tratada como vinheta', () => {
  assert.equal(duracaoIndicaVinheta(undefined), false);
  assert.equal(duracaoIndicaVinheta(0), false);
  assert.equal(duracaoIndicaVinheta(Number.NaN), false);
});

test('abaixo do piso é vinheta; no piso é música inteira', () => {
  assert.equal(duracaoIndicaVinheta(DURACAO_MINIMA_MUSICA_SEGUNDOS - 1), true);
  assert.equal(duracaoIndicaVinheta(DURACAO_MINIMA_MUSICA_SEGUNDOS), false);
  assert.equal(duracaoIndicaVinheta(201), false);
});

test('não corta faixa curta quando a música pedida já é curta', () => {
  assert.equal(duracaoIndicaVinheta(10, 10), false);
  assert.equal(duracaoIndicaVinheta(10, 180), true);
});
