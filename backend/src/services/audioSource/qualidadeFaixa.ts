// Regra 10 — música inteira, sem vinheta, com qualidade e volume honestos.
//
// "O projeto deve ter musicas inteiras, sem vinhetas, qualidade sonora
// impecavel, bom volume, todos os estilos mundiais nacional, internacional."
//
// Este módulo é a parte pura da regra: reconhece marcador de vinheta no texto e
// decide quando uma duração curta é vinheta. Ele é usado pelo ExactMatchEngine,
// então vale para TODO candidato — Internet Archive, Openverse, Jamendo, busca
// web — e não só para um provedor.
//
// Volume e qualidade NÃO são processados aqui: o áudio nunca é normalizado
// (re-encode achataria a dinâmica). O pipeline mede loudness com ebur128 e grava
// ReplayGain/R128 nas etiquetas; o tocador aplica o ganho. A escolha entre
// fontes já prefere FLAC/bitrate maior no SourceRanker.
//
// Nenhum estilo musical é filtrado (Regra 9): o que se mede aqui é conteúdo
// incompleto, nunca gênero.

// Piso de duração de uma música inteira. Prévias comerciais têm exatamente 30 s
// e vinhetas de rádio ficam entre 3 e 20 s; abaixo de 30 s o candidato é tratado
// como vinheta/prévia. A faixa pedida que já é curta por si (identidade com
// duração declarada) não sofre o corte.
//
// O piso é baixo de propósito: punk, grindcore e interlúdios legítimos existem
// (Regra 9), então o corte só alcança o que não chega a ser música inteira.
export const DURACAO_MINIMA_MUSICA_SEGUNDOS = 30;

// Marcadores de conteúdo que não é a música inteira. O texto é normalizado
// (sem acento e em minúsculas) antes da comparação. A procura é feita no que
// sobra do título em relação ao título pedido (ver `evidenciaDeVersao` no
// ExactMatchEngine), então uma música que realmente se chama "Jingle Bells" ou
// um artista chamado Sting não são confundidos com vinheta.
const MARCADORES_DE_VINHETA: ReadonlyArray<{ nome: string; padrao: RegExp }> = [
  { nome: 'preview', padrao: /\bpreviews?\b/ },
  { nome: 'previa', padrao: /\bprevias?\b/ },
  { nome: 'sample', padrao: /\bsamples?\b/ },
  { nome: 'snippet', padrao: /\bsnippets?\b/ },
  { nome: 'teaser', padrao: /\bteasers?\b/ },
  { nome: 'trailer', padrao: /\btrailers?\b/ },
  { nome: 'jingle', padrao: /\bjingles?\b/ },
  { nome: 'vinheta', padrao: /\bvinhetas?\b/ },
  { nome: 'bumper', padrao: /\bbumpers?\b/ },
  { nome: 'sfx', padrao: /\bsfx\b/ },
  { nome: 'efeito sonoro', padrao: /\befeitos? sonoros?\b/ },
  { nome: 'sound effect', padrao: /\bsound effects?\b/ },
];

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

// Diz se um texto carrega marcador de vinheta/prévia.
export function temMarcadorDeVinheta(texto?: string): boolean {
  if (!texto) return false;
  const normalizado = normalizar(texto);
  return MARCADORES_DE_VINHETA.some(({ padrao }) => padrao.test(normalizado));
}

// Diz se a duração do candidato indica vinheta.
// - Duração desconhecida não rejeita (a validação do arquivo decide depois).
// - Se a música pedida já é curta, um candidato curto é legítimo.
export function duracaoIndicaVinheta(
  duracaoCandidato?: number,
  duracaoPedida?: number
): boolean {
  if (
    typeof duracaoCandidato !== 'number' ||
    !Number.isFinite(duracaoCandidato) ||
    duracaoCandidato <= 0
  ) {
    return false;
  }
  if (duracaoCandidato >= DURACAO_MINIMA_MUSICA_SEGUNDOS) return false;
  if (
    typeof duracaoPedida === 'number' &&
    Number.isFinite(duracaoPedida) &&
    duracaoPedida > 0 &&
    duracaoPedida < DURACAO_MINIMA_MUSICA_SEGUNDOS
  ) {
    return false;
  }
  return true;
}
