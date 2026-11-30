# Music Galaxy - Documentação para Agentes de IA

## Visão Geral

Este documento contém instruções específicas para agentes de IA trabalharem no projeto Music Galaxy. Siga estas diretrizes para manter consistência e evitar interrupções desnecessárias.

## Stack Tecnológica (Obrigatória)

- **Frontend**: React Native + TypeScript + Expo SDK 57
- **Backend**: Node.js + TypeScript + Express
- **Banco de Dados**: MariaDB (exclusivamente)

**NÃO introduzir nenhuma outra tecnologia** sem autorização explícita:
- Nada de Firebase, Supabase, GraphQL
- Nada de Redux Toolkit Query ou outros gerenciadores de estado
- Nada de ORMs de terceiros (usar mysql2 diretamente)
- Nada de Expo gerenciado com serviços externos

## Configuração do Ambiente

### Localização
- Caminho: `C:\wamp64\www\musicgalaxy`
- Plataforma: Windows com WampServer64

### Banco de Dados MariaDB
- **Porta oficial: 3307** (configuração definitiva, não alterar)
- Host: 127.0.0.1
- Nome do banco: musicgalaxy
- Usuário: root (configurável via .env)

### Estrutura de Diretórios
```
musicgalaxy/
├── mobile/          # React Native + TypeScript
├── backend/         # Node.js + TypeScript + Express
├── database/        # Scripts MariaDB
├── AGENTS.md        # Este documento
└── README.md        # Documentação geral
```

## Regras Permanentes (Inegociáveis)

### Regra 1 — Capa Oficial da Música
- Exibir exclusivamente a capa oficial da fonte consultada
- Nunca gerar capas por IA
- Nunca criar capas fictícias
- Nunca usar capas de outra música
- Se não houver capa disponível, exibir placeholder "Sem Capa"
- No banco: `cover_url` NULL = sem capa oficial
- **De onde a capa vem** — `backend/src/services/covers/coverResolver.ts` lê a referência oficial gravada pela ingestão: o MBID do MusicBrainz é consultado no **Cover Art Archive** (a mesma capa publicada no MusicBrainz) e o id do Discogs no **detalhe do lançamento** (`/releases/{id}`, com o token do servidor), porque a busca do Discogs devolve `cover_image` vazio. Só a imagem principal/frente é aceita — contracapa, selo e encarte não são capa.
- **Nada bloqueia a subida** — o preenchimento roda em segundo plano: uma rodada 5s depois de o servidor subir e outra a cada 5 minutos, em lotes de 40 versões com áudio (as únicas exibidas, Regra 7). A capa existe em https; se a fonte devolver `http://`, o protocolo é trocado para que a imagem carregue em página https e no Android, sem alterar a imagem.
- **Sem imagem, continua nulo** — 404, corpo vazio ou acervo sem frente não viram capa inventada; a versão segue com `cover_url` NULL e o aplicativo mostra "Sem capa". Referências já tentadas não são repetidas na mesma execução do servidor.
- **No arquivo baixado vale a mesma origem** — a capa embutida no MP3/FLAC é exatamente o `cover_url` daquele versão (Regra 1), baixada pelo guard da Regra 3; qualquer imagem que o upload trouxe é descartada (`-map 0:a:0`). Sem capa no banco, o arquivo sai sem imagem.

### Regra 2 — Pesquisa Musical Completa
- Retornar TODAS as versões de uma obra musical
- Cada versão é um registro independente na tabela `releases`
- Nunca ocultar ou substituir versões
- Suportar todos os formatos de lançamento e tipos de versão especificados
- No frontend: exibir cada versão individualmente na lista

### Regra 3 — Áudio Apenas de Fontes Web Abertas (Proibição Total de Plataformas)
- O áudio (stream/download) deve vir **exclusivamente de sites abertos no mundo inteiro**: blogs, fóruns, sites pessoais e links diretos de arquivos de áudio
- **JAMAIS, em hipótese alguma, usar YouTube, Spotify, Deezer ou qualquer plataforma/serviço de música** de qualquer tipo ou gênero
- Aplicação em código (não só de comentário):
  - `backend/src/services/audioSource/webAudio.ts` contém `PLATAFORMAS_PROIBIDAS` e `auditarUrl()`, um guard anti-SSRF que bloqueia domínios de plataformas, protocolos não-HTTP, IPs não roteáveis e redirects suspeitos. **Toda URL de áudio visitada pelo sistema passa por esse guard.**
  - `backend/src/services/audioSource/providers/internetArchiveProvider.ts` descobre áudio no **Internet Archive** (archive.org) por APIs públicas (`advancedsearch.php`, `metadata/{id}`, `download/{id}/{arquivo}`), sem chave e sem login. A identidade do candidato vem do próprio arquivo (nome → metadados ID3 → título do item somente quando há um único áudio) e o filtro de versão impede que instrumental/remix/live substituam a versão original.
  - O ingestion (`searchOrchestrator.ts`) nunca salva URLs de plataformas; as colunas legadas (`youtube_video_id`, `audio_preview_url`, `streaming_url`, `download_url`) foram zeradas e são de somente leitura.
  - O app mobile não exibe nem chama nenhum serviço de plataforma (Spotify/YouTube etc.)
- Fonte descoberta é persistida por release em: `audio_source_url`, `audio_source_provider`, `audio_source_page_url`
- Para registrar manualmente uma fonte aberta confiável: `POST /api/releases/:id/audio-source` com `{ "url": "..." }` (validada pelo guard antes de salvar)

### Exceções da Regra 3
- Nenhuma. Se uma funcionalidade depender de conteúdo de plataforma de música, ela deve ser redesenhada com fontes web abertas ou removida.
- **Burlar DRM também está recusado, e isso é decisão registrada (26/10/2026)** — foi pedido "um jeito de funcionar com os protegidos por DRM / sem cadastro nas plataformas". Contornar medida tecnológica de proteção é vedado pela Lei 9.610/98 (art. 107) e pelos tratados WIPO/DMCA, viola os termos de uso de cada plataforma e **não entregaria o que o dono pediu** ("sem bloqueios, sem erros"): entregaria um app que quebra no primeiro dia em que a plataforma trocar o esquema, num repositório público. O caminho aprovado no lugar foi o **lote legal**: acervos abertos de catálogo (Jamendo com chave do dono, espelho FMA/etree no archive.org), qualidade honesta no que existe e etiquetas de loudness medidas no arquivo. **Não reabrir esta decisão por conta própria** — ela pertence ao dono.

### Regra 4 — Identidade Visual (Vidro Fosco + Aurora)
- Todas as telas e componentes usam os tokens do `ThemeContext` (mobile/src/contexts/ThemeContext.tsx) e os componentes compartilhados `FundoAtmosfera` (fundo atmosférico em React Native puro, com faixas de gradiente e brilhos suaves) e `GlassCard`
- Paleta oficial: taupe quente profundo, vinho/bordô, marfim e vidro fosco minimalista; tema claro em marfim/areia, tema escuro em taupe profundo com luz vinho e âmbar. Cartões de vidro, botões-pílula, contornos finos e cantos amplos
- **Proibido exibir o nome da identidade visual como texto** em qualquer interface, código visível ao usuário ou comentário desnecessário — é apenas um conceito de design
- **Proibido usar cores hexadecimais fixas** em estilos — sempre tokens do tema (a troca claro/escuro depende disso)
- Ícones: usar o componente `Icone` (nomes em português brasileiro), com traço fino e coerente com a paleta. A barra inferior flutuante (`BarraNavegacaoInferior`) concentra as cinco áreas principais
- Mascote oficial: `mobile/assets/mascote.png` (robô DJ com fones e vinil), usado na busca, nos estados vazios e na seção Sobre
- Ícone do aplicativo: **fundo transparente obrigatório** (PNG com canal alfa real). Assets: `mobile/assets/icon.png`, `mobile/assets/adaptive-icon.png` e `mobile/assets/splash.png`
- Textos de interface **sempre em português brasileiro correto** (acentos, crase, concordância, plural)
- Em texto de interface, "release" é "versão" (o termo técnico "release" permanece apenas em código/API/banco)

### Regra 5 — Aplicativo Sem Erros (APK)
- **Proibido deixar erros de TypeScript, código quebrado, imports mortos, arquivos órfãos ou pastas vazias** no projeto
- Antes de concluir qualquer alteração: `npx tsc --noEmit` limpo nas duas camadas (backend e mobile)
- **Nenhum tipo de suposição**: fatos devem ser verificados com saída real de comandos/APIs
- O endereço do servidor **nunca** deve ser fixado em código para produção — usar a configuração em Ajustes (seção "Servidor da API")
- O aplicativo deve abrir normalmente **sem internet** (modo offline com aviso claro)

### Regra 6 — Todos os Formatos de Música
- O projeto deve buscar músicas em **todos os formatos**: mp3, flac, CD, DVD, Maxi Single, Mix, Remix, Bootleg etc. — em todos os lugares do mundo, pela internet
- O catálogo `release_types` cobre os formatos de lançamento, mixagens, instrumentais e playbacks (99 tipos, incluindo CD e DVD)
- O mapeamento Discogs (`discogsAdapter.ts`) usa `PRIORIDADE_FORMATOS` (lista ordenada) para classificar formatos como Maxi Single, DVD, Single, EP etc.; qualidade no banco representa o suporte (Vinyl, CD, Digital, DVD...)
- Nenhum formato de versão existente no mundo real deve ser ignorado na busca ou no catálogo

### Regra 7 — Só Exibir Versões que Têm Áudio
- "Caso encontre uma música que não possua o áudio, elimine a busca e não mostre no aplicativo"
- `GET /api/search` devolve apenas versões com `audio_source_url` preenchida; as demais entram em fila de resolução em segundo plano e aparecem nas próximas consultas. A resposta traz `pendentes_audio` (versões aguardando resolução).
- A fila resolve **até 3 versões em paralelo** com intervalo de 8s por trabalhador, as versões do termo recém-buscado entram na frente e são deduplicadas; ao terminar a ingestão em segundo plano, o controller reconsulta as pendentes do termo e as enfileira, para que as faixas recém-catalogadas não esperem a próxima busca.
- **A tela se atualiza sozinha** enquanto houver `pendentes_audio > 0` **ou** ingestão do termo em curso: a cada 10s o aplicativo chama `GET /api/search?q=...&leve=1`, que responde só com o banco local e **não** dispara ingestão (sem isso, o rate limit do MusicBrainz/Discogs estouraria). O automatismo para ao resolver tudo, ao paginar, ao trocar o termo ou após 24 tentativas; o orçamento é por termo e se renova a cada queda real de pendentes **e a cada `ingestao_em_curso` verdadeiro**. Um número de sequência descarta respostas atrasadas para nunca sobrescrever uma busca nova.
- **A resposta diz se o catálogo ainda está sendo montado** — `ingestao_em_curso` (booleano) acompanha `pendentes_audio` nas três saídas do `GET /api/search` (leve, local e pós-ingestão). O caminho frio **espera no máximo 15 s** pela ingestão (`AGUARDA_INGESTAO_MS`) e responde com o que o banco já tem; a ingestão não é cancelada. Sem esse campo, a primeira busca de um termo novo devolvia lista vazia e o aplicativo a descrevia como "nenhuma versão encontrada" no meio de um trabalho que ainda rodava — o aplicativo mostra "Montando o catálogo desta busca".
- **O terceiro estado da busca é explícito: `fontes_indisponiveis`** — lista vazia pode significar três coisas diferentes, e antes duas delas chegavam iguais na tela. `ingestao_em_curso=true` → "Montando o catálogo desta busca". `fontes_indisponiveis=true` → as fontes oficiais **não responderam** (medido em 26/10/2026: o MusicBrainz devolve HTTP 503 "the web server is currently busy" em 2 de cada 6 chamadas nesta máquina) e o aplicativo diz "As fontes oficiais não responderam", nunca "nenhuma versão encontrada". Os dois falsos → o acervo aberto foi consultado e não tem: a resposta vem do `ingestion_log` com **`status='not_found'` por fonte**, escrito agora mesmo quando a fonte devolve zero itens (antes o log só existia em caso de sucesso, então "não tem" e "não respondeu" eram indistinguíveis — medido: "mambolado" e "arthur kusoski" não deixaram **nenhuma** linha). Regra de conduta: **erro de transporte nunca é devolvido como resultado vazio** — em `musicBrainzAdapter.ts`, se a discografia falhou e a busca por gravação não achou nada, o erro sobe; se a gravação acha algo, ele é entregue. `ingestao_em_curso=true` → "Montando o catálogo desta busca". `fontes_indisponiveis=true` → as fontes oficiais **não responderam** (medido em 26/10/2026: o MusicBrainz devolve HTTP 503 "the web server is currently busy" em 2 de cada 6 chamadas nesta máquina) e o aplicativo diz "As fontes oficiais não responderam", nunca "nenhuma versão encontrada". Os dois falsos → o acervo aberto foi consultado e não tem: a resposta vem do `ingestion_log` com **`status='not_found'` por fonte**, escrito agora mesmo quando a fonte devolve zero itens (antes o log só existia em caso de sucesso, então "não tem" e "não respondeu" eram indistinguíveis — medido: "mambolado" e "arthur kusoski" não deixaram **nenhuma** linha). Regra de conduta: **erro de transporte nunca é devolvido como resultado vazio** — em `musicBrainzAdapter.ts`, se a discografia falhou e a busca por gravação não achou nada, o erro sobe; se a gravação acha algo, ele é entregue.
- **A atualização automática é isenta do limite geral** — `leve=1` não dispara ingestão nem escreve nada (duas consultas ao banco), mas era contada no limite de 100 requisições/15 min e bloqueava o próprio aplicativo depois de poucas buscas. O `skip` do `express-rate-limit` (`backend/src/app.ts`) libera somente `GET /api/search?leve=1`; as buscas normais, com ingestão, continuam limitadas.
- **A fila não gira em círculo** — `leve=1` também consulta as pendentes e as reenfileira; sem intervalo, cada atualização da tela recolocava as mesmas faixas sem fonte e a fila nunca esvaziava (medido em 29/11/2026: 58 pendentes de "Queen" reprocessadas sem parar, com centenas de tentativas idênticas no log). `tentativaExpirou` (`searchController.ts`) dá 30 minutos de cooldown por release — o mesmo do cache negativo do `SourceOrchestrator` — e a faixa volta a ser tentada depois disso ou após reinício do servidor. Nada é removido do banco; a verificação é uma função pura, testada em `filaResolucaoAudio.test.ts`.
- **A busca é ordenada por casamento exato, não pelo alfabeto** — `montarCriterioBusca` (`backend/src/controllers/searchController.ts`) monta filtro + relevância: 100 quando o termo é exatamente o nome do artista/banda, 90 quando é exatamente o título da obra ou da versão, 20/15 quando a frase do termo aparece (como palavras inteiras) no título/no artista e crédito por palavra inteira. O motivo estão nos números de 26/10/2026: `q=queen` abria com "Hairspray Queen" do Nirvana e o `LIKE '%one%'` casava "Alcione"/"Someone" (260 obras com o pedaço "one" contra 181 com a palavra). O **filtro não aperta**: quem só cita o termo continua na resposta (Regra 2), só vai para o fim da lista.
- **O limite de palavra é expresso em REGEXP com classes de acento** — o MariaDB dobra caixa no `REGEXP`, mas **não dobra acento** (`[[:<:]]legiao[[:>:]]` devolve 0 contra "Legião Urbana"), então cada letra acentuável vira classe (`legi[aàáâãä]o`). Comparação de igualdade continua usando a colação `utf8mb4_unicode_ci`, que dispensa acento e caixa no que o usuário digita.
- **A fila de áudio também segue a relevância** — `buscarPendentesAudio` entrega as pendentes do termo na mesma ordem da busca, para o áudio ser procurado primeiro naquilo que o usuário acabou de pedir, e não na que vem primeiro no alfabeto.
- O filtro de áudio da busca é aplicado **no SQL, antes do LIMIT/OFFSET** — filtrar depois da paginação escondia versões com áudio que caíam além da primeira página (a busca por "daft punk" devolvia 0 resultados com uma versão pronta no banco). O `total` da resposta é a contagem de versões com áudio; `pendentes_audio` é a contagem das que ainda não têm.
- Mesma regra em `GET /api/releases/by-date`, `GET /api/works/:id/releases` e `GET /api/works/by-decade/:decade` (obras só aparecem se tiverem ao menos uma versão com áudio)
- As versões sem áudio continuam no banco (Regra 2 intacta nos dados); o filtro é de EXIBIÇÃO
- A identidade de um candidato de áudio vem do PRÓPRIO arquivo (nome do arquivo → texto do link → título da página, este último só com um único link de áudio na página). Nunca herdar identidade da página com vários áudios (players globais tocariam a música errada)
- A contagem por década usa `ANO_EFETIVO_SQL` (`backend/src/utils/urls.ts`): quando a obra não tem `original_release_year`, vale o menor ano de lançamento das suas versões. Sem essa segunda fonte, as obras sem ano próprio sumiam das listas por década e a tela parecia vazia

### Regra 8 — Nomes Oficiais de Músicas, Artistas e Bandas
- "O aplicativo mostra cada música, artista e banda pelo nome oficial, como os estúdios de gravação publicaram. **Não é permitido abreviar, escrever errado nem inventar nome — é regra.**"
- O nome chega ao banco exatamente como a fonte oficial (MusicBrainz/Discogs) o publica: mesma grafia, acentos, maiúsculas e minúsculas e sinais (`AC/DC`, `deadmau5`, `Björk`, `Guns N' Roses`). O único ajuste permitido é remover espaços em branco sobrando.
- **O tipo de lançamento nunca entra no nome.** `version_name` é o título oficial da faixa; "Compilation", "Live", "Remix", "Promo", "Remastered" ficam em `release_type` (Regra 6) — nunca colados como "(Compilation)". Antes da regra, **1.700 das 4.868 versões** do banco carregavam esse sufixo inventado (ex.: "Daft Punk (Compilation)"); **1.698 foram reparadas** em 23/10/2026 (o nome voltou a ser o título da obra, inclusive nas 59 que tinham áudio) e as **2 restantes** são nomes oficiais que realmente terminam em "(Remix)". Nenhuma linha foi apagada, e os valores anteriores ficaram registrados fora do repositório.
- `backend/src/services/sources/nomesOficiais.ts` é o único módulo autorizado a tocar em nome vindo de fora (`limparNomeOficial`, `nomeOficialOuNulo`). Os adapters passam por ele e `searchOrchestrator.ts` tem a última barreira: registro sem artista, título ou versão não é gravado.
- **O aplicativo não transforma o nome**: nada de caixa alta forçada em nome de artista ou música (transformaria `deadmau5` em `DEADMAU5`). Caixa alta fica reservada para rótulos de interface e etiquetas.
- Em gravações com vários créditos, o catálogo mantém o **artista principal** do crédito oficial como entidade da tabela `artists`; não funde "feat." em um nome composto para não criar um artista que não existe. O nome completo segue disponível na fonte oficial referenciada pela versão.
- O `label` do Discogs perde o numeral de desambiguação do próprio catálogo ("Virgin (2)" → "Virgin"), que não faz parte do nome oficial da gravadora.
- Nenhuma limpeza de dados legados é feita sem autorização do dono; a correção vale para tudo que for ingerido a partir de agora.

### Regra 9 — Todo Tipo de Música, Independentemente do Estilo
- "O projeto deve buscar todo tipo de musica independente do estilo musical é regra."
- Não existe filtro, lista de permitidos nem coluna de gênero em lugar nenhum: nem na ingestão (`musicBrainzAdapter.ts`, `discogsAdapter.ts`), nem na busca SQL (`searchController.ts`), nem no catálogo, nem no aplicativo. O termo digitado é a única coisa que estreita a busca.
- `montarQuery` (`musicBrainzAdapter.ts`) remove os operadores Lucene e procura cada palavra em `recording`, `artist` e `release`; um termo como `tag:gospel` vira as palavras comuns `tag` e `gospel`, nunca um campo de filtro. O Discogs usa `type=release` (tipo de recurso do catálogo: release × master × artist), que não é gênero.
- O `type=album|single|ep` da discografia por artista é **tipo de lançamento** (Regra 6), não estilo: nada de "só rock", "só pop" ou "só música brasileira". Sertanejo, funk, gospel, ópera, k-pop, forró, death metal, choro e qualquer outro estilo seguem o mesmo pipeline.
- Garantia executável: `backend/tests/Unit/estilosMusicais.test.ts` captura as URLs reais de MusicBrainz e Discogs e falha se aparecer `tag:`, `genre:`, `style:` ou parâmetro equivalente. O teste roda em `npm run test`.
- Limite honesto: a regra é sobre **não restringir por estilo**. O que aparece no aplicativo depende de existir áudio em site aberto (Regra 3) e de a fonte oficial responder (Regra 7) — ausência de cobertura não autoriza inventar resultado nem filtrar estilo.

### Regra 10 — Música Inteira, Sem Vinheta, com Qualidade e Volume Honestos
- "O projeto deve ter musicas inteiras, sem vinhetas, qualidade sonora impecavel, bom volume, todos os estilos mundiais nacional, internacional e etc..."
- **Nada aqui filtra estilo (Regra 9)** — a regra corta conteúdo incompleto (vinheta, prévia, efeito sonoro), nunca gênero, país ou época.
- `backend/src/services/audioSource/qualidadeFaixa.ts` é o módulo puro da regra: `DURACAO_MINIMA_MUSICA_SEGUNDOS = 30`, `duracaoIndicaVinheta()` e `temMarcadorDeVinheta()`. É aplicado pelo `exactMatchEngine.ts`, então vale para **todo** candidato — Internet Archive, Openverse, Jamendo, busca web.
- **Piso de 30 segundos** — abaixo disso o candidato é vinheta/prévia (prévias comerciais têm exatamente 30 s; vinhetas ficam entre 3 e 20 s). Duração desconhecida **não** é cortada (a validação do arquivo decide depois), e a faixa que já é curta por si continua válida: `Napalm Death — You Suffer` (12 s) passa porque a identidade declara 12 s.
- **Marcadores de conteúdo incompleto** — `preview`, `prévia`, `sample`, `snippet`, `teaser`, `trailer`, `jingle`, `vinheta`, `bumper`, `sfx`, `efeito sonoro`, `sound effect`, inclusive plural e sem acento. A procura é feita **só na sobra do título** em relação ao título pedido (`evidenciaDeVersao`), para uma música chamada "Jingle Bells" e o artista Sting não serem confundidos com vinheta — os dois casos estão presos em teste.
- **Prévia de efeito sonoro não entra em nenhum caminho** — o Openverse devolve do Freesound apenas prévia (`-hq.mp3`); esses itens são descartados pelo provedor antes de virar candidato.
- **Qualidade é medida, não presumida** — `sourceRanker.ts` prefere FLAC/lossless, maior bitrate, maior frequência e mais canais; `detectAudioFormat` + `escolherBitrateMp3` leem a taxa real do arquivo e **nunca inflam** um upload de 128 kbps para 320. O nome do arquivo entregue leva a taxa que o arquivo realmente tem.
- **Volume é medido e etiquetado, não processado** — `loudness.ts` roda `ebur128` (ITU-R BS.1770) e grava `REPLAYGAIN_TRACK_GAIN`/`PEAK` e `R128_TRACK_GAIN` (FLAC); o áudio **nunca** é normalizado, porque re-encode com ganho achataria a dinâmica. Quem lê ReplayGain (Serato, foobar2000, VLC, MusicBee) aplica o ganho no arquivo baixado. No aplicativo o volume é o do aparelho: o `expo-audio` aceita `volume` só de 0 a 1, então não existe reforço por software — atenuar tudo para o mais baixo pioraria a escuta, e o arquivo nunca é reescrito.
- Garantias executáveis: `backend/tests/Unit/qualidadeFaixa.test.ts` (piso, plural, acento, faixa curta pedida) e os casos de vinheta em `backend/tests/Unit/exactMatchEngine.test.ts`.
- Limite honesto: o piso só vale quando a duração é conhecida (Openverse em ms, Archive em `length`); em link direto sem duração, quem decide é a validação do arquivo no download e o teste de compatibilidade quando a identidade traz duração. Não existe detector de vinheta por análise de áudio — inventar um seria suposição, não medida.

## Schema do Banco de Dados

O schema é definitivo e não deve ser alterado sem justificativa técnica documentada.

### Tabelas Principais
- **artists** - Artistas/bandas
- **works** - Obras musicais (conceituais)
- **releases** - Versões/lançamentos específicos (cada linha = uma versão)
- **release_types** - Catálogo fixo de tipos (categoria: release_format, mix_edit, instrumental, playback)
- **metadata_sources** - Fontes de metadados

### Relacionamentos
- works → artists (N:1)
- releases → works (N:1)
- releases → release_types (N:1)
- releases → metadata_sources (N:1)

## Arquitetura da API

### Endpoints Obrigatórios
- `GET /api/search?q={termo}` - **único endpoint que o app mobile chama para busca.** Internamente, consulta primeiro o banco local; se não houver resultado local, ou os dados existentes estiverem além do TTL de `external_api_cache`, o próprio endpoint dispara a ingestão das fontes externas através do orquestrador antes de responder. Responde apenas com versões que têm áudio (Regra 7): `results` filtrado por `audio_source_url`, campo `pendentes_audio` com a contagem das que aguardam, campo `ingestao_em_curso` dizendo que o catálogo do termo ainda está sendo montado (a tela usa os dois para esperar em vez de dizer "nenhuma versão") e fila de resolução em segundo plano para descobrir a fonte delas em sites abertos. Com `leve=1`, responde somente do banco local (sem ingestão) — é o caminho da atualização automática da tela.
- `POST /api/search/ingest` - endpoint administrativo/interno, fora do fluxo normal do app. Serve apenas para forçar resincronização manual de um termo (script de manutenção, painel administrativo futuro). Documentado como "uso interno apenas" até existir camada de autenticação.
- `GET /api/works/:id` - Detalhes de obra específica
- `GET /api/works/:id/releases` - Lista versões de uma obra (somente as que têm áudio — Regra 7)
- `GET /api/works/by-decade/:decade` - Obras de uma década (somente obras com ao menos uma versão com áudio — Regra 7)
- `GET /api/releases/:id` - Detalhes de release específico
- `GET /api/releases/by-date` - Versões recentes (somente as que têm áudio — Regra 7)
- `GET /api/release-types` - Lista catálogo de tipos
- `GET /api/releases/:id/stream` - Stream de áudio completo (proxy da fonte web aberta, com suporte a Range). Única fonte de playback do app (Regra 3)
- `GET /api/releases/:id/download?format=mp3|flac` - Download do arquivo de áudio gerado a partir da fonte web aberta (pipeline: cache → dedup → fetch → ffprobe → conversão condicional → validação)
- `POST /api/releases/:id/audio-source` - Registra manualmente uma fonte aberta (`{ "url": "..." }`), sempre validada pelo guard da Regra 3
- `POST /api/recognize` - Reconhece a música que está tocando a partir de uma amostra de áudio enviada pelo aplicativo (`{ "audio_base64": "..." }`). É o único fluxo que **não** devolve áudio: devolve a identificação. A credencial do provedor fica somente no backend.
- `GET /api/app/versao` - Versão do aplicativo que o servidor está publicando, usada pela busca de atualização do app (`versao`, `url`, `notas`, `obrigatoria`)

### Formato de Resposta
Todas as respostas devem preservar:
- `version_name` - Nome da versão
- `album_name` - Nome do álbum
- `release_year` - Ano de lançamento
- `label` - Gravadora
- `country` - País
- `release_type` - Tipo de lançamento
- `quality` - Qualidade do áudio
- `cover_url` - URL da capa (ou null se não disponível)
- `metadata_source` - Fonte dos metadados

### Resposta de Erro
```json
{
  "success": false,
  "error": "mensagem de erro",
  "message": "detalhes adicionais (opcional)"
}
```

## Padrões de Código

### Comentários
- Todo código deve incluir comentários em **português brasileiro**
- Comentários devem ser humanizados, explicando o propósito de forma clara
- Manter organização e objetividade

### Organização
- Separar responsabilidades entre camadas
- Manter consistência de nomenclatura
- Seguir convenções TypeScript e React Native

## Decisões Técnicas

### Autonomia do Agente
Para decisões técnicas não cobertas neste documento:
- Escolha a opção mais simples e convencional dentro da stack permitida
- Documente a escolha neste arquivo (AGENTS.md)
- Não interrompa o progresso para perguntar

### Exceções que Requerem Confirmação Humana
1. **Mudança na porta 3307 do MariaDB** - Nunca alterar sem autorização explícita
2. **Flexibilização das Regras 1 a 9** - Nunca flexibilizar sem autorização explícita

### Avisos e modais globais
- O aviso (`ToastNotificacao`) e o modal (`ModalPersonalizado`) são montados por `mobile/src/components/ModalGlobalContainer.tsx`, que fica na raiz do `ModalProvider`
- A camada do contêiner global usa `StyleSheet.absoluteFill`: o aviso é posicionado de forma absoluta e, sem uma referência de altura real, saía desenhado fora da janela (altura zero, colada no rodapé da coluna)
- O aviso respeita a área segura com `useSafeAreaInsets()` (`top: insets.top + 10`), mostra a barra de tempo restante e some sozinho depois da duração informada pelo `ModalContext`
- O modal usa o componente `Modal` do React Native (portal próprio) e continua centralizado, independente da camada do aviso

### Fluxo de Downloads (inspirado no deemix, sem plataformas)
- A experiência de busca, escolha de qualidade e fila segue a lógica de gerenciadores como o deemix, mas **o áudio continua vindo exclusivamente de sites abertos** (Regra 3). O Deezer e qualquer outra plataforma de música não são integrados nem consultados
- Qualidade padrão persistida em `@musicgalaxy:qualidadeDownload`: MP3 320 kbps ou FLAC sem perdas, escolhida em Ajustes e aplicada ao botão rápido de cada versão (`downloadRelease.ts`)
- Cada versão tem download rápido com progresso no próprio cartão; a fila sobrevive ao fechamento do app (`@musicgalaxy:filaDownloads`) e fica disponível em Ajustes → Fila de downloads
- A tela `FilaDownloadsScreen` permite filtrar (todos, baixando, concluídos, com erro), cancelar, tentar novamente, remover e limpar em lote
- Todo arquivo é gerado pelo backend em `/api/releases/:id/download?format=mp3|flac` a partir de `audio_source_url`, passando pelo guard `auditarUrl()`
- **O arquivo que sai do download chega identificável (a métrica dos gerenciadores)** — `backend/src/services/audioSource/tagWriter.ts` roda depois da validação, **copia o áudio sem reempacotar** (`-c:a copy`, nenhuma perda de qualidade no caminho), apaga as etiquetas do upload (`-map_metadata -1`) e grava exclusivamente a identidade do banco: `artist`, `title`, `album`, `date`, `publisher`, `album_artist`. MP3 sai em **ID3v2.3** (+ v1 para leitores antigos); FLAC sai em Vorbis comment, sem ID3. A **capa oficial** (Regra 1) é baixada do `cover_url` do banco — pelo guard da Regra 3, `image/*`, teto de 8 MB — e embutida como `attached_pic` "Cover (front)"; `-map 0:a:0` descarta qualquer imagem que o upload trouxe, e sem capa no banco o arquivo sai **sem imagem**, nunca com capa inventada. Medido em 26/10/2026: release 3294 → `artist=Shiraz Lane`, `title=Back to Life`, `album=Layla`, `date=2022`, faixa `mjpeg` de capa; release 1505 → as etiquetas do upload (`album_artist=Smoke Dza`, `comment=MixFiend.com / MixtapeTorrent.com`) deram lugar a `artist=Smoke DZA`, `title=Two One Two`.
- **Modelo de nome de arquivo** — `montarNomeArquivo` (`audioController.ts`) entrega `Artista - Álbum - Faixa`, deduplicando o trecho que se repete (álbum igual ao título da obra não aparece duas vezes), removendo os caracteres proibidos no Windows e limitando a 200 caracteres. Verificado no cabeçalho real: `Content-Disposition: attachment; filename="Shiraz Lane - Layla - Back to Life.mp3"`. Os nomes entram como **argv do `spawn`**, sem shell, então `Björk`, `Guns N' Roses` e `AC/DC` sobrevivem (Regra 8). Em 29/11/2026 o cabeçalho voltou a sair percent-codificado (`Queen%20-%20...`) por `encodeURIComponent`; `montarContentDisposition` agora grava o nome ASCII legível em `filename` e acrescenta `filename*=UTF-8''...` (RFC 5987) quando há acento. Medido na API: `filename="Queen - A Night at the Opera - Bohemian Rhapsody.mp3"`; teste unitário cobre também `Björk`.
- **A etiquetagem nunca segura o download** — se o FFmpeg falhar, `gravarEtiquetas` devolve `null` e o arquivo validado é entregue como está. O desenho tem custo: o erro fica só no log do servidor. Por isso o formato do `argv` está preso por teste — a primeira versão colocava `-map` **entre os dois `-i`**, o FFmpeg lê opção nessa posição como pertencente ao arquivo seguinte e saía com código −22; todos os downloads estavam saindo sem etiquetas enquanto respondiam **200 OK**.
- **"Volume auto sem distorção" é MEDIDA, não processamento** — `backend/src/services/audioSource/loudness.ts` analisa o arquivo com o filtro `ebur128=peak=true` do FFmpeg (ITU-R BS.1770, `-f null`: decodifica sem escrever áudio) e grava o número nas etiquetas `REPLAYGAIN_TRACK_GAIN`/`REPLAYGAIN_TRACK_PEAK` e `R128_TRACK_GAIN`. **O áudio nunca é normalizado no arquivo**: re-encode com ganho achata a dinâmica, ancora artefato num MP3 já comprimido e estraga o trabalho de quem usa o arquivo no Serato. O tocador externo que lê ReplayGain (Serato, foobar2000, VLC, MusicBee) aplica o ganho; o aplicativo do Music Galaxy usa o volume do aparelho, porque o `expo-audio` só aceita `volume` de 0 a 1 (sem reforço). `R128_TRACK_GAIN` (referência −23 LUFS, em centibel) vai **só no FLAC** — em MP3 seria um quadro TXXX que nenhum leitor de ID3 consulta. Provas `ffprobe` no arquivo devolvido pela API (26/10/2026): MP3 `-8.90 dB`/pico `0.9772`; FLAC `-10.70 dB`/`1.1220`/`R128=-1570`.
- **Por que `ebur128` e não `loudnorm`** — os dois chegam ao mesmo número, mas o `loudnorm` reamostra a faixa inteira para 192 kHz dentro do filtro. Medido no MP3 real da release 3294 (3 min 25 s): **11,2 s** contra **2,8 s** do `ebur128`. Como a análise é proporcional à duração (os 9 min do m4a da release 502 custam ~8 s), o `loudnorm` quase dobraria o tempo de espera do download por um número igual. A medição tem teto de **30 s** e devolve `null` em qualquer falha: etiqueta ausente é preferível a download atrasado.
- **A taxa do MP3 respeita o que a fonte entrega** — `detectAudioFormat` lê **bitrate, frequência e canais da faixa** (não só formato/codec) e `escolherBitrateMp3(fonte, semPerdas)` escolhe na escada CBR `[320,256,224,192,160,128,112,96,64]`: um upload em 128 kbps **não** vira 320 (arquivo maior, mesma informação, e a tela dizendo qualidade que o arquivo não tem). Frequência e canais da fonte são preservados — reamostrar 48 kHz para 44,1 kHz é descartar informação que o arquivo tinha. Fonte sem perdas (FLAC/ALAC/WavPack/PCM) ou taxa desconhecida sobem ao topo da escada. Medido: release 502, fonte `.m4a` de 22.330.160 B ≈ 326 kbps → MP3 `bit_rate=320000`, `duration=547,84 s` (nada inflado, nada encurtado).

### Biblioteca local e reprodução offline
- Favoritos (`@MusicGalaxy:favoritos`), playlists (`@MusicGalaxy:playlists`), buscas (`@MusicGalaxy:historico`) e reproduções (`@MusicGalaxy:historicoReproducao`) vivem no AsyncStorage do aparelho; nenhum desses dados é enviado ao backend
- Playlists preservam a ordem de inserção, recusam nome vazio ou repetido e nunca duplicam a mesma versão; excluir playlist ou remover versão não apaga arquivo baixado nem favorito
- Histórico de reproduções tem limite de 50 versões, sem repetição, e só é gravado quando o áudio realmente começa (`onReproduzir` do `PlayerControls`)
- `downloadManager.obterArquivoLocal(releaseId)` só devolve um caminho `file://` de download concluído cujo arquivo ainda existe; na web retorna `null` e o player usa o stream
- O `PlayerControls` prefere o arquivo local, mas volta ao stream com `toastInfo` se o arquivo falhar — nunca esconde a origem real do áudio
- A tela `TelaBiblioteca` concentra as quatro abas (Resumo, Favoritos, Playlists, Histórico); não criar outra tela de biblioteca para as mesmas funções

### Operação e prontidão (29/11/2026)
- **Banco restaurado sem invenção de catálogo** — não havia dump nem dado real anterior; `database/schema.sql` é a única fonte canônica. `npm run db:restore` aplica o schema, remove apenas resíduos identificados por marqueiras de teste e imprime auditoria; `npm run db:verify` só inspeciona. Backup lógico pré-restauração guardado fora do repositório em `C:\Users\Marcelo\AppData\Local\Temp\opencode\musicgalaxy_backup_20261129.sql`. Estado verificado: **7 tabelas**, **99 tipos** (46 formatos, 30 edições, 13 instrumentais, 10 playbacks), **3 fontes**, zero artistas/obras/versões, zero resíduos de teste, zero fontes proibidas, zero órfãos.
- **`seed_release_types.sql` é complemento, não fonte principal** — tem 99 entradas e usa `INSERT IGNORE`, mas a restauração continua vinda do `schema.sql`. `database/migrations/add_youtube_video_id.sql` é registro histórico, com os comandos comentados; o índice legado não faz parte do schema.
- **Testes não dependem de acervo prévio** — `readEndpoints.test.ts` cria sua própria fixture (`api-test-fixture-v1`) e a remove ao final. Antes, seis casos falhavam apenas porque o banco recém-restaurado estava vazio. Logs/cache com marcador `zzzo` deixados pelas suítes são removidos por `db:restore`.
- **Rotas administrativas realmente protegidas** — `exigirChaveAdmin` está ligado em `POST /api/search/ingest` e `POST /api/releases/:id/audio-source`. Com `ADMIN_API_KEY` definida, exige `Authorization: Bearer <chave>` ou `X-Admin-Key`; sem chave em produção, responde 503; em desenvolvimento sem chave, continua livre para uso local.
- **`GET /api/stats` existe e é honesto** — o controller antes estava órfão, agora está roteado. A lista `audio_providers` vem de `SELECT DISTINCT audio_source_provider` do banco, não de uma lista suposta de provedores.
- **Erro técnico não vaza para o aplicativo** — em produção, erro 500 genérico e falhas do pipeline de download devolvem mensagens em português; detalhe de axios/FFmpeg/MariaDB fica só no log. Respostas de reconhecimento e validação já usavam o contrato em português.
- **Publicação da versão alinhada** — o aplicativo é `1.0.1` (`mobile/package.json`, `app.json` e `VERSAO_APLICATIVO`), `android.versionCode=2`, e o servidor publica `APP_VERSAO_PUBLICADA=1.0.1` no `.env` e no `.env.example`. Sem isso, o aviso de atualização nunca apareceria.
- **Infraestrutura enxuta** — `docker-compose.yml` agora contém só MariaDB (porta 3307) e exige senhas do ambiente; `.env.docker.example` documenta as variáveis. `.dockerignore` na raiz impede que `.env`, `node_modules` e código nativo entrem no contexto de build; o `Dockerfile` copia `database/` porque `db:restore` lê o schema de lá. Redis e Mailpit foram removidos por serem serviços ociosos e fora da stack autorizada.
- **Jamendo sem número inventado** — provider opcional, ativo só com `JAMENDO_CLIENT_ID`. Faixas com `audiodownload_allowed=false` são descartadas. A API documenta `mp32` como VBR, então o candidato sai com `quality: 'MP3 VBR'` e sem `bitrate`: a taxa exata é lida do arquivo pelo pipeline. Dependências `pino`/`pino-http` e o arquivo de tipos órfão foram removidos.
- **Identidade visual não foi tocada** — nenhum token, cor, componente ou texto de interface foi alterado nesta rodada; todas as mudanças são de dados, robustez, segurança e velocidade.
- **Ambiente verificado em 29/11/2026 (sem suposição)** — `ADMIN_API_KEY` de 64 caracteres gerada no `.env` local e provada numa instância `NODE_ENV=production` (401/401/400); `DISCOGS_TOKEN`, `AUDD_TOKEN`, `JAMENDO_CLIENT_ID` e sessão EAS (`whoami` → "Not logged in") ausentes, então capas detalhadas, reconhecimento, Jamendo e assinatura de produção permanecem desligados até o dono configurar. JDK 21 instalado, mas sem SDK Android (download a ~60 KB/s interrompido) e sem aparelho físico/iOS: nenhum APK foi gerado nesta máquina. Commit/push em `origin/main`: `64df752` e `9a50969`.

## Comandos de Desenvolvimento

### Frontend (Mobile)
```bash
cd mobile
npm install
npm start
```

### Backend (API)
```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

### Banco de Dados
```bash
# Via phpMyAdmin: http://localhost/phpmyadmin
# Ou linha de comando (schema inclui seeds automaticamente):
mysql -u root -p -P 3307 musicgalaxy < database/schema.sql
```

### Build do APK (EAS)
```bash
cd mobile
npx eas-cli login            # uma vez, com conta Expo
npx eas-cli build --platform android --profile preview
```
- O `eas.json` gera **APK** (`buildType: "apk"`) nos três perfis (development, preview, production)
- O backend não está embutido no APK: o usuário informa o endereço na tela de Ajustes (seção "Servidor da API"), salvo no aparelho
- Ícone do app: `mobile/assets/icon.png` (fundo transparente, canal alfa real)
- **Sem conta Expo, o APK de release pode ser gerado localmente com Gradle** — o Java não consegue gravar dentro da árvore do projeto (o caminho do perfil do Windows tem acento), então a compilação roda fora do repositório: código sincronizado em `C:/Users/Public/mgbuild/mobile`, `GRADLE_USER_HOME=C:/Users/Public/mg-gradle`, SDK espelhado em `C:/Users/Public/mg-sdk`, temporários em `C:/Users/Public/mg-tmp` e JDK 21. O release sai assinado com o keystore de depuração (instala sem recusa em aparelho de teste) em `C:/Users/Public/mgbuild/mobile/android/app/build/outputs/apk/release/app-release.apk`; a assinatura de produção continua sendo do dono, via EAS
- **Níveis de API do Android — somente 2025 em diante** — o aplicativo é distribuído **apenas** para os Androids lançados em 2025 ou depois, ou seja, a partir do **Android 16 (nível de API 36)**. Isso é fixado em `mobile/app.json` pelo plugin `expo-build-properties` (`minSdkVersion`, `compileSdkVersion` e `targetSdkVersion` = 36): o plugin escreve `android.minSdkVersion=36` em `android/gradle.properties`, e é de lá que o plugin `expo-root-project` do Expo lê o valor aplicado em `app/build.gradle`. Em Androids anteriores, é o próprio instalador do sistema que recusa o APK — o aplicativo não roda em 2024 ou antes. O `expo-build-properties` entrou porque **é preciso mudar um nível** (a regra do próprio AGENTS.md previa isso); versão `57.0.22`, publicada em 24/09/2026, par com o SDK 57 e peer `expo: *`
- **`android.versionCode` precisa subir a cada publicação** — `mobile/app.json` traz `versionCode: 1` e `version: 1.0.0`. Publicar uma versão nova exige **aumentar os dois** (por exemplo, `1.0.1` com `versionCode: 2`): com o mesmo `versionCode`, o Android recusa a instalação da atualização por ser da mesma versão
- **Verificação em execução** — `mobile/src/services/compatibilidade.ts` lê o nível de API do aparelho (`Platform.Version`) e `mobile/src/screens/TelaCompatibilidade.tsx` substitui o aplicativo por uma tela explicativa quando o aparelho é anterior ao mínimo, com o caminho para atualizar o Android e o botão de buscar a versão mais nova pela internet. No navegador e no iOS nada muda
- O projeto nativo (`mobile/android/`) é **gerado** por `npx expo prebuild` e não é versionado; `local.properties` guarda o caminho do SDK da máquina e nunca deve ser commitado

## Integração com Fontes Externas

### Fontes de Dados
- **MusicBrainz** - Banco de dados aberto de metadados musicais
- **Cover Art Archive** - Capas oficiais associadas ao MusicBrainz
- **Discogs** - Catálogo com detalhes de formatos físicos e variações
- **Internet Archive** - Acervo aberto com áudio; descoberta via APIs públicas do archive.org, sem chave e sem login (Regra 3)
- **Openverse** - Acervo aberto global de áudio Creative Commons (`api.openverse.org/v1/audio/`), **sem chave e sem login**. Indexa Jamendo (faixa inteira), Wikimedia Commons (arquivo inteiro) e Freesound (só prévia, descartada pela Regra 10). Limite anônimo medido: 100 requisições/min e 1.000/dia
- **AudD** - Serviço de identificação de música por áudio (reconhecimento sonoro). Exige credencial de desenvolvedor; a chave fica **apenas** no backend

### Estrutura de Integração
```
backend/src/services/
├── sources/
│   ├── types.ts
│   ├── nomesOficiais.ts         # Regra 8 — nomes oficiais, sem sufixo inventado
│   ├── musicBrainzAdapter.ts
│   └── discogsAdapter.ts
├── audioSource/
│   ├── webAudio.ts               # guard anti-SSRF + lista negra (Regra 3)
│   ├── sourceOrchestrator.ts     # busca em paralelo, exact match, ranking
│   ├── exactMatchEngine.ts
│   ├── qualidadeFaixa.ts          # Regra 10 — piso de duração + marcador de vinheta
│   ├── tagWriter.ts                # etiquetas oficiais + capa oficial embutidas no arquivo
│   ├── loudness.ts                 # ITU-R BS.1770 medido no arquivo → etiquetas ReplayGain/R128
│   ├── sourceRanker.ts
│   └── providers/
│       ├── internetArchiveProvider.ts
│       ├── openverseProvider.ts    # acervo CC global sem chave (Jamendo/Wikimedia)
│       ├── jamendoProvider.ts      # exige JAMENDO_CLIENT_ID do dono
│       ├── genericWebProvider.ts
│       └── directLinkProvider.ts
├── cache/
│   └── externalApiCache.ts
├── covers/
│   └── coverResolver.ts          # Regra 1 — capa oficial (CAA/Discogs) em segundo plano
├── rateLimiting/
│   └── rateLimiter.ts
├── recognition/
│   ├── types.ts                # contrato normalizado + status possíveis
│   ├── audioPayload.ts          # validação da amostra (base64, formato, tamanho)
│   ├── recognitionService.ts    # escolhe o provedor e traduz erros
│   └── auddProvider.ts          # adaptador do AudD (credencial no backend)
└── ingestion/
    ├── searchOrchestrator.ts
    └── ingestionLogger.ts
```

O lado do aplicativo do reconhecimento sonoro:
```
mobile/src/
├── hooks/useReconhecimentoSonoro.ts      # captura (12 s, imediata), cancelamento, limpeza
├── components/PainelReconhecimento.tsx   # painel de estado e resultado
└── services/
    ├── reconhecimento.ts                  # transporte (POST /api/recognize)
    └── reconhecimentoContrato.ts         # contrato puro (status, mensagens, termo de busca)
mobile/tests/reconhecimento.test.ts       # testes do contrato puro (node:test)
```

### Catálogo do MusicBrainz — busca por artista e por gravação
- **Nome de artista primeiro** — `buscarPorTermo` começa tentando reconhecer o termo como artista (`/artist?query=artist:"term"`), com igualdade de nome normalizado (sem acentos, sem pontuação) e pontuação ≥ 95; falhar nesse ramo não impede a busca por gravação.
- **Piso de catálogo** — só é aceito artista com **≥ 20 releases** no MusicBrainz (`release-count`), lido numa chamada de contagem antes da varredura. Sem esse piso, uma banda de mesmo nome que a música (por exemplo "One More Time", 8 releases) sequestrava o termo no lugar do Daft Punk (556).
- **Discografia com faixas, em páginas** — `/release?artist={MBID}&inc=recordings+artist-credits+labels+release-groups&limit=100&offset={n}&type=album|single|ep`, andando as páginas até juntar **30 discos distintos** (no máximo 6 páginas). Antes era uma chamada única de 50 prensagens com teto de 10 discos, o que deixava metade do catálogo de fora; medido em 26/10/2026: "tim maia" → 23 discos / 336 versões em 11,4 s e "milton nascimento" → 31 discos / 353 versões em 8,8 s.
- **Prensagens agrupadas** — os discos são deduplicados por `release-group.id` (CD, vinil, remaster do mesmo álbum contam uma vez) e fica a data mais antiga.
- **Uma obra por faixa** — cada faixa vira uma obra (`work`), com o ano de `recording.first-release-date` quando existe e o ano do disco quando não. O artista da obra é sempre o artista pesquisado, não o crédito da faixa (que fragmentava o catálogo em "ABBA (Björn, Benny, Agnetha & Frida)" e afins).
- **Nome oficial, sem sufixo (Regra 8)** — `version_name` e `work_title` recebem o título oficial da faixa; `album_name` recebe o título oficial do disco. "Compilation", "Live", "Remix" e demais tipos secundários vão para `release_type`, nunca para o nome — o código que colava `(Compilation)` foi removido.
- **Identidade única da versão** — `external_id` = `release:faixa:recording`, então o mesmo disco em outra prensagem não duplica versões; `quality` representa o suporte (`media[].format` → Vinyl/CD/Digital…) e `source_reference_url` aponta para o release no MusicBrainz.
- **Faixas sem música descartadas** — títulos como `[unknown]`, `[untitled]`, `[silence]`, `[data track]` e `[video]` não entram no catálogo.
- **Busca por gravação continua sendo o caminho 2** — para nome de música ou termo livre, cada palavra com 2+ letras vira um grupo `(recording OR artist OR release)` combinado por AND. A API não oferece ordenação por popularidade, então a qualidade dos resultados depende do catálogo por artista descrito acima.
- **Verificação real desta rodada (2026-10-23)** — "the beatles" saiu de **0** para **7 versões com áudio** (148 pendentes), "adele" **7**, "coldplay" **11**, "metallica" **2**; as obras criadas por essas buscas somam **190** (`id > 3800`).

### Ingestão — uma por termo e gravação serializada
- **Uma ingestão por termo** — `ingerirPorTermo()` guarda a execução em curso num mapa por termo normalizado; quem chega enquanto ela roda (duplo toque, duas abas, paginação) espera e recebe **o mesmo resultado**, em vez de abrir outra consulta ao MusicBrainz e ao Discogs. Sem a trava, o mesmo termo era buscado em paralelo e a gravação duplicava trabalho.
- **Gravação uma de cada vez** — artista e obra são criados com "SELECT e depois INSERT" e as tabelas não têm índice único em nome/título; duas ingestões de termos diferentes podiam passar pelo mesmo teste ao mesmo tempo e criar linhas repetidas. `gravarComExclusividade()` faz a persistência rodar em série — o custo é baixo porque a espera real está nas fontes externas.
- **A auditoria registra também o "não tem"** — `executarIngestao()` grava `status='not_found'` por fonte quando ela responde com zero itens, e estoura quando **nenhuma** fonte respondeu. Antes só existia linha de log com `releases.length > 0`, o que deixava a busca sem rastro algum: medido em 26/10/2026, "mambolado" e "arthur kusoski" não tinham **nenhuma** linha no `ingestion_log` embora o cache mostrasse `[]` das duas fontes. Consequência honesta para quem usa o endpoint administrativo: `POST /api/search/ingest` agora **falha** quando as duas fontes não responderam, em vez de afirmar `success` com contadores zerados.
- **Evidência (2026-10-23)** — três `POST /api/search/ingest` para "portishead", dois disparados juntos e um 2 s depois, responderam em **3 s** com os mesmos números (**37 obras, 115 versões**); o banco ficou com **115 releases e 115 `external_id` distintos** e **um único** artista "Portishead" (`id` 3323).

### Descoberta de Áudio em Sites Abertos
- `SourceOrchestrator` consulta os provedores em paralelo e só aceita candidato com classificação `EXACT_MATCH` (pontuação ≥ 90 no `ExactMatchEngine`).
- `InternetArchiveProvider` usa três consultas Lucene progressivas no `advancedsearch.php` (artista+título em qualquer campo, artista+título restrito ao creator, artista — no **creator ou no título** do item), com parada antecipada quando já há fonte forte; metadados têm cache em memória de 30 min (100 itens) e o orçamento total da busca é de 28s.
- **`OpenverseProvider` é o acervo global sem credencial do dono** — `api.openverse.org/v1/audio/` responde sem chave e sem login; limite anônimo medido nos cabeçalhos em 30/11/2026: **100 req/min e 1.000 req/dia** (o ritmo interno de 1 req/s e o cache de descoberta mantêm o consumo dentro disso). Os resultados reais entregam **arquivo inteiro** com `206 Partial Content`: Jamendo (MP3 VBR, ex.: 231 s / 20,2 MB), Wikimedia Commons (ogg/flac). O Freesound aparece só como prévia (`-hq.mp3`) e é descartado (Regra 10).
- **A consulta do Openverse é por título, com recuo** — medido em 30/11/2026: o `q` exige **todas** as palavras (é um AND), então `"Daniel Bautista Moonlight Sonata"` devolvia **0** contra **16** de `"Moonlight Sonata"`, e `"Bohemian Rhapsody"` devolve **0** (não há cópia CC). `consultasDeTitulo` tenta o título inteiro e só então o título sem parênteses e uma versão de quatro palavras; o parâmetro `creator` foi testado e a API **o ignora**. O filtro `category=music` também foi retirado da consulta: ele escondia o Wikimedia Commons, cujos itens não declaram categoria — a categoria só é usada para **descartar** o que vem declarado fora de música.
- **Resultado real do Openverse, com exact match** — `Daniel Bautista — Moonlight Sonata`: 20 resultados, 17 músicas inteiras, **1 EXACT_MATCH com 100,0** (318 s); `Mansur Samba Trio — Samba Simples`: **1 EXACT_MATCH 100,0** (250 s). O teste de integração do resolver (release fictícia, `id=0`, sem gravar nada) rodou os **5 provedores**, recebeu **18 candidatos**, teve **2 exact matches** e escolheu em **5,5 s**; o Openverse respondeu em **252 ms**. Quando não há cópia CC da faixa, ele devolve zero — e isso é resposta, não invenção.
- **Qual item abrir é escolhido pela afinidade, não pela ordem da API** — `pontuarDocumento`/`ordenarPorAfantidade` ordenam os documentos por título, criador e identificador (campos que **já vêm** na resposta da busca; escolher custa zero requisições). Motivo medido em 26/10/2026: a consulta por "Skank" devolve 20 itens dominados por homônimos ("Mournful Skank", "Zarbsong") e os discos `Skank - O Samba Poconé (CD)` / `Skank - Calango (1994)` caem nas posições 15 e 16; abrindo só os primeiros, a faixa voltava como "sem fonte". A faixa pedida é comparada **sem espaços**, porque o upload cola as palavras (`obeijo-e-a-reza` declara "O Beijo e a Reza"). Efeito: "Skank — Saideira" e "Skank — Vou Deixar" saíram de **0** para **1 candidato** cada.
- **Crédito em lista não é artista diferente** — `ExactMatchEngine.separarCreditos` divide por `&`, `feat.`, `vs.`, `x`, vírgula, `+`, `;` e `/`; o artista pedido aparecer entre os creditados vale igualdade. Dois casos medidos: "Major Lazer & DJ Snake - Lean On" (154 versões presas em PROBABLE_MATCH 84,3) e o `creator` do archive.org unido com ponto-e-vírgula — **"Skank;Skank"** dava 50% de artista e a faixa morria em 82,5 depois de o arquivo já ter sido encontrado (agora 100 / EXACT_MATCH).
- **O nome do arquivo manda na variante** — em `escolherIdentidade`, se o próprio nome do arquivo declara uma variante que a release não pede (`(Intro Te`, `(Live)`), o candidato é descartado antes de a etiqueta de título do upload ter peso; "intro" e "outro" são marcadores de variante, e uma música que realmente se chama "Intro" continua aceita. Medido em 23/10/2026 com Nirvana: o arquivo de introdução do show pontuava 100; agora o item escolhido é `06 Smells Like Teen Spirit.mp3`.
- **Nenhum motor de busca é dono da descoberta** — o `GenericWebProvider` consulta dois motores, cada um com estado próprio (cooldown e bloqueios por motor, ritmo mínimo de 20 s). Um motor que responde **200 com página de espera** não é "zero resultados": a resposta é conferida contra o `marcadorDeResultado` do motor, espera 4 s, repete uma vez e só então registra bloqueio e entra no backoff. Medido em 23/10/2026: **20 e 18 páginas compatíveis** enquanto o Brave estava em cooldown de 300 s.
- **Página de "sem resultados" não é bloqueio** — as três situações agora têm predicados próprios em `backend/src/services/audioSource/providers/genericWebProvider.ts` (`heDesafioAntiBot`, `hePaginaDeEspera`, `hePaginaSemResultado`). O defeito corrigido em 26/10/2026: a página honesta `No search results found.` caía no ramo "resposta sem lista de resultados" e entrava no backoff de **5 min dobrando até 2 h** — como um dos motores é o único que responde nesta máquina, a descoberta ficava cega depois de o motor ter respondido corretamente. O negativo **zera** `bloqueiosSeguidos`. Prova no log: `Motor marginalia não encontrou a música (sem bloqueio do motor)`.
- **O orçamento do provedor tem de caber o ritmo do motor** — ritmo mínimo de 20 s por motor e orçamento de busca de 30 s faziam a lista chegar **depois** do fim do tempo: a rodada fechava `paginas=0 candidatos=0` havendo 20 páginas compatíveis. As consultas caíram de três para **duas** (`"Artista" "Título" mp3` e a mesma sem aspas) e `timeouts.search` subiu para **45 s**. Depois: `paginas=4` e `paginas=6` realmente visitadas.
- **A quarta consulta do Archive é aditiva** — `montarConsultasDoArchive` mantém as três de frase exata e acrescenta uma em que **só o artista é afrouxado** termo a termo, com o título ainda como frase; ela só roda quando as anteriores não acharam nada (`if (indice >= 2 && candidatos.length > 0) continue`). A/B em 20 faixas pendentes: **10/20 → 14/20** itens encontrados; sozinha ela regredia (Cannibal Corpse 6→0). `creator:("Soul II Soul")` devolve **0** contra o upload **"Soul II Soul's KEEP ON MOVIN'"** — foi essa consulta que chegou ao item.
- **A cobertura atual é medida, não suposta** — banco em 26/10/2026: **7.428 versões**, **1.005 com áudio (13,5%)**, e **as 1.005 fontes são `internet-archive`**; o `generic-web` ainda não produziu uma única fonte persistida (as páginas dos motores são lojas/conversores que devolvem **403** ou estouram o `timeout` de 8 s). Um artista sem arquivo de faixa única no acervo aberto **fica sem versão no aplicativo** (Regra 7): "Soul II Soul" tem 349 versões, 0 com áudio, e o único item do Archive é a face inteira do disco num m4a de **91.045.616 bytes / 2.666 s**, rejeitado pelo portão (`REJECTED — "Título muito diferente"`). Isso é limitação de fonte, não de ordenação de busca; aproximar da cobertura do deemix exigiria plataforma de música, que a Regra 3 proíbe.
- **Resultado negativo também é cache** — o cache de descoberta do `SourceOrchestrator` grava o fracasso por 30 min (o sucesso, 1 h; teto de 2000 entradas), para a fila não refazer três consultas de motor + requisições de metadados toda vez que a mesma faixa sem fonte volta à frente.
- **O cache serve à fila, não ao pedido do usuário** — `discover(identity, { forcarBusca })`: quando a fonte salva no banco **saiu do ar** (ou quando `reDescobrir` é pedido explicitamente), o orquestrador **ignora o cache** e vai à fonte. Medido em 26/10/2026: sem isso, o log dizia "Fonte salva indisponível — redescobrindo" e a busca caía no cache positivo de 1 h, devolvendo **a mesma URL morta** — o download falhava duas vezes com o mesmo erro. Com o furo: `Busca forçada: cache de descoberta ignorado` → `provider=internet-archive score=100.0` (33,8 s, rede real). O cache negativo continua valendo para a fila da Regra 7; só não vale contra uma tentativa nova.
- **Mapa verificado dos acervos abertos (26/10/2026, com a saída HTTP de cada um)** — a pergunta do dono foi "buscar em todos os sites e plataformas abertas do mundo inteiro"; o que segue é o que foi medido, não o que a documentação promete:
  - **Jamendo** — API viva e **entrega a faixa inteira** (os campos `audio` e `audiodownload` da doc; pedido real respondeu `206` com `Content-Range: bytes 0-0/3291136` = os 272 s completos a 96,8 kbps, não um trecho de 30 s). **Exige `client_id` próprio** do portal de desenvolvedor: sem ele `code 5 "Invalid Client Id"`, e o id de exemplo da doc está suspenso (`code 11`). **Depende de cadastro do dono** — plano padrão "read only", sem login para o usuário final.
  - **Free Music Archive** — o site **não serve programa**: `api.freemusicarchive.org` não resolve DNS e `/genre/Rap`, `/music/…`, `/api/get/albums.json`, `/dl/…` dão **404**; `files.freemusicarchive.org` dá **403**. Mas **16.797 itens do FMA estão espelhados no archive.org** (`collection:freemusicarchive`), em arquivo por faixa, com `licenseurl` Creative Commons e capa ao lado — ou seja, **já alcançáveis pelo provedor que existe**, sem chave nem código novo.
  - **ccMixter** — API pública funciona (200), mas o arquivo é **protegido por hotlink**: sem `Referer` → **403**, com `Referer` forjado do próprio site → 200. **Não implementado**: falsificar cabeçalho de referência é contornar o controle de acesso da fonte, não usar uma fonte aberta.
  - **Musopen** — site atrás de desafio JavaScript da Cloudflare ("Just a moment…", 403) e `api.musopen.org` com **404** em nove caminhos tentados. No archive.org há 34 itens `collection:musopen`, mas um deles é um **ZIP de 47 GB** do álbum inteiro — não é arquivo de faixa.
  - **SoundCloud / Bandcamp / ReverbNation** — fora por decisão e por fato: SoundCloud é plataforma (Regra 3) e o fluxo antigo de `client_id` responde **401**; Bandcamp só oferece API a labels, com `client_secret` preso a login; ReverbNation responde "for internal use only".
  - **Live Music Archive (etree)** — ganho real e medido: esses itens têm **`mediatype` = `etree`, não `audio`**, então o filtro de hoje **não os vê**; "Grateful Dead" passaria de 9.354 para **38.053 itens (4,07×)** aceitando os dois. Custa caro em precisão: o nome do arquivo é `dead2004-07-01d1t01.flac` (sem título — a identidade teria de vir das `tracks` do item, contra a Regra 7 de ler o próprio arquivo) e o `licenseurl` do item veio **vazio**. **Decisão do dono pendente**, nada foi mexido por conta própria.
- **Nenhum acervo novo entrou no código até aqui** — a cobertura continua **100% internet-archive** nas 1.005 fontes do banco. O que existe fora disso é pendência listada acima, com o motivo medido; "adicionar fonte" sem endpoint verificável não é melhoria, é código morto.
- O arquivo entregue é sempre validado pelo guard `auditarUrl()` antes de qualquer requisição; o download passa por `HEAD`/`Range` e o stream suporta `206 Partial Content`.
- Validação real (2026-10-23) da release 40 (Daft Punk — One More Time): descoberta em 1,6s, stream `206` com `Content-Range: bytes 0-2047/12817079`, download MP3 de 12.817.079 bytes (assinatura ID3) e cache-hit em 0,39s. O primeiro download direto do archive.org levou ~115s (≈111 KB/s); é latência da fonte, não do pipeline.
- Instrumental/remix/live só são usados quando a própria release pede essa versão; lançamentos originais nunca recebem um áudio alternativo.

### Reconhecimento Sonoro (identificar a música que está tocando)
- **Fluxo — simples como o de um aplicativo de identificação** — o botão de microfone no campo de busca (`mobile/src/screens/BuscaScreen.tsx`) aciona `mobile/src/hooks/useReconhecimentoSonoro.ts`, que **começa a ouvir na hora** (sem contagem prévia), grava **12 segundos**, apaga o arquivo de origem e envia a amostra em base64 para `POST /api/recognize`. Ao identificar, o painel (`mobile/src/components/PainelReconhecimento.tsx`) mostra a faixa e **a busca no catálogo dispara sozinha** com título + artista — o usuário não precisa tocar em mais nada. As ações restantes são "Identificar outra" e "Fechar". O painel exibe a contagem decrescente dos 12 s durante a captura.
- **Contrato** — status possíveis: `matched`, `no_match`, `permission_denied`, `microphone_unavailable`, `network_error`, `provider_error`, `invalid_request`, `cancelled`. O campo `confidence` só aparece quando o provedor entrega uma medida documentada; nenhum metadado é inventado pelo Music Galaxy. O campo opcional `demo` (ver abaixo) não altera o contrato.
- **Amostra inválida não é serviço indisponível** — campo ausente, base64 corrompido ou formato não aceito respondem **400** com `data.status = "invalid_request"`; o painel mostra "Amostra de áudio inválida" e não "Serviço indisponível". Antes os dois casos chegavam como `provider_error` e a mensagem culpava o provedor por um pedido fora do contrato. Falha real do provedor (5xx, 429) continua `provider_error`.
- **Limites da amostra** — base64 de 1 KB a 2 MB, áudio de 2 a 30 segundos, formatos `mp3`, `m4a`, `wav`, `flac`, `ogg`, `webm`, `aac`. A duração é lida do próprio arquivo (`backend/src/services/recognition/duracaoAmostra.ts`): WAV, FLAC e M4A têm leitura exata; MP3 é aproximada; formatos sem duração no cabeçalho (OGG, WebM) usam a janela tolerante de 2 a 45 segundos e nunca são recusados só por estimativa. Amostra inválida é recusada com mensagem em português, e a validação do pedido vem antes da checagem de credencial do provedor.
- **Privacidade** — a credencial do provedor fica somente no `backend/.env`; ela nunca vai para o aplicativo, para o APK, para o código nativo ou para log. A gravação é temporária, apagada logo após a análise e não é gravada no banco.
- **O destino da amostra é informado ao usuário** — a tecnologia escolhida (API externa) exige o envio do áudio: o trecho sai do aparelho, vai ao servidor do Music Galaxy e dali ao serviço de reconhecimento. Isso está escrito no painel (durante a captura), no manual do aplicativo e na permissão de microfone do sistema (`microphonePermission` do plugin `expo-audio`). Nada é gravado, nem no aparelho depois da análise, nem no MariaDB, nem em log.
- **Situações diferenciadas na interface** — o aplicativo produz o status normalizado de cada falha (permissão negada, microfone indisponível, sem conexão, serviço indisponível, cancelamento) e o painel mostra um título específico para cada uma, sempre lembrando que a busca por texto continua funcionando. O contrato puro vive em `mobile/src/services/reconhecimentoContrato.ts`, testado fora do aparelho (`mobile/tests`).
- **Uma tentativa por vez e cancelamento com desfecho** — tocar no microfone durante uma identificação cancela a anterior (o travamento de reentrada vale da preparação até o fim do envio, e a requisição em voo é abortada). Cancelar durante a gravação ou o envio mostra "Identificação cancelada"; depois do desfecho, o botão "Fechar" apenas dispensa o painel (`limparResultado`). Cada tentativa tem um número de geração: gravação e resposta atrasadas de uma tentativa cancelada são descartadas. O painel e o hook nunca deixam o microfone ativo ao sair da tela, ao ir para segundo plano ou ao cancelar.
- **Faixa fora do catálogo** — quando a busca vem de uma faixa reconhecida e o catálogo não devolve versões, a tela mostra "Essa faixa ainda não está no catálogo" em vez de um "nada encontrado" genérico; histórico, filtros e busca por texto não são apagados.
- **Modo de demonstração funciona de imediato** — sem `AUDD_TOKEN` próprio, o servidor usa o **token público de demonstração `test`** que o próprio AudD publica no exemplo oficial da documentação (`backend/src/services/recognition/auddProvider.ts`, `TOKEN_DEMONSTRACAO_AUDD`; decisão em `criarProvedor`/`lerTokenAudd` no `recognitionService.ts`). A cota é limitada e **não é publicada pelo fornecedor**; por isso a resposta traz **`demo: true`** e o painel avisa "Identificado em modo de demonstração". Quando a cota acaba, o código **901** responde **429** com mensagem própria ("limite do modo de demonstração atingido; configure uma credencial AudD"). `AUDD_DEMO_MODE=off` desliga o recuo: sem token, a rota volta a responder **503** com "não está configurado".
- **Conferir a credencial em um comando** — `npm run recognize:check` (em `backend/`) lê o `backend/.env`, diz se a credencial em uso é o token público de demonstração ou o token próprio e faz **uma chamada real** ao AudD: sem `--amostra` envia um tom de 440 Hz de 3 s (o AudD responde "sem correspondência", o que prova que o token foi aceito) e com `--amostra "C:\...\trecho.mp3"` devolve a faixa identificada. A credencial nunca é impressa. Script de diagnóstico em `backend/scripts/verificar-reconhecimento.ts`, fora de `src/` (não entra no build do servidor).
- **Pronto para uso, sem nada por fora** — o backend sobe **sem arquivo `.env`**: `database.ts` aplica os padrões locais (`127.0.0.1`, porta `3307`, `root` sem senha, banco `musicgalaxy`) e o reconhecimento cai no token público. Medido em 30/11/2026 com o `.env` removido e uma instância em `PORT=3010`: o servidor subiu, a conexão com o MariaDB foi estabelecida e `POST /api/recognize` com a amostra real respondeu **HTTP 200 em 861 ms** (`Killer Queen`/`Queen`, `demo: true`). `ffmpeg`/`ffprobe` também não são instalados por fora — vêm de `ffmpeg-static`/`ffprobe-static` nos `node_modules`.
- **A subida diz o estado do reconhecimento** — `index.ts` imprime `[RECOGNITION] Pronto — modo de demonstração (nenhuma configuração necessária)` (ou "credencial própria configurada", ou o aviso de provedor desligado com `AUDD_DEMO_MODE=off`). A credencial nunca é impressa. O log do banco passou a mostrar a configuração efetiva (`127.0.0.1:3307/musicgalaxy`) em vez de `undefined` quando não há `.env`.
- **`ts-node` carrega as declarações ambientais** — `backend/tsconfig.json` tem `"ts-node": { "files": true }`. Sem isso, `npx ts-node src/index.ts` falhava com **TS7016** (`compression` sem tipos) mesmo com `npx tsc --noEmit` limpo, porque o ts-node só compila o que é importado a partir da entrada e não abria `src/types/compression.d.ts`. O `npm run dev` não sofria por usar `--transpile-only`, mas qualquer script/execução direta sofria.
- **Medido de ponta a ponta nesta máquina (30/11/2026)** — amostra real de 12 s de Queen — Killer Queen (289.782 B, MP3): **HTTP 200 em 935 ms**, `{status:"matched", title:"Killer Queen", artist:"Queen", album:"Greatest Hits - We Will Rock You Edition", provider:"audd", demo:true}`. Um tom de 440 Hz de 3 s (sem música) respondeu **HTTP 200** com `{status:"no_match", provider:"audd", demo:true}` — resposta honesta, não erro. O mesmo token também foi validado por chamada direta ao AudD com MP3, M4A e WebM, todos **HTTP 200** com a mesma faixa. O `recognize:check` reproduz os dois casos (445 ms e 614 ms nas execuções de 30/11/2026).
- **A cota do token de demonstração é real e pequena — medido** — após **8 identificações** feitas nesta máquina em 30/11/2026 (7 durante a validação e 1 no `recognize:check`), o AudD passou a responder **código 901** e a rota devolveu **429** com a mensagem própria; nova tentativa **90 s depois** continuou em 429. Ou seja: o modo demonstração serve para o aplicativo abrir e identificar de imediato, **não** para uso contínuo. A página oficial do AudD (lida em 30/11/2026) informa **300 requisições grátis no cadastro** e planos a partir de **US$ 5/mês com 1.000 requisições** — o token é pessoal, preso à conta, e por isso não pode ser embutido no projeto. O aplicativo não quebra: o painel mostra o texto do 429 e a busca por texto continua.
- **O Shazam privado não foi adotado** — as variantes medidas de `amp.shazam.com/discovery/v5/...` responderam **HTTP 415 com corpo vazio** em MP3/WAV/PCM, com `Content-Type` `application/octet-stream`/`audio/mpeg`/`audio/raw` e UAs okhttp/Dalvik. Não é API oficial, não é contrato publicamente suportado: implementar seria suposição, não integração.
- **Fora do escopo da Regra 3** — o reconhecimento identifica a obra, mas **não** fornece áudio: as versões exibidas continuam vindo do catálogo e sendo filtradas por `audio_source_url` (Regra 7). Identificar uma música nunca autoriza obter, baixar ou reproduzir áudio de plataforma proibida.

### Decisão de tecnologia do reconhecimento (AudD × ShazamKit × ACRCloud)
Comparação feita em 23/10/2026 contra a documentação oficial de cada fornecedor. O que está **verificado** nesta rodada:

| Critério | AudD (escolhido) | ShazamKit (Apple) | ACRCloud |
|---|---|---|---|
| Integração | API HTTP pelo backend Node.js | SDK Android em AAR + token de desenvolvedor | API HTTP (ou SDK) |
| Credencial | `api_token` no corpo do formulário | Token de desenvolvedor da conta Apple (Media Identifier + chave privada) | Chave e segredo de assinatura |
| Depósito do SDK | — | Arquivo `shazamkit-android-release.aar` baixado à mão, colocado em `libs/`, com `flatDir` no Gradle | — |
| Dependências nativas | nenhuma | `kotlinx-coroutines`, `okhttp`, `retrofit` + módulo nativo em Kotlin | nenhuma |
| Áudio de entrada | arquivo (mp3, m4a, wav, flac, ogg, webm, aac) | PCM 16 bits mono, 48/44,1/32/16 kHz | arquivo ou *fingerprint* |
| Internet | sim | sim, para consultar o catálogo | sim |
| Custo | teste de 300 requisições; planos a partir de US$ 5/mês (1.000 requisições) | conta de desenvolvedor Apple | cotação a consultar |
| Linha de base do projeto | já atendida (minSdk 36) | o SDK exige API 21, abaixo da linha do projeto | a avaliar |

- **Por que AudD agora** — o fluxo já é nativo do backend Node.js existente, não exige módulo nativo em Kotlin nem AAR baixado à mão, não exige conta de desenvolvedor Apple para funcionar, mantém a credencial só no servidor e a taxa é previsível. Trocar de provedor continua possível: `criarProvedor()` (`backend/src/services/recognition/recognitionService.ts`) escolhe o adaptador por `RECOGNITION_PROVIDER`.
- **ShazamKit fica registrado como alternativa** — exigiria AAR manual, token de desenvolvedor e um módulo nativo em Kotlin dentro de um projeto que hoje não tem módulo nativo e não aceita dependência nativa nova sem autorização do dono. **A prova de conceito lado a lado não foi executada** (classificada como **NÃO VERIFICADO**): depende de conta de desenvolvedor Apple e da comparação de taxa de acerto com as mesmas amostras.
- **ACRCloud não foi descartada** — é a alternativa mais próxima em modelo (API com assinatura). A documentação de referência não entregou conteúdo textual verificável na consulta desta rodada, então preço, limite de amostra e latência estão **NÃO VERIFICADOS**.
- **Linha de base do Android** — a especificação técnica pede "Android 15 (API 35) e posteriores"; o projeto exige **somente 2025 em diante**, ou seja, Android 16 (API 36). A regra do projeto é mais restritiva e continua valendo: baixar o `minSdkVersion` para 35 autorizaria a instalação em aparelhos de 2024, contrariando o pedido do dono. A divergência fica registrada, não "corrigida" por conta própria.
- **iOS** — permanece no escopo. A permissão de microfone é declarada pelo plugin `expo-audio` (`NSMicrophoneUsageDescription`), com o mesmo texto do Android. A versão mínima de iOS segue a do React Native 0.86 (iOS 15.1+); **o reconhecimento em iPhone físico continua NÃO VERIFICADO**, porque não há aparelho iOS nesta máquina.

### Configuração
Adicionar ao `backend/.env`:
```env
MUSICBRAINZ_USER_AGENT=MusicGalaxy/1.0 (contato: seu-email@exemplo.com)
DISCOGS_TOKEN=seu_token_pessoal_discogs
DISCOGS_USER_AGENT=MusicGalaxy/1.0

# Reconhecimento sonoro (POST /api/recognize)
# Vazio = modo de demonstração com o token público do AudD (cota de teste).
# Para uso contínuo, cole o token gratuito de https://dashboard.audd.io.
RECOGNITION_PROVIDER=audd
AUDD_TOKEN=
AUDD_DEMO_MODE=auto
RECOGNITION_RATE_LIMIT_WINDOW_MS=900000
RECOGNITION_RATE_LIMIT_MAX_REQUESTS=20

# Publicação de versão do aplicativo (GET /api/app/versao)
APP_VERSAO_PUBLICADA=1.0.1
APP_URL_DOWNLOAD=https://github.com/claytonmarcelo/Music-Galaxy/releases/latest
APP_NOTAS_ATUALIZACAO=
APP_ATUALIZACAO_OBRIGATORIA=false
```
O Internet Archive e o Openverse não exigem chave nem configuração adicional. O Jamendo continua ativado somente com `JAMENDO_CLIENT_ID` do dono — e o Openverse já entrega as faixas do Jamendo sem essa chave.

### Busca de Atualização do Aplicativo
- **O servidor publica, o aplicativo confere** — `backend/src/services/appVersion.ts` lê o ambiente e devolve a versão em `GET /api/app/versao`. Publicar uma versão nova é editar o `.env`: nem o backend nem o aplicativo precisam ser recompilados.
- **Comparação numérica** — `mobile/src/services/versao.ts` compara as partes numéricas (`1.10` é mais nova que `1.9`; `1.2` vale o mesmo que `1.2.0`). Versão não numérica é ignorada: o aplicativo nunca afirma estar desatualizado sem prova.
- **Dois gatilhos** — checagem automática 2,5 s depois de abrir (`AppNavigator`) e busca manual em Ajustes → Sobre → "Procurar atualizações". A trava `emAndamento` impede requisições repetidas.
- **Aviso honesto** — sem resposta do servidor, nada é inventado: a checagem automática fica em silêncio e a manual explica que não foi possível procurar.
- **Segurança do link** — o servidor só aceita endereço `http`/`https`; versão fora do formato `1`, `1.2` ou `1.2.3` cai no padrão. O aplicativo abre o endereço publicado com `Linking.openURL`.
- **Sem perda de dados** — o APK novo é instalado por cima; favoritos, playlists, histórico e downloads ficam no aparelho.
- **Sem dependência nova** — a versão instalada é a constante `VERSAO_APLICATIVO` (`mobile/src/services/versao.ts`), mantida em sincronia com `version` do `mobile/package.json` e com `APP_VERSAO_PUBLICADA`.

### Rate Limiting
- MusicBrainz: 1 requisição por segundo
- Discogs: 60 requisições por minuto (autenticado)
- Reconhecimento sonoro: 20 tentativas por janela de 15 minutos (`RECOGNITION_RATE_LIMIT_*`)

## Verificação

### TypeScript
```bash
# Backend
cd backend
npx tsc --noEmit

# Mobile
cd mobile
npx tsc --noEmit
```

### Testes automatizados
```bash
# Toda a suíte (backend unitário + backend API + contrato do aplicativo)
npm run test:all

# Separados
npm run test        # backend, testes unitários
npm run test:api    # backend, testes de integração contra o app Express
npm run test:mobile # aplicativo, contrato do reconhecimento (node:test, sem emulador)
```
- O aplicativo não tem runner de testes de interface: o que é testado sem aparelho é o **contrato puro** (`mobile/src/services/reconhecimentoContrato.ts`), compilado pelo `mobile/tests/tsconfig.json` e executado com o `node --test` do próprio Node — nenhuma dependência nova.
- `mobile/tsconfig.json` exclui `tests/` e `dist-tests/`: o `tsc --noEmit` do aplicativo continua verificando só o código do app, e os testes têm a própria checagem (`npx tsc -p tests/tsconfig.json --noEmit`).

### Funcional
- Testar endpoints da API via curl ou Postman
- Testar interface mobile via Expo
- Verificar conexão com banco de dados

## Troubleshooting Comum

### Erro de Conexão MariaDB
- Verificar se WampServer64 está rodando
- Confirmar porta 3307 em backend/.env
- Verificar se banco musicgalaxy existe

### Erros de TypeScript
- Verificar tipos em backend/src/types e mobile/src/types
- Garantir consistência entre backend e frontend
- Usar npx tsc --noEmit para verificar

### Dependências
- Sempre usar versões publicadas há pelo menos 7 dias
- Evitar ranges flutuantes (latest, *, unbounded >=)
- Verificar compatibilidade com Expo SDK 57

## Integrações Futuras

Quando implementar integrações com APIs externas:
1. Discogs API - Para metadados de músicas
2. MusicBrainz API - Para dados complementares
3. Sistema de sincronização - Para manter banco atualizado

## Notas Importantes

- A porta 3307 é definitiva para este ambiente
- O schema do banco não deve ser alterado sem documentação
- As regras de capa oficial e busca completa são permanentes
- Todo código deve ser em português brasileiro (comentários)
- Manter consistência entre mobile, backend e database
