// Sobe o servidor de verdade e joga partidas inteiras com robôs conectados por WebSocket.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebSocket } from '../vendor/ws/wrapper.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
let servidor;
let porta;

before(async () => {
  servidor = spawn(process.execPath, ['servidor.js', '--porta', String(4600 + Math.floor(Math.random() * 300))], { cwd: raiz });
  porta = await new Promise((resolve, reject) => {
    let saida = '';
    servidor.stdout.on('data', (d) => {
      saida += d;
      const achou = saida.match(/localhost:(\d+)/);
      if (achou) resolve(Number(achou[1]));
    });
    servidor.on('exit', () => reject(new Error(`servidor saiu: ${saida}`)));
  });
});

after(() => servidor?.kill());

function cliente(cabecalhos) {
  const ws = new WebSocket(`ws://localhost:${porta}/ws`, { headers: cabecalhos });
  const recebidas = [];
  const esperando = [];
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    recebidas.push(m);
    for (const e of [...esperando]) {
      if (e.filtro(m)) {
        esperando.splice(esperando.indexOf(e), 1);
        e.resolve(m);
      }
    }
  });
  const aberto = new Promise((r) => ws.on('open', r));
  return {
    ws, recebidas, aberto,
    enviar: (m) => ws.send(JSON.stringify(m)),
    esperar(filtro, ms = 8000) {
      const ja = recebidas.find(filtro);
      if (ja) return Promise.resolve(ja);
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`tempo esgotado esperando mensagem; última: ${JSON.stringify(recebidas.at(-1))?.slice(0, 300)}`)), ms);
        esperando.push({ filtro, resolve: (m) => { clearTimeout(t); resolve(m); } });
      });
    },
    ultimoEstado: () => [...recebidas].reverse().find((m) => m.t === 'estado')?.v,
  };
}

function respostaAleatoria(p) {
  const sorteio = (n) => Math.floor(Math.random() * n);
  switch (p.tipo) {
    case 'quiz': return [sorteio(p.opcoes.length)];
    case 'enquete': return [sorteio(p.opcoes.length)];
    case 'vf': return Math.random() < 0.5;
    case 'ordenar': return p.opcoes.map((_, i) => i).sort(() => Math.random() - 0.5);
    case 'deslizar': return p.min + Math.round(Math.random() * ((p.max - p.min) / p.passo)) * p.passo;
    default: return ['pipoca', 'Rudolph', 'brasil', '42'][sorteio(4)];
  }
}

async function jogarPartida(quizId, modo, quantos = 4) {
  const anfitriao = cliente();
  await anfitriao.aberto;
  anfitriao.enviar({ t: 'criar', quizId, modo, opcoes: { embaralharPerguntas: false, quantidade: 0 } });
  const { pin } = await anfitriao.esperar((m) => m.t === 'anfitriao');

  const robos = [];
  for (let i = 0; i < quantos; i++) {
    const r = cliente();
    await r.aberto;
    r.enviar({ t: 'entrar', pin, nome: `Robô ${i + 1}`, avatar: { cor: i } });
    await r.esperar((m) => m.t === 'entrou');
    robos.push(r);
  }
  // Cada robô responde sozinho quando a pergunta abre.
  for (const r of robos) {
    r.ws.on('message', (d) => {
      const m = JSON.parse(d);
      if (m.t !== 'estado' || m.v.fase !== 'resposta') return;
      if (!m.v.respondi) r.enviar({ t: 'responder', valor: respostaAleatoria(m.v.pergunta) });
    });
  }

  await anfitriao.esperar((m) => m.t === 'estado' && m.v.jogadores.length === quantos);
  const fases = new Set();
  let ultimaFase = null;
  for (let passos = 0; passos < 400; passos++) {
    const v = anfitriao.ultimoEstado();
    fases.add(v.fase);
    if (v.fase === 'podio') break;
    if (v.fase !== 'resposta') {
      anfitriao.enviar({ t: 'avancar' });
    }
    const marca = `${v.fase}:${v.pergunta?.numero}`;
    ultimaFase = marca;
    const limite = Date.now() + 8000;
    while (`${anfitriao.ultimoEstado().fase}:${anfitriao.ultimoEstado().pergunta?.numero}` === marca) {
      if (Date.now() > limite) throw new Error(`a partida travou em ${marca}`);
      await new Promise((r) => setTimeout(r, 15));
    }
  }
  const final = anfitriao.ultimoEstado();
  const erros = [anfitriao, ...robos].flatMap((c) => c.recebidas.filter((m) => m.t === 'erro'));
  const vistaRobo = robos[0].ultimoEstado();
  for (const c of [anfitriao, ...robos]) c.ws.close();
  return { final, erros, fases, vistaRobo, ultimaFase };
}

const QUIZ_COMPLETO = 'natal-em-familia'; // tem quiz, vf, digitar, ordenar, deslizar, enquete e múltipla escolha

for (const modo of ['classico', 'equipes']) {
  test(`partida inteira no modo ${modo}`, { timeout: 60000 }, async () => {
    const { final, erros, fases, vistaRobo } = await jogarPartida(QUIZ_COMPLETO, modo);
    assert.deepEqual(erros, []);
    assert.equal(final.fase, 'podio');
    assert.ok(final.placar.length >= 1);
    assert.ok(fases.has('resultado'));
    assert.equal(vistaRobo.fase, 'podio');
    assert.ok(vistaRobo.posicao >= 1);
    if (modo === 'equipes') assert.equal(final.placar.length, 2);
  });
}

test('quiz com enquete de nomes, nuvem e slide', { timeout: 60000 }, async () => {
  const { final, erros, fases } = await jogarPartida('quem-da-familia', 'classico', 3);
  assert.deepEqual(erros, []);
  assert.equal(final.fase, 'podio');
  assert.ok(fases.has('slide'));
});

test('todos os quizzes prontos abrem sem problemas', async () => {
  const quizzes = await (await fetch(`http://localhost:${porta}/api/quizzes`)).json();
  assert.ok(quizzes.length >= 14);
  for (const q of quizzes) assert.deepEqual(q.problemas, [], q.id);
});

test('PIN errado, nome repetido e celular tentando comandar a partida', async () => {
  const a = cliente();
  await a.aberto;
  a.enviar({ t: 'criar', quizId: 'futebol', modo: 'classico', opcoes: {} });
  const { pin } = await a.esperar((m) => m.t === 'anfitriao');
  const r = cliente();
  await r.aberto;
  r.enviar({ t: 'ver', pin: '000000' });
  assert.equal((await r.esperar((m) => m.t === 'pin')).existe, false);
  r.enviar({ t: 'entrar', pin, nome: 'Tia' });
  await r.esperar((m) => m.t === 'entrou');
  const r2 = cliente();
  await r2.aberto;
  r2.enviar({ t: 'entrar', pin, nome: 'tia' });
  assert.match((await r2.esperar((m) => m.t === 'erro')).msg, /Já tem alguém/);
  // Um celular que manda comandos de anfitrião é ignorado.
  r.enviar({ t: 'avancar' });
  r.enviar({ t: 'remover', id: 'x' });
  await new Promise((res) => setTimeout(res, 200));
  assert.equal(a.ultimoEstado().fase, 'sala');
  for (const c of [a, r, r2]) c.ws.close();
});

test('celular que cai e volta continua com o mesmo jogador', async () => {
  const a = cliente();
  await a.aberto;
  a.enviar({ t: 'criar', quizId: 'futebol', modo: 'classico', opcoes: {} });
  const { pin } = await a.esperar((m) => m.t === 'anfitriao');
  const r = cliente();
  await r.aberto;
  r.enviar({ t: 'entrar', pin, nome: 'Primo' });
  const { token } = await r.esperar((m) => m.t === 'entrou');
  r.ws.close();
  await a.esperar((m) => m.t === 'estado' && m.v.jogadores[0]?.conectado === false);
  const r2 = cliente();
  await r2.aberto;
  r2.enviar({ t: 'voltar', pin, token });
  await r2.esperar((m) => m.t === 'entrou');
  const v = await a.esperar((m) => m.t === 'estado' && m.v.jogadores[0]?.conectado === true);
  assert.equal(v.v.jogadores.length, 1);
  for (const c of [a, r2]) c.ws.close();
});

test('páginas e API do anfitrião recusam pedidos de outros sites', async () => {
  const base = `http://localhost:${porta}`;
  assert.equal((await fetch(`${base}/api/quizzes/futebol`, { method: 'DELETE' })).status, 403);
  const status = await new Promise((resolve) => http.get({ port: porta, path: '/api/quizzes', headers: { host: 'malicioso.com' } }, (res) => { res.resume(); resolve(res.statusCode); }));
  assert.equal(status, 421);
  const r = await fetch(`${base}/api/quizzes`, { method: 'POST', headers: { 'x-quiz-saldanha': '1' }, body: JSON.stringify({ titulo: '' }) });
  assert.equal(r.status, 400);
  assert.ok((await r.json()).erros.length);
  const ws = new WebSocket(`ws://localhost:${porta}/ws`, { headers: { origin: 'http://malicioso.com' } });
  await new Promise((resolve) => { ws.on('error', resolve); ws.on('close', resolve); });
});

test('apelido sorteado: entra com o nome que o servidor sorteou e ignora o digitado', async () => {
  const a = cliente();
  await a.aberto;
  a.enviar({ t: 'criar', quizId: 'futebol', modo: 'classico', opcoes: { apelidoSorteado: true } });
  const { pin } = await a.esperar((m) => m.t === 'anfitriao');
  const r = cliente();
  await r.aberto;
  r.enviar({ t: 'ver', pin });
  assert.equal((await r.esperar((m) => m.t === 'pin')).sorteado, true);
  r.enviar({ t: 'sortear', pin });
  const { nome } = await r.esperar((m) => m.t === 'sorteado');
  assert.match(nome, /^\S+( \S+)? \S+$/);
  r.enviar({ t: 'entrar', pin, nome: 'Palavrão', avatar: {} });
  await r.esperar((m) => m.t === 'entrou');
  const v = await a.esperar((m) => m.t === 'estado' && m.v.jogadores.length === 1);
  assert.equal(v.v.jogadores[0].nome, nome);
  for (const c of [a, r]) c.ws.close();
});

test('anfitrião tira alguém da sala e o celular fica sabendo', async () => {
  const a = cliente();
  await a.aberto;
  a.enviar({ t: 'criar', quizId: 'futebol', modo: 'equipes', opcoes: {} });
  const { pin } = await a.esperar((m) => m.t === 'anfitriao');
  const r = cliente();
  await r.aberto;
  r.enviar({ t: 'entrar', pin, nome: 'Bagunceiro' });
  await r.esperar((m) => m.t === 'entrou');
  const { v } = await a.esperar((m) => m.t === 'estado' && m.v.jogadores.length === 1);
  assert.equal(v.equipes.length, 2);
  a.enviar({ t: 'remover', id: v.jogadores[0].id });
  await r.esperar((m) => m.t === 'removido');
  await a.esperar((m) => m.t === 'estado' && m.v.jogadores.length === 0);
  for (const c of [a, r]) c.ws.close();
});
