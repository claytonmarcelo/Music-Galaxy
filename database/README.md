# Music Galaxy — Banco de Dados MariaDB

Documentação operacional do banco do Music Galaxy. Toda a estrutura é definida
em `schema.sql`, que é a **única fonte canônica**. A porta **3307** é definitiva
para o WampServer64 e não deve ser alterada.

## Estrutura

| Tabela | Finalidade |
|---|---|
| `artists` | Artistas e bandas com nome oficial (Regra 8) |
| `works` | Obras musicais conceituais, independentes das versões |
| `releases` | Uma linha por versão/lançamento (Regra 2) |
| `release_types` | Catálogo fixo de 99 formatos, edições, instrumentais e playbacks (Regra 6) |
| `metadata_sources` | Fontes oficiais: MusicBrainz, Cover Art Archive e Discogs |
| `external_api_cache` | Cache de respostas externas com TTL, no próprio MariaDB |
| `ingestion_log` | Auditoria de cada consulta às fontes, inclusive "não encontrado" (Regra 7) |

Relacionamentos: `works → artists` (N:1), `releases → works` (N:1),
`releases → release_types` (N:1), `releases → metadata_sources` (N:1).
Todas as tabelas usam `utf8mb4` com collation `utf8mb4_unicode_ci`.

Favoritos, playlists, histórico e downloads do usuário ficam no aparelho
(AsyncStorage do aplicativo). O banco guarda apenas o catálogo musical.

## Regras refletidas no banco

- **Regra 1:** `cover_url` é preenchido só com a capa oficial da fonte; `NULL`
  significa "sem capa" e nunca deve ser inventado.
- **Regra 2:** nenhuma versão substitui outra; cada uma tem registro próprio.
- **Regra 3:** `audio_source_url`, `audio_source_provider` e
  `audio_source_page_url` guardam fontes web abertas. As colunas legadas
  (`audio_preview_url`, `streaming_url`, `download_url`, `youtube_video_id`)
  permanecem `NULL` e são somente leitura para a aplicação.
- **Regra 7:** versões sem `audio_source_url` continuam no banco, mas o filtro
  de exibição é feito no SQL da API antes da paginação.

## Restauração

O comando abaixo aplica o schema canônico, remove somente os registros de
teste identificados por marqueiras verificadas e confere o resultado. É
idempotente: pode ser executado quantas vezes for necessário.

```bash
cd backend
npm run db:restore
```

Para apenas inspecionar o banco, sem escrever nada:

```bash
npm run db:verify
```

Os dois comandos também existem na raiz do projeto (`npm run db:restore` e
`npm run db:verify`). A checagem falha se faltar tabela, se o catálogo não
tiver 99 tipos ou 3 fontes, se houver resíduo de teste ou se alguma fonte de
áudio proibida pela Regra 3 estiver gravada.

Aplicação direta pelo cliente MariaDB (alternativa sem Node):

```bash
mysql -h 127.0.0.1 -P 3307 -u root --default-character-set=utf8mb4 < database/schema.sql
```

Não use `seed_release_types.sql` como fonte principal: ele é um complemento
idempotente para reaplicar os 99 tipos em um banco já criado. Os arquivos
`create_*.sql` e a migração `add_youtube_video_id.sql` são históricos e
estão desatualizados em relação ao schema definitivo.

## Backup

```bash
mysqldump -h 127.0.0.1 -P 3307 -u root --default-character-set=utf8mb4 ^
  --single-transaction --routines --triggers --databases musicgalaxy > backup_musicgalaxy.sql
```

Para restaurar um backup completo (isso **substitui** o catálogo atual):

```bash
mysql -h 127.0.0.1 -P 3307 -u root --default-character-set=utf8mb4 < backup_musicgalaxy.sql
```

## Conexão com o backend

Configuração em `backend/.env`:

```env
DB_HOST=127.0.0.1
DB_PORT=3307
DB_USER=root
DB_PASSWORD=
DB_NAME=musicgalaxy
DB_POOL_LIMIT=15
```

O tamanho do pool é configurável por `DB_POOL_LIMIT` (mínimo 2, padrão 15).

## Verificação manual

```sql
SELECT COUNT(*) FROM release_types;   -- 99
SELECT COUNT(*) FROM metadata_sources; -- 3
SELECT TABLE_NAME, TABLE_COLLATION
  FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = 'musicgalaxy';   -- todas utf8mb4_unicode_ci
```
