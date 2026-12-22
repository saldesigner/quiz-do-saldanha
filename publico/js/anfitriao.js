// Tela grande: escolhe o quiz, mostra o QR code e conduz a partida.

import qrcode from '/vendor/qrcode.mjs';
import {
  h, $, trocar, simbolo, avatarImagem, iconeDoTema, conectar, cronometro, CORES, NOMES_MODOS, ROTULOS_TIPO, formatar, formatarValor, ordinal,
} from './comum.js';
import { trilhaDe, efeito, destravarSom, ligarSom, somLigado } from './som.js';

const palco = $('#palco');
const estado = {
  quizzes: [],
  info: null,
  enderecoEscolhido: localStorage.getItem('bp-endereco'),
  escolha: { quizId: null, modo: 'classico', opcoes: JSON.parse(localStorage.getItem('bp-opcoes') ?? '{}') },
  v: null,
  chaveTela: null,
  tela: null,
  conexao: null,
  atualizacao: null,
  atualizando: null,
};

const OPCOES = [
  { chave: 'mostrarNoCelular', nome: 'Mostrar a pergunta no celular', dica: 'Bom para quem está longe da TV ou enxerga pouco.' },
  { chave: 'embaralharRespostas', nome: 'Embaralhar as respostas', dica: 'A ordem muda a cada partida.' },
  { chave: 'embaralharPerguntas', nome: 'Embaralhar as perguntas', dica: 'Não vale para quizzes com slides.' },
  { chave: 'apelidoSorteado', nome: 'Sortear os apelidos', dica: 'Cada pessoa gira e ganha um nome de bicho.' },
  { chave: 'automatico', nome: 'Avançar sozinho', dica: 'Resultados e placar passam sem precisar apertar.' },
  { chave: 'conversa', nome: 'Tempo para conversar', dica: 'No modo Equipes, alguns segundos para combinar antes de responder.', modo: 'equipes' },
];
const PADRAO_OPCOES = { mostrarNoCelular: true, embaralharRespostas: true, embaralharPerguntas: false, apelidoSorteado: false, automatico: false, conversa: true, quantidade: 15 };
estado.escolha.opcoes = { ...PADRAO_OPCOES, ...estado.escolha.opcoes };

// ---------- utilidades ----------

function avisar(texto) {
  document.querySelector('.aviso-flutuante')?.remove();
  const el = h('div.aviso-flutuante', { role: 'status' }, texto);
  document.body.append(el);
  setTimeout(() => el.remove(), 4500);
}

async function api(caminho) {
  const r = await fetch(caminho);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro ?? 'Não consegui falar com o servidor.');
  return r.json();
}

function endereco() {
  const lista = estado.info?.enderecos ?? [];
  const ip = lista.find((e) => e.ip === estado.enderecoEscolhido)?.ip ?? lista[0]?.ip;
  return ip ? `${ip}:${estado.info.porta}` : null;
}

function linkDeEntrada() {
  const base = endereco();
  return base && estado.v ? `http://${base}/?pin=${estado.v.pin}` : null;
}

function qr(texto) {
  const codigo = qrcode(0, 'M');
  codigo.addData(texto);
  codigo.make();
  const n = codigo.getModuleCount();
  let caminho = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (codigo.isDark(y, x)) caminho += `M${x} ${y}h1v1h-1z`;
  return h('svg', { class: 'qr', viewBox: `-2 -2 ${n + 4} ${n + 4}`, role: 'img', 'aria-label': `QR code para ${texto}`, html: `<rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${caminho}" fill="#1d1b26"/>` });
}

const pinBonito = (pin) => `${pin.slice(0, 3)} ${pin.slice(3)}`;
const corDaOpcao = (tipo, i) => (tipo === 'vf' ? ['azul', 'vermelho'][i] : CORES[i % 6]);
const simboloDaOpcao = (tipo, i) => (tipo === 'vf' ? [1, 0][i] : i);

function midia(p, classe = 'midia') {
  if (p.imagem) return h(`div.${classe}`, {}, h('img', { src: p.imagem, alt: '' }));
  // O emoji só aparece nos slides: numa pergunta ele acabava dando a resposta.
  if (p.emoji && p.tipo === 'slide') return h(`div.${classe}.emoji`, { 'aria-hidden': 'true' }, p.emoji);
  return null;
}

/** Enquanto a pergunta está na tela: as quatro formas pulando, sem nada que lembre a resposta. */
const formasPulando = () => h('div.midia.formas-pulando', { 'aria-hidden': 'true' }, [0, 1, 2, 3].map((i) => h(`span.cor-${CORES[i]}`, {}, simbolo(i))));

function opcoesDa(p) {
  return p.tipo === 'vf' ? [{ texto: 'Verdadeiro' }, { texto: 'Falso' }] : p.opcoes ?? [];
}

// ---------- biblioteca e escolha do modo ----------

async function mostrarBiblioteca() {
  estado.chaveTela = 'biblioteca';
  trilhaDe(null);
  document.body.dataset.fase = 'biblioteca';
  try {
    [estado.quizzes, estado.info] = await Promise.all([api('/api/quizzes'), api('/api/info')]);
  } catch (erro) {
    trocar(palco, h('p.erro-grande', {}, erro.message));
    return;
  }
  if (!estado.quizzes.some((q) => q.id === estado.escolha.quizId)) estado.escolha.quizId = estado.quizzes.find((q) => !q.problemas.length)?.id ?? null;
  desenharBiblioteca();
  procurarAtualizacao();
}

// ---------- versão nova ----------

let esperaAtualizacao = null;

/** Conhecimentos gerais sorteia das próprias perguntas e das que valem pontos em todos os outros temas. */
const TIPOS_QUE_VALEM = ['quiz', 'vf', 'digitar', 'ordenar', 'deslizar'];
const CORES_TEMAS = ['vermelho', 'amarelo', 'verde', 'azul'];
function perguntasDaMistura(q) {
  return estado.quizzes.filter((o) => o === q || (!o.mistura && !o.problemas.length))
    .reduce((soma, o) => soma + o.perguntas.filter((p) => TIPOS_QUE_VALEM.includes(p.tipo) && p.pontos !== 0).length, 0);
}

/** Pergunta ao jogo instalado se saiu versão nova. A procura no GitHub demora uns segundos depois de ligar. */
async function procurarAtualizacao(tentativa = 1) {
  clearTimeout(esperaAtualizacao);
  try {
    estado.atualizacao = await api('/api/atualizacao');
  } catch {
    return;
  }
  if (!estado.info?.versao) return; // rodando com "npm start": não há atualização automática
  const cedo = !estado.atualizacao.verificada && tentativa < 6;
  esperaAtualizacao = setTimeout(() => procurarAtualizacao(cedo ? tentativa + 1 : 1), cedo ? 5000 : 30 * 60 * 1000);
  if (estado.chaveTela === 'biblioteca') desenharBiblioteca();
}

function avisoDeAtualizacao() {
  const a = estado.atualizacao;
  if (!a?.disponivel || sessionStorage.getItem('bp-depois') === a.versao) return null;
  if (estado.atualizando) {
    return h('div.aviso-versao', { role: 'status' }, h('strong', {}, estado.atualizando.erro ? 'A atualização não deu certo' : `Atualizando para a versão ${a.versao}…`),
      h('p', {}, estado.atualizando.erro ?? 'Baixando e conferindo o arquivo. O jogo vai fechar e abrir de novo sozinho, e esta tela recarrega.'),
      estado.atualizando.erro ? h('div.aviso-botoes', {}, h('button.botao', { onclick: () => { estado.atualizando = null; desenharBiblioteca(); } }, 'Fechar'), h('a.botao.secundario', { href: a.pagina, target: '_blank', rel: 'noopener' }, 'Abrir a página da versão')) : null);
  }
  const mb = a.tamanho ? ` (${Math.round(a.tamanho / 1048576)} MB)` : '';
  return h('div.aviso-versao', { role: 'status' },
    h('strong', {}, `Saiu a versão ${a.versao} do Quiz do Saldanha`),
    h('p', {}, `Você está na ${a.atual}. A atualização baixa sozinha${mb}, e os quizzes que você criou ou editou continuam do jeito que estão.`),
    h('div.aviso-botoes', {},
      h('button.botao', { onclick: atualizarAgora }, 'Atualizar agora'),
      h('button.botao.secundario', { onclick: () => { sessionStorage.setItem('bp-depois', a.versao); desenharBiblioteca(); } }, 'Agora não'),
      a.pagina ? h('a.link-novidades', { href: a.pagina, target: '_blank', rel: 'noopener' }, 'Ver o que mudou') : null));
}

async function atualizarAgora() {
  if (estado.v?.pin && !confirm('A sala aberta vai ser fechada durante a atualização. Continuar?')) return;
  const versaoAntes = estado.info?.versao;
  estado.atualizando = {};
  desenharBiblioteca();
  try {
    const r = await fetch('/api/atualizar', { method: 'POST', headers: { 'x-quiz-saldanha': '1' } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro ?? 'Não consegui baixar a versão nova.');
  } catch (erro) {
    estado.atualizando = { erro: erro.message };
    desenharBiblioteca();
    return;
  }
  // O jogo fecha e abre de novo: quando voltar com outra versão, recarrega a página.
  const fim = Date.now() + 3 * 60 * 1000;
  const conferir = async () => {
    try {
      const info = await api('/api/info');
      if (info.versao && info.versao !== versaoAntes) return location.reload();
    } catch {}
    if (Date.now() < fim) setTimeout(conferir, 2000);
    else { estado.atualizando = { erro: 'O jogo não voltou sozinho. Abra pelo atalho Quiz do Saldanha na área de trabalho.' }; desenharBiblioteca(); }
  };
  setTimeout(conferir, 3000);
}

function desenharBiblioteca() {
  const { escolha } = estado;
  const quiz = estado.quizzes.find((q) => q.id === escolha.quizId);

  const lista = h('ul.temas', { role: 'listbox', 'aria-label': 'Quizzes' }, estado.quizzes.map((q, i) => {
    const pronto = !q.problemas.length;
    const conta = q.mistura ? perguntasDaMistura(q) : q.perguntas.filter((p) => p.tipo !== 'slide').length;
    return h('li', {},
      h(`button.tema.cor-${CORES_TEMAS[i % CORES_TEMAS.length]}`, {
        role: 'option', 'aria-selected': String(q.id === escolha.quizId), disabled: !pronto, title: pronto ? '' : q.problemas[0],
        onclick: () => { escolha.quizId = q.id; desenharBiblioteca(); },
      },
      h('span.tema-icone', {}, iconeDoTema(q)),
      h('span.tema-textos', {}, h('span.tema-titulo', {}, q.titulo), h('span.tema-desc', {}, q.descricao)),
      h('span.tema-conta', {}, pronto ? h('strong', {}, conta) : null, pronto ? (q.mistura ? 'perguntas de todos os temas' : 'perguntas') : 'Precisa de ajuste')));
  }));

  const modos = h('fieldset.modos', {}, h('legend', {}, 'Jeito de jogar'),
    Object.entries(NOMES_MODOS).map(([id, m]) => h('label.modo', {},
      h('input', { type: 'radio', name: 'modo', value: id, checked: escolha.modo === id, onchange: () => { escolha.modo = id; desenharBiblioteca(); } }),
      h('span.modo-nome', {}, m.nome), h('span.modo-resumo', {}, m.resumo))));

  const opcoes = h('fieldset.opcoes', {}, h('legend', {}, 'Opções'),
    OPCOES.filter((o) => !o.modo || o.modo === escolha.modo).map((o) => chaveLiga(o, escolha.opcoes[o.chave], (valor) => {
      escolha.opcoes[o.chave] = valor;
      localStorage.setItem('bp-opcoes', JSON.stringify(escolha.opcoes));
    })));

  const quantas = h('label.campo-quantas', {}, h('span', {}, 'Perguntas por partida'),
    h('select', {
      onchange: (e) => { escolha.opcoes.quantidade = Number(e.target.value); localStorage.setItem('bp-opcoes', JSON.stringify(escolha.opcoes)); },
    }, [[10, '10 perguntas'], [15, '15 perguntas'], [20, '20 perguntas'], [30, '30 perguntas'], [0, 'Todas']].map(([n, rotulo]) =>
      h('option', { value: n, selected: escolha.opcoes.quantidade === n }, rotulo))),
    h('small', {}, quiz ? `Este quiz tem ${quiz.perguntas.filter((p) => p.tipo !== 'slide').length}. As perguntas são sorteadas a cada partida.` : ''));

  trocar(palco, h('div.biblioteca', {},
    h('header.cabeca', {},
      h('h1.marca', {}, 'Quiz do Saldanha'),
      h('p.lema', {}, 'Escolha um quiz, abra a sala e cada pessoa entra pelo celular.'),
      h('a.botao.secundario', { href: '/editor' }, 'Criar ou editar quizzes')),
    h('section.coluna-quizzes', { 'aria-label': 'Escolha o quiz' },
      estado.quizzes.length ? lista : h('p', {}, 'Nenhum quiz por aqui ainda. Crie o primeiro no editor.')),
    h('section.coluna-jogo', { 'aria-label': 'Como jogar' },
      avisoDeAtualizacao(),
      quiz ? h('div.escolhido', {}, h('span.escolhido-emoji', { 'aria-hidden': 'true' }, quiz.emoji),
        h('div', {}, h('h2', {}, quiz.titulo), h('p', {}, quiz.descricao))) : null,
      modos, quantas, opcoes,
      h('button.botao.grande', { disabled: !quiz, onclick: abrirSala }, estado.v?.pin ? 'Jogar com a mesma turma' : 'Abrir a sala'),
      estado.v?.pin ? h('p.dica-sala', {}, `A sala ${pinBonito(estado.v.pin)} continua aberta, com ${estado.v.jogadores.filter((j) => j.conectado).length} pessoas.`) : null)));
}

function chaveLiga(o, valor, aoMudar) {
  return h('label.chave', {},
    h('input', { type: 'checkbox', role: 'switch', checked: Boolean(valor), onchange: (e) => aoMudar(e.target.checked) }),
    h('span.chave-trilho', { 'aria-hidden': 'true' }),
    h('span.chave-texto', {}, h('strong', {}, o.nome), h('small', {}, o.dica)));
}

function abrirSala() {
  destravarSom();
  estado.chaveTela = null;
  estado.tela = null;
  const { quizId, modo, opcoes } = estado.escolha;
  if (estado.v?.pin) estado.conexao.enviar({ t: 'preparar', quizId, modo, opcoes });
  else estado.conexao.enviar({ t: 'criar', quizId, modo, opcoes });
}

// ---------- partida ----------

function aoMensagem(m) {
  switch (m.t) {
    case 'anfitriao':
      sessionStorage.setItem('bp-anfitriao', JSON.stringify({ pin: m.pin, chave: m.chave }));
      break;
    case 'semPartida':
      sessionStorage.removeItem('bp-anfitriao');
      estado.v = null;
      mostrarBiblioteca();
      break;
    case 'estado':
      receber(m.v);
      break;
    case 'reacao':
      soltarReacao(m.emoji);
      break;
    case 'erro':
      avisar(m.msg);
      break;
    default:
  }
}

function receber(v) {
  const antes = estado.v;
  estado.v = v;
  // Enquanto o anfitrião escolhe outro quiz, a sala segue viva por trás sem trocar a tela.
  if (estado.chaveTela === 'biblioteca') return;
  document.body.dataset.fase = v.fase;
  document.body.dataset.modo = v.modo;
  const chave = `${v.fase}:${v.pergunta?.numero ?? 0}:${v.quiz.id}`;
  if (antes && v.fase === 'sala' && v.jogadores.length > antes.jogadores.length) efeito('entrada');
  if (chave !== estado.chaveTela || !estado.tela) {
    estado.tela?.sair?.();
    estado.chaveTela = chave;
    estado.tela = TELAS[v.fase]?.(v) ?? { el: h('div') };
    trocar(palco, estado.tela.el, barraDeBaixo(v));
    sonsDaFase(v, antes);
  } else {
    estado.tela.atualizar?.(v);
    $('.barra', palco)?.replaceWith(barraDeBaixo(v));
  }
}

function sonsDaFase(v, antes) {
  const trilhas = { sala: 'sala', resposta: 'pergunta', leitura: 'pergunta' };
  trilhaDe(trilhas[v.fase] ?? null);
  if (v.fase === 'pronto') efeito('pergunta');
  if (v.fase === 'resultado') efeito(antes?.fase === 'resposta' && v.pergunta?.valendo ? 'fim-do-tempo' : 'revelar');
}

function barraDeBaixo(v) {
  const emJogo = !['sala', 'podio'].includes(v.fase);
  const textoAvancar = {
    sala: 'Começar', pronto: 'Pular', leitura: 'Mostrar respostas', resposta: 'Encerrar a pergunta',
    resultado: v.ultima ? 'Ver o pódio' : (v.pergunta?.valendo ? 'Ver o placar' : 'Próxima pergunta'),
    placar: 'Próxima pergunta', slide: v.ultima ? 'Ver o pódio' : 'Continuar',
  }[v.fase];
  const conectados = v.jogadores.filter((j) => j.conectado).length;
  return h('div.barra', {},
    emJogo ? h('div.entrada-tardia', {},
      h('span', {}, 'Ainda dá para entrar em'), h('strong', {}, endereco() ?? ''), h('span', {}, 'com o PIN'), h('strong', {}, pinBonito(v.pin))) : h('span.barra-marca.marca', {}, 'Quiz do Saldanha'),
    v.pergunta && emJogo ? h('span.progresso', {}, `${v.pergunta.numero}/${v.pergunta.total}`) : null,
    h('div.barra-acoes', {},
      h('span.contagem', { title: 'Pessoas conectadas' }, `👤 ${conectados}`),
      h('button.icone', { 'aria-label': somLigado() ? 'Desligar o som' : 'Ligar o som', title: 'Som', onclick: () => { ligarSom(!somLigado()); $('.barra', palco)?.replaceWith(barraDeBaixo(estado.v)); } }, somLigado() ? '🔊' : '🔇'),
      h('button.icone', { 'aria-label': 'Opções da partida', title: 'Opções', onclick: abrirOpcoes }, '⚙'),
      v.fase === 'sala' ? h('button.botao.secundario', { onclick: () => estado.conexao.enviar({ t: 'trancar', valor: !v.trancada }) }, v.trancada ? '🔒 Destrancar' : '🔓 Trancar a entrada') : null,
      emJogo ? h('button.botao.secundario', { onclick: () => confirmar('Encerrar agora e ir para o pódio?', 'Encerrar', () => estado.conexao.enviar({ t: 'encerrar' })) }, 'Encerrar') : null,
      textoAvancar ? h('button.botao.avancar', { onclick: avancar, title: 'Atalho: barra de espaço', disabled: v.fase === 'sala' && !conectados }, textoAvancar) : null));
}

function avancar() {
  destravarSom();
  estado.conexao.enviar({ t: 'avancar' });
}

function caixa(conteudo, classe = '') {
  const dialogo = h(`dialog.caixa${classe}`, {}, conteudo);
  dialogo.addEventListener('close', () => dialogo.remove());
  document.body.append(dialogo);
  dialogo.showModal();
  return dialogo;
}

function confirmar(pergunta, textoSim, aoSim) {
  const d = caixa([h('p', {}, pergunta),
    h('div.caixa-botoes', {},
      h('button.botao.secundario', { onclick: () => d.close() }, 'Voltar'),
      h('button.botao.perigo', { onclick: () => { d.close(); aoSim(); } }, textoSim))]);
}

function abrirOpcoes() {
  const v = estado.v;
  const lista = OPCOES.filter((o) => !o.modo || o.modo === v.modo).filter((o) => o.chave !== 'embaralharPerguntas' || v.fase === 'sala');
  const enderecos = estado.info?.enderecos ?? [];
  const d = caixa([
    h('h2', {}, 'Opções da partida'),
    lista.map((o) => chaveLiga(o, v.opcoes[o.chave], (valor) => {
      estado.conexao.enviar({ t: 'configurar', opcoes: { [o.chave]: valor } });
      estado.escolha.opcoes[o.chave] = valor;
      localStorage.setItem('bp-opcoes', JSON.stringify(estado.escolha.opcoes));
    })),
    enderecos.length > 1 ? h('label.campo', {}, 'Endereço mostrado para os celulares',
      h('select', {
        onchange: (e) => { estado.enderecoEscolhido = e.target.value; localStorage.setItem('bp-endereco', e.target.value); estado.tela = null; receber(estado.v); },
      }, enderecos.map((e) => h('option', { value: e.ip, selected: `${e.ip}:${estado.info.porta}` === endereco() }, `${e.ip} (${e.nome})`)))) : null,
    h('div.caixa-botoes', {},
      h('button.botao.perigo', { onclick: () => { d.close(); confirmar('Fechar a sala? Quem está jogando vai sair da partida.', 'Fechar a sala', fecharSala); } }, 'Fechar a sala'),
      h('button.botao', { onclick: () => d.close() }, 'Pronto')),
  ]);
}

function fecharSala() {
  estado.conexao.enviar({ t: 'fechar' });
  sessionStorage.removeItem('bp-anfitriao');
  estado.v = null;
  estado.tela = null;
  mostrarBiblioteca();
}

function soltarReacao(emoji) {
  const el = h('span.reacao', { style: { left: `${8 + Math.random() * 84}%` }, 'aria-hidden': 'true' }, emoji);
  document.body.append(el);
  setTimeout(() => el.remove(), 3200);
}

// ---------- telas ----------

const TELAS = {
  sala: telaSala, pronto: telaPronto, leitura: telaLeitura, resposta: telaResposta, resultado: telaResultado,
  placar: telaPlacar, slide: telaSlide, podio: telaPodio,
};

function fichaDeJogador(j, aoClicar) {
  return h('button.ficha', { onclick: aoClicar, title: `${j.nome}: clique para opções`, 'data-off': j.conectado ? null : 'sim' },
    h('span.ficha-boneco', {}, avatarImagem(j.avatar)), h('span.ficha-nome', {}, j.nome));
}

function menuDoJogador(j) {
  const v = estado.v;
  const d = caixa([
    h('div.caixa-pessoa', {}, h('span.ficha-boneco', {}, avatarImagem(j.avatar)), h('strong', {}, j.nome)),
    v.modo === 'equipes' ? h('div.mover', {}, h('p', {}, 'Mudar de equipe:'),
      v.equipes.map((e) => h('button.botao.secundario', { disabled: e.id === j.equipe, onclick: () => { estado.conexao.enviar({ t: 'moverJogador', id: j.id, equipe: e.id }); d.close(); } }, e.nome))) : null,
    h('div.caixa-botoes', {},
      h('button.botao.secundario', { onclick: () => d.close() }, 'Voltar'),
      h('button.botao.perigo', { onclick: () => { estado.conexao.enviar({ t: 'remover', id: j.id }); d.close(); } }, 'Tirar da partida')),
  ]);
}

function telaSala(v) {
  const link = linkDeEntrada();
  const pessoas = h('div.pessoas');
  const contador = h('p.sala-contador');
  const desenharPessoas = (x) => {
    const conectados = x.jogadores.filter((j) => j.conectado);
    trocar(contador, h('strong', {}, conectados.length), conectados.length === 1 ? ' pessoa na sala' : ' pessoas na sala');
    if (x.modo === 'equipes') {
      trocar(pessoas, h('div.equipes', {}, x.equipes.map((e) => h('section.equipe', {},
        h('div.equipe-cabeca', {},
          h('input.equipe-nome', { value: e.nome, 'aria-label': 'Nome da equipe', maxLength: 18, onchange: (ev) => estado.conexao.enviar({ t: 'renomearEquipe', id: e.id, nome: ev.target.value }) }),
          x.equipes.length > 2 ? h('button.icone', { 'aria-label': `Tirar a equipe ${e.nome}`, onclick: () => estado.conexao.enviar({ t: 'tirarEquipe', id: e.id }) }, '×') : null),
        h('div.equipe-gente', {}, conectados.filter((j) => j.equipe === e.id).map((j) => fichaDeJogador(j, () => menuDoJogador(j)))))),
        x.equipes.length < 6 ? h('button.equipe-nova', { onclick: () => estado.conexao.enviar({ t: 'novaEquipe' }) }, '+ Equipe') : null));
    } else if (!conectados.length) {
      trocar(pessoas, h('p.esperando', {}, 'Esperando a primeira pessoa entrar…'));
    } else {
      trocar(pessoas, conectados.map((j) => fichaDeJogador(j, () => menuDoJogador(j))));
    }
  };
  desenharPessoas(v);
  const qrcodeEl = link ? h('button.qr-botao', { title: 'Clique para ampliar', onclick: () => caixa([h('div.qr-grande', {}, qr(link)), h('p.qr-legenda', {}, link)], '.caixa-qr') }, qr(link)) : null;
  const trancada = h('p.trancada', { hidden: !v.trancada }, '🔒 Entrada trancada');
  const el = h('div.sala', {},
    h('header.convite', {},
      h('p.convite-faixa', {}, simbolo(1), 'Entre pelo celular', h('span', {}, v.quiz.titulo)),
      h('div.convite-bloco', {}, h('span', {}, 'Entre pelo navegador em'), h('strong.endereco', {}, endereco() ?? 'sem rede')),
      h('div.convite-bloco.convite-pin', {}, h('span', {}, 'PIN do jogo:'), h('strong.pin', { 'aria-label': `PIN ${v.pin.split('').join(' ')}` }, pinBonito(v.pin))),
      qrcodeEl ?? h('p', {}, 'Conecte este computador ao Wi-Fi para gerar o QR code.')),
    h('div.sala-meio', {},
      h('h1.marca.sala-marca', {}, 'Quiz do Saldanha'),
      h('p.sala-quiz', {}, `${v.quiz.emoji} ${v.quiz.titulo}`, h('span.sala-modo', {}, NOMES_MODOS[v.modo].nome)),
      contador, trancada),
    h('section.chegada', { 'aria-live': 'polite' }, pessoas));
  return { el, atualizar: (x) => { desenharPessoas(x); trancada.hidden = !x.trancada; } };
}

function telaPronto(v) {
  const p = v.pergunta;
  return {
    el: h('div.pronto', {},
      h('div.pronto-formas', { 'aria-hidden': 'true' }, [0, 1, 2, 3].map((i) => h(`span.cor-${CORES[i]}`, {}, simbolo(i)))),
      p.tema ? h('p.pronto-tema', {}, p.tema) : null,
      h('p.pronto-numero', {}, h('small', {}, 'Pergunta'), String(p.numero).padStart(2, '0')),
      h('p.pronto-tipo', {}, ROTULOS_TIPO[p.tipo], p.pontos === 2 ? ' · vale o dobro!' : '', p.pontos === 0 ? ' · não vale pontos' : ''),
      h('div.pronto-fio', {}, h('span', { style: { animationDuration: `${v.duracao}ms` } }))),
  };
}

function telaLeitura(v) {
  const p = v.pergunta;
  const conversa = v.modo === 'equipes' && v.opcoes.conversa;
  return {
    el: h('div.leitura', {},
      h('p.pergunta-rotulo', {}, p.tema ? h('span.pergunta-tema', {}, p.tema) : null, `Pergunta ${p.numero} de ${p.total}`),
      h('h1.pergunta-grande', {}, p.texto),
      midia(p) ?? formasPulando(),
      conversa ? h('p.conversa', {}, 'Conversem com a equipe!') : null,
      h('div.pavio', {}, h('span', { style: { animationDuration: `${v.restante}ms` } }))),
  };
}

/** As respostas coloridas embaixo, com as formas. No resultado, as erradas ficam apagadas. */
function respostas(p, resultado) {
  const opcoes = opcoesDa(p);
  return h(`div.respostas.n${opcoes.length}`, {}, opcoes.map((o, i) => {
    const certa = resultado?.certas?.[i];
    return h(`div.resposta-barra.cor-${corDaOpcao(p.tipo, i)}`, { 'data-certa': resultado?.certas ? String(Boolean(certa)) : null },
      h('span.resposta-faixa', {}, simbolo(simboloDaOpcao(p.tipo, i))),
      o.avatar ? h('span.resposta-boneco', {}, avatarImagem(o.avatar)) : null,
      h('span.resposta-texto', {}, o.texto),
      resultado?.certas && certa ? h('span.resposta-certo', { 'aria-label': 'Resposta certa' }, '✓') : null,
      simbolo(simboloDaOpcao(p.tipo, i), 'simbolo marca-dagua'));
  }));
}

/** Gráfico de colunas com quantos escolheram cada resposta. */
function grafico(p, r) {
  const opcoes = opcoesDa(p);
  const maior = Math.max(1, ...r.votos);
  return h('div.grafico', {}, opcoes.map((_, i) => h(`div.coluna.cor-${corDaOpcao(p.tipo, i)}`, { 'data-certa': r.certas ? String(Boolean(r.certas[i])) : null },
    h('span.coluna-numero', {}, r.certas?.[i] ? '✓ ' : '', formatar(r.votos[i])),
    h('span.coluna-barra', { style: { '--altura': r.votos[i] / maior } }),
    h('span.coluna-forma', {}, simbolo(simboloDaOpcao(p.tipo, i))))));
}

function topoDaPergunta(p) {
  return h('header.pergunta-topo', {},
    h('span.pergunta-numero', { 'aria-label': `Pergunta ${p.numero} de ${p.total}` }, h('b', {}, String(p.numero).padStart(2, '0')), h('small', {}, `de ${p.total}`)),
    h('div.pergunta-miolo', {},
      p.tema ? h('p.pergunta-rotulo', {}, h('span.pergunta-tema', {}, p.tema)) : null,
      h('h1.pergunta', {}, p.texto)));
}

function centroDaPergunta(p) {
  switch (p.tipo) {
    case 'digitar': return h('p.instrucao', {}, '✍️ Escreva a resposta no celular');
    case 'nuvem': return h('p.instrucao', {}, '☁️ Escreva uma palavra no celular');
    case 'deslizar': return h('div.regua', {}, h('span', {}, formatarValor(p.min)), h('span.regua-linha'), h('span', {}, formatarValor(p.max), p.unidade ? ` ${p.unidade}` : ''));
    case 'ordenar': return h('ol.itens', {}, p.opcoes.map((o, i) => h(`li.cor-${CORES[i]}`, {}, simbolo(i), o.texto)));
    default: return midia(p, 'midia') ?? formasPulando();
  }
}

function telaResposta(v) {
  const p = v.pergunta;
  const numero = h('span.relogio-numero');
  const anel = h('div.relogio', { role: 'timer' }, numero);
  const contagem = h('div.contador-respostas');
  let ultimoSegundo = null;
  const relogio = cronometro((resta, total) => {
    if (resta == null) {
      numero.textContent = '∞';
      return;
    }
    const s = Math.ceil(resta / 1000);
    numero.textContent = s;
    anel.style.setProperty('--fracao', total ? resta / total : 0);
    if (s !== ultimoSegundo && s <= 5 && s > 0) efeito('tique');
    ultimoSegundo = s;
  });
  const atualizar = (x) => {
    const prontos = x.jogadores.filter((j) => j.conectado && j.respondeu).length;
    trocar(contagem, h('strong', {}, prontos), h('span', {}, prontos === 1 ? 'resposta' : 'respostas'));
  };
  atualizar(v);
  relogio.definir(v.restante, v.duracao);
  const comBotoes = ['quiz', 'vf', 'enquete'].includes(p.tipo);
  return {
    el: h(`div.tela-pergunta.tipo-${p.tipo}`, {},
      topoDaPergunta(p),
      h('div.meio', {},
        h('div.lado', {}, anel),
        h('div.centro', {}, comBotoes ? midia(p) ?? formasPulando() : centroDaPergunta(p),
          p.multipla ? h('p.lembrete', {}, 'Pode haver mais de uma resposta certa!') : null),
        h('div.lado', {}, contagem)),
      comBotoes ? respostas(p) : null),
    atualizar,
    sair: () => relogio.parar(),
  };
}

function telaResultado(v) {
  const p = v.pergunta;
  const r = v.resultado;
  let centro;
  const comBotoes = ['quiz', 'vf', 'enquete'].includes(p.tipo);
  switch (p.tipo) {
    case 'quiz':
    case 'vf':
    case 'enquete':
      centro = grafico(p, r);
      break;
    case 'ordenar':
      centro = h('ol.itens.certos', {}, r.ordem.map((t) => h('li', {}, t)));
      break;
    case 'deslizar': {
      const pos = (x) => `${((x - p.min) / (p.max - p.min)) * 100}%`;
      centro = h('div.regua-resultado', {},
        h('div.regua-trilho', {},
          r.palpites.map((g) => h('span.palpite', { style: { left: pos(g.valor) }, title: `${g.nome}: ${formatarValor(g.valor)}`, 'data-certo': String(g.certo) }, avatarImagem(g.avatar))),
          h('span.alvo', { style: { left: pos(r.certo) } }, h('strong', {}, formatarValor(r.certo), p.unidade ? ` ${p.unidade}` : ''))),
        h('div.regua-pontas', {}, h('span', {}, formatarValor(p.min)), h('span', {}, formatarValor(p.max))));
      break;
    }
    case 'nuvem': {
      const maior = Math.max(1, ...r.textos.map((t) => t.votos));
      centro = r.textos.length
        ? h('div.nuvem', {}, r.textos.slice(0, 40).map((t, i) => h(`span.cor-${CORES[i % 6]}`, { style: { fontSize: `${1.2 + (t.votos / maior) * 3.2}rem` } }, t.texto)))
        : h('p.instrucao', {}, 'Ninguém escreveu nada desta vez.');
      break;
    }
    case 'digitar':
      centro = h('div.digitadas', {},
        h('p.resposta-certa', {}, 'Resposta: ', h('strong', {}, r.aceita)),
        h('ul', {}, r.textos.map((t) => h('li', { 'data-certo': String(t.certo) },
          h('span', {}, t.certo ? '✓ ' : '', t.texto), h('span.vezes', {}, `${t.votos}×`),
          t.certo ? null : h('button.botao.secundario.pequeno', { onclick: () => estado.conexao.enviar({ t: 'aceitar', texto: t.texto }) }, 'Aceitar como certa')))));
      break;
    default:
      centro = null;
  }
  let resumo = r.acertaram != null ? `${r.acertaram} de ${r.responderam} acertaram` : `${r.responderam} ${r.responderam === 1 ? 'resposta' : 'respostas'}`;
  if (!r.responderam) resumo = 'Ninguém respondeu a tempo';
  return {
    el: h(`div.tela-pergunta.resultado.tipo-${p.tipo}`, {},
      topoDaPergunta(p),
      h('div.meio', {},
        h('div.lado', {}, h('p.resultado-resumo', {}, resumo)),
        h('div.centro', {}, centro),
        h('div.lado.lado-aprender', {}, cartaoDeAprendizado(r.aprendizado))),
      comBotoes ? respostas(p, r) : null),
  };
}

/** Depois de cada pergunta: a resposta certa, a curiosidade e de onde veio a informação. */
function cartaoDeAprendizado(a) {
  if (!a) return null;
  return h('div.aprender', {},
    h('div.aprender-balao', {},
      a.certa ? h('p.aprender-certa', {}, h('span', {}, 'A resposta é'), h('strong', {}, a.certa)) : null,
      a.explicacao ? h('p.aprender-texto', {}, a.explicacao) : null,
      a.fonte ? h('p.aprender-fonte', {}, h('span', {}, 'Fonte'), a.fonte) : null),
    h('p.aprender-cabeca', {}, h('span', { 'aria-hidden': 'true' }, '✓'), 'Aprenda'));
}

function telaPlacar(v) {
  const linhas = v.placar.slice(0, v.modo === 'equipes' ? 6 : 5);
  const el = h('div.placar', {},
    h('h1.placar-titulo', {}, v.modo === 'equipes' ? 'Placar das equipes' : 'Placar'),
    h('ol.placar-lista', {}, linhas.map((l, i) => {
      const valor = h('span.placar-pontos', {}, formatar(l.pontos - l.ganho));
      const linha = h(`li.placar-linha.cor-${['amarelo', 'vermelho', 'azul', 'verde', 'roxo', 'turquesa'][i % 6]}`, { style: { '--subiu': l.subiu } },
        h('span.placar-posicao', {}, String(i + 1).padStart(2, '0')),
        h('span.placar-bonecos', {}, l.avatares.map((a) => avatarImagem(a))),
        h('span.placar-nome', {}, l.nome, l.sequencia >= 3 ? h('span.sequencia', { title: `${l.sequencia} acertos seguidos` }, ` 🔥${l.sequencia}`) : null),
        valor);
      contarAte(valor, l.pontos - l.ganho, l.pontos);
      return linha;
    })));
  return { el };
}

function contarAte(el, de, ate) {
  const inicio = performance.now() + 500;
  const passo = (agora) => {
    const t = Math.min(1, Math.max(0, (agora - inicio) / 900));
    el.textContent = formatar(Math.round(de + (ate - de) * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

function telaSlide(v) {
  const p = v.pergunta;
  return { el: h('div.slide', {}, midia(p), h('h1', {}, p.texto), p.corpo ? h('p', {}, p.corpo) : null) };
}

/** Pódio com suspense: revela o 3º, depois o 2º e, por último, o 1º com chuva de confete. */
function telaPodio(v) {
  const [primeiro, segundo, terceiro] = v.placar;
  const valorDe = (l) => `${formatar(l.pontos)} pontos`;
  const degrau = (l, lugar) => h(`div.degrau.lugar-${lugar}`, { 'data-revelado': 'nao' },
    h('div.degrau-gente', {}, l ? l.avatares.slice(0, 4).map((a) => h('span.degrau-boneco', {}, avatarImagem(a))) : null),
    h('div.degrau-bloco', {},
      h('span.degrau-tampa'),
      h('span.medalha', {}, lugar),
      l ? h('span.degrau-nome', {}, l.nome) : null,
      l ? h('span.degrau-pontos', {}, valorDe(l)) : null));
  const degraus = h('div.degraus', {}, degrau(segundo, 2), degrau(primeiro, 1), degrau(terceiro, 3));
  const anuncio = h('p.anuncio', { 'aria-live': 'assertive' }, 'E no pódio…');
  const lado = h('aside.podio-lado', { hidden: true },
    v.placar.length > 3 ? h('ol.demais', {}, v.placar.slice(3).map((l) => h('li', {}, h('span', {}, ordinal(l.posicao)), h('span', {}, l.nome), h('span', {}, valorDe(l))))) : null,
    v.resumo ? h('div.resumo', {},
      h('p', {}, 'A turma acertou ', h('strong', {}, `${v.resumo.acerto}%`), ' das respostas.'),
      h('p', {}, 'A mais difícil foi “', v.resumo.dificil.texto, '”: ', `${v.resumo.dificil.certos} de ${v.resumo.dificil.total} acertaram.`)) : null,
    h('div.podio-botoes', {},
      h('button.botao', { onclick: () => estado.conexao.enviar({ t: 'preparar', quizId: v.quiz.id, modo: v.modo, opcoes: v.opcoes }) }, 'Jogar de novo'),
      h('button.botao.secundario', { onclick: escolherOutro }, 'Escolher outro quiz'),
      h('button.botao.secundario', { onclick: () => confirmar('Fechar a sala? Quem está jogando vai sair da partida.', 'Fechar a sala', fecharSala) }, 'Fechar a sala')));
  const el = h('div.podio', {},
    h('div.holofotes', { 'aria-hidden': 'true' }, h('span'), h('span'), h('span')),
    h('canvas.confete', { 'aria-hidden': 'true' }),
    h('h1.podio-titulo', {}, v.quiz.titulo),
    anuncio, degraus, lado);

  function revelar(lugar, linha, texto) {
    $(`.lugar-${lugar}`, el).dataset.revelado = 'sim';
    anuncio.textContent = linha ? texto : '';
    if (linha && lugar !== 1) efeito('revelar');
  }
  const final = () => {
    revelar(1, primeiro, primeiro ? `E o grande vencedor é… ${primeiro.nome}!` : '');
    el.dataset.campeao = 'sim';
    efeito('fanfarra');
    confete($('.confete', el));
  };
  const passos = [
    [700, () => efeito('rufar')],
    [2600, () => revelar(3, terceiro, `Em 3º lugar… ${terceiro?.nome ?? ''}`)],
    [5000, () => efeito('rufar')],
    [7000, () => revelar(2, segundo, `Em 2º lugar… ${segundo?.nome ?? ''}`)],
    [9600, () => { anuncio.textContent = 'E o primeiro lugar vai para…'; efeito('rufar'); }],
    [12200, final],
    [14200, () => { lado.hidden = false; }],
  ];
  const relogios = passos.map(([ms, f]) => setTimeout(f, ms));
  // Para quem não quer esperar: a barra de espaço revela tudo de uma vez.
  const pular = (e) => {
    if (e.key !== ' ' || !lado.hidden) return;
    relogios.forEach(clearTimeout);
    revelar(3, terceiro, '');
    revelar(2, segundo, '');
    final();
    lado.hidden = false;
  };
  document.addEventListener('keydown', pular);
  return { el, sair: () => { relogios.forEach(clearTimeout); document.removeEventListener('keydown', pular); } };
}

function escolherOutro() {
  estado.tela?.sair?.();
  estado.chaveTela = 'biblioteca';
  estado.tela = null;
  trilhaDe('sala');
  mostrarBiblioteca();
}

function confete(canvas) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !canvas) return;
  const c = canvas.getContext('2d');
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  const cores = ['#e21b3c', '#1368ce', '#ffc83d', '#26890c', '#864cbf', '#ffffff'];
  const pecas = Array.from({ length: 220 }, () => ({
    x: Math.random() * canvas.width, y: -20 - Math.random() * canvas.height, v: 1.8 + Math.random() * 3,
    giro: Math.random() * 6, vg: (Math.random() - 0.5) * 0.2, cor: cores[Math.floor(Math.random() * cores.length)], balanco: Math.random() * 6,
    largura: 6 + Math.random() * 8,
  }));
  const inicio = performance.now();
  const quadro = (agora) => {
    c.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of pecas) {
      p.y += p.v;
      p.giro += p.vg;
      p.balanco += 0.04;
      if (p.y > canvas.height + 20 && agora - inicio < 7000) p.y = -20;
      c.save();
      c.translate(p.x + Math.sin(p.balanco) * 24, p.y);
      c.rotate(p.giro);
      c.scale(1, Math.cos(p.balanco * 2));
      c.fillStyle = p.cor;
      c.fillRect(-p.largura / 2, -4, p.largura, 8);
      c.restore();
    }
    if (agora - inicio < 12000 && canvas.isConnected) requestAnimationFrame(quadro);
    else c.clearRect(0, 0, canvas.width, canvas.height);
  };
  requestAnimationFrame(quadro);
}

// ---------- teclado e início ----------

document.addEventListener('keydown', (e) => {
  if (!estado.v || document.querySelector('dialog[open]')) return;
  if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(document.activeElement?.tagName)) return;
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (estado.v.fase !== 'podio' && estado.chaveTela !== 'biblioteca') avancar();
  }
});

async function iniciar() {
  try {
    estado.info = await api('/api/info');
  } catch { /* a biblioteca mostra o erro */ }
  const salvo = JSON.parse(sessionStorage.getItem('bp-anfitriao') ?? 'null');
  estado.conexao = conectar({
    aoMensagem,
    aoAbrir: () => {
      const s = JSON.parse(sessionStorage.getItem('bp-anfitriao') ?? 'null');
      if (s) estado.conexao.enviar({ t: 'retomar', pin: s.pin, chave: s.chave });
    },
    aoCair: () => avisar('Conexão com o servidor perdida. Tentando de novo…'),
  });
  if (!salvo) mostrarBiblioteca();
}

iniciar();
