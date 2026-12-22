import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Partida } from '../lib/partida.js';
import { conferir, normalizar, velocidade } from '../lib/pontos.js';
import { validarQuiz } from '../publico/js/regras-quiz.js';

function relogio() {
  let t = 1000;
  const agora = () => t;
  agora.passar = (ms) => { t += ms; };
  return agora;
}

function montar(perguntas, modo = 'classico', opcoes = {}) {
  const { quiz, erros } = validarQuiz({ titulo: 'Teste', perguntas });
  assert.deepEqual(erros, []);
  const agora = relogio();
  const p = new Partida({ pin: '123456', quiz: { id: 't', ...quiz }, modo, opcoes: { embaralharRespostas: false, ...opcoes }, agora });
  return { p, agora };
}

/** Leva a partida até a fase de respostas da pergunta atual. */
function abrir(p) {
  if (p.fase === 'sala') p.iniciar();
  if (p.fase === 'pronto') p.avancar();
  if (p.fase === 'leitura') p.avancar();
  assert.equal(p.fase, 'resposta');
}

const quiz4 = { tipo: 'quiz', texto: 'Capital?', tempo: 20, opcoes: [{ texto: 'A', certa: true }, { texto: 'B' }, { texto: 'C' }] };

test('fórmula de velocidade igual à da central de ajuda', () => {
  assert.equal(Math.round(1000 * velocidade(2000, 30000)), 967);
  assert.equal(velocidade(400, 30000), 1);
  assert.equal(velocidade(30000, 30000), 0.5);
});

test('normaliza respostas digitadas', () => {
  assert.equal(normalizar('  São   Paulo!! '), 'sao paulo');
  assert.equal(normalizar('LEÃO'), 'leao');
});

test('quiz clássico: pontos por velocidade, sequência e fim automático quando todos respondem', () => {
  const { p, agora } = montar([quiz4, quiz4]);
  const ana = p.entrar({ nome: 'Ana' });
  const beto = p.entrar({ nome: 'Beto' });
  abrir(p);
  agora.passar(2000);
  p.responder(ana, [0]);
  assert.equal(p.fase, 'resposta');
  agora.passar(8000);
  p.responder(beto, [1]);
  assert.equal(p.fase, 'resultado');
  assert.equal(ana.pontos, 950); // 1000 × (1 − (2/20)/2)
  assert.equal(beto.pontos, 0);
  assert.equal(ana.sequencia, 1);
  const r = p.vistaAnfitriao().resultado;
  assert.deepEqual(r.votos, [1, 1, 0]);
  assert.deepEqual(r.certas, [true, false, false]);
  p.avancar();
  assert.equal(p.fase, 'placar');
  assert.equal(p.vistaJogador(beto).acima.nome, 'Ana');
});

test('nomes repetidos e sala trancada são recusados', () => {
  const { p } = montar([quiz4]);
  p.entrar({ nome: 'Vó Lúcia' });
  assert.throws(() => p.entrar({ nome: 'vo lucia' }), /Já tem alguém/);
  p.trancar(true);
  assert.throws(() => p.entrar({ nome: 'Tio' }), /trancada/);
});

test('celular não recebe as opções antes da hora nem as respostas certas', () => {
  const { p } = montar([quiz4]);
  const ana = p.entrar({ nome: 'Ana' });
  p.iniciar();
  p.avancar();
  assert.equal(p.fase, 'leitura');
  assert.equal(p.vistaJogador(ana).pergunta.opcoes, undefined);
  p.avancar();
  const v = JSON.stringify(p.vistaJogador(ana));
  assert.ok(!v.includes('certa'));
  assert.ok(!JSON.stringify(p.vistaAnfitriao()).includes('"certa"'));
});

test('seleção múltipla: 500 por marcada certa, zero se marcar uma errada', () => {
  const multi = { tipo: 'quiz', texto: 'Pares?', tempo: 20, opcoes: [{ texto: '2', certa: true }, { texto: '4', certa: true }, { texto: '3' }] };
  const { p } = montar([multi]);
  const a = p.entrar({ nome: 'A' });
  const b = p.entrar({ nome: 'B' });
  const c = p.entrar({ nome: 'C' });
  abrir(p);
  p.responder(a, [0, 1]);
  p.responder(b, [0, 2]);
  p.responder(c, [1]);
  assert.equal(a.pontos, 1000);
  assert.equal(b.pontos, 0);
  assert.equal(c.pontos, 500);
});

test('chute no número: dentro da margem pontua, fora não', () => {
  const des = { tipo: 'deslizar', texto: 'Ano?', tempo: 20, min: 1900, max: 2000, certo: 1960, margem: 'media' };
  const { p } = montar([des]);
  const a = p.entrar({ nome: 'A' });
  const b = p.entrar({ nome: 'B' });
  const c = p.entrar({ nome: 'C' });
  abrir(p);
  p.responder(a, 1960);
  p.responder(b, 1965);
  p.responder(c, 1975);
  assert.equal(a.pontos, 1000);
  assert.ok(b.pontos > 0 && b.pontos < 1000);
  assert.equal(c.pontos, 0);
});

test('pôr em ordem confere pela ordem dos textos', () => {
  const ordP = { tipo: 'ordenar', texto: 'Ordem', tempo: 20, itens: ['um', 'dois', 'três'] };
  const { p } = montar([ordP]);
  const a = p.entrar({ nome: 'A' });
  abrir(p);
  const embaralhados = p.pergunta.embaralhados;
  assert.notDeepEqual(embaralhados, ordP.itens);
  p.responder(a, ordP.itens.map((t) => embaralhados.indexOf(t)));
  assert.equal(a.ganho.certo, true);
});

test('digitar: o anfitrião pode aceitar outra resposta e os pontos são refeitos sem somar duas vezes', () => {
  const dig = { tipo: 'digitar', texto: 'Rena?', tempo: 30, aceitas: ['Rudolph'] };
  const { p } = montar([dig, quiz4]);
  const a = p.entrar({ nome: 'A' });
  const b = p.entrar({ nome: 'B' });
  abrir(p);
  p.responder(a, 'rudolph');
  p.responder(b, 'Rodolfo');
  assert.equal(b.pontos, 0);
  p.aceitar('rodolfo');
  p.aceitar('rodolfo');
  assert.equal(b.ganho.certo, true);
  assert.equal(b.pontos, 1000);
  assert.equal(a.pontos, 1000);
  assert.equal(b.acertos, 1);
});

test('equipes: pontuação é a média de quem joga na equipe', () => {
  const { p } = montar([quiz4], 'equipes', { conversa: false });
  const [e1, e2] = p.equipes;
  const a = p.entrar({ nome: 'A' });
  const b = p.entrar({ nome: 'B' });
  const c = p.entrar({ nome: 'C' });
  p.escolherEquipe(a, e1.id);
  p.escolherEquipe(b, e1.id);
  p.escolherEquipe(c, e2.id);
  abrir(p);
  p.responder(a, [0]);
  p.responder(b, [1]);
  p.responder(c, [1]);
  assert.equal(e1.pontos, 500);
  assert.equal(e2.pontos, 0);
  assert.equal(p.classificacao()[0].nome, e1.nome);
});

test('enquete com nomes de quem joga e nuvem de palavras', () => {
  const { p } = montar([
    { tipo: 'enquete', texto: 'Quem ronca?', jogadores: true, tempo: 20 },
    { tipo: 'nuvem', texto: 'Uma palavra', tempo: 20 },
  ]);
  const a = p.entrar({ nome: 'Ana' });
  const b = p.entrar({ nome: 'Bia' });
  abrir(p);
  assert.deepEqual(p.vistaJogador(a).pergunta.opcoes.map((o) => o.texto), ['Ana', 'Bia']);
  p.responder(a, [1]);
  p.responder(b, [1]);
  assert.deepEqual(p.vistaAnfitriao().resultado.votos, [0, 2]);
  p.avancar(); // enquete não tem placar: vai direto para a próxima
  abrir(p);
  p.responder(a, 'Amor');
  p.responder(b, 'amor ');
  assert.deepEqual(p.vistaAnfitriao().resultado.textos, [{ texto: 'Amor', votos: 2, certo: false }]);
  assert.equal(a.pontos, 0);
});

test('quem cai da conexão não trava a pergunta e pode voltar com a pontuação', () => {
  const { p } = montar([quiz4, quiz4]);
  const a = p.entrar({ nome: 'A' });
  const b = p.entrar({ nome: 'B' });
  abrir(p);
  p.responder(a, [0]);
  p.sair(b);
  assert.equal(p.fase, 'resultado');
  const pontos = a.pontos;
  p.sair(a);
  assert.equal(p.voltar(a.token), a);
  assert.equal(a.pontos, pontos);
  assert.equal(p.voltar('falso'), null);
});

test('jogar de novo mantém as pessoas e zera os pontos', () => {
  const { p } = montar([quiz4]);
  const a = p.entrar({ nome: 'A' });
  abrir(p);
  p.responder(a, [0]);
  p.avancar();
  assert.equal(p.fase, 'podio');
  p.preparar({ quiz: p.quiz, modo: 'equipes' });
  assert.equal(p.fase, 'sala');
  assert.equal(p.jogadores.length, 1);
  assert.equal(a.pontos, 0);
});

test('respostas inválidas são ignoradas', () => {
  const { p } = montar([quiz4]);
  const a = p.entrar({ nome: 'A' });
  abrir(p);
  for (const lixo of [[9], [0, 1], 'x', null, [-1], {}, [0.5]]) p.responder(a, lixo);
  assert.equal(a.resposta, null);
});

test('conferir lida com digitação em maiúsculas e acentos', () => {
  const p = { tipo: 'digitar', aceitas: ['Leão'] };
  assert.equal(conferir(p, 'LEAO', 0, 30000).certo, true);
  assert.equal(conferir(p, 'leoa', 0, 30000).certo, false);
});

test('validação do quiz aponta problemas em português', () => {
  const { erros } = validarQuiz({ titulo: '', perguntas: [{ tipo: 'quiz', texto: 'x', opcoes: [{ texto: 'a' }] }] });
  assert.ok(erros.includes('Dê um nome ao quiz.'));
  assert.ok(erros.some((e) => e.includes('pelo menos 2 respostas')));
});

test('quantidade de perguntas: sorteia sem repetir e mantém a ordem do quiz', () => {
  const muitas = Array.from({ length: 25 }, (_, i) => ({ ...quiz4, texto: `Pergunta ${i}` }));
  const { p } = montar(muitas, 'classico', { quantidade: 10 });
  p.entrar({ nome: 'A' });
  p.iniciar();
  const textos = p.perguntas.map((x) => Number(x.texto.split(' ')[1]));
  assert.equal(textos.length, 10);
  assert.deepEqual(textos, [...textos].sort((x, y) => x - y));
  assert.equal(new Set(textos).size, 10);
});

test('depois de responder, todos veem a resposta certa, a curiosidade e a fonte', () => {
  const comFonte = { ...quiz4, explicacao: 'Fica no Planalto Central.', fonte: 'IBGE' };
  const { p } = montar([comFonte, { tipo: 'vf', texto: 'O Sol é uma estrela.', resposta: true, tempo: 10 }]);
  const a = p.entrar({ nome: 'A' });
  abrir(p);
  assert.equal(p.vistaJogador(a).aprendizado, undefined);
  p.responder(a, [1]);
  assert.deepEqual(p.vistaAnfitriao().resultado.aprendizado, { certa: 'A', explicacao: 'Fica no Planalto Central.', fonte: 'IBGE' });
  assert.equal(p.vistaJogador(a).aprendizado.certa, 'A');
  p.avancar();
  p.avancar();
  abrir(p);
  p.responder(a, true);
  assert.equal(p.vistaJogador(a).aprendizado.certa, 'Verdadeiro');
});

test('modos que saíram do jogo são recusados', () => {
  const { quiz } = validarQuiz({ titulo: 'T', perguntas: [quiz4] });
  for (const modo of ['precisao', 'confianca', 'corrida']) {
    assert.throws(() => new Partida({ pin: '1', quiz, modo }), /Modo de jogo desconhecido/);
  }
});

test('o emoji de uma pergunta não vai para a tela (dava a resposta); o do slide vai', () => {
  const { p } = montar([{ tipo: 'slide', texto: 'Oi', emoji: '👋' }, { ...quiz4, emoji: '🏛️' }]);
  p.entrar({ nome: 'Ana' });
  p.iniciar();
  while (p.fase !== 'slide') p.avancar();
  assert.equal(p.vistaAnfitriao().pergunta.emoji, '👋');
  p.avancar();
  if (p.fase === 'pronto') p.avancar();
  assert.equal(p.vistaAnfitriao().pergunta.emoji, undefined);
});

test('avatar é um dos 48 bonecos; o modelo antigo por partes vira sempre o mesmo boneco', async () => {
  const { limparAvatar } = await import('../lib/partida.js');
  assert.deepEqual(limparAvatar({ boneco: 5 }), { boneco: 5 });
  assert.deepEqual(limparAvatar({ boneco: 47 }), { boneco: 47 });
  assert.deepEqual(limparAvatar({ boneco: 48 }).boneco < 48, true);
  assert.deepEqual(limparAvatar({ boneco: -1 }).boneco >= 0, true);
  assert.deepEqual(limparAvatar({ boneco: '3' }), { boneco: 3 });
  const antigo = { pele: 2, cabelo: 4, corCabelo: 1, roupa: 3, detalhe: 0 };
  assert.deepEqual(limparAvatar(antigo), limparAvatar({ ...antigo }));
  assert.ok(Number.isInteger(limparAvatar({}).boneco));
  assert.ok(Number.isInteger(limparAvatar(null).boneco));
});

test('Conhecimentos gerais mistura perguntas que valem pontos de todos os temas, com o nome do tema', async () => {
  const { juntarPerguntas } = await import('../lib/quizzes.js');
  const base = { titulo: 'Gerais', perguntas: [{ tipo: 'quiz', texto: 'g1' }] };
  const outros = [
    { titulo: 'Bíblia', perguntas: [{ tipo: 'quiz', texto: 'b1' }, { tipo: 'vf', texto: 'b2' }] },
    { titulo: 'Família', perguntas: [{ tipo: 'enquete', texto: 'f1' }, { tipo: 'nuvem', texto: 'f2' }, { tipo: 'slide', texto: 'f3' }] },
    { titulo: 'Contas', perguntas: [{ tipo: 'deslizar', texto: 'c1', pontos: 0 }, { tipo: 'digitar', texto: 'c2' }] },
  ];
  const lista = juntarPerguntas(base, outros);
  assert.deepEqual(lista.map((p) => p.texto).sort(), ['b1', 'b2', 'c2', 'g1']);
  assert.equal(lista.find((p) => p.texto === 'b1').tema, 'Bíblia');
  assert.equal(base.perguntas[0].tema, undefined, 'não altera o quiz original');
});
