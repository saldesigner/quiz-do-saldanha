// Peças usadas pela tela grande, pelo celular e pelo editor.

/** Cria elementos sem montar HTML em texto (evita injeção de código vinda de nomes e respostas). */
export function h(tag, atributos = {}, ...filhos) {
  const [nomeEId, ...classes] = tag.split('.');
  const [nome, idDoElemento] = nomeEId.split('#');
  const el = nome === 'svg' || atributos.svg ? document.createElementNS('http://www.w3.org/2000/svg', nome) : document.createElement(nome || 'div');
  if (classes.length) el.setAttribute('class', classes.join(' '));
  if (idDoElemento) el.id = idDoElemento;
  for (const [chave, valor] of Object.entries(atributos)) {
    if (valor == null || valor === false || chave === 'svg') continue;
    if (chave.startsWith('on')) el.addEventListener(chave.slice(2), valor);
    else if (chave === 'html') el.innerHTML = valor; // só para SVG gerado aqui mesmo
    else if (chave === 'style' && typeof valor === 'object') {
      for (const [prop, v] of Object.entries(valor)) {
        if (prop.startsWith('--')) el.style.setProperty(prop, v);
        else el.style[prop] = v;
      }
    }
    else if (chave in el && !(el instanceof SVGElement) && chave !== 'list') el[chave] = valor;
    else el.setAttribute(chave, valor === true ? '' : valor);
  }
  for (const f of filhos.flat(Infinity)) {
    if (f == null || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return el;
}

export const $ = (seletor, raiz = document) => raiz.querySelector(seletor);

export function trocar(alvo, ...filhos) {
  alvo.replaceChildren(...filhos.flat(Infinity).filter((f) => f != null && f !== false));
}

// ---------- símbolos das respostas ----------

export const CORES = ['vermelho', 'azul', 'amarelo', 'verde', 'roxo', 'turquesa'];
export const NOMES_SIMBOLOS = ['triângulo', 'losango', 'círculo', 'quadrado', 'estrela', 'hexágono'];

const SIMBOLOS = [
  '<path d="M50 10 92 86H8z"/>',
  '<path d="M50 6 94 50 50 94 6 50z"/>',
  '<circle cx="50" cy="50" r="42"/>',
  '<rect x="12" y="12" width="76" height="76"/>',
  '<path d="m50 6 12.4 27.6 30 3.2-22.4 20.2 6.3 29.5L50 71.4 23.7 86.5 30 57 7.6 36.8l30-3.2z"/>',
  '<path d="M50 6 88 28v44L50 94 12 72V28z"/>',
];

export function simbolo(i, classe = 'simbolo') {
  return h('svg', { class: classe, viewBox: '0 0 100 100', 'aria-hidden': 'true', html: `<g fill="currentColor">${SIMBOLOS[i % 6]}</g>` });
}

// ---------- ícones dos temas ----------

// Desenhos de traço (24 × 24) para cada tema da biblioteca. Quiz sem ícone usa o próprio emoji.
const ICONES_TEMA = {
  'conhecimentos-gerais': '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
  'brasil-de-ponta-a-ponta': '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  historia: '<path d="M3 21h18M5 18h14M4 9h16L12 4z"/><path d="M7 9v9M12 9v9M17 9v9"/>',
  'mundo-e-geografia': '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"/>',
  'ciencia-e-espaco': '<circle cx="12" cy="12" r="5"/><path d="M4.5 15.5c-2.3 1.9-3 3.6-2.1 4.5 1.6 1.6 7.4-1.7 12.5-6.9 5.2-5.1 8.5-10.9 6.9-12.5-.9-.9-2.6-.2-4.5 2.1"/>',
  quimica: '<path d="M9 3h6M10 3v6l-5.5 9.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7 15h10"/>',
  'bichos-do-mundo': '<circle cx="6" cy="10" r="2"/><circle cx="10" cy="6" r="2"/><circle cx="14" cy="6" r="2"/><circle cx="18" cy="10" r="2"/><path d="M12 12c-3 0-5.5 3.3-5.5 5.5 0 1.7 1.3 2.5 2.8 2.5 1.2 0 1.8-.6 2.7-.6s1.5.6 2.7.6c1.5 0 2.8-.8 2.8-2.5 0-2.2-2.5-5.5-5.5-5.5z"/>',
  'comidas-e-sabores': '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2.2 1.2-3.5 3.6-3.5 7v3H17"/>',
  'filmes-e-desenhos': '<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M3 9l1.5-5 16 4.2L19 9M8 4.8l1.6 3.6M13.2 6.2l1.6 3.4"/>',
  musica: '<circle cx="7" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><path d="M10 18V5l11-2v13"/><path d="M10 9l11-2"/>',
  'musica-brasileira': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="3.8" r=".6"/><circle cx="20.2" cy="12" r=".6"/><circle cx="12" cy="20.2" r=".6"/><circle cx="3.8" cy="12" r=".6"/>',
  esportes: '<circle cx="12" cy="15" r="6"/><path d="M8.5 3l3.5 7 3.5-7M12 12.5v5M10 14l2-1.5"/>',
  futebol: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5l3.8 2.8-1.5 4.5H9.7l-1.5-4.5z"/><path d="M12 3v4.5M20.6 9.6l-4.8.7M17.3 19.3l-3-4.5M6.7 19.3l3-4.5M3.4 9.6l4.8.7"/>',
  biblia: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M12 6.5v7M9.5 9h5"/>',
  'pequenos-genios': '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8-4.3-4.1 5.9-.9z"/>',
  'verdade-ou-mentira': '<circle cx="7.5" cy="12" r="5"/><circle cx="16.5" cy="12" r="5"/><path d="M5.3 12.2l1.5 1.5 2.9-3.2M14.6 10.1l3.8 3.8M18.4 10.1l-3.8 3.8"/>',
  'contas-rapidas': '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>',
  'natal-em-familia': '<path d="M12 3l4 5h-2.5l4 5h-3l4 5H5.5l4-5h-3l4-5H8z"/><path d="M12 18v3"/>',
  'quem-da-familia': '<circle cx="8.5" cy="8" r="3"/><circle cx="16" cy="9" r="2.5"/><path d="M3 20c0-3.3 2.5-6 5.5-6s5.5 2.7 5.5 6M14 14.5c.6-.3 1.3-.5 2-.5 2.8 0 5 2.4 5 5.5"/>',
};

export function iconeDoTema(quiz, classe = 'icone-tema') {
  const desenho = ICONES_TEMA[quiz?.id];
  if (!desenho) return h(`span.${classe}.emoji-tema`, { 'aria-hidden': 'true' }, quiz?.emoji ?? '🎯');
  return h('svg', { class: classe, viewBox: '0 0 24 24', 'aria-hidden': 'true', html: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${desenho}</g>` });
}

// ---------- bonecos (avatares de pessoas) ----------

// Desenhos próprios em publico/bonecos/01.svg … 48.svg (gerados por ferramentas/bonecos.mjs).
// O avatar de cada pessoa é { boneco: 0 … 47 }.
export const TOTAL_BONECOS = 48;

export function numeroDoBoneco(a) {
  const n = Number(a?.boneco);
  return Number.isInteger(n) && n >= 0 && n < TOTAL_BONECOS ? n : 0;
}

export function avatarImagem(a, classe = 'avatar') {
  const n = numeroDoBoneco(a);
  return h(`img.${classe}`, { src: `/bonecos/${String(n + 1).padStart(2, '0')}.svg`, alt: '', draggable: false, decoding: 'async' });
}

export function avatarSorteado() {
  return { boneco: Math.floor(Math.random() * TOTAL_BONECOS) };
}

// ---------- conexão em tempo real ----------

/** WebSocket que se reconecta sozinho. aoAbrir roda a cada reconexão. */
export function conectar({ aoMensagem, aoAbrir, aoCair }) {
  let ws;
  let espera = 500;
  let fechadoDePropósito = false;
  let religar = 0;
  const fila = [];

  function abrir() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => {
      espera = 500;
      aoAbrir?.();
      while (fila.length) ws.send(fila.shift());
    };
    ws.onmessage = (e) => {
      try {
        aoMensagem(JSON.parse(e.data));
      } catch (erro) {
        console.error(erro);
      }
    };
    ws.onclose = () => {
      if (fechadoDePropósito) return;
      aoCair?.();
      religar = setTimeout(abrir, espera);
      espera = Math.min(espera * 1.6, 4000);
    };
  }
  abrir();

  // Celulares suspendem a aba; ao voltar, reconecta na hora.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ws.readyState > 1) {
      espera = 300;
      clearTimeout(religar);
      ws.onclose = null;
      abrir();
    }
  });

  return {
    enviar(mensagem) {
      const texto = JSON.stringify(mensagem);
      if (ws.readyState === 1) ws.send(texto);
      else fila.push(texto);
    },
    fechar() {
      fechadoDePropósito = true;
      ws.close();
    },
  };
}

// ---------- miudezas ----------

export const NOMES_MODOS = {
  classico: { nome: 'Clássico', resumo: 'Cada um por si. Acertar rápido vale mais pontos.' },
  equipes: { nome: 'Equipes', resumo: 'Cada pessoa no seu celular, somando pela equipe. A pontuação é a média do time.' },
};

export const ROTULOS_TIPO = {
  quiz: 'Quiz', vf: 'Verdadeiro ou falso', digitar: 'Digite a resposta', ordenar: 'Ponha em ordem',
  deslizar: 'Chute o número', enquete: 'Enquete', nuvem: 'Nuvem de palavras', slide: 'Slide',
};

export const formatar = (n) => Number(n).toLocaleString('pt-BR');

/** Valores do chute no número: sem ponto de milhar, para que anos como 1990 não virem 1.990. */
export const formatarValor = (n) => Number(n).toLocaleString('pt-BR', { useGrouping: false, maximumFractionDigits: 4 });

export function ordinal(n) {
  return `${n}º`;
}

export function vibrar(padrao) {
  try {
    navigator.vibrate?.(padrao);
  } catch { /* nem todo celular deixa */ }
}

/** Contagem regressiva visual que se ajusta a cada atualização do servidor. */
export function cronometro(aoTique) {
  let fim = 0;
  let total = 0;
  let quadro = 0;
  const passo = () => {
    const resta = Math.max(0, fim - performance.now());
    aoTique(resta, total);
    if (resta > 0) quadro = requestAnimationFrame(passo);
  };
  return {
    definir(restanteMs, totalMs) {
      cancelAnimationFrame(quadro);
      if (restanteMs == null) return aoTique(null, null);
      fim = performance.now() + restanteMs;
      total = totalMs;
      passo();
      return undefined;
    },
    parar() {
      cancelAnimationFrame(quadro);
    },
  };
}
