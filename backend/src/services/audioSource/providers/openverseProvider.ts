// Openverse Provider — acervo aberto global, sem chave (Regra 3).
//
// A API pública do Openverse (api.openverse.org) indexa áudio Creative Commons
// do mundo inteiro. Medido em 30/11/2026 com resposta real:
//   - Jamendo: faixa completa (ex.: 231 s / 20,2 MB), download com `206`;
//   - Wikimedia Commons: arquivo completo (ogg/flac), download com `206`;
//   - Freesound: apenas PRÉVIA de efeito sonoro — descartado pela Regra 10.
// Sem credencial. Limite anônimo medido nos cabeçalhos: 100 req/min e
// 1.000 req/dia. O cache de descoberta do SourceOrchestrator (30 min para
// negativo, 1 h para positivo) mantém o consumo dentro disso.
//
// Regra 10: só entra música inteira. Efeito sonoro/prévia fica de fora, o piso
// de duração corta vinheta e o título com marcador de vinheta é descartado.

import axios from 'axios';
import { BaseAudioSourceProvider } from '../baseProvider';
import {
  AudioIdentity,
  SearchResult,
  AudioCandidate,
  ProviderTimeouts,
} from '../types';
import { USER_AGENT, auditarUrl, criarAgentesSeguros, criarBeforeRedirect } from '../webAudio';
import { agendarChamada } from '../../rateLimiting/rateLimiter';
import { duracaoIndicaVinheta } from '../qualidadeFaixa';

const URL_OPENVERSE_AUDIO = 'https://api.openverse.org/v1/audio/';
const AGENTES_SEGUROS = criarAgentesSeguros();

// Teto de resultados por consulta. A API anônima devolveu 20 com page_size=20;
// page_size maior (50) respondeu 401, então 20 é o valor seguro.
const RESULTADOS_POR_CONSULTA = 20;

// Provedores cujo `url` é prévia, não a música inteira. O Freesound entrega
// prévia de efeito sonoro; a música completa exige a API dele com chave.
const PROVEDORES_DE_PREVIA = new Set(['freesound']);

// Palavras que não ajudam a achar a faixa e podem zerar a consulta.
const PALAVRAS_VAZIAS = new Set([
  'the', 'a', 'an', 'o', 'a', 'os', 'as', 'de', 'da', 'do', 'das', 'dos',
  'e', 'y', 'and', 'of', 'in', 'no', 'na', 'em', 'para', 'to', 'por', 'with',
]);

// Consultas para um título, da mais fiel para a mais larga.
//
// Medido em 30/11/2026: o `q` do Openverse exige TODAS as palavras (é um AND),
// então "Gesangvoll, mit innigster Empfindung (Andante molto cantabile ed
// espressivo)" devolvia 0 e "Gesangvoll" achava as duas gravações. O primeiro
// termo é sempre o título inteiro; os seguintes só rodam quando ele não acha
// nada, para não gastar requisição do limite anônimo à toa.
export function consultasDeTitulo(titulo: string): string[] {
  const original = titulo.trim();
  const semParenteses = original
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const palavras = semParenteses
    .split(/[\s\-–—,;:.!?/]+/)
    .map((palavra) => palavra.replace(/^["'“”‘’]+|["'“”‘’]+$/g, ''))
    .filter((palavra) => palavra.length >= 2 && !PALAVRAS_VAZIAS.has(palavra.toLowerCase()));

  const lista = [original, semParenteses];
  if (palavras.length > 5) lista.push(palavras.slice(0, 4).join(' '));

  return [...new Set(lista.filter((consulta) => consulta.length > 0))];
}

interface OpenverseAudioResultado {
  id?: string;
  title?: string;
  creator?: string;
  duration?: number; // milissegundos
  url?: string;
  foreign_landing_url?: string;
  license?: string;
  provider?: string;
  filetype?: string;
  filesize?: number;
  category?: string;
}

export interface OpenverseResposta {
  result_count?: number;
  results?: OpenverseAudioResultado[];
}

export class OpenverseProvider extends BaseAudioSourceProvider {
  readonly providerId = 'openverse';
  readonly timeouts: ProviderTimeouts = {
    search: 15000,
    metadata: 8000,
    download: 300000,
  };

  // Camada HTTP injetável: os testes devolvem a resposta sem rede.
  private readonly requisitar: (url: string) => Promise<OpenverseResposta>;

  constructor(requisitar?: (url: string) => Promise<OpenverseResposta>) {
    super();
    this.requisitar = requisitar ?? ((url) => this.buscarNaApi(url));
  }

  private async buscarNaApi(url: string): Promise<OpenverseResposta> {
    const resposta = await axios.get<OpenverseResposta>(url, {
      timeout: this.timeouts.search,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
      maxRedirects: 2,
      beforeRedirect: criarBeforeRedirect(),
      ...AGENTES_SEGUROS,
    });
    return resposta.data;
  }

  // Converte o tipo declarado pelo Openverse no formato do arquivo.
  private formatoDe(filetype?: string): string | undefined {
    const tipo = (filetype ?? '').toLowerCase();
    if (!tipo) return undefined;
    if (tipo === 'mp32' || tipo === 'mp3') return 'mp3';
    return tipo;
  }

  // Rótulo de qualidade honesto: não inventa bitrate. O número real é lido do
  // arquivo no pipeline de download.
  private qualidadeDe(filetype?: string): string | undefined {
    const tipo = (filetype ?? '').toLowerCase();
    if (tipo === 'flac') return 'FLAC';
    if (tipo === 'wav') return 'WAV';
    if (tipo === 'ogg') return 'OGG Vorbis';
    if (tipo === 'mp32' || tipo === 'mp3') return 'MP3 VBR';
    return undefined;
  }

  async search(identity: AudioIdentity): Promise<SearchResult> {
    const inicio = Date.now();
    const titulo = identity.title?.trim();

    if (!titulo) {
      return { providerId: this.providerId, candidates: [], status: 'SUCCESS', durationMs: 0 };
    }

    try {
      await agendarChamada('Openverse');

      // Só o título entra na consulta: medido em 30/11/2026, juntar artista e
      // título zera o resultado ("Daniel Bautista Moonlight Sonata" → 0, contra
      // 16 de "Moonlight Sonata"). O artista continua sendo exigido depois pelo
      // ExactMatchEngine, então a consulta larga não vira resultado errado.
      const resultados: OpenverseAudioResultado[] = [];
      let consultaUsada = titulo;

      for (const consulta of consultasDeTitulo(titulo)) {
        const params = new URLSearchParams({
          q: consulta,
          page_size: String(RESULTADOS_POR_CONSULTA),
        });

        const dados = await this.requisitar(`${URL_OPENVERSE_AUDIO}?${params.toString()}`);
        const encontrados = Array.isArray(dados.results) ? dados.results : [];
        consultaUsada = consulta;

        if (encontrados.length > 0) {
          resultados.push(...encontrados);
          break;
        }
      }

      const candidatos: AudioCandidate[] = [];

      for (const item of resultados) {
        const urlAudio = item.url?.trim();
        const tituloItem = item.title?.trim();
        const artista = item.creator?.trim();
        if (!urlAudio || !tituloItem || !artista) continue;

        // Prévia de efeito sonoro não é música inteira (Regra 10).
        if (PROVEDORES_DE_PREVIA.has((item.provider ?? '').toLowerCase())) continue;
        // Categoria declarada fora da música é descartada. Categoria ausente
        // (Wikimedia Commons, por exemplo) é aceita: medido em 30/11/2026, o
        // filtro `category=music` na consulta escondia o acervo do Commons.
        const categoria = (item.category ?? '').toLowerCase();
        if (categoria && categoria !== 'music') continue;

        const duracaoSegundos =
          typeof item.duration === 'number' && item.duration > 0
            ? item.duration / 1000
            : undefined;

        // Vinheta: duração curta não entra (Regra 10). O marcador textual no
        // título é julgado depois pelo ExactMatchEngine, que só olha o que
        // sobra do título pedido — assim um "Jingle Bells" de verdade passa.
        if (duracaoIndicaVinheta(duracaoSegundos, identity.duration)) continue;

        // Toda URL visitada passa pelo guard da Regra 3 (anti-SSRF + plataformas).
        const guard = await auditarUrl(urlAudio);
        if (!guard.ok) continue;

        candidatos.push({
          providerId: this.providerId,
          sourceId: urlAudio,
          artist: artista,
          title: tituloItem,
          duration: duracaoSegundos,
          url: urlAudio,
          downloadUrl: urlAudio,
          streamUrl: urlAudio,
          format: this.formatoDe(item.filetype),
          quality: this.qualidadeDe(item.filetype),
          // Sem bitrate inventado: o pipeline mede o arquivo real.
          metadata: {
            sourcePageUrl: item.foreign_landing_url,
            license: item.license,
            openverseProvider: item.provider,
            filetype: item.filetype,
            filesize: item.filesize,
            consulta: consultaUsada,
          },
        });
      }

      console.log(
        `[OpenverseProvider] "${consultaUsada}": ${resultados.length} resultado(s), ` +
        `${candidatos.length} música(s) inteira(s) aceita(s)`
      );

      return {
        providerId: this.providerId,
        candidates: candidatos,
        status: 'SUCCESS',
        durationMs: Date.now() - inicio,
      };
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : 'Erro ao consultar Openverse';
      const status: SearchResult['status'] =
        axios.isAxiosError(erro) && erro.response?.status === 429
          ? 'RATE_LIMITED'
          : mensagem.toLowerCase().includes('timeout')
            ? 'TIMEOUT'
            : 'FAILED';

      console.error(`[OpenverseProvider] Consulta falhou: ${mensagem}`);
      return {
        providerId: this.providerId,
        candidates: [],
        status,
        error: mensagem,
        durationMs: Date.now() - inicio,
      };
    }
  }

  async getMetadata(_candidateId: string): Promise<AudioCandidate | null> {
    return null;
  }

  async getDownloadInfo(candidateId: string): Promise<{ url: string; format: string } | null> {
    if (!/^https?:\/\//i.test(candidateId)) return null;
    const guard = await auditarUrl(candidateId);
    if (!guard.ok) return null;

    // O Jamendo entrega `?format=mp32`; o Commons entrega extensão no caminho.
    const formato = /[?&]format=mp3/i.test(candidateId) || /\.mp3(\?|$)/i.test(candidateId)
      ? 'mp3'
      : /\.flac(\?|$)/i.test(candidateId)
        ? 'flac'
        : /\.ogg(\?|$)/i.test(candidateId)
          ? 'ogg'
          : /\.wav(\?|$)/i.test(candidateId)
            ? 'wav'
            : 'mp3';

    return { url: candidateId, format: formato };
  }

  async checkAvailability(candidateId: string): Promise<boolean> {
    const info = await this.getDownloadInfo(candidateId);
    return info !== null;
  }
}
