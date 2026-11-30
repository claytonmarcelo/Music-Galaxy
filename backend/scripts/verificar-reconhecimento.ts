// Verificação manual da credencial de reconhecimento sonoro (AudD).
//
// Serve para o dono do servidor provar, em uma única chamada, que o token
// colado em `AUDD_TOKEN` (backend/.env) é aceito pelo AudD — sem precisar
// abrir o aplicativo, sem gravar nada em disco e sem imprimir a credencial.
//
// Uso:
//   npm run recognize:check
//   npm run recognize:check -- --amostra "C:\caminho\trecho.mp3"
//
// Sem `--amostra`, o script envia um tom de 440 Hz de 3 segundos: o AudD
// responde "sem correspondência" (e isso PROVA que o token foi aceito). Com
// `--amostra`, envia o arquivo indicado e mostra a faixa identificada.
//
// Não faz parte do fluxo da API: é ferramenta de diagnóstico, por isso vive
// fora de src/ (o build do servidor não a inclui).

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

import {
  criarProvedor,
  provedorDisponivel,
  tokenEmDemonstracao,
} from '../src/services/recognition/recognitionService';
import { validarAmostra } from '../src/services/recognition/audioPayload';
import { RecognitionError } from '../src/services/recognition/types';

// O .env do backend é a fonte da configuração, inclusive quando o script é
// chamado de outra pasta (npm workspace, por exemplo).
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

/** Monta uma amostra WAV de tom puro, válida para o provedor. */
function tomDeTeste(segundos = 3, taxa = 8000, frequencia = 440): Buffer {
  const amostras = taxa * segundos;
  const dados = Buffer.alloc(amostras * 2);

  for (let i = 0; i < amostras; i++) {
    const valor = Math.round(
      Math.sin((2 * Math.PI * frequencia * i) / taxa) * 12000
    );
    dados.writeInt16LE(valor, i * 2);
  }

  const cabecalho = Buffer.alloc(44);
  cabecalho.write('RIFF', 0);
  cabecalho.writeUInt32LE(36 + dados.length, 4);
  cabecalho.write('WAVE', 8);
  cabecalho.write('fmt ', 12);
  cabecalho.writeUInt32LE(16, 16);
  cabecalho.writeUInt16LE(1, 20);
  cabecalho.writeUInt16LE(1, 22);
  cabecalho.writeUInt32LE(taxa, 24);
  cabecalho.writeUInt32LE(taxa * 2, 28);
  cabecalho.writeUInt16LE(2, 32);
  cabecalho.writeUInt16LE(16, 34);
  cabecalho.write('data', 36);
  cabecalho.writeUInt32LE(dados.length, 40);

  return Buffer.concat([cabecalho, dados]);
}

/** Lê o caminho passado em `--amostra` (quando houver). */
function caminhoDaAmostra(): string | undefined {
  const indice = process.argv.indexOf('--amostra');
  if (indice === -1) return undefined;

  const valor = process.argv[indice + 1];
  if (!valor) {
    console.error('[check] Falta o caminho depois de --amostra.');
    process.exit(1);
  }

  return valor;
}

async function main(): Promise<void> {
  const arquivo = caminhoDaAmostra();

  // 1. Qual credencial o servidor usaria agora.
  const demonstracao = tokenEmDemonstracao();
  console.log(
    `[check] Credencial: ${demonstracao ? 'token público de demonstração "test"' : 'token próprio (AUDD_TOKEN)'}`
  );

  if (!provedorDisponivel()) {
    console.log(
      '[check] Sem provedor disponível: AUDD_TOKEN vazio e AUDD_DEMO_MODE=off. ' +
        'Cole o token em backend/.env ou use AUDD_DEMO_MODE=auto para o modo de teste.'
    );
    process.exit(1);
  }

  // 2. Amostra a enviar: arquivo indicado ou tom gerado na hora.
  const bruto = arquivo ? fs.readFileSync(arquivo) : tomDeTeste();
  const { audio, formato } = validarAmostra(bruto.toString('base64'));
  console.log(
    `[check] Amostra: ${arquivo ? path.basename(arquivo) : 'tom de 440 Hz (3 s)'} — ${formato}, ${audio.length} bytes`
  );

  // 3. Chamada real ao provedor, medindo o tempo de resposta.
  const inicio = Date.now();
  try {
    const resultado = await criarProvedor().reconhecer(audio, formato);
    const duracao = Date.now() - inicio;

    if (resultado.status === 'matched') {
      console.log(
        `[check] OK em ${duracao} ms — "${resultado.title}"${resultado.artist ? ` — ${resultado.artist}` : ''}${resultado.album ? ` (${resultado.album})` : ''}`
      );
    } else {
      console.log(
        `[check] OK em ${duracao} ms — sem correspondência (o token foi aceito; o áudio não é de uma música conhecida)`
      );
    }

    console.log(
      demonstracao
        ? '[check] Resultado: modo de demonstração. Cole o token de https://dashboard.audd.io em AUDD_TOKEN= e reinicie para sair do modo de teste.'
        : '[check] Resultado: credencial própria aceita pelo AudD.'
    );
  } catch (erro) {
    const duracao = Date.now() - inicio;

    if (erro instanceof RecognitionError) {
      console.error(`[check] FALHOU em ${duracao} ms (HTTP ${erro.status}): ${erro.message}`);
      if (demonstracao) {
        console.error(
          '[check] O token em uso é o público de demonstração. Se o limite foi atingido, configure um token próprio do AudD.'
        );
      }
      process.exit(1);
    }

    throw erro;
  }
}

main().catch((erro) => {
  console.error('[check] Erro inesperado:', erro);
  process.exit(1);
});
