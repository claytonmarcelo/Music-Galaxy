// Testes do provider Jamendo (Regra 3) sem rede: a resposta da API é injetada.
// Dois fatos verificados na documentação oficial da API v3 ficam travados aqui:
//   - `audiodownload_allowed = false` proíbe oferecer o arquivo;
//   - `mp32` é VBR ("good quality"), não 320 kbps — atribuir 320 seria inventar
//     uma taxa que o arquivo não declara e que o medidor real vai corrigir depois.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { JamendoProvider } from '../../src/services/audioSource/providers/jamendoProvider';
import type { JamendoResponse } from '../../src/services/audioSource/providers/jamendoProvider';

const URL_PUBLICA = 'https://93.184.216.34/jamendo/faixa.mp3';

function respostaComPermissao(permitido: boolean): JamendoResponse {
  return {
    headers: { status: 'success', code: 0, error_message: '' },
    results: [
      {
        id: '123',
        name: 'Faixa Aberta',
        artist_name: 'Artista Aberto',
        album_name: 'Álbum Aberto',
        duration: 180,
        audio: URL_PUBLICA,
        audiodownload: URL_PUBLICA,
        audiodownload_allowed: permitido,
        license_ccurl: 'https://creativecommons.org/licenses/by/4.0/',
      },
    ],
  };
}

test('Jamendo não inventa bitrate: mp32 é VBR e a taxa real vem do arquivo', async () => {
  const chaveAnterior = process.env['JAMENDO_CLIENT_ID'];
  process.env['JAMENDO_CLIENT_ID'] = 'cliente-de-teste';
  try {
    const provider = new JamendoProvider(async () => respostaComPermissao(true));
    const resultado = await provider.search({ artist: 'Artista Aberto', title: 'Faixa Aberta' });
    const candidato = resultado.candidates[0];

    assert.equal(resultado.status, 'SUCCESS');
    assert.equal(resultado.candidates.length, 1);
    assert.equal(candidato?.quality, 'MP3 VBR');
    assert.equal(candidato?.bitrate, undefined);
    assert.equal(candidato?.url, URL_PUBLICA);
  } finally {
    if (chaveAnterior === undefined) delete process.env['JAMENDO_CLIENT_ID'];
    else process.env['JAMENDO_CLIENT_ID'] = chaveAnterior;
  }
});

test('faixa sem autorização de download não vira candidato', async () => {
  const chaveAnterior = process.env['JAMENDO_CLIENT_ID'];
  process.env['JAMENDO_CLIENT_ID'] = 'cliente-de-teste';
  try {
    const provider = new JamendoProvider(async () => respostaComPermissao(false));
    const resultado = await provider.search({ artist: 'Artista Aberto', title: 'Faixa Aberta' });

    assert.equal(resultado.status, 'SUCCESS');
    assert.equal(resultado.candidates.length, 0);
  } finally {
    if (chaveAnterior === undefined) delete process.env['JAMENDO_CLIENT_ID'];
    else process.env['JAMENDO_CLIENT_ID'] = chaveAnterior;
  }
});

test('sem client_id o provider não consulta nada nem gera erro', async () => {
  const chaveAnterior = process.env['JAMENDO_CLIENT_ID'];
  delete process.env['JAMENDO_CLIENT_ID'];
  let consultou = false;
  try {
    const provider = new JamendoProvider(async () => {
      consultou = true;
      return respostaComPermissao(true);
    });
    const resultado = await provider.search({ artist: 'Artista Aberto', title: 'Faixa Aberta' });

    assert.equal(resultado.status, 'SUCCESS');
    assert.equal(resultado.candidates.length, 0);
    assert.equal(resultado.durationMs, 0);
    assert.equal(consultou, false);
  } finally {
    if (chaveAnterior === undefined) delete process.env['JAMENDO_CLIENT_ID'];
    else process.env['JAMENDO_CLIENT_ID'] = chaveAnterior;
  }
});
