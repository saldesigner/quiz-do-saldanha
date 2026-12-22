// Celular de quem joga: entra pelo PIN (ou QR code), monta o boneco e responde.

import {
  h, $, trocar, simbolo, avatarImagem, avatarSorteado, conectar, vibrar, CORES, NOMES_SIMBOLOS, TOTAL_BONECOS, ROTULOS_TIPO, formatar, formatarValor, ordinal,
} from './comum.js';

const tela = $('#tela');
const params = new URLSearchParams(location.search);
const estado = {
  pin: params.get('pin')?.replace(/\D/g, '').slice(0, 6) ?? '',
  info: null,
  v: null,
  chave: null,
  avatar: avatarSalvo() ?? avatarSorteado(),
  nome: localStorage.getItem('bp-nome') ?? '',
  sorteado: null,
  rascunho: null,
  conexao: null,
  dentro: false,
};

/** O boneco guardado no celular, se for do modelo atual (os antigos eram montados por partes). */
function avatarSalvo() {
  try {
    const a = JSON.parse(localStorage.getItem('bp-avatar') ?? 'null');
    return Number.isInteger(a?.boneco) && a.boneco >= 0 && a.boneco < TOTAL_BONECOS ? a : null;
  } catch {
    return null;
  }
}

const lerSessao = () => JSON.parse(sessionStorage.getItem('bp-jogo') ?? 'null');
const lerUltimo = () => JSON.parse(localStorage.getItem('bp-ultimo') ?? 'null');

function avisar(texto) {
  document.querySelector('.aviso-flutuante')?.remove();
  const el = h('div.aviso-flutuante', { role: 'alert' }, texto);
  document.body.append(el);
  setTimeout(() => el.remove(), 4000);
}

function enviar(m) {
  estado.conexao.enviar(m);
}

// ---------- entrada ----------

function telaPin() {
  estado.chave = 'pin';
  document.body.dataset.fase = 'entrada';
  const campo = h('input.campo-pin', {
    inputMode: 'numeric', autocomplete: 'off', maxLength: 7, placeholder: 'PIN do jogo', value: estado.pin, 'aria-label': 'PIN do jogo',
    oninput: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); },
  });
  const ir = (e) => {
    e.preventDefault();
    if (campo.value.length < 6) return avisar('O PIN tem 6 números. Ele aparece na tela grande.');
    estado.pin = campo.value;
    enviar({ t: 'ver', pin: estado.pin });
    return undefined;
  };
  trocar(tela, h('div.entrada', {},
    h('h1.marca', {}, 'Quiz do Saldanha'),
    h('form.cartao', { onsubmit: ir }, campo, h('button.botao.largo', { type: 'submit' }, 'Entrar')),
    h('p.dica', {}, 'Ou aponte a câmera para o QR code da tela grande.')));
  campo.focus();
}

function telaNome() {
  estado.chave = 'nome';
  document.body.dataset.fase = 'entrada';
  const ultimo = lerUltimo();
  const podeVoltar = ultimo?.pin === estado.pin;
  const sorteio = estado.info.sorteado;
  const campo = sorteio ? null : h('input.campo-nome', {
    maxLength: 18, placeholder: 'Seu nome ou apelido', value: estado.nome, autocomplete: 'nickname', 'aria-label': 'Seu nome ou apelido', enterKeyHint: 'go',
  });
  const nomeSorteado = h('p.nome-sorteado', {}, estado.sorteado ?? '…');
  let giros = 0;
  const botaoSorteio = sorteio ? h('button.botao.secundario', {
    type: 'button',
    onclick: () => {
      if (giros >= 3) return;
      giros++;
      enviar({ t: 'sortear', pin: estado.pin });
      if (giros >= 3) botaoSorteio.disabled = true;
    },
  }, 'Girar') : null;
  if (sorteio && !estado.sorteado) enviar({ t: 'sortear', pin: estado.pin });

  const entrar = (e) => {
    e.preventDefault();
    const nome = campo?.value.trim();
    if (campo && !nome) return avisar('Escreva um nome para entrar.');
    if (nome) {
      estado.nome = nome;
      localStorage.setItem('bp-nome', nome);
    }
    localStorage.setItem('bp-avatar', JSON.stringify(estado.avatar));
    enviar({ t: 'entrar', pin: estado.pin, nome, avatar: estado.avatar });
    return undefined;
  };

  trocar(tela, h('div.entrada', {},
    h('p.quiz-nome', {}, estado.info.titulo),
    podeVoltar ? h('button.botao.largo.voltar', { onclick: () => enviar({ t: 'voltar', pin: estado.pin, token: ultimo.token }) }, `Voltar como ${ultimo.nome}`) : null,
    h('form.cartao', { onsubmit: entrar },
      editorDeBoneco(),
      sorteio ? h('div.sorteio', {}, h('p', {}, 'Seu apelido:'), nomeSorteado, botaoSorteio, h('small', {}, 'Pode girar até 3 vezes.')) : campo,
      h('button.botao.largo', { type: 'submit' }, 'Entrar na partida')),
    h('button.link', { onclick: () => { estado.pin = ''; history.replaceState(null, '', '/'); telaPin(); } }, 'Usar outro PIN')));
  estado.atualizarSorteio = (nome) => { nomeSorteado.textContent = nome; };
}

/** Galeria de bonecos: toca em um para escolher. */
function editorDeBoneco(aoMudar) {
  const previa = h('div.boneco-grande');
  const opcoes = Array.from({ length: TOTAL_BONECOS }, (_, n) => h('button.boneco-op', {
    type: 'button', role: 'radio', 'aria-label': `Boneco ${n + 1}`, onclick: () => escolher(n),
  }, avatarImagem({ boneco: n })));
  const marcar = () => {
    trocar(previa, avatarImagem(estado.avatar));
    opcoes.forEach((b, n) => b.setAttribute('aria-checked', String(n === estado.avatar.boneco)));
  };
  function escolher(n) {
    estado.avatar = { boneco: n };
    localStorage.setItem('bp-avatar', JSON.stringify(estado.avatar));
    marcar();
    aoMudar?.();
  }
  marcar();
  const galeria = h('div.galeria-bonecos', { role: 'radiogroup', 'aria-label': 'Bonecos' }, opcoes);
  // Ao abrir, rola a galeria (só ela) até o boneco escolhido.
  requestAnimationFrame(() => { const b = opcoes[estado.avatar.boneco]; if (b) galeria.scrollTop = b.offsetTop - galeria.clientHeight / 2 + b.offsetHeight / 2; });
  return h('div.boneco', {},
    previa,
    h('div.boneco-lado', {},
      h('p.boneco-titulo', {}, 'Escolha o seu boneco'),
      h('button.link', { type: 'button', onclick: () => { escolher(avatarSorteado().boneco); const b = opcoes[estado.avatar.boneco]; b.parentElement.scrollTop = b.offsetTop - b.parentElement.clientHeight / 2 + b.offsetHeight / 2; } }, 'Sortear um boneco')),
    galeria);
}

// ---------- mensagens ----------

function aoMensagem(m) {
  switch (m.t) {
    case 'pin':
      if (!m.existe) {
        avisar('Não achei essa partida. Confira o PIN na tela grande.');
        telaPin();
        return;
      }
      estado.info = m;
      if (m.trancada && lerUltimo()?.pin !== estado.pin) avisar('A entrada está trancada. Peça para o anfitrião liberar.');
      telaNome();
      return;
    case 'sorteado':
      estado.sorteado = m.nome;
      estado.atualizarSorteio?.(m.nome);
      return;
    case 'entrou': {
      estado.dentro = true;
      const dados = { pin: m.pin, token: m.token, nome: estado.nome };
      sessionStorage.setItem('bp-jogo', JSON.stringify(dados));
      localStorage.setItem('bp-ultimo', JSON.stringify(dados));
      history.replaceState(null, '', `/?pin=${m.pin}`);
      vibrar(40);
      return;
    }
    case 'estado':
      receber(m.v);
      return;
    case 'naoVoltou':
      sessionStorage.removeItem('bp-jogo');
      localStorage.removeItem('bp-ultimo');
      estado.dentro = false;
      enviar({ t: 'ver', pin: estado.pin });
      return;
    case 'removido':
      sair('O anfitrião tirou você da partida.');
      return;
    case 'fim':
      sair('A sala foi fechada. Obrigado por jogar!');
      return;
    case 'outraAba':
      estado.dentro = false;
      trocar(tela, h('div.recado', {}, h('p', {}, 'Você abriu o jogo em outra aba ou aparelho.'),
        h('button.botao', { onclick: voltar }, 'Jogar aqui')));
      return;
    case 'erro':
      avisar(m.msg);
      return;
    default:
  }
}

function sair(texto) {
  sessionStorage.removeItem('bp-jogo');
  localStorage.removeItem('bp-ultimo');
  estado.dentro = false;
  estado.v = null;
  trocar(tela, h('div.recado', {}, h('p', {}, texto), h('button.botao', { onclick: () => { estado.pin = ''; telaPin(); } }, 'Entrar em outra partida')));
}

function voltar() {
  const s = lerSessao();
  if (s) enviar({ t: 'voltar', pin: s.pin, token: s.token });
}

// ---------- partida ----------

function receber(v) {
  estado.v = v;
  document.body.dataset.fase = v.fase;
  // O boneco entra na chave: ao trocar de boneco, a tela (e o rodapé) desenham o novo na hora.
  const chave = [v.fase, v.pergunta?.numero, v.respondi, v.quiz.id, v.modo, v.eu.avatar?.boneco].join(':');
  if (chave === estado.chave) {
    if (v.fase === 'sala') atualizarSala(v);
    return;
  }
  const antes = estado.chave;
  estado.chave = chave;
  if (v.fase === 'podio' && !antes?.startsWith('podio')) estado.inicioPodio = Date.now();
  if (v.fase !== 'podio') estado.inicioPodio = null;
  if (v.fase === 'resposta' && !v.respondi) estado.rascunho = null;
  const corpo = (TELAS[v.fase] ?? (() => h('div')))(v, antes);
  trocar(tela, cabecalho(v), h('div.corpo', {}, corpo), rodape(v));
}

function textoDosPontos(v) {
  return formatar(v.eu.pontos);
}

function cabecalho(v) {
  const s = lerSessao();
  return h('header.topo', {},
    h('span', {}, s?.pin ? `PIN ${s.pin}` : ''),
    v.pergunta ? h('span', {}, `${v.pergunta.numero} de ${v.pergunta.total}`) : h('span', {}, v.quiz.titulo));
}

function rodape(v) {
  return h('footer.rodape', {},
    h('span.rodape-boneco', {}, avatarImagem(v.eu.avatar)),
    h('span.rodape-nome', {}, v.eu.nome),
    v.fase !== 'sala' && v.modo !== 'equipes' ? h('span.rodape-pontos', {}, textoDosPontos(v)) : null);
}

const TELAS = { sala: telaSala, pronto: telaPronto, leitura: telaLeitura, resposta: telaResposta, resultado: telaResultado, placar: telaResultado, slide: telaSlide, podio: telaPodio };

function reacoes() {
  return h('div.reacoes', { 'aria-label': 'Mandar uma reação para a tela grande' },
    ['👏', '😂', '😮', '🔥', '❤️', '🎉'].map((e) => h('button', { onclick: () => { enviar({ t: 'reagir', emoji: e }); vibrar(15); }, 'aria-label': `Reagir com ${e}` }, e)));
}

let blocoDeEquipes = null;
function telaSala(v) {
  blocoDeEquipes = h('div.escolha-equipe');
  atualizarSala(v);
  return h('div.sala', {},
    h('p.grande', {}, 'Você está dentro!'),
    h('p', {}, 'Confira se o seu nome apareceu na tela grande.'),
    h('div.boneco-sala', {}, avatarImagem(v.eu.avatar)),
    h('button.botao.secundario', { onclick: () => abrirEditor() }, 'Trocar o boneco'),
    blocoDeEquipes,
    reacoes());
}

function atualizarSala(v) {
  if (!blocoDeEquipes) return;
  if (v.modo !== 'equipes') return trocar(blocoDeEquipes);
  return trocar(blocoDeEquipes, h('p', {}, 'Escolha sua equipe:'),
    v.equipes.map((e) => h('button.equipe-op', { 'aria-pressed': String(e.id === v.eu.equipe), onclick: () => enviar({ t: 'equipe', id: e.id }) },
      h('strong', {}, e.nome), h('small', {}, e.pessoas.join(', ') || 'ninguém ainda'))));
}

function abrirEditor() {
  const caixa = h('dialog.caixa', {},
    editorDeBoneco(),
    h('button.botao.largo', { onclick: () => { enviar({ t: 'avatar', avatar: estado.avatar }); caixa.close(); } }, 'Pronto'));
  caixa.addEventListener('close', () => caixa.remove());
  document.body.append(caixa);
  caixa.showModal();
}

function telaPronto(v) {
  const p = v.pergunta;
  vibrar(30);
  return h('div.pronto', {}, h('p.grande', {}, `Pergunta ${p.numero}`), h('p', {}, ROTULOS_TIPO[p.tipo]), p.pontos === 2 ? h('p.dobro', {}, 'Vale o dobro!') : null);
}

function telaLeitura(v) {
  const p = v.pergunta;
  return h('div.leitura', {},
    p.texto ? h('p.pergunta-cel', {}, p.texto) : h('p.grande', {}, 'Olhe a pergunta na tela grande'),
    h('p.dica', {}, 'Prepare o dedo…'));
}

function telaSlide() {
  return h('div.recado', {}, h('p', {}, 'Olhe para a tela grande 👀'));
}

function corDaOpcao(tipo, i) {
  return tipo === 'vf' ? ['azul', 'vermelho'][i] : CORES[i % 6];
}

function telaResposta(v) {
  const p = v.pergunta;
  if (v.respondi) {
    const frases = ['Será que acertou?', 'Resposta enviada!', 'Agora é torcer.', 'Feito! Espere a turma.'];
    return h('div.recado', {}, h('div.ampulheta', { 'aria-hidden': 'true' }, '⏳'), h('p', {}, frases[p.numero % frases.length]));
  }
  const responder = (valor) => {
    enviar({ t: 'responder', valor });
    vibrar(25);
  };
  const rotulo = h('span.pergunta-rotulo', {}, p.tema ? `${p.tema}, pergunta ${p.numero}` : `Pergunta ${p.numero}`);
  const titulo = p.texto ? h('div.pergunta-cel.pequena', { 'data-tamanho': p.texto.length > 110 ? 'longa' : p.texto.length > 60 ? 'media' : 'curta' }, rotulo, h('span.pergunta-cel-texto', {}, p.texto)) : h('p.pergunta-cel.pequena.na-tv', {}, 'Olhe a pergunta na tela grande');
  switch (p.tipo) {
    case 'quiz':
    case 'vf':
    case 'enquete': {
      const opcoes = p.tipo === 'vf' ? [{ texto: 'Verdadeiro' }, { texto: 'Falso' }] : p.opcoes;
      if (p.tipo === 'enquete' && opcoes.some((o) => o.avatar)) {
        return h('div.resposta', {}, titulo, h('div.lista-pessoas', {}, opcoes.map((o, i) => h('button.pessoa-op', { onclick: () => responder([i]) },
          h('span.pessoa-op-boneco', {}, avatarImagem(o.avatar)), o.texto))));
      }
      const marcadas = new Set();
      const enviarMulti = h('button.botao.largo', { disabled: true, onclick: () => responder([...marcadas]) }, 'Enviar');
      const ladrilhos = opcoes.map((o, i) => {
        const indice = p.tipo === 'vf' ? (i === 0) : i;
        return h(`button.ladrilho.cor-${corDaOpcao(p.tipo, i)}`, {
          'aria-label': o.texto ?? NOMES_SIMBOLOS[p.tipo === 'vf' ? [1, 0][i] : i],
          'aria-pressed': p.multipla ? 'false' : null,
          onclick: (e) => {
            if (!p.multipla) return responder(p.tipo === 'vf' ? indice : [i]);
            if (marcadas.has(i)) marcadas.delete(i); else marcadas.add(i);
            e.currentTarget.setAttribute('aria-pressed', String(marcadas.has(i)));
            enviarMulti.disabled = !marcadas.size;
            return undefined;
          },
        },
        h('span.ladrilho-faixa', {}, simbolo(p.tipo === 'vf' ? [1, 0][i] : i), NOMES_SIMBOLOS[p.tipo === 'vf' ? [1, 0][i] : i]),
        h('span.ladrilho-texto', {}, o.texto ? o.texto : simbolo(p.tipo === 'vf' ? [1, 0][i] : i, 'simbolo grande')),
        simbolo(p.tipo === 'vf' ? [1, 0][i] : i, 'simbolo marca-dagua'));
      });
      return h('div.resposta', {}, titulo, p.multipla ? h('p.dica', {}, 'Pode marcar mais de uma.') : null,
        h(`div.ladrilhos.n${opcoes.length}`, { 'data-com-texto': opcoes.some((o) => o.texto) ? 'sim' : null }, ladrilhos),
        p.multipla ? enviarMulti : null);
    }
    case 'digitar':
    case 'nuvem': {
      const campo = h('input.campo-texto', { maxLength: 20, autocomplete: 'off', autocapitalize: 'off', enterKeyHint: 'send', placeholder: p.tipo === 'nuvem' ? 'Uma palavra' : 'Sua resposta', 'aria-label': 'Sua resposta' });
      setTimeout(() => campo.focus(), 50);
      return h('div.resposta', {}, titulo,
        h('form.cartao', { onsubmit: (e) => { e.preventDefault(); if (campo.value.trim()) responder(campo.value); } },
          campo, h('button.botao.largo', { type: 'submit' }, 'Enviar')));
    }
    case 'deslizar': {
      // Começa num ponto sorteado: começar no meio entregaria a resposta quando ela fica no meio.
      const passos = Math.round((p.max - p.min) / p.passo);
      const sorteado = p.min + Math.round(Math.random() * passos) * p.passo;
      let valor = estado.rascunho ?? sorteado;
      estado.rascunho = valor;
      const mostrador = h('p.mostrador');
      const barra = h('input.deslizador', { type: 'range', min: p.min, max: p.max, step: p.passo, value: valor, 'aria-label': 'Seu chute' });
      const casas = String(p.passo).split('.')[1]?.length ?? 0;
      const mostrar = () => { mostrador.textContent = `${formatarValor(Number(valor.toFixed(casas)))}${p.unidade ? ` ${p.unidade}` : ''}`; };
      barra.addEventListener('input', () => { valor = Number(barra.value); estado.rascunho = valor; mostrar(); });
      const ajustar = (d) => { valor = Math.min(p.max, Math.max(p.min, Number((valor + d * p.passo).toFixed(casas)))); barra.value = valor; estado.rascunho = valor; mostrar(); vibrar(8); };
      mostrar();
      return h('div.resposta', {}, titulo, mostrador, barra,
        h('div.limites', {}, h('span', {}, formatarValor(p.min)), h('span', {}, formatarValor(p.max))),
        h('div.ajuste', {}, h('button.botao.secundario', { onclick: () => ajustar(-1), 'aria-label': 'Diminuir' }, '−'), h('button.botao.secundario', { onclick: () => ajustar(1), 'aria-label': 'Aumentar' }, '+')),
        h('button.botao.largo', { onclick: () => responder(valor) }, 'Enviar'));
    }
    case 'ordenar': {
      const ordem = estado.rascunho ?? p.opcoes.map((_, i) => i);
      estado.rascunho = ordem;
      const lista = h('ol.ordenar');
      const desenhar = () => trocar(lista, ordem.map((item, pos) => h(`li.cor-${CORES[item]}`, {},
        simbolo(item), h('span.ordenar-texto', {}, p.opcoes[item].texto),
        h('span.ordenar-botoes', {},
          h('button.seta', { disabled: pos === 0, 'aria-label': `Subir ${p.opcoes[item].texto}`, onclick: () => { [ordem[pos - 1], ordem[pos]] = [ordem[pos], ordem[pos - 1]]; desenhar(); vibrar(8); } }, '▲'),
          h('button.seta', { disabled: pos === ordem.length - 1, 'aria-label': `Descer ${p.opcoes[item].texto}`, onclick: () => { [ordem[pos + 1], ordem[pos]] = [ordem[pos], ordem[pos + 1]]; desenhar(); vibrar(8); } }, '▼')))));
      desenhar();
      return h('div.resposta', {}, titulo, h('p.dica', {}, 'Use as setas para pôr na ordem certa.'), lista, h('button.botao.largo', { onclick: () => responder([...ordem]) }, 'Enviar'));
    }
    default:
      return h('div.recado', {}, h('p', {}, 'Olhe para a tela grande.'));
  }
}

function telaResultado(v) {
  const g = v.ganho;
  const p = v.pergunta;
  let classe;
  let titulo;
  let icone;
  if (!p.valendo) {
    classe = 'neutro';
    titulo = g.respondeu ? 'Resposta registrada!' : 'Você não respondeu';
    icone = g.respondeu ? '✓' : '…';
  } else if (!g.respondeu) {
    classe = 'sem-resposta';
    titulo = 'O tempo acabou!';
    icone = '⏱';
  } else if (g.certo) {
    classe = 'certo';
    titulo = 'Certo!';
    icone = '✓';
  } else {
    classe = 'errado';
    titulo = 'Errou!';
    icone = '✕';
  }
  if (v.fase === 'resultado') vibrar(classe === 'certo' ? [30, 40, 30] : classe === 'errado' ? 200 : 20);
  document.body.dataset.resultado = classe;
  let ganho = null;
  if (p.valendo && v.modo === 'equipes') ganho = `Sua equipe: +${formatar(v.ganhoEquipe ?? 0)}`;
  else if (p.valendo) ganho = `+${formatar(g.pontos)}`;
  let posicao = null;
  if (v.posicao) {
    const onde = v.modo === 'equipes' ? `${v.nomeEquipe} está em ${ordinal(v.posicao)} lugar` : `Você está em ${ordinal(v.posicao)} lugar`;
    const atras = v.acima ? `${formatar(v.acima.diferenca)} pontos atrás de ${v.acima.nome}` : (v.posicao === 1 ? 'Continue assim!' : null);
    posicao = h('div.posicao', {}, h('p', {}, onde), atras ? h('p.atras', {}, atras) : null);
  }
  return h(`div.resultado-cel.${classe}`, {},
    h('p.grande', {}, titulo),
    h('div.selo', { 'aria-hidden': 'true' }, icone),
    p.valendo && v.eu.sequencia >= 2 ? h('p.sequencia', {}, 'Sequência de acertos ', h('span.sequencia-numero', {}, v.eu.sequencia)) : null,
    ganho ? h('p.ganho', {}, ganho) : null,
    posicao,
    v.fase === 'resultado' && v.aprendizado ? aprendizado(v.aprendizado) : null,
    reacoes());
}

/** Durante o suspense da tela grande o celular só pede para olhar para cima; depois mostra a colocação. */
const SUSPENSE_DO_PODIO_MS = 12600;
/** A resposta certa e a fonte, para quem jogou aprender. */
function aprendizado(a) {
  return h('div.aprender-cel', {},
    h('p.aprender-cabeca', {}, h('span', { 'aria-hidden': 'true' }, '✓'), 'Aprenda'),
    h('span.aprender-pilula', { 'aria-hidden': 'true' }),
    a.certa ? h('p.aprender-certa', {}, h('span', {}, 'A resposta é'), h('strong', {}, a.certa)) : null,
    a.explicacao ? h('p.aprender-texto', {}, a.explicacao) : null,
    a.fonte ? h('p.aprender-fonte', {}, 'Fonte: ', a.fonte) : null);
}

function telaPodio(v) {
  delete document.body.dataset.resultado;
  const lugar = h('div.podio-espera', {});
  const espera = h('div.recado', {}, h('div.tambor', { 'aria-hidden': 'true' }, '🥁'), h('p.grande', {}, 'Olhe para a tela grande!'), h('p', {}, 'Vamos descobrir quem subiu no pódio…'));
  lugar.append(espera);
  const decorrido = Date.now() - (estado.inicioPodio ?? Date.now());
  setTimeout(() => { if (lugar.isConnected) lugar.replaceChildren(colocacaoNoPodio(v)); vibrar([40, 60, 40]); }, Math.max(0, SUSPENSE_DO_PODIO_MS - decorrido));
  return lugar;
}

function colocacaoNoPodio(v) {
  const valor = `${formatar(v.total ?? 0)} pontos`;
  const medalha = { 1: 'ouro', 2: 'prata', 3: 'bronze' }[v.posicao];
  return h('div.podio-cel', {},
    h('p.grande', {}, v.posicao ? `${ordinal(v.posicao)} lugar!` : 'Fim de jogo'),
    h('p.podio-nome', {}, v.modo === 'equipes' && v.nomeEquipe ? `Equipe ${v.nomeEquipe}` : v.eu.nome),
    h('p.podio-valor', {}, valor),
    h('div.podio-retrato', {},
      h('div.boneco-sala', {}, avatarImagem(v.eu.avatar)),
      h('div.faixa', {}, medalha ? h(`span.medalha-cel.${medalha}`, {}, v.posicao) : h('span.faixa-texto', {}, 'Obrigado por jogar!'))),
    h('p.dica', {}, 'Se o anfitrião começar outra rodada, você já entra junto.'),
    reacoes());
}

// ---------- início ----------

estado.conexao = conectar({
  aoMensagem,
  aoAbrir: () => {
    const s = lerSessao();
    if (s && (!estado.pin || s.pin === estado.pin)) {
      estado.pin = s.pin;
      enviar({ t: 'voltar', pin: s.pin, token: s.token });
    } else if (estado.pin && !estado.dentro) {
      enviar({ t: 'ver', pin: estado.pin });
    }
  },
  aoCair: () => { if (estado.dentro) avisar('Conexão perdida. Reconectando…'); },
});

if (!estado.pin && !lerSessao()) telaPin();
else trocar(tela, h('div.recado', {}, h('p', {}, 'Conectando…')));

// Ao virar o resultado, a cor de fundo some quando a fase muda.
new MutationObserver(() => {
  if (!['resultado', 'placar'].includes(document.body.dataset.fase)) delete document.body.dataset.resultado;
}).observe(document.body, { attributes: true, attributeFilter: ['data-fase'] });
