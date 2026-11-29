// Jamendo Provider — Catálogo aberto Creative Commons (Regra 3).
//
// O Jamendo oferece faixas completas e legais sob licenças Creative Commons
// através da API pública v3.0. Este provider só é ativado quando a variável
// JAMENDO_CLIENT_ID está configurada no backend/.env; sem ela, devolve
// SUCCESS com lista vazia sem gerar erro nem chamadas externas.

import axios from 'axios';
import { BaseAudioSourceProvider } from '../baseProvider';
import {
  AudioIdentity,
  SearchResult,
  AudioCandidate,
  ProviderTimeouts,
} from '../types';
import { USER_AGENT, auditarUrl, criarAgentesSeguros, criarBeforeRedirect } from '../webAudio';

const URL_JAMENDO_TRACKS = 'https://api.jamendo.com/v3.0/tracks/';
const AGENTES_SEGUROS = criarAgentesSeguros();

interface JamendoTrack {
  id?: string;
  name?: string;
  duration?: number;
  artist_name?: string;
  album_name?: string;
  audio?: string;
  audiodownload?: string;
  audiodownload_allowed?: boolean;
  shareurl?: string;
  license_ccurl?: string;
}

export interface JamendoResponse {
  headers?: {
    status?: string;
    code?: number;
    error_message?: string;
  };
  results?: JamendoTrack[];
}

export class JamendoProvider extends BaseAudioSourceProvider {
  readonly providerId = 'jamendo';
  readonly timeouts: ProviderTimeouts = {
    search: 12000,
    metadata: 8000,
    download: 300000,
  };

  private readonly requisitar: (url: string) => Promise<JamendoResponse>;

  constructor(requisitar?: (url: string) => Promise<JamendoResponse>) {
    super();
    this.requisitar = requisitar ?? ((url) => this.buscarNaApi(url));
  }

  private get clientId(): string {
    return (process.env['JAMENDO_CLIENT_ID'] || '').trim();
  }

  private async buscarNaApi(url: string): Promise<JamendoResponse> {
    const resposta = await axios.get<JamendoResponse>(url, {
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

  async search(identity: AudioIdentity): Promise<SearchResult> {
    const startTime = Date.now();
    const clientId = this.clientId;

    if (!clientId) {
      return {
        providerId: this.providerId,
        candidates: [],
        status: 'SUCCESS',
        durationMs: 0,
      };
    }

    const termo = `${identity.artist} ${identity.title}`.trim();
    if (!termo) {
      return {
        providerId: this.providerId,
        candidates: [],
        status: 'SUCCESS',
        durationMs: 0,
      };
    }

    try {
      const params = new URLSearchParams({
        client_id: clientId,
        format: 'json',
        limit: '10',
        namesearch: termo,
        audioformat: 'mp32',
        include: 'licenses',
      });

      const dados = await this.requisitar(`${URL_JAMENDO_TRACKS}?${params.toString()}`);
      if (dados.headers?.status === 'failed') {
        return {
          providerId: this.providerId,
          candidates: [],
          status: 'FAILED',
          error: dados.headers.error_message || 'Falha na API do Jamendo',
          durationMs: Date.now() - startTime,
        };
      }

      const tracks = Array.isArray(dados.results) ? dados.results : [];
      const candidates: AudioCandidate[] = [];

      for (const track of tracks) {
        // A documentação oficial deixa claro que audiodownload_allowed é a
        // autorização do artista para oferecer o arquivo. Sem ela, a faixa não
        // entra: usar apenas o stream não autorizaria o download do projeto.
        if (track.audiodownload_allowed === false) continue;

        const urlAudio = track.audiodownload || track.audio;
        if (!urlAudio || !track.name || !track.artist_name) continue;

        const guard = await auditarUrl(urlAudio);
        if (!guard.ok) continue;

        candidates.push({
          providerId: this.providerId,
          sourceId: String(track.id ?? urlAudio),
          artist: track.artist_name.trim(),
          title: track.name.trim(),
          album: track.album_name?.trim() || undefined,
          duration: typeof track.duration === 'number' && track.duration > 0 ? track.duration : undefined,
          url: urlAudio,
          downloadUrl: urlAudio,
          streamUrl: track.audio || urlAudio,
          format: 'mp3',
          // mp32 da Jamendo é VBR ("good quality"), não 320 kbps fixos.
          // O número não é inventado: a taxa real é lida do arquivo depois.
          quality: 'MP3 VBR',
          metadata: {
            sourcePageUrl: track.shareurl || undefined,
            license: track.license_ccurl || undefined,
          },
        });
      }

      return {
        providerId: this.providerId,
        candidates,
        status: 'SUCCESS',
        durationMs: Date.now() - startTime,
      };
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : 'Erro ao consultar Jamendo';
      const status: SearchResult['status'] = mensagem.toLowerCase().includes('timeout')
        ? 'TIMEOUT'
        : 'FAILED';
      return {
        providerId: this.providerId,
        candidates: [],
        status,
        error: mensagem,
        durationMs: Date.now() - startTime,
      };
    }
  }

  async getMetadata(_candidateId: string): Promise<AudioCandidate | null> {
    return null;
  }

  async getDownloadInfo(candidateId: string): Promise<{ url: string; format: string } | null> {
    if (!candidateId.startsWith('http')) return null;
    const guard = await auditarUrl(candidateId);
    if (!guard.ok) return null;
    return { url: candidateId, format: 'mp3' };
  }

  async checkAvailability(candidateId: string): Promise<boolean> {
    const info = await this.getDownloadInfo(candidateId);
    return info !== null;
  }
}
