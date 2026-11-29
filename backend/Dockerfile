FROM node:20-bookworm-slim

# Instala ffmpeg e curl apenas para processamento de áudio e healthcheck.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copia apenas manifestos de dependências primeiro para aproveitar cache de camadas.
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json

RUN npm ci --workspace=backend --omit=dev

# Copia o código-fonte do backend, os scripts SQL canônicos e compila TypeScript.
# O .dockerignore da raiz impede que backend/.env entre na imagem.
COPY backend ./backend
COPY database ./database
RUN npm --workspace=backend run build

# Diretórios de cache e arquivos temporários com permissão para usuário não-root.
RUN mkdir -p /app/backend/cache/audio /app/backend/temp/audio \
  && chown -R node:node /app

USER node

ENV NODE_ENV=production
ENV PORT=3001

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3001/health/ready || exit 1

CMD ["node", "backend/dist/index.js"]
