// Editor de quizzes: criar, editar, importar de planilha e apagar.

import { h, $, trocar, simbolo, CORES } from './comum.js';
import { TIPOS, MARGENS, LIMITES, validarQuiz } from './regras-quiz.js';

const lista = $('#lista');
const area = $('#area');
const estado = { quizzes: [], id: null, quiz: null, sujo: false };

const ENVIO = { 'Content-Type': 'application/json', 'x-quiz-saldanha': '1' };

function avisar(texto) {
  document.querySelector('.aviso-flutuante')?.remove();
  const el = h('div.aviso-flutuante', { role: 'status' }, texto);
  document.body.append(el);
  setTimeout(() => el.remove(), 3500);
}

async function pedir(caminho, opcoes = {}) {
  const r = await fetch(caminho, opcoes);
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok && !corpo.erros) throw new Error(corpo.erro ?? 'Não consegui falar com o servidor.');
  return corpo;
}

function quizVazio() {
  return { titulo: '', descricao: '', emoji: '🎉', perguntas: [novaPergunta('quiz')] };
}

function novaPergunta(tipo) {
  const base = { tipo, texto: '', tempo: TIPOS[tipo].tempo, pontos: 1 };
  switch (tipo) {
    case 'quiz': return { ...base, opcoes: [{ texto: '', certa: true }, { texto: '' }, { texto: '' }, { texto: '' }] };
    case 'vf': return { ...base, resposta: true };
    case 'digitar': return { ...base, aceitas: [''] };
    case 'ordenar': return { ...base, itens: ['', '', '', ''] };
    case 'deslizar': return { ...base, min: 0, max: 100, certo: 50, passo: 1, margem: 'media', unidade: '' };
    case 'enquete': return { tipo, texto: '', tempo: 20, jogadores: false, opcoes: [{ texto: '' }, { texto: '' }, { texto: '' }, { texto: '' }] };
    case 'nuvem': return { tipo, texto: '', tempo: 30 };
    default: return { tipo: 'slide', texto: '', corpo: '' };
  }
}

/** Troca o tipo aproveitando o que já foi escrito. */
function converter(p, tipo) {
  const nova = novaPergunta(tipo);
  nova.texto = p.texto;
  if (p.emoji) nova.emoji = p.emoji;
  if (p.imagem) nova.imagem = p.imagem;
  if (p.explicacao && tipo !== 'slide') nova.explicacao = p.explicacao;
  if (p.fonte && tipo !== 'slide') nova.fonte = p.fonte;
  const textos = (p.opcoes ?? []).map((o) => o.texto).concat(p.itens ?? []).filter(Boolean);
  if (textos.length && ['quiz', 'enquete'].includes(tipo)) nova.opcoes = textos.slice(0, 6).map((texto, i) => ({ texto, certa: tipo === 'quiz' && i === 0 }));
  if (textos.length && tipo === 'ordenar') nova.itens = textos.slice(0, 4);
  return nova;
}

// ---------- lista lateral ----------

async function carregarLista() {
  estado.quizzes = await pedir('/api/quizzes');
  desenharLista();
}

function desenharLista() {
  trocar(lista,
    h('div.lista-topo', {},
      h('a.voltar', { href: '/anfitriao' }, '← Tela grande'),
      h('button.botao.pequeno', { onclick: () => abrir(null) }, 'Novo quiz')),
    h('ul', {}, estado.quizzes.map((q, i) => h('li', {},
      h(`button.item.cor-${CORES[i % 6]}`, { 'aria-current': q.id === estado.id ? 'true' : null, onclick: () => abrir(q.id) },
        h('span.item-emoji', { 'aria-hidden': 'true' }, q.emoji),
        h('span.item-titulo', {}, q.titulo),
        h('span.item-conta', {}, q.problemas.length ? 'precisa de ajuste' : `${q.perguntas.filter((p) => p.tipo !== 'slide').length}`))))));
}

async function abrir(id) {
  if (estado.sujo && !confirm('Há mudanças não salvas. Sair mesmo assim?')) return;
  estado.id = id;
  estado.quiz = id ? structuredClone(await pedir(`/api/quizzes/${id}`)) : quizVazio();
  delete estado.quiz.problemas;
  estado.sujo = false;
  desenharLista();
  desenhar();
  history.replaceState(null, '', id ? `/editor?quiz=${id}` : '/editor');
}

// ---------- edição ----------

function marcar() {
  estado.sujo = true;
  atualizarErros();
}

function atualizarErros() {
  const { erros } = validarQuiz(estado.quiz);
  const caixa = $('#erros');
  if (caixa) trocar(caixa, erros.length ? h('ul', {}, erros.slice(0, 6).map((e) => h('li', {}, e))) : h('p.ok', {}, 'Tudo certo para jogar.'));
  const salvar = $('#salvar');
  if (salvar) {
    salvar.disabled = !estado.sujo;
    salvar.textContent = estado.sujo ? 'Salvar' : 'Salvo';
  }
}

function campo(rotulo, el, dica) {
  return h('label.campo', {}, h('span.campo-rotulo', {}, rotulo), el, dica ? h('small', {}, dica) : null);
}

function texto(obj, chave, { max, placeholder, multilinha = false, aoMudar } = {}) {
  const atributos = {
    value: obj[chave] ?? '', maxLength: max, placeholder,
    oninput: (e) => { obj[chave] = e.target.value; aoMudar?.(e.target.value); marcar(); },
  };
  return multilinha ? h('textarea', { ...atributos, rows: 2 }) : h('input', atributos);
}

function numero(obj, chave, { min, max, passo = 'any' } = {}) {
  return h('input', {
    type: 'number', value: obj[chave] ?? '', min, max, step: passo, inputMode: 'decimal',
    oninput: (e) => { obj[chave] = e.target.value === '' ? '' : Number(e.target.value); marcar(); },
  });
}

function desenhar() {
  const q = estado.quiz;
  trocar(area,
    h('header.barra-editor', {},
      h('h1', {}, estado.id ? 'Editar quiz' : 'Novo quiz'),
      h('div.acoes', {},
        h('button.botao.secundario', { onclick: importar }, 'Colar de uma planilha'),
        estado.id ? h('button.botao.secundario', { onclick: duplicar }, 'Duplicar') : null,
        estado.id ? h('button.botao.perigo', { onclick: apagar }, 'Apagar') : null,
        h('button#salvar.botao', { onclick: salvar }, 'Salvo'))),
    h('div#erros.erros', { 'aria-live': 'polite' }),
    h('section.dados', {},
      campo('Emoji', texto(q, 'emoji', { max: 16 })),
      campo('Nome do quiz', texto(q, 'titulo', { max: LIMITES.titulo, placeholder: 'Ex.: Aniversário da vovó' })),
      campo('Descrição', texto(q, 'descricao', { max: LIMITES.descricao, placeholder: 'Aparece na escolha do quiz' }))),
    h('ol.perguntas', {}, q.perguntas.map((p, i) => cartaoPergunta(p, i))),
    h('div.adicionar', {}, h('span', {}, 'Adicionar:'),
      Object.entries(TIPOS).map(([tipo, t]) => h('button.botao.secundario.pequeno', {
        onclick: () => { q.perguntas.push(novaPergunta(tipo)); marcar(); desenhar(); $('.perguntas > li:last-child input')?.focus(); },
      }, t.nome))));
  atualizarErros();
}

function mover(i, passo) {
  const ps = estado.quiz.perguntas;
  const j = i + passo;
  if (j < 0 || j >= ps.length) return;
  [ps[i], ps[j]] = [ps[j], ps[i]];
  marcar();
  desenhar();
}

function cartaoPergunta(p, i) {
  const ps = estado.quiz.perguntas;
  const tipo = TIPOS[p.tipo];
  const seletorTipo = h('select', {
    'aria-label': 'Tipo da pergunta',
    onchange: (e) => { ps[i] = converter(p, e.target.value); marcar(); desenhar(); },
  }, Object.entries(TIPOS).map(([id, t]) => h('option', { value: id, selected: id === p.tipo }, t.nome)));

  return h('li.pergunta-cartao', {},
    h('div.cartao-topo', {},
      h('span.numero', {}, i + 1),
      seletorTipo,
      h('small.dica-tipo', {}, tipo.dica),
      h('div.cartao-botoes', {},
        h('button.icone', { title: 'Subir', 'aria-label': `Subir a pergunta ${i + 1}`, disabled: i === 0, onclick: () => mover(i, -1) }, '↑'),
        h('button.icone', { title: 'Descer', 'aria-label': `Descer a pergunta ${i + 1}`, disabled: i === ps.length - 1, onclick: () => mover(i, 1) }, '↓'),
        h('button.icone', { title: 'Duplicar', 'aria-label': `Duplicar a pergunta ${i + 1}`, onclick: () => { ps.splice(i + 1, 0, structuredClone(p)); marcar(); desenhar(); } }, '⧉'),
        h('button.icone', { title: 'Apagar', 'aria-label': `Apagar a pergunta ${i + 1}`, onclick: () => { ps.splice(i, 1); marcar(); desenhar(); } }, '🗑'))),
    h('div.cartao-corpo', {},
      campo(p.tipo === 'slide' ? 'Título' : 'Pergunta', texto(p, 'texto', { max: p.tipo === 'slide' ? 50 : LIMITES.pergunta, multilinha: p.tipo !== 'slide', placeholder: p.tipo === 'vf' ? 'Escreva uma afirmação' : 'Escreva a pergunta' })),
      h('div.linha', {},
        p.tipo === 'slide' ? campo('Emoji', texto(p, 'emoji', { max: 16 }), 'Aparece grande na TV') : null,
        campoImagem(p),
        p.tipo !== 'slide' ? campo('Tempo (segundos)', numero(p, 'tempo', { min: 5, max: 240, passo: 1 })) : null,
        tipo.pontua ? campo('Pontos', h('select', { onchange: (e) => { p.pontos = Number(e.target.value); marcar(); } },
          [[1, 'Normal'], [2, 'Em dobro'], [0, 'Sem pontos']].map(([v, n]) => h('option', { value: v, selected: (p.pontos ?? 1) === v }, n)))) : null),
      camposDoTipo(p),
      p.tipo === 'slide' ? campo('Texto', texto(p, 'corpo', { max: LIMITES.corpo, multilinha: true }))
        : [campo('Curiosidade depois da resposta (opcional)', texto(p, 'explicacao', { max: LIMITES.explicacao, placeholder: 'Ex.: Foi em 1969, na missão Apollo 11.' })),
          campo('Fonte da resposta (opcional)', texto(p, 'fonte', { max: LIMITES.fonte, placeholder: 'Ex.: NASA, missão Apollo 11' }), 'Aparece junto com a resposta certa, para todo mundo aprender de onde veio.')]));
}

function campoImagem(p) {
  const entrada = h('input', {
    type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp', hidden: true,
    onchange: async (e) => {
      const arquivo = e.target.files[0];
      if (!arquivo) return;
      try {
        const r = await pedir('/api/imagens', { method: 'POST', headers: { 'Content-Type': arquivo.type, 'x-quiz-saldanha': '1' }, body: arquivo });
        if (r.erro) throw new Error(r.erro);
        p.imagem = r.caminho;
        marcar();
        desenhar();
      } catch (erro) {
        avisar(erro.message);
      }
    },
  });
  return h('div.campo', {}, h('span.campo-rotulo', {}, 'Imagem'),
    p.imagem
      ? h('div.imagem', {}, h('img', { src: p.imagem, alt: '' }), h('button.link', { onclick: () => { delete p.imagem; marcar(); desenhar(); } }, 'Tirar'))
      : h('button.botao.secundario.pequeno', { onclick: () => entrada.click() }, 'Escolher imagem'),
    entrada);
}

function camposDoTipo(p) {
  switch (p.tipo) {
    case 'quiz':
      return h('div.opcoes-edicao', {},
        h('p.campo-rotulo', {}, 'Respostas (marque a certa; mais de uma vira múltipla escolha)'),
        p.opcoes.map((o, i) => h(`div.opcao.cor-${CORES[i]}`, {},
          simbolo(i),
          texto(o, 'texto', { max: LIMITES.opcao, placeholder: `Resposta ${i + 1}${i > 1 ? ' (opcional)' : ''}` }),
          h('label.certa', {}, h('input', { type: 'checkbox', checked: Boolean(o.certa), onchange: (e) => { o.certa = e.target.checked; marcar(); } }), 'certa'),
          p.opcoes.length > 2 ? h('button.icone', { 'aria-label': `Tirar a resposta ${i + 1}`, onclick: () => { p.opcoes.splice(i, 1); marcar(); desenhar(); } }, '×') : null)),
        p.opcoes.length < 6 ? h('button.link', { onclick: () => { p.opcoes.push({ texto: '' }); marcar(); desenhar(); } }, '+ Mais uma resposta') : null);
    case 'enquete':
      return h('div.opcoes-edicao', {},
        h('label.chave-simples', {}, h('input', { type: 'checkbox', checked: Boolean(p.jogadores), onchange: (e) => { p.jogadores = e.target.checked; if (!p.opcoes) p.opcoes = [{ texto: '' }, { texto: '' }]; marcar(); desenhar(); } }),
          'Usar os nomes de quem está jogando como opções'),
        p.jogadores ? h('p.dica', {}, 'Na hora do jogo, cada pessoa conectada vira uma opção. Bom para "Quem da família…?".')
          : [p.opcoes.map((o, i) => h(`div.opcao.cor-${CORES[i]}`, {},
            simbolo(i), texto(o, 'texto', { max: LIMITES.opcao, placeholder: `Opção ${i + 1}` }),
            p.opcoes.length > 2 ? h('button.icone', { 'aria-label': `Tirar a opção ${i + 1}`, onclick: () => { p.opcoes.splice(i, 1); marcar(); desenhar(); } }, '×') : null)),
          p.opcoes.length < 6 ? h('button.link', { onclick: () => { p.opcoes.push({ texto: '' }); marcar(); desenhar(); } }, '+ Mais uma opção') : null]);
    case 'vf':
      return h('fieldset.vf', {}, h('legend.campo-rotulo', {}, 'A afirmação é'),
        [[true, 'Verdadeira'], [false, 'Falsa']].map(([v, n]) => h('label', {}, h('input', { type: 'radio', name: `vf-${Math.random()}`, checked: p.resposta === v, onchange: () => { p.resposta = v; marcar(); } }), n)));
    case 'digitar':
      return h('div.opcoes-edicao', {},
        h('p.campo-rotulo', {}, 'Respostas aceitas (até 4; maiúsculas, acentos e pontuação não contam)'),
        p.aceitas.map((_, i) => h('div.opcao', {}, texto(p.aceitas, i, { max: LIMITES.digitada, placeholder: i ? 'Outra forma de escrever' : 'Resposta certa' }),
          p.aceitas.length > 1 ? h('button.icone', { 'aria-label': 'Tirar', onclick: () => { p.aceitas.splice(i, 1); marcar(); desenhar(); } }, '×') : null)),
        p.aceitas.length < 4 ? h('button.link', { onclick: () => { p.aceitas.push(''); marcar(); desenhar(); } }, '+ Outra forma de escrever') : null);
    case 'ordenar':
      return h('div.opcoes-edicao', {},
        h('p.campo-rotulo', {}, 'Itens na ordem certa (de 3 a 4). O jogo embaralha sozinho.'),
        p.itens.map((_, i) => h('div.opcao', {}, h('span.ordem', {}, `${i + 1}º`), texto(p.itens, i, { max: LIMITES.item, placeholder: i < 3 ? `Item ${i + 1}` : 'Item 4 (opcional)' }))));
    case 'deslizar':
      return h('div.linha', {},
        campo('Mínimo', numero(p, 'min')), campo('Máximo', numero(p, 'max')), campo('Número certo', numero(p, 'certo')),
        campo('Passo', numero(p, 'passo', { min: 0 }), 'De quanto em quanto'),
        campo('Unidade', texto(p, 'unidade', { max: 20, placeholder: 'ex.: km' })),
        campo('Margem que pontua', h('select', { onchange: (e) => { p.margem = e.target.value; marcar(); } },
          Object.entries(MARGENS).map(([v, n]) => h('option', { value: v, selected: p.margem === v }, n)))));
    default:
      return null;
  }
}

// ---------- ações ----------

async function salvar() {
  const { erros } = validarQuiz(estado.quiz);
  if (erros.length) return avisar(`Antes de salvar: ${erros[0]}`);
  const corpo = JSON.stringify(estado.quiz);
  const r = estado.id
    ? await pedir(`/api/quizzes/${estado.id}`, { method: 'PUT', headers: ENVIO, body: corpo })
    : await pedir('/api/quizzes', { method: 'POST', headers: ENVIO, body: corpo });
  if (r.erros) return avisar(r.erros[0]);
  estado.id = r.id;
  estado.sujo = false;
  avisar('Quiz salvo.');
  await carregarLista();
  history.replaceState(null, '', `/editor?quiz=${r.id}`);
  desenhar();
  return undefined;
}

async function duplicar() {
  if (estado.sujo && !confirm('Há mudanças não salvas. Duplicar a versão salva?')) return;
  const copia = structuredClone(await pedir(`/api/quizzes/${estado.id}`));
  copia.titulo = `${copia.titulo} (cópia)`.slice(0, LIMITES.titulo);
  const r = await pedir('/api/quizzes', { method: 'POST', headers: ENVIO, body: JSON.stringify(copia) });
  if (r.erros) return avisar(r.erros[0]);
  estado.sujo = false;
  await carregarLista();
  await abrir(r.id);
  avisar('Cópia criada.');
  return undefined;
}

function apagar() {
  const caixa = h('dialog.caixa', {},
    h('p', {}, `Apagar o quiz "${estado.quiz.titulo}"?`),
    h('p.dica', {}, 'O arquivo vai para a pasta quizzes/lixeira, de onde dá para recuperar.'),
    h('div.caixa-botoes', {},
      h('button.botao.secundario', { onclick: () => caixa.close() }, 'Voltar'),
      h('button.botao.perigo', {
        onclick: async () => {
          caixa.close();
          await pedir(`/api/quizzes/${estado.id}`, { method: 'DELETE', headers: { 'x-quiz-saldanha': '1' } });
          estado.sujo = false;
          await carregarLista();
          avisar('Quiz apagado.');
          abrir(estado.quizzes[0]?.id ?? null);
        },
      }, 'Apagar')));
  caixa.addEventListener('close', () => caixa.remove());
  document.body.append(caixa);
  caixa.showModal();
}

/** Lê linhas copiadas de uma planilha: pergunta, 2 a 4 respostas, tempo e o número da(s) certa(s). */
export function lerPlanilha(textoColado) {
  const perguntas = [];
  for (const linha of textoColado.split(/\r?\n/)) {
    const colunas = linha.split('\t').map((c) => c.trim());
    if (colunas.length < 4 || !colunas[0] || /^pergunta$/i.test(colunas[0])) continue;
    const [pergunta, ...resto] = colunas;
    const certas = String(resto.pop() ?? '').split(/[,;\s]+/).map(Number).filter((n) => n >= 1);
    const tempo = Number(resto.at(-1)) > 0 && resto.length > 2 ? Number(resto.pop()) : 20;
    const respostas = resto.filter(Boolean).slice(0, 6);
    if (respostas.length < 2 || !certas.length) continue;
    perguntas.push({ tipo: 'quiz', texto: pergunta, tempo, pontos: 1, opcoes: respostas.map((r, i) => ({ texto: r, certa: certas.includes(i + 1) })) });
  }
  return perguntas;
}

function importar() {
  const caixa = h('textarea.colar', { rows: 10, placeholder: 'Pergunta\tResposta 1\tResposta 2\tResposta 3\tResposta 4\tTempo\tCerta\nQual é a capital do Brasil?\tSão Paulo\tBrasília\tRio\tSalvador\t20\t2' });
  const dialogo = h('dialog.caixa.larga', {},
    h('h2', {}, 'Colar de uma planilha'),
    h('p', {}, 'Monte uma planilha com estas colunas, uma pergunta por linha: pergunta, de 2 a 4 respostas, tempo em segundos e o número da resposta certa (use 1,3 se houver mais de uma). Selecione as linhas, copie e cole aqui.'),
    caixa,
    h('div.caixa-botoes', {},
      h('button.botao.secundario', { onclick: () => dialogo.close() }, 'Voltar'),
      h('button.botao', {
        onclick: () => {
          const novas = lerPlanilha(caixa.value);
          if (!novas.length) return avisar('Não reconheci nenhuma linha. Confira as colunas e a resposta certa.');
          const vazia = estado.quiz.perguntas.length === 1 && !estado.quiz.perguntas[0].texto;
          estado.quiz.perguntas = vazia ? novas : estado.quiz.perguntas.concat(novas);
          dialogo.close();
          marcar();
          desenhar();
          avisar(`${novas.length} ${novas.length === 1 ? 'pergunta adicionada' : 'perguntas adicionadas'}.`);
          return undefined;
        },
      }, 'Adicionar ao quiz')));
  dialogo.addEventListener('close', () => dialogo.remove());
  document.body.append(dialogo);
  dialogo.showModal();
  caixa.focus();
}

window.addEventListener('beforeunload', (e) => {
  if (estado.sujo) e.preventDefault();
});

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    if (estado.sujo) salvar();
  }
});

try {
  await carregarLista();
  const pedido = new URLSearchParams(location.search).get('quiz');
  await abrir(estado.quizzes.some((q) => q.id === pedido) ? pedido : null);
} catch (erro) {
  trocar(area, h('p', {}, erro.message));
}
