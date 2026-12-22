// Quiz do Saldanha: servidor da partida na rede de casa.
// Uso: node servidor.js [--porta 3456] [--abrir] [--anfitriao-na-rede]

import http from 'node:http';
import os from 'node:os';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join, extname, normalize, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { exec } from 'node:child_process';
import { WebSocketServer } from './vendor/ws/wrapper.mjs';
import { Partida, Aviso } from './lib/partida.js';
import { criarAcervo } from './lib/quizzes.js';
import { sortearApelido } from './lib/apelidos.js';

const RAIZ = dirname(fileURLToPath(import.meta.url));
const PUBLICO = join(RAIZ, 'publico');
const IMAGENS = join(RAIZ, 'imagens');
const args = process.argv.slice(2);
const valorDe = (nome) => args[args.indexOf(nome) + 1];
const PORTA_INICIAL = Number(args.includes('--porta') ? valorDe('--porta') : process.env.PORTA) || 3456;
const ANFITRIAO_NA_REDE = args.includes('--anfitriao-na-rede') || process.env.ANFITRIAO_NA_REDE === '1';
const acervo = criarAcervo(join(RAIZ, 'quizzes'));
const partidas = new Map();
let porta = PORTA_INICIAL;

// ---------- rede ----------

const VIRTUAIS = /virtual|vmware|vbox|hyper-v|vethernet|wsl|docker|tailscale|zerotier|hamachi|loopback|bluetooth|tap|tun|npcap/i;

/** Endereços desta máquina que os celulares podem alcançar, o mais provável primeiro. */
function enderecos() {
  const lista = [];
  for (const [nome, itens] of Object.entries(os.networkInterfaces())) {
    for (const i of itens ?? []) {
      if (i.family !== 'IPv4' || i.internal || i.address.startsWith('169.254.')) continue;
      const privado = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address);
      const nota = (privado ? 2 : 0) + (VIRTUAIS.test(nome) ? 0 : 4) + (/wi-?fi|wlan|sem fio/i.test(nome) ? 1 : 0);
      lista.push({ ip: i.address, nome, nota });
    }
  }
  return lista.sort((a, b) => b.nota - a.nota).map(({ ip, nome }) => ({ ip, nome }));
}

const ipLimpo = (ip) => String(ip ?? '').replace(/^::ffff:/, '');

function eDestaMaquina(req) {
  const ip = ipLimpo(req.socket.remoteAddress);
  return ip === '::1' || ip.startsWith('127.') || enderecos().some((e) => e.ip === ip);
}

const podeSerAnfitriao = (req) => ANFITRIAO_NA_REDE || eDestaMaquina(req);

/** Recusa nomes de site estranhos no cabeçalho Host (proteção contra "DNS rebinding"). */
function hostConfiavel(req) {
  const nome = String(req.headers.host ?? '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  const maquina = os.hostname().toLowerCase();
  return ['localhost', '127.0.0.1', '::1', maquina, `${maquina}.local`].includes(nome) || enderecos().some((e) => e.ip === nome);
}

function origemConfiavel(req) {
  const origem = req.headers.origin;
  if (!origem) return true;
  try {
    return new URL(origem).host === req.headers.host;
  } catch {
    return false;
  }
}

// ---------- HTTP ----------

const TIPOS_MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};
const PAGINAS = { '/': 'jogar.html', '/anfitriao': 'anfitriao.html', '/editor': 'editor.html' };
const SO_ANFITRIAO = new Set(['/anfitriao', '/editor']);

function responder(res, status, corpo, tipo = 'application/json; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': tipo, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  });
  res.end(typeof corpo === 'string' || Buffer.isBuffer(corpo) ? corpo : JSON.stringify(corpo));
}

async function lerCorpo(req, limite) {
  const partes = [];
  let tamanho = 0;
  for await (const parte of req) {
    tamanho += parte.length;
    if (tamanho > limite) throw new Aviso('Arquivo grande demais.');
    partes.push(parte);
  }
  return Buffer.concat(partes);
}

async function servirArquivo(res, pasta, relativo) {
  const caminho = normalize(join(pasta, relativo));
  if (!caminho.startsWith(pasta + sep)) return responder(res, 404, 'Não encontrado', 'text/plain; charset=utf-8');
  try {
    if (!(await stat(caminho)).isFile()) throw new Error();
    responder(res, 200, await readFile(caminho), TIPOS_MIME[extname(caminho).toLowerCase()] ?? 'application/octet-stream');
  } catch {
    responder(res, 404, 'Não encontrado', 'text/plain; charset=utf-8');
  }
}

const PAGINA_SO_NO_COMPUTADOR = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Quiz do Saldanha</title><body style="font:18px system-ui;padding:2rem;max-width:32rem;margin:auto;background:#f2f2f2;color:#1d1b26">
<h1>Esta tela só abre no computador da partida</h1><p>Para jogar, volte para a <a style="color:#4b1d9b" href="/">tela de entrada</a> e digite o PIN.</p>
<p>Para comandar a partida de outro aparelho, inicie o servidor com <code>--anfitriao-na-rede</code>.</p></body>`;

async function tratarApi(req, res, caminho) {
  if (!podeSerAnfitriao(req)) return responder(res, 403, { erro: 'Só o computador da partida pode fazer isso.' });
  if (req.method !== 'GET' && req.headers['x-quiz-saldanha'] !== '1') return responder(res, 403, { erro: 'Pedido recusado.' });

  if (caminho === '/api/info') {
    return responder(res, 200, { enderecos: enderecos(), porta, anfitriaoNaRede: ANFITRIAO_NA_REDE, versao: globalThis.quizDoSaldanha?.versao ?? null });
  }
  // Versão nova do jogo instalado (instalador/principal.cjs). Rodando com "npm start", não há aviso.
  if (caminho === '/api/atualizacao' && req.method === 'GET') {
    return responder(res, 200, globalThis.quizDoSaldanha?.atualizacao() ?? { disponivel: false });
  }
  if (caminho === '/api/atualizar' && req.method === 'POST') {
    if (!globalThis.quizDoSaldanha) return responder(res, 400, { erro: 'Só o jogo instalado se atualiza sozinho.' });
    try {
      return responder(res, 202, await globalThis.quizDoSaldanha.atualizar());
    } catch (erro) {
      return responder(res, 502, { erro: erro.message });
    }
  }
  if (caminho === '/api/quizzes' && req.method === 'GET') return responder(res, 200, await acervo.listar());
  if (caminho === '/api/quizzes' && req.method === 'POST') {
    const r = await acervo.salvar(null, JSON.parse(await lerCorpo(req, 2e6)));
    return responder(res, r.erros ? 400 : 201, r);
  }
  const quiz = caminho.match(/^\/api\/quizzes\/([a-z0-9-]+)$/);
  if (quiz) {
    const id = quiz[1];
    if (req.method === 'GET') return responder(res, 200, await acervo.ler(id));
    if (req.method === 'PUT') {
      const r = await acervo.salvar(id, JSON.parse(await lerCorpo(req, 2e6)));
      return responder(res, r.erros ? 400 : 200, r);
    }
    if (req.method === 'DELETE') {
      await acervo.apagar(id);
      return responder(res, 200, { ok: true });
    }
  }
  if (caminho === '/api/imagens' && req.method === 'POST') {
    const extensoes = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
    const ext = extensoes[req.headers['content-type']];
    if (!ext) return responder(res, 400, { erro: 'Use uma imagem PNG, JPG, GIF ou WebP.' });
    const nome = `${randomBytes(8).toString('hex')}.${ext}`;
    await mkdir(IMAGENS, { recursive: true });
    await writeFile(join(IMAGENS, nome), await lerCorpo(req, 5e6));
    return responder(res, 201, { caminho: `/imagens/${nome}` });
  }
  return responder(res, 404, { erro: 'Não encontrado.' });
}

const servidor = http.createServer(async (req, res) => {
  try {
    if (!hostConfiavel(req)) return responder(res, 421, 'Endereço não reconhecido.', 'text/plain; charset=utf-8');
    const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (caminho.startsWith('/api/')) return await tratarApi(req, res, caminho);
    if (req.method !== 'GET' && req.method !== 'HEAD') return responder(res, 405, 'Método não permitido', 'text/plain; charset=utf-8');
    if (PAGINAS[caminho]) {
      if (SO_ANFITRIAO.has(caminho) && !podeSerAnfitriao(req)) return responder(res, 403, PAGINA_SO_NO_COMPUTADOR, 'text/html; charset=utf-8');
      return await servirArquivo(res, PUBLICO, PAGINAS[caminho]);
    }
    if (caminho.startsWith('/imagens/')) return await servirArquivo(res, IMAGENS, caminho.slice(9));
    return await servirArquivo(res, PUBLICO, caminho.slice(1));
  } catch (erro) {
    const status = erro instanceof Aviso || erro instanceof SyntaxError ? 400 : 500;
    if (status === 500) console.error(erro);
    if (!res.headersSent) responder(res, status, { erro: erro instanceof Aviso ? erro.message : 'Algo deu errado no servidor.' });
  }
});

// ---------- tempo real ----------

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

servidor.on('upgrade', (req, socket, cabeca) => {
  if (!hostConfiavel(req) || !origemConfiavel(req) || new URL(req.url, 'http://x').pathname !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, cabeca, (ws) => conectar(ws, req));
});

function enviar(ws, mensagem) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(mensagem));
}

function novoPin() {
  let pin;
  do pin = String(Math.floor(100000 + Math.random() * 900000)); while (partidas.has(pin));
  return pin;
}

/** Junta as mudanças de um mesmo instante numa só transmissão. */
function transmissor(sala) {
  let marcado = false;
  return () => {
    if (marcado) return;
    marcado = true;
    queueMicrotask(() => {
      marcado = false;
      const { partida } = sala;
      if (!partida) return;
      for (const ws of sala.anfitrioes) enviar(ws, { t: 'estado', v: partida.vistaAnfitriao() });
      for (const [ws, jogador] of sala.celulares) enviar(ws, { t: 'estado', v: partida.vistaJogador(jogador) });
    });
  };
}

async function abrirPartida(ws, { quizId, modo, opcoes }) {
  let quiz = await acervo.ler(quizId);
  if (quiz.problemas.length) throw new Aviso(`Este quiz precisa de ajustes no editor: ${quiz.problemas[0]}`);
  if (quiz.mistura) quiz = await acervo.misturar(quiz);
  const sala = { anfitrioes: new Set([ws]), celulares: new Map(), vistoEm: Date.now() };
  sala.partida = new Partida({ pin: novoPin(), quiz, modo, opcoes, aoMudar: transmissor(sala) });
  partidas.set(sala.partida.pin, sala);
  return sala;
}

function conectar(ws, req) {
  const anfitriaoPermitido = podeSerAnfitriao(req);
  let sala = null;
  let jogador = null;
  let papel = null;
  let sorteado = null;
  const reacoes = [];

  const tratar = async (m) => {
    // ----- anfitrião -----
    if (m.t === 'criar' || m.t === 'retomar' || papel === 'anfitriao') {
      if (!anfitriaoPermitido) throw new Aviso('Só o computador da partida pode comandar o jogo.');
      if (m.t === 'criar') {
        if (sala) sala.anfitrioes.delete(ws);
        sala = await abrirPartida(ws, m);
        papel = 'anfitriao';
        enviar(ws, { t: 'anfitriao', pin: sala.partida.pin, chave: sala.partida.chave });
        sala.partida.aoMudar();
        return;
      }
      if (m.t === 'retomar') {
        const s = partidas.get(String(m.pin));
        if (!s || s.partida.chave !== m.chave) return enviar(ws, { t: 'semPartida' });
        sala = s;
        papel = 'anfitriao';
        sala.anfitrioes.add(ws);
        enviar(ws, { t: 'anfitriao', pin: sala.partida.pin, chave: sala.partida.chave });
        sala.partida.aoMudar();
        return;
      }
      if (!sala?.partida) return enviar(ws, { t: 'semPartida' });
      const p = sala.partida;
      switch (m.t) {
        case 'avancar': return p.avancar();
        case 'encerrar': return p.encerrar();
        case 'trancar': return p.trancar(m.valor);
        case 'configurar': return p.configurar(m.opcoes ?? {});
        case 'aceitar': return p.aceitar(String(m.texto ?? ''));
        case 'novaEquipe': return p.adicionarEquipe();
        case 'tirarEquipe': return p.removerEquipe(m.id);
        case 'renomearEquipe': return p.renomearEquipe(m.id, m.nome);
        case 'moverJogador': {
          const j = p.jogadores.find((x) => x.id === m.id);
          if (j) p.escolherEquipe(j, m.equipe);
          return;
        }
        case 'remover': {
          const j = p.remover(m.id);
          for (const [c, x] of sala.celulares) {
            if (x === j) {
              enviar(c, { t: 'removido' });
              sala.celulares.delete(c);
            }
          }
          return;
        }
        case 'preparar': {
          const quiz = await acervo.ler(m.quizId);
          if (quiz.problemas.length) throw new Aviso(`Este quiz precisa de ajustes no editor: ${quiz.problemas[0]}`);
          return p.preparar({ quiz, modo: m.modo, opcoes: m.opcoes });
        }
        case 'fechar':
          partidas.delete(p.pin);
          p.pararRelogio();
          for (const c of sala.celulares.keys()) enviar(c, { t: 'fim' });
          sala.partida = null;
          return;
        default: return;
      }
    }

    // ----- celular -----
    if (m.t === 'ver') {
      const s = partidas.get(String(m.pin));
      if (!s) return enviar(ws, { t: 'pin', existe: false });
      return enviar(ws, {
        t: 'pin', existe: true, pin: s.partida.pin, titulo: s.partida.quiz.titulo,
        sorteado: s.partida.opcoes.apelidoSorteado, trancada: s.partida.trancada,
      });
    }
    if (m.t === 'sortear') {
      const s = partidas.get(String(m.pin));
      if (s) sorteado = sortearApelido(s.partida.jogadores.map((j) => j.nome));
      return enviar(ws, { t: 'sorteado', nome: sorteado });
    }
    if (m.t === 'entrar' || m.t === 'voltar') {
      const s = partidas.get(String(m.pin));
      if (!s?.partida) throw new Aviso('Não achei essa partida. Confira o PIN na tela grande.');
      let j;
      if (m.t === 'voltar') {
        j = s.partida.voltar(String(m.token));
        if (!j) return enviar(ws, { t: 'naoVoltou' });
      } else {
        const nome = s.partida.opcoes.apelidoSorteado ? sorteado : m.nome;
        if (s.partida.opcoes.apelidoSorteado && !nome) throw new Aviso('Sorteie um apelido antes de entrar.');
        j = s.partida.entrar({ nome, avatar: m.avatar });
      }
      // Se a mesma pessoa abriu outra aba, a antiga deixa de valer.
      for (const [c, x] of s.celulares) {
        if (x === j && c !== ws) {
          enviar(c, { t: 'outraAba' });
          s.celulares.delete(c);
        }
      }
      sala = s;
      jogador = j;
      papel = 'celular';
      s.celulares.set(ws, j);
      enviar(ws, { t: 'entrou', token: j.token, pin: s.partida.pin });
      s.partida.aoMudar();
      return;
    }
    if (papel !== 'celular' || !sala?.partida) return;
    const p = sala.partida;
    switch (m.t) {
      case 'responder': return p.responder(jogador, m.valor);
      case 'avatar': return p.trocarAvatar(jogador, m.avatar);
      case 'equipe': return p.escolherEquipe(jogador, m.id);
      case 'reagir': {
        const agora = Date.now();
        while (reacoes.length && agora - reacoes[0] > 3000) reacoes.shift();
        if (reacoes.length >= 4 || !['👏', '😂', '😮', '🔥', '❤️', '🎉'].includes(m.emoji)) return;
        reacoes.push(agora);
        for (const a of sala.anfitrioes) enviar(a, { t: 'reacao', emoji: m.emoji, avatar: jogador.avatar });
        return;
      }
      default: return;
    }
  };

  ws.on('message', async (dados) => {
    let m;
    try {
      m = JSON.parse(dados);
    } catch {
      return;
    }
    try {
      await tratar(m);
      if (sala) sala.vistoEm = Date.now();
    } catch (erro) {
      if (!(erro instanceof Aviso)) console.error(erro);
      enviar(ws, { t: 'erro', msg: erro instanceof Aviso ? erro.message : 'Algo deu errado. Tente de novo.' });
    }
  });

  ws.on('close', () => {
    if (!sala) return;
    sala.anfitrioes.delete(ws);
    if (sala.celulares.get(ws) === jogador && jogador) {
      sala.celulares.delete(ws);
      const temOutraConexao = [...sala.celulares.values()].includes(jogador);
      if (!temOutraConexao && sala.partida?.jogadores.includes(jogador)) sala.partida.sair(jogador);
    }
  });

  // Mantém a conexão viva em roteadores que derrubam conexões paradas.
  ws.vivo = true;
  ws.on('pong', () => { ws.vivo = true; });
}

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.vivo) ws.terminate();
    else {
      ws.vivo = false;
      ws.ping();
    }
  }
  // Partidas sem ninguém comandando por 2 horas são encerradas.
  for (const [pin, sala] of partidas) {
    if (!sala.anfitrioes.size && Date.now() - sala.vistoEm > 2 * 60 * 60 * 1000) {
      sala.partida?.pararRelogio();
      partidas.delete(pin);
    }
  }
}, 20000).unref();

// ---------- início ----------

function ouvir() {
  servidor.once('error', (erro) => {
    if (erro.code === 'EADDRINUSE' && porta < PORTA_INICIAL + 10) {
      porta++;
      ouvir();
    } else {
      console.error(`Não consegui abrir o servidor: ${erro.message}`);
      process.exit(1);
    }
  });
  servidor.listen(porta, '0.0.0.0', () => {
    const [principal] = enderecos();
    const linha = '─'.repeat(54);
    console.log(`\n${linha}\n  Quiz do Saldanha está no ar!\n${linha}`);
    console.log(`  Tela grande (neste computador):  http://localhost:${porta}/anfitriao`);
    if (principal) console.log(`  Celulares na mesma rede Wi-Fi:   http://${principal.ip}:${porta}`);
    else console.log('  Não achei uma rede. Conecte o computador ao Wi-Fi de casa.');
    console.log(`  Para desligar, feche esta janela ou aperte Ctrl+C.\n${linha}\n`);
    // Avisa o programa instalado (instalador/principal.cjs), que mostra o ícone ao lado do relógio.
    process.emit('quiz:no-ar', { porta, ip: principal?.ip });
    if (args.includes('--abrir')) {
      const url = `http://localhost:${porta}/anfitriao`;
      const comando = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
      exec(comando, { windowsHide: true });
    }
  });
}

ouvir();
