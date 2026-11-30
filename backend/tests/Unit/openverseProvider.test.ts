// Testes do provider Openverse (Regra 3) sem rede: a resposta da API é injetada.
//
// Fatos medidos em 30/11/2026 contra a API real, travados aqui:
//   - Openverse devolve URL direta de áudio (206 Partial Content);
//   - o Jamendo entrega a faixa inteira (mp32 = VBR, sem bitrate declarado);
//   - o Wikimedia Commons entrega arquivo completo (ogg/flac);
//   - o Freesound entrega apenas PRÉVIA de efeito sonoro — não é música (Regra 10).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { OpenverseProvider } from '../../src/services/audioSource/providers/openverseProvider';
import {
  consultasDeTitulo,
  type OpenverseResposta,
} from '../../src/services/audioSource/providers/openverseProvider';

const URL_PUBLICA = 'https://93.184.216.34/openverse/faixa.mp3';

function resposta(resultados: NonNullable<OpenverseResposta['results']>): OpenverseResposta {
  return { result_count: resultados.length, results: resultados };
}

function faixaJamendo(alteracoes: Record<string, unknown> = {}) {
  return {
    id: 'ov-1',
    title: 'Faixa Aberta',
    creator: 'Artista Aberto',
    duration: 231000,
    url: URL_PUBLICA,
    foreign_landing_url: 'https://www.jamendo.com/track/1',
    license: 'by',
    provider: 'jamendo',
    filetype: 'mp32',
    filesize: 20201861,
    category: 'music',
    ...alteracoes,
  };
}

test('aceita faixa inteira do Jamendo sem inventar bitrate', async () => {
  const provider = new OpenverseProvider(async () => resposta([faixaJamendo()]));
  const resultado = await provider.search({ artist: 'Artista Aberto', title: 'Faixa Aberta' });
  const candidato = resultado.candidates[0];

  assert.equal(resultado.status, 'SUCCESS');
  assert.equal(resultado.candidates.length, 1);
  assert.equal(candidato?.url, URL_PUBLICA);
  assert.equal(candidato?.duration, 231);
  assert.equal(candidato?.format, 'mp3');
  assert.equal(candidato?.quality, 'MP3 VBR');
  assert.equal(candidato?.bitrate, undefined);
  assert.equal(candidato?.metadata?.['license'], 'by');
});

test('descarta prévia de efeito sonoro do Freesound', async () => {
  const provider = new OpenverseProvider(async () => resposta([
    faixaJamendo({
      provider: 'freesound',
      title: 'Waves crashing',
      filetype: 'mp3',
      url: 'https://93.184.216.34/openverse/previa.mp3',
    }),
  ]));
  const resultado = await provider.search({ artist: 'Artista Aberto', title: 'Faixa Aberta' });

  assert.equal(resultado.status, 'SUCCESS');
  assert.equal(resultado.candidates.length, 0);
});

test('descarta vinheta curta pela duração', async () => {
  const provider = new OpenverseProvider(async () => resposta([
    faixaJamendo({ duration: 12000, title: 'Vinheta de abertura' }),
  ]));
  const resultado = await provider.search({ artist: 'Artista Aberto', title: 'Faixa Aberta' });

  assert.equal(resultado.candidates.length, 0);
});

test('descarta áudio fora da categoria music', async () => {
  const provider = new OpenverseProvider(async () => resposta([
    faixaJamendo({ category: 'sound_effect' }),
  ]));
  const resultado = await provider.search({ artist: 'Artista Aberto', title: 'Faixa Aberta' });

  assert.equal(resultado.candidates.length, 0);
});

test('aceita Wikimedia Commons, que não declara categoria', async () => {
  const provider = new OpenverseProvider(async () => resposta([
    faixaJamendo({
      provider: 'wikimedia_audio',
      category: null,
      filetype: 'ogg',
      title: 'Beethoven Moonlight 1st movement',
      duration: 359615,
      url: 'https://93.184.216.34/commons/beethoven.ogg',
    }),
  ]));
  const resultado = await provider.search({
    artist: 'Ludwig van Beethoven',
    title: 'Moonlight Sonata',
  });
  const candidato = resultado.candidates[0];

  assert.equal(resultado.candidates.length, 1);
  assert.equal(candidato?.format, 'ogg');
  assert.equal(candidato?.quality, 'OGG Vorbis');
});

test('descarta resultado sem criador ou sem URL', async () => {
  const provider = new OpenverseProvider(async () => resposta([
    faixaJamendo({ creator: '' }),
    faixaJamendo({ url: undefined }),
  ]));
  const resultado = await provider.search({ artist: 'Artista Aberto', title: 'Faixa Aberta' });

  assert.equal(resultado.candidates.length, 0);
});

test('URL de plataforma proibida não vira candidato (Regra 3)', async () => {
  const provider = new OpenverseProvider(async () => resposta([
    faixaJamendo({ url: 'https://open.spotify.com/track/abc' }),
  ]));
  const resultado = await provider.search({ artist: 'Artista Aberto', title: 'Faixa Aberta' });

  assert.equal(resultado.candidates.length, 0);
});

test('resposta 429 do Openverse é RATE_LIMITED, não lista vazia silenciosa', async () => {
  const provider = new OpenverseProvider(async () => {
    throw Object.assign(new Error('Request failed with status code 429'), {
      isAxiosError: true,
      response: { status: 429 },
    });
  });
  const resultado = await provider.search({ artist: 'Artista Aberto', title: 'Faixa Aberta' });

  assert.equal(resultado.status, 'RATE_LIMITED');
  assert.equal(resultado.candidates.length, 0);
});

test('getDownloadInfo bloqueia plataforma e reconhece flac do Commons', async () => {
  const provider = new OpenverseProvider(async () => resposta([]));

  const plataforma = await provider.getDownloadInfo('https://open.spotify.com/track/abc');
  assert.equal(plataforma, null);

  const flac = await provider.getDownloadInfo('https://93.184.216.34/commons/faixa.flac');
  assert.deepEqual(flac, { url: 'https://93.184.216.34/commons/faixa.flac', format: 'flac' });
});

// --- Consulta: título puro, com recuo só quando não acha nada --------------
// Medido em 30/11/2026: o `q` do Openverse exige todas as palavras. Juntar
// artista e título zerava tudo ("Daniel Bautista Moonlight Sonata" → 0 contra
// 16 de "Moonlight Sonata"), e o parêntese longo também zerava.

test('consulta parte do título puro e recua para a versão sem parênteses', () => {
  const consultas = consultasDeTitulo(
    'Gesangvoll, mit innigster Empfindung (Andante molto cantabile ed espressivo)'
  );

  assert.equal(consultas[0], 'Gesangvoll, mit innigster Empfindung (Andante molto cantabile ed espressivo)');
  assert.ok(consultas.includes('Gesangvoll, mit innigster Empfindung'));
});

test('consulta curta não é repetida para título simples', () => {
  assert.deepEqual(consultasDeTitulo('Bohemian Rhapsody'), ['Bohemian Rhapsody']);
  assert.deepEqual(consultasDeTitulo('A Night at the Opera'), ['A Night at the Opera']);
});

test('a consulta não junta artista e título', async () => {
  const consultas: string[] = [];
  const provider = new OpenverseProvider(async (url) => {
    consultas.push(new URL(url).searchParams.get('q') ?? '');
    return resposta([]);
  });

  await provider.search({ artist: 'Queen', title: 'Bohemian Rhapsody' });

  assert.deepEqual(consultas, ['Bohemian Rhapsody']);
});

test('recua para o título sem parênteses quando o título inteiro não acha nada', async () => {
  const consultas: string[] = [];
  const provider = new OpenverseProvider(async (url) => {
    const q = new URL(url).searchParams.get('q') ?? '';
    consultas.push(q);
    if (q.includes('(')) return resposta([]);
    return resposta([faixaJamendo({
      title: 'Gesangvoll, mit innigster Empfindung',
      duration: 933000,
      url: 'https://93.184.216.34/openverse/gesangvoll.mp3',
    })]);
  });

  const resultado = await provider.search({
    artist: 'Marco Tezza',
    title: 'Gesangvoll, mit innigster Empfindung (Andante molto cantabile ed espressivo)',
  });

  assert.equal(consultas.length, 2);
  assert.equal(resultado.candidates.length, 1);
});
