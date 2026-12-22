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

export const PARTES_AVATAR = { pele: 6, cabelo: 10, corCabelo: 7, roupa: 8, detalhe: 8 };
export const NOMES_PARTES = { pele: 'Pele', cabelo: 'Cabelo', corCabelo: 'Cor do cabelo', roupa: 'Roupa', detalhe: 'Detalhe' };

const PELES = ['#f9dcc4', '#f1c39e', '#e0a678', '#c88656', '#93603a', '#5f3b23'];
const CABELOS = ['#2b1d16', '#5a3a24', '#8b5a2b', '#c2622c', '#e3c27a', '#a3a3a3', '#6b3fa0'];
const ROUPAS = ['#f2b632', '#6fa8dc', '#e8742c', '#6a8f3a', '#d9534f', '#3d6fb6', '#e48fb6', '#2f7f7a'];

/** Cabelo: [parte de trás, desenhada antes da cabeça; parte da frente]. */
const ESTILOS_CABELO = [
  ['', ''],
  ['', '<path d="M30 44C28 26 39 19 50 19s22 7 20 25c-3-10-10-15-20-15s-17 5-20 15z"/>'],
  ['', '<path d="M30 44C28 27 37 20 46 19c5-6 16-7 22-1 5 5 4 13 2 26-3-11-9-16-20-16-10 0-17 5-20 16z"/>'],
  ['', '<circle cx="33" cy="36" r="7"/><circle cx="39" cy="27" r="7.5"/><circle cx="50" cy="23" r="8"/><circle cx="61" cy="27" r="7.5"/><circle cx="67" cy="36" r="7"/><circle cx="45" cy="29" r="6"/><circle cx="56" cy="29" r="6"/>'],
  ['<path d="M28 46C26 24 39 17 50 17s24 7 22 29l3 30c-8 6-42 6-50 0z"/>', '<path d="M30 42C30 25 40 19 50 19s20 6 20 23c-6-9-14-13-23-12-7 1-13 5-17 12z"/>'],
  ['<path d="M27 47C26 25 39 18 50 18s24 7 23 29v14c-8 3-38 3-46 0z"/>', '<path d="M30 39C31 24 40 20 50 20s19 4 20 19z"/>'],
  ['<circle cx="50" cy="15" r="8.5"/>', '<path d="M30 44C28 26 39 20 50 20s22 6 20 24c-3-10-10-15-20-15s-17 5-20 15z"/>'],
  ['<circle cx="50" cy="35" r="27"/>', '<path d="M31 40c2-11 10-16 19-16s17 5 19 16c-5-6-11-8-19-8s-14 2-19 8z"/>'],
  ['', '<path d="M45 31 50 5l5 26c-3 1-7 1-10 0z" fill="#d9402b"/>'],
  ['<path d="M28 46C26 24 39 17 50 17s24 7 22 29l2 32c-8 5-40 5-48 0z"/>', '<path d="M30 40C30 25 40 19 50 19s20 6 20 21H30z"/>'],
];

const DETALHES = [
  '',
  '<g fill="none" stroke="#3a2418" stroke-width="1.8"><circle cx="43" cy="46" r="5.4"/><circle cx="57" cy="46" r="5.4"/><path d="M48.4 46h3.2M37.6 45l-5-1.5M62.4 45l5-1.5"/></g>',
  '<g fill="#1d1b26"><rect x="36" y="42" width="12.5" height="8" rx="3.5"/><rect x="51.5" y="42" width="12.5" height="8" rx="3.5"/></g><path d="M48.5 45h3M36 44l-4-1M64 44l4-1" stroke="#1d1b26" stroke-width="2"/>',
  '<path d="M29 35c0-15 10-21 21-21s21 6 21 21z" fill="#e8742c"/><path d="M50 33h33c0 4-4 6-10 6H50z" fill="#c95f1f"/><circle cx="50" cy="15" r="2" fill="#c95f1f"/>',
  '<path d="M33 31c1-11 7-15 17-15s16 4 17 15z" fill="#4a5a32"/><path d="M33 28h34v4H33z" fill="#2f3a20"/><path d="M20 33c8-4 52-4 60 0-8 3-52 3-60 0z" fill="#4a5a32"/>',
  '<path d="M33 50c1 13 8 20 17 20s16-7 17-20c-3 5-8 8-17 8s-14-3-17-8z" fill="currentColor"/>',
  '<path d="M42 57c3-3 6-2 8-1 2-1 5-2 8 1-3 2-6 2-8 1-2 1-5 1-8-1z" fill="currentColor"/>',
  '<circle cx="31" cy="53" r="2.4" fill="#e8b830"/><circle cx="69" cy="53" r="2.4" fill="#e8b830"/>',
];

let contadorDeBonecos = 0;

export function avatarSvg(a = {}, classe = 'avatar') {
  const pele = PELES[a.pele ?? 0] ?? PELES[0];
  const corCabelo = CABELOS[a.corCabelo ?? 0] ?? CABELOS[0];
  const roupa = ROUPAS[a.roupa ?? 0] ?? ROUPAS[0];
  const [tras, frente] = ESTILOS_CABELO[a.cabelo ?? 0] ?? ESTILOS_CABELO[0];
  const detalhe = DETALHES[a.detalhe ?? 0] ?? '';
  const id = `boneco-${++contadorDeBonecos}`;
  const desenho = `
    <clipPath id="${id}"><circle cx="50" cy="50" r="50"/></clipPath>
    <g clip-path="url(#${id})">
      <circle cx="50" cy="50" r="50" fill="#f7e9e1"/>
      <g fill="${corCabelo}" color="${corCabelo}">${tras}</g>
      <path d="M14 104c0-22 15-33 36-33s36 11 36 33z" fill="${roupa}"/>
      <path d="M14 104c0-22 15-33 36-33 9 0 17 2 23 6-20-2-46 6-50 27z" fill="#fff" opacity=".14"/>
      <path d="M43 60h14v13c-4 3-10 3-14 0z" fill="${pele}"/>
      <path d="M43 66c4 2 10 2 14 0v-3H43z" fill="#000" opacity=".08"/>
      <circle cx="31" cy="47" r="4.5" fill="${pele}"/><circle cx="69" cy="47" r="4.5" fill="${pele}"/>
      <ellipse cx="50" cy="45" rx="19" ry="21" fill="${pele}"/>
      <ellipse cx="44" cy="36" rx="9" ry="6" fill="#fff" opacity=".18"/>
      <ellipse cx="42.5" cy="46.5" rx="2.4" ry="3" fill="#3a2418"/><ellipse cx="57.5" cy="46.5" rx="2.4" ry="3" fill="#3a2418"/>
      <circle cx="43.3" cy="45.4" r=".8" fill="#fff"/><circle cx="58.3" cy="45.4" r=".8" fill="#fff"/>
      <circle cx="38" cy="54" r="3.4" fill="#e86f6f" opacity=".22"/><circle cx="62" cy="54" r="3.4" fill="#e86f6f" opacity=".22"/>
      <path d="M48.5 51.5q1.5 1.6 3 0" stroke="#000" stroke-opacity=".25" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <path d="M44.5 57q5.5 4.2 11 0" stroke="#7a3b2a" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      <path d="M38.5 40.6q4-2.6 8 0M53.5 40.6q4-2.6 8 0" stroke="${a.cabelo === 0 ? "#7a5a48" : corCabelo}" stroke-width="1.7" fill="none" stroke-linecap="round"/>
      <g fill="${corCabelo}" color="${corCabelo}">${frente}</g>
      <g color="${corCabelo}">${detalhe}</g>
    </g>`;
  return h('svg', { class: classe, viewBox: '0 0 100 100', 'aria-hidden': 'true', html: desenho });
}

export function corDoAvatar(a = {}) {
  return ROUPAS[a.roupa ?? 0] ?? ROUPAS[0];
}

export function avatarSorteado() {
  const a = {};
  for (const [parte, total] of Object.entries(PARTES_AVATAR)) a[parte] = Math.floor(Math.random() * total);
  return a;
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
