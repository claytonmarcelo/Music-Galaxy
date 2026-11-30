// Regra 9 — todo tipo de música, independentemente do estilo musical.
//
// O projeto não pode filtrar gênero/estilo em lugar nenhum: o termo digitado é
// a única coisa que estreita a busca. Este teste captura as URLs realmente
// montadas pelos adaptadores de metadados e falha se alguém introduzir um
// filtro de estilo (`tag:`, `genre:`, `style:` ou parâmetros equivalentes).
//
// A camada HTTP é falsa, então o teste não depende da internet nem da
// disponibilidade do MusicBrainz/Discogs.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MusicBrainzAdapter } from '../../src/services/sources/musicBrainzAdapter';
import { DiscogsAdapter } from '../../src/services/sources/discogsAdapter';

// Um filtro de estilo apareceria como campo Lucene (`tag:rock`), parâmetro de
// consulta (`&genre=rock`) ou coluna de catálogo. Qualquer um destes é proibido.
function temFiltroDeEstilo(url: string): boolean {
  const proibidos = [
    /(^|[^a-z])tag:/i,
    /(^|[^a-z])genre:/i,
    /(^|[^a-z])style:/i,
    /[?&]genre=/i,
    /[?&]style=/i,
    /[?&]tag=/i,
  ];
  return proibidos.some((padrao) => padrao.test(url));
}

// Adapter do MusicBrainz com HTTP falso. Sem artista exato e sem gravação, as
// duas consultas acontecem e as URLs ficam registradas.
function criarBrainz(urls: string[]): MusicBrainzAdapter {
  return new MusicBrainzAdapter(async (url) => {
    urls.push(url);
    if (url.includes('/artist?')) return JSON.stringify({ artists: [] });
    if (url.includes('/recording?')) return JSON.stringify({ recordings: [] });
    return JSON.stringify({ releases: [] });
  });
}

test('MusicBrainz envia o termo de qualquer estilo e não filtra gênero', async () => {
  const urls: string[] = [];
  await criarBrainz(urls).buscarPorTermo('sertanejo universitário');

  const consultas = urls.filter((u) => u.includes('/artist?') || u.includes('/recording?'));
  assert.ok(consultas.length >= 2, `esperava consulta de artista e de gravação, veio ${consultas.length}`);

  for (const url of consultas) {
    assert.equal(temFiltroDeEstilo(url), false, `filtro de estilo encontrado em: ${url}`);
    // O termo tem de chegar à fonte; a URL é percent-encoded.
    assert.match(url, /sertanejo/i);
  }
});

test('operador de filtro digitado pelo usuário não vira filtro de estilo', async () => {
  const urls: string[] = [];
  await criarBrainz(urls).buscarPorTermo('tag:gospel');

  const gravacao = urls.find((u) => u.includes('/recording?'));
  assert.ok(gravacao, 'a consulta por gravação deveria ter acontecido');

  // `montarQuery` remove os dois-pontos e procura cada palavra nos campos
  // recording/artist/release. Nada de campo `tag:`.
  assert.equal(temFiltroDeEstilo(gravacao!), false, `filtro de estilo injetado: ${gravacao}`);
  assert.match(gravacao!, /gospel/i);
});

test('Discogs envia o termo de qualquer estilo e não filtra gênero', async () => {
  const urls: string[] = [];
  const adapter = new DiscogsAdapter(async (url) => {
    urls.push(url);
    return JSON.stringify({ results: [] });
  });

  await adapter.buscarPorTermo('k-pop');

  assert.equal(urls.length, 1);
  assert.equal(temFiltroDeEstilo(urls[0]!), false, `filtro de estilo encontrado em: ${urls[0]}`);
  assert.match(urls[0]!, /k-pop/i);
  // `type=release` é o tipo de recurso do Discogs (release × master × artist),
  // não gênero musical — por isso continua permitido.
  assert.match(urls[0]!, /type=release/);
});
