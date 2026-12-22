// Desenha os bonecos do jogo (publico/bonecos/NN.svg). São desenhos próprios do Quiz do Saldanha,
// em vetor: ficam nítidos em qualquer tamanho. Uso: node ferramentas/bonecos.mjs
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = join(dirname(fileURLToPath(import.meta.url)), '..', 'publico', 'bonecos');

// ---------- cores ----------

const PELES = {
  clara: ['#fbe0cb', '#f3c9a8', '#dea47e'],
  rosada: ['#f8d2b8', '#eeb592', '#d48e69'],
  morena: ['#ecb98f', '#dc9c6d', '#bb7a4c'],
  parda: ['#d79a6a', '#c07f50', '#9c6136'],
  negra: ['#a86e45', '#8d5634', '#6c3e22'],
  retinta: ['#7d4a2c', '#663a21', '#4a2814'],
};
const CABELOS = {
  preto: ['#3a2a24', '#1d1411'],
  castanhoEscuro: ['#5e3b27', '#3b2416'],
  castanho: ['#8a5634', '#5f3820'],
  ruivo: ['#d4683a', '#a8461f'],
  loiro: ['#efc673', '#c99a43'],
  grisalho: ['#cfccc7', '#a29d96'],
  vermelho: ['#e2412f', '#b02618'],
};

const clarear = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * f));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
const escurecer = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - f)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

// ---------- partes ----------
// Tudo em viewBox 0 0 200 200. Cabeça centrada em (100, 88), raio 38 × 44.

function gradientes(b) {
  const [pele, peleMeio, peleSombra] = PELES[b.pele];
  const [cabelo, cabeloSombra] = CABELOS[b.cabelo ?? 'castanho'];
  return `
  <radialGradient id="fundo" cx="50%" cy="40%" r="70%"><stop offset="0" stop-color="#fbf6f1"/><stop offset="1" stop-color="#efe5dc"/></radialGradient>
  <radialGradient id="rosto" cx="42%" cy="34%" r="72%"><stop offset="0" stop-color="${clarear(pele, 0.25)}"/><stop offset=".55" stop-color="${pele}"/><stop offset="1" stop-color="${peleMeio}"/></radialGradient>
  <linearGradient id="pescoco" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${peleSombra}"/><stop offset=".5" stop-color="${peleMeio}"/></linearGradient>
  <radialGradient id="orelha" cx="40%" cy="40%" r="70%"><stop offset="0" stop-color="${pele}"/><stop offset="1" stop-color="${peleMeio}"/></radialGradient>
  <linearGradient id="cabelo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${clarear(cabelo, 0.18)}"/><stop offset="1" stop-color="${cabeloSombra}"/></linearGradient>
  <radialGradient id="cabeloRedondo" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="${clarear(cabelo, 0.2)}"/><stop offset="1" stop-color="${cabeloSombra}"/></radialGradient>
  <linearGradient id="roupa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${clarear(b.roupa, 0.18)}"/><stop offset="1" stop-color="${escurecer(b.roupa, 0.12)}"/></linearGradient>
  <linearGradient id="roupa2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${clarear(b.roupa2 ?? '#ffffff', 0.15)}"/><stop offset="1" stop-color="${escurecer(b.roupa2 ?? '#ffffff', 0.1)}"/></linearGradient>
  <filter id="sombra" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>`;
}

const TRONCO = 'M22 202C24 168 52 148 100 148C148 148 176 168 178 202Z';

function roupa(b) {
  const r = b.roupa, escura = escurecer(r, 0.25);
  const base = `<path d="${TRONCO}" fill="url(#roupa)"/>`;
  const gola = `<path d="M84 148Q100 166 116 148" fill="none" stroke="${escura}" stroke-width="4" stroke-linecap="round"/>`;
  switch (b.estilo) {
    case 'polo':
      return `${base}<path d="M84 147L100 166L92 172L78 154Z" fill="${clarear(r, 0.1)}" stroke="${escura}" stroke-width="1.5"/><path d="M116 147L100 166L108 172L122 154Z" fill="${clarear(r, 0.1)}" stroke="${escura}" stroke-width="1.5"/><path d="M100 166V200" stroke="${escura}" stroke-width="1.5"/><circle cx="100" cy="178" r="2" fill="${escura}"/><circle cx="100" cy="190" r="2" fill="${escura}"/>`;
    case 'jaqueta':
      return `<path d="${TRONCO}" fill="url(#roupa2)"/><path d="M22 202C24 168 52 148 90 148L96 202Z" fill="url(#roupa)"/><path d="M178 202C176 168 148 148 110 148L104 202Z" fill="url(#roupa)"/><path d="M90 148L84 162L96 172M110 148L116 162L104 172" fill="none" stroke="${escura}" stroke-width="2.5" stroke-linejoin="round"/><rect x="56" y="176" width="16" height="11" rx="2" fill="none" stroke="${escura}" stroke-width="2"/><rect x="128" y="176" width="16" height="11" rx="2" fill="none" stroke="${escura}" stroke-width="2"/>`;
    case 'moletom':
      return `<path d="M64 156C70 140 86 136 100 136C114 136 130 140 136 156C122 150 112 149 100 149C88 149 78 150 64 156Z" fill="${escurecer(r, 0.18)}"/>${base}<path d="M92 156V176M108 156V176" stroke="${clarear(r, 0.6)}" stroke-width="2.5" stroke-linecap="round"/><circle cx="92" cy="178" r="2.5" fill="${clarear(r, 0.6)}"/><circle cx="108" cy="178" r="2.5" fill="${clarear(r, 0.6)}"/>${gola}`;
    case 'listrada': {
      const listras = [160, 172, 184, 196].map((y) => `<rect x="0" y="${y}" width="200" height="5.5" fill="${b.roupa2 ?? '#ffffff'}" opacity=".85"/>`).join('');
      return `<clipPath id="corpo"><path d="${TRONCO}"/></clipPath>${base}<g clip-path="url(#corpo)">${listras}</g>${gola}`;
    }
    case 'xadrez': {
      const linhas = [];
      for (let x = 10; x < 200; x += 14) linhas.push(`<rect x="${x}" y="140" width="5" height="70" fill="${b.roupa2}" opacity=".55"/>`);
      for (let y = 156; y < 210; y += 14) linhas.push(`<rect x="0" y="${y}" width="200" height="5" fill="${b.roupa2}" opacity=".45"/>`);
      return `<clipPath id="corpo"><path d="${TRONCO}"/></clipPath>${base}<g clip-path="url(#corpo)">${linhas.join('')}</g><path d="M84 147L100 164L92 170L78 154Z" fill="${clarear(r, 0.1)}" stroke="${escura}" stroke-width="1.5"/><path d="M116 147L100 164L108 170L122 154Z" fill="${clarear(r, 0.1)}" stroke="${escura}" stroke-width="1.5"/>`;
    }
    case 'jaleco':
      return `<path d="${TRONCO}" fill="#f4f4f2"/><path d="M88 148L100 176L112 148Z" fill="url(#roupa)"/><path d="M100 152L96 160L100 196L104 160Z" fill="${b.roupa2 ?? '#3b6fb6'}"/><path d="M88 148L80 166L98 188M112 148L120 166L102 188" fill="none" stroke="#d6d6d2" stroke-width="3" stroke-linejoin="round"/><path d="M76 156C70 176 78 190 92 190M124 156C130 176 122 190 108 190" fill="none" stroke="#5c6470" stroke-width="3" stroke-linecap="round"/><circle cx="108" cy="190" r="5" fill="#8d96a3" stroke="#5c6470" stroke-width="2"/>`;
    case 'regata':
      return `<path d="M50 202C50 176 60 160 72 152L128 152C140 160 150 176 150 202Z" fill="url(#roupa)"/>${gola}`;
    default:
      return `${base}${gola}`;
  }
}

function cabeloAtras(b) {
  const c = 'url(#cabelo)', r = 'url(#cabeloRedondo)';
  switch (b.penteado) {
    case 'longo': return `<path d="M58 84C56 50 76 36 100 36C126 36 145 52 142 86L148 168C132 176 68 176 52 168Z" fill="${c}"/>`;
    case 'chanel': return `<path d="M58 86C56 52 76 38 100 38C126 38 144 54 142 86L146 132C128 142 72 142 54 132Z" fill="${c}"/>`;
    case 'cachosLongos': {
      const bolas = [];
      for (const [x, y, rr] of [[62, 70, 18], [138, 70, 18], [56, 98, 18], [144, 98, 18], [58, 126, 17], [142, 126, 17], [66, 150, 15], [134, 150, 15], [80, 46, 18], [120, 46, 18], [100, 40, 18]]) bolas.push(`<circle cx="${x}" cy="${y}" r="${rr}"/>`);
      return `<g fill="${r}">${bolas.join('')}</g>`;
    }
    case 'black': {
      const bolas = [];
      for (let i = 0; i < 14; i++) { const a = (Math.PI * 2 * i) / 14; bolas.push(`<circle cx="${(100 + Math.cos(a) * 46).toFixed(1)}" cy="${(76 + Math.sin(a) * 40).toFixed(1)}" r="20"/>`); }
      return `<g fill="${r}"><ellipse cx="100" cy="76" rx="52" ry="46"/>${bolas.join('')}</g>`;
    }
    case 'rabo': return `<path d="M134 70C156 76 160 104 150 128C146 112 140 96 132 86Z" fill="${c}"/>`;
    default: return '';
  }
}

function cabeloFrente(b) {
  const c = 'url(#cabelo)', r = 'url(#cabeloRedondo)', [cor, sombra] = CABELOS[b.cabelo ?? 'castanho'];
  switch (b.penteado) {
    case 'curto': return `<path d="M62 92C56 56 76 38 102 38C128 38 146 56 139 92C137 80 132 70 124 64C112 72 88 72 72 64C67 72 64 82 62 92Z" fill="${c}"/>`;
    case 'topete': return `<path d="M62 92C56 60 72 40 94 34C106 28 126 30 134 42C146 56 142 78 139 92C136 80 131 70 124 64C110 70 90 70 72 64C67 72 64 82 62 92Z" fill="${c}"/><path d="M94 34C112 30 128 36 132 48C118 42 104 42 92 48Z" fill="${clarear(cor, 0.3)}" opacity=".5"/>`;
    case 'risca': return `<path d="M62 92C56 56 76 38 102 38C128 38 146 56 139 92C138 78 134 70 128 64C116 70 106 64 96 52C88 62 78 66 70 66C66 74 64 84 62 92Z" fill="${c}"/>`;
    case 'cacheado': {
      const bolas = [];
      for (const [x, y] of [[66, 72], [74, 56], [88, 46], [104, 42], [120, 46], [132, 56], [138, 72], [80, 62], [96, 54], [112, 54], [126, 62]]) bolas.push(`<circle cx="${x}" cy="${y}" r="11"/>`);
      return `<g fill="${r}">${bolas.join('')}</g>`;
    }
    case 'cachosLongos': {
      const bolas = [];
      for (const [x, y] of [[70, 62], [84, 50], [100, 46], [116, 50], [130, 62], [92, 58], [108, 58]]) bolas.push(`<circle cx="${x}" cy="${y}" r="11"/>`);
      return `<g fill="${r}">${bolas.join('')}</g>`;
    }
    case 'black': return '';
    case 'longo': return `<path d="M62 96C58 58 78 40 100 40C124 40 142 56 138 96C134 74 120 60 104 56C102 66 90 76 66 82C64 88 63 92 62 96Z" fill="${c}"/>`;
    case 'franja': return `<path d="M60 100C56 60 76 40 100 40C124 40 144 58 140 100C138 88 136 80 132 74C116 76 84 76 68 74C64 80 62 88 60 100Z" fill="${c}"/>`;
    case 'chanel': return `<path d="M60 98C56 58 78 40 100 40C122 40 144 56 140 98C136 80 128 68 116 62C106 70 84 72 70 70C66 78 62 88 60 98Z" fill="${c}"/>`;
    case 'coque': return `<circle cx="100" cy="34" r="16" fill="${r}"/><path d="M62 92C56 58 76 40 100 40C124 40 144 58 139 92C136 78 130 68 120 62C108 66 90 66 76 62C68 70 64 80 62 92Z" fill="${c}"/>`;
    case 'rabo': return `<path d="M62 92C56 58 76 40 100 40C124 40 144 58 139 92C136 78 130 68 120 62C108 66 90 66 76 62C68 70 64 80 62 92Z" fill="${c}"/><path d="M128 66C136 70 138 78 136 84" stroke="${sombra}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    case 'careca': return `<path d="M62 96C60 82 62 72 66 66C70 76 70 88 68 98Z" fill="${c}"/><path d="M138 96C140 82 138 72 134 66C130 76 130 88 132 98Z" fill="${c}"/><ellipse cx="88" cy="56" rx="14" ry="7" fill="#fff" opacity=".22" transform="rotate(-18 88 56)"/>`;
    case 'moicano': return `<path d="M62 94C60 70 66 56 74 50C70 66 68 80 68 96Z" fill="#000" opacity=".07"/><path d="M138 94C140 70 134 56 126 50C130 66 132 80 132 96Z" fill="#000" opacity=".07"/><path d="M90 50C88 30 96 14 102 6C106 18 112 34 110 50C104 46 96 46 90 50Z" fill="${c}"/>`;
    case 'raspado': return `<path d="M62 90C58 58 78 42 100 42C124 42 142 58 138 90C136 76 130 66 120 60C108 64 90 64 78 60C70 68 64 78 62 90Z" fill="${c}" opacity=".85"/>`;
    default: return '';
  }
}

function rosto(b) {
  const [, peleMeio, peleSombra] = PELES[b.pele];
  const [cabelo] = CABELOS[b.sobrancelha ?? b.cabelo ?? 'castanho'];
  const sobrancelha = b.cabelo === 'grisalho' ? escurecer(cabelo, 0.25) : escurecer(cabelo, 0.2);
  const olho = (x) => `<ellipse cx="${x}" cy="93" rx="4.8" ry="6.4" fill="#2a1b15"/><circle cx="${x + 1.6}" cy="90.6" r="1.7" fill="#fff"/>`;
  const boca = b.boca === 'aberta'
    ? '<path d="M89 112Q100 124 111 112Z" fill="#7a2f26"/><path d="M92 113Q100 116 108 113" fill="#fff" opacity=".9"/>'
    : '<path d="M90 113Q100 121 110 113" fill="none" stroke="#7d3b2c" stroke-width="2.8" stroke-linecap="round"/>';
  return `
    <ellipse cx="100" cy="124" rx="22" ry="10" fill="${peleSombra}" opacity=".55" filter="url(#sombra)"/>
    <ellipse cx="62" cy="94" rx="7.5" ry="10" fill="url(#orelha)"/><ellipse cx="63" cy="94" rx="3.5" ry="5.5" fill="${peleSombra}" opacity=".45"/>
    <ellipse cx="138" cy="94" rx="7.5" ry="10" fill="url(#orelha)"/><ellipse cx="137" cy="94" rx="3.5" ry="5.5" fill="${peleSombra}" opacity=".45"/>
    <ellipse cx="100" cy="88" rx="38" ry="44" fill="url(#rosto)"/>
    <ellipse cx="80" cy="106" rx="7" ry="4.5" fill="#f07a6a" opacity=".22"/><ellipse cx="120" cy="106" rx="7" ry="4.5" fill="#f07a6a" opacity=".22"/>
    ${olho(86)}${olho(114)}
    <path d="M78 80Q86 75 94 79M106 79Q114 75 122 80" fill="none" stroke="${sobrancelha}" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="100" cy="103" rx="6" ry="4.8" fill="${peleMeio}"/><ellipse cx="98.4" cy="101.4" rx="2.2" ry="1.5" fill="#fff" opacity=".4"/>
    ${boca}`;
}

function barba(b) {
  const [cor, sombra] = CABELOS[b.cabelo ?? 'castanho'];
  switch (b.barba) {
    case 'cheia': return `<path d="M63 94C64 116 76 134 100 134C124 134 136 116 137 94C134 106 128 112 120 114C112 108 88 108 80 114C72 112 66 106 63 94Z" fill="url(#cabelo)"/><path d="M90 113Q100 119 110 113" fill="none" stroke="${escurecer(sombra, 0.3)}" stroke-width="2.6" stroke-linecap="round"/>`;
    case 'bigode': return `<path d="M86 110C90 104 96 105 100 108C104 105 110 104 114 110C108 112 104 111 100 110C96 111 92 112 86 110Z" fill="${cor}" stroke="${sombra}" stroke-width="1"/>`;
    case 'cavanhaque': return `<path d="M88 110C92 106 96 107 100 108C104 107 108 106 112 110C106 111 94 111 88 110Z" fill="${cor}"/><path d="M92 120C94 130 106 130 108 120C104 123 96 123 92 120Z" fill="${cor}"/>`;
    case 'curta': return `<path d="M63 94C64 116 76 134 100 134C124 134 136 116 137 94C134 106 128 112 120 114C112 108 88 108 80 114C72 112 66 106 63 94Z" fill="${cor}" opacity=".3"/><path d="M90 113Q100 120 110 113" fill="none" stroke="#7d3b2c" stroke-width="2.8" stroke-linecap="round"/>`;
    default: return '';
  }
}

function acessorio(b) {
  const lista = [].concat(b.acessorio ?? []);
  return lista.map((a) => {
    switch (a) {
      case 'oculos': return `<g fill="none" stroke="${b.armacao ?? '#2a2a2a'}" stroke-width="3"><circle cx="86" cy="93" r="10.5" fill="#fff" fill-opacity=".12"/><circle cx="114" cy="93" r="10.5" fill="#fff" fill-opacity=".12"/><path d="M96.5 92Q100 89 103.5 92M75.5 92L64 89M124.5 92L136 89"/></g>`;
      case 'oculosQuadrado': return `<g fill="none" stroke="${b.armacao ?? '#2a2a2a'}" stroke-width="3"><rect x="74" y="84" width="23" height="18" rx="5" fill="#fff" fill-opacity=".12"/><rect x="103" y="84" width="23" height="18" rx="5" fill="#fff" fill-opacity=".12"/><path d="M97 91H103M74 90L64 88M126 90L136 88"/></g>`;
      case 'oculosSol': return `<g><rect x="72" y="84" width="25" height="17" rx="7" fill="#1e1e22"/><rect x="103" y="84" width="25" height="17" rx="7" fill="#1e1e22"/><path d="M97 90H103M72 89L63 87M128 89L137 87" stroke="#1e1e22" stroke-width="3"/><path d="M76 88L82 88M107 88L113 88" stroke="#fff" stroke-width="2" opacity=".35" stroke-linecap="round"/></g>`;
      case 'bone': return `<path d="M60 74C60 46 78 32 100 32C122 32 140 46 140 74Z" fill="url(#roupa2)"/><path d="M60 72C80 66 120 66 140 72L142 76C120 72 80 72 58 76Z" fill="${escurecer(b.roupa2, 0.2)}"/><path d="M96 70C112 64 140 62 156 70C146 76 122 78 104 76Z" fill="${escurecer(b.roupa2, 0.08)}"/><circle cx="100" cy="33" r="3" fill="${escurecer(b.roupa2, 0.25)}"/>`;
      case 'chapeu': return `<ellipse cx="100" cy="68" rx="58" ry="12" fill="${escurecer(b.roupa2, 0.1)}"/><path d="M68 68C68 44 78 32 100 32C122 32 132 44 132 68Z" fill="url(#roupa2)"/><path d="M69 59H131V68H69Z" fill="${escurecer(b.roupa2, 0.35)}"/>`;
      case 'brincos': return '<circle cx="62" cy="108" r="3.6" fill="#e9b949" stroke="#b9862a" stroke-width="1"/><circle cx="138" cy="108" r="3.6" fill="#e9b949" stroke="#b9862a" stroke-width="1"/>';
      case 'faixa': return `<path d="M62 70C78 60 122 60 138 70L136 78C120 70 80 70 64 78Z" fill="${b.roupa2}"/>`;
      case 'corrente': return '<path d="M80 150Q100 172 120 150" fill="none" stroke="#e7b93f" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 6"/>';
      case 'gravata': return `<path d="M96 150H104L106 160L100 196L94 160Z" fill="${b.roupa2}"/>`;
      default: return '';
    }
  }).join('');
}

function desenhar(b) {
  const acessorios = [].concat(b.acessorio ?? []);
  const naCabeca = acessorios.filter((a) => ['bone', 'chapeu'].includes(a));
  const noRosto = acessorios.filter((a) => !['bone', 'chapeu', 'corrente', 'gravata'].includes(a));
  const noCorpo = acessorios.filter((a) => ['corrente', 'gravata'].includes(a));
  const [, peleMeio] = PELES[b.pele];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200"><defs>${gradientes(b)}</defs>
  <rect width="200" height="200" fill="url(#fundo)"/>
  <g transform="translate(100 116) scale(1.24) translate(-100 -116)">
  ${cabeloAtras(b)}
  <path d="M85 112H115V152C108 158 92 158 85 152Z" fill="url(#pescoco)"/>
  ${roupa(b)}
  ${acessorio({ ...b, acessorio: noCorpo })}
  ${rosto(b)}
  ${barba(b)}
  ${cabeloFrente(b)}
  ${acessorio({ ...b, acessorio: noRosto })}
  ${acessorio({ ...b, acessorio: naCabeca })}
  </g>
</svg>`.replace(/\n\s+/g, '\n');
}

// ---------- a coleção ----------

export const BONECOS = [
  { pele: 'rosada', cabelo: 'castanho', penteado: 'curto', roupa: '#ef7b2d' },
  { pele: 'clara', cabelo: 'preto', penteado: 'longo', roupa: '#3fa34d' },
  { pele: 'morena', cabelo: 'castanhoEscuro', penteado: 'curto', roupa: '#d9532b', acessorio: 'bone', roupa2: '#3d7cc9' },
  { pele: 'parda', cabelo: 'preto', penteado: 'cacheado', roupa: '#8a5a2b', estilo: 'moletom', barba: 'cheia' },
  { pele: 'clara', cabelo: 'castanho', penteado: 'topete', roupa: '#7fb2e0', estilo: 'jaqueta', roupa2: '#efe6d8' },
  { pele: 'negra', cabelo: 'preto', penteado: 'cachosLongos', roupa: '#b85c5c' },
  { pele: 'rosada', cabelo: 'ruivo', penteado: 'coque', roupa: '#e27ab0' },
  { pele: 'morena', cabelo: 'castanhoEscuro', penteado: 'careca', roupa: '#4f5d2f', estilo: 'jaqueta', roupa2: '#e8dcc3', acessorio: ['chapeu', 'gravata'], barba: 'bigode', boca: 'fechada' },
  { pele: 'clara', cabelo: 'ruivo', penteado: 'cacheado', roupa: '#f3ebdc', estilo: 'listrada', roupa2: '#4a78b8', acessorio: 'oculos', armacao: '#b5532c' },
  { pele: 'parda', cabelo: 'preto', penteado: 'longo', roupa: '#d65a35', acessorio: 'oculos' },
  { pele: 'clara', cabelo: 'castanhoEscuro', penteado: 'chanel', roupa: '#3d6ea8', estilo: 'jaqueta', roupa2: '#f1ece2', acessorio: 'oculos', armacao: '#a0523a' },
  { pele: 'morena', cabelo: 'preto', penteado: 'risca', roupa: '#a9cbe8', estilo: 'jaleco', roupa2: '#3b6fb6' },
  { pele: 'morena', cabelo: 'castanho', penteado: 'longo', roupa: '#c95f22', estilo: 'polo', barba: 'cheia' },
  { pele: 'retinta', cabelo: 'preto', penteado: 'raspado', roupa: '#ef7b2d' },
  { pele: 'clara', cabelo: 'castanhoEscuro', penteado: 'topete', roupa: '#4d82b0', estilo: 'listrada', roupa2: '#c99b52' },
  { pele: 'morena', cabelo: 'preto', penteado: 'curto', roupa: '#c9302c' },
  { pele: 'rosada', cabelo: 'castanho', penteado: 'topete', roupa: '#5aa0d6' },
  { pele: 'clara', cabelo: 'castanho', penteado: 'chanel', roupa: '#efb53a', estilo: 'listrada', roupa2: '#d98fd8' },
  { pele: 'negra', cabelo: 'preto', penteado: 'black', roupa: '#8e4bb0', estilo: 'jaqueta', roupa2: '#efe3c5', acessorio: 'oculosQuadrado', armacao: '#c25a1e', barba: 'bigode' },
  { pele: 'morena', cabelo: 'preto', penteado: 'risca', roupa: '#e3d2bc' },
  { pele: 'rosada', cabelo: 'castanho', penteado: 'rabo', roupa: '#efe3cf', estilo: 'polo' },
  { pele: 'negra', cabelo: 'preto', penteado: 'rabo', roupa: '#2f9e8f', estilo: 'jaleco', roupa2: '#2f9e8f' },
  { pele: 'clara', cabelo: 'vermelho', penteado: 'moicano', roupa: '#2b2b2f', estilo: 'jaqueta', roupa2: '#1c1c1f' },
  { pele: 'rosada', cabelo: 'castanhoEscuro', penteado: 'curto', roupa: '#d1312c', acessorio: 'oculos' },
  { pele: 'retinta', cabelo: 'preto', penteado: 'cachosLongos', roupa: '#e3a52a' },
  { pele: 'negra', cabelo: 'preto', penteado: 'cacheado', roupa: '#e5786d', acessorio: 'brincos' },
  { pele: 'morena', cabelo: 'castanhoEscuro', penteado: 'topete', roupa: '#d0722a', estilo: 'xadrez', roupa2: '#f2c15b' },
  { pele: 'morena', cabelo: 'preto', penteado: 'topete', roupa: '#3d9a5c', estilo: 'jaqueta', roupa2: '#f1e9da', acessorio: 'oculosSol' },
  { pele: 'parda', cabelo: 'preto', penteado: 'cacheado', roupa: '#e7a92c' },
  { pele: 'clara', cabelo: 'castanho', penteado: 'risca', roupa: '#1f5a6e', estilo: 'polo' },
  { pele: 'clara', cabelo: 'preto', penteado: 'cachosLongos', roupa: '#f3ebdc', estilo: 'moletom', roupa2: '#f28fa6' },
  { pele: 'negra', cabelo: 'preto', penteado: 'raspado', roupa: '#d1312c', acessorio: ['bone', 'corrente'], roupa2: '#f0902a', barba: 'cavanhaque' },
  { pele: 'rosada', cabelo: 'castanho', penteado: 'careca', roupa: '#6c8a3a', estilo: 'polo' },
  { pele: 'clara', cabelo: 'preto', penteado: 'franja', roupa: '#2f6fc0' },
  { pele: 'rosada', cabelo: 'ruivo', penteado: 'longo', roupa: '#eaa630' },
  { pele: 'morena', cabelo: 'preto', penteado: 'curto', roupa: '#3e6ea8', estilo: 'jaqueta', roupa2: '#f4f1ea' },
  { pele: 'clara', cabelo: 'castanhoEscuro', penteado: 'topete', roupa: '#f2cd45', estilo: 'xadrez', roupa2: '#e0a92a' },
  { pele: 'morena', cabelo: 'castanhoEscuro', penteado: 'curto', roupa: '#1f7f86', estilo: 'polo', acessorio: 'oculos', armacao: '#7a3f22' },
  { pele: 'clara', cabelo: 'grisalho', penteado: 'chanel', roupa: '#9b6fc2', acessorio: 'oculos', armacao: '#6b4f8a' },
  { pele: 'rosada', cabelo: 'grisalho', penteado: 'careca', roupa: '#5b7fa8', estilo: 'polo', barba: 'bigode' },
  { pele: 'parda', cabelo: 'loiro', penteado: 'longo', roupa: '#e0567a', acessorio: 'faixa', roupa2: '#f6d35b' },
  { pele: 'clara', cabelo: 'loiro', penteado: 'coque', roupa: '#57b1a5', acessorio: 'brincos' },
  { pele: 'retinta', cabelo: 'grisalho', penteado: 'raspado', roupa: '#8a6d4f', estilo: 'jaqueta', roupa2: '#efe6d6', barba: 'curta', acessorio: 'oculosQuadrado' },
  { pele: 'clara', cabelo: 'loiro', penteado: 'topete', roupa: '#4c9be0', estilo: 'regata' },
  { pele: 'morena', cabelo: 'castanho', penteado: 'franja', roupa: '#f08b5a', estilo: 'listrada', roupa2: '#ffffff' },
  { pele: 'negra', cabelo: 'castanhoEscuro', penteado: 'coque', roupa: '#f1c34a', estilo: 'polo' },
  { pele: 'rosada', cabelo: 'loiro', penteado: 'cacheado', roupa: '#76c06d', estilo: 'moletom' },
  { pele: 'parda', cabelo: 'castanhoEscuro', penteado: 'chanel', roupa: '#c74b6a', acessorio: 'brincos' },
];

// ---------- gravar ----------

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(PASTA, { recursive: true });
  for (const f of readdirSync(PASTA)) if (/^\d+\.(svg|webp)$/.test(f)) rmSync(join(PASTA, f));
  BONECOS.forEach((b, i) => writeFileSync(join(PASTA, `${String(i + 1).padStart(2, '0')}.svg`), desenhar(b)));
  console.log(`${BONECOS.length} bonecos em ${PASTA}`);
}
