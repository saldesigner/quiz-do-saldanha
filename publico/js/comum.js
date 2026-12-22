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
