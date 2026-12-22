// Músicas e efeitos sintetizados na hora (sem arquivos de áudio).

let ctx = null;
let mestre = null;
let ligado = localStorage.getItem('bp-som') !== 'desligado';
let trilha = null;

function contexto() {
  if (!ctx) {
    ctx = new AudioContext();
    mestre = ctx.createGain();
    mestre.gain.value = ligado ? 0.55 : 0;
    const compressor = ctx.createDynamicsCompressor();
    mestre.connect(compressor).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export const somLigado = () => ligado;

export function ligarSom(valor) {
  ligado = valor;
  localStorage.setItem('bp-som', valor ? 'ligado' : 'desligado');
  if (mestre) mestre.gain.setTargetAtTime(valor ? 0.55 : 0, ctx.currentTime, 0.05);
}

/** Precisa ser chamado depois de um clique: navegadores só liberam áudio assim. */
export function destravarSom() {
  contexto();
}

function nota(freq, t, dur, { tipo = 'triangle', vol = 0.15, ataque = 0.01 } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = tipo;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(mestre);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function zabumba(t, grave = true) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(grave ? 120 : 240, t);
  o.frequency.exponentialRampToValueAtTime(grave ? 52 : 160, t + 0.16);
  g.gain.setValueAtTime(grave ? 0.55 : 0.12, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (grave ? 0.3 : 0.08));
  o.connect(g).connect(mestre);
  o.start(t);
  o.stop(t + 0.35);
}

function triangulo(t, aberto) {
  for (const f of [2640, 3950]) nota(f, t, aberto ? 0.35 : 0.05, { tipo: 'sine', vol: aberto ? 0.03 : 0.018, ataque: 0.002 });
}

let ruido = null;
function chiado(t, dur, vol) {
  if (!ruido) {
    ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const dados = ruido.getChannelData(0);
    for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
  }
  const fonte = ctx.createBufferSource();
  const filtro = ctx.createBiquadFilter();
  const g = ctx.createGain();
  fonte.buffer = ruido;
  filtro.type = 'bandpass';
  filtro.frequency.value = 1800;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  fonte.connect(filtro).connect(g).connect(mestre);
  fonte.start(t, Math.random() * 0.5, dur + 0.05);
}

// Sol mixolídio, o modo do baião.
const N = { F4: 349.2, G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, G3: 196, D4: 293.7 };
const MELODIA = [
  [0, 'D5', 2], [2, 'D5', 1], [3, 'B4', 2], [6, 'G4', 2], [8, 'A4', 2], [10, 'B4', 2], [12, 'C5', 3],
  [16, 'B4', 2], [18, 'A4', 1], [19, 'G4', 2], [22, 'F4', 2], [24, 'G4', 6],
  [32, 'D5', 2], [34, 'D5', 1], [35, 'B4', 2], [38, 'G4', 2], [40, 'A4', 2], [42, 'B4', 2], [44, 'C5', 3],
  [48, 'B4', 2], [50, 'C5', 2], [52, 'D5', 4], [56, 'E5', 2], [58, 'D5', 2], [60, 'G4', 4],
];

function tocarTrilha(tipo) {
  pararTrilha();
  if (!ctx) return;
  const bpm = tipo === 'sala' ? 116 : 132;
  const passo = 60 / bpm / 4;
  let proximo = ctx.currentTime + 0.1;
  let i = 0;
  const agendar = () => {
    while (proximo < ctx.currentTime + 0.25) {
      const s = i % 64;
      const b = s % 16;
      if (tipo === 'sala') {
        if ([0, 3, 8, 11].includes(b)) zabumba(proximo, true);
        if ([6, 14].includes(b)) zabumba(proximo, false);
        triangulo(proximo, b % 4 === 2);
        for (const [quando, n, dur] of MELODIA) if (quando === s) nota(N[n], proximo, dur * passo * 1.1, { vol: 0.07 });
        if (b === 0) nota(s < 32 ? N.G3 : N.D4, proximo, passo * 6, { tipo: 'sine', vol: 0.12 });
      } else {
        if (b % 4 === 0) zabumba(proximo, true);
        if (b % 2 === 1) chiado(proximo, 0.04, 0.05);
        if (b % 8 === 4) nota(s < 32 ? N.D4 : 311.1, proximo, passo * 2, { tipo: 'square', vol: 0.025 });
      }
      proximo += passo;
      i++;
    }
  };
  agendar();
  trilha = setInterval(agendar, 80);
}

function pararTrilha() {
  clearInterval(trilha);
  trilha = null;
}

let trilhaAtual = null;
export function trilhaDe(tipo) {
  if (tipo === trilhaAtual) return;
  trilhaAtual = tipo;
  if (!tipo) return pararTrilha();
  return tocarTrilha(tipo);
}

export function efeito(nome) {
  if (!ctx || !ligado) return;
  const t = ctx.currentTime + 0.02;
  switch (nome) {
    case 'entrada':
      nota(N.G4 * 2, t, 0.12, { tipo: 'square', vol: 0.05 });
      nota(N.D5 * 2, t + 0.08, 0.18, { tipo: 'square', vol: 0.05 });
      break;
    case 'tique':
      nota(1500, t, 0.05, { tipo: 'square', vol: 0.04, ataque: 0.002 });
      break;
    case 'fim-do-tempo':
      for (const f of [N.G3, 246.9, N.D4]) nota(f, t, 1.2, { tipo: 'sawtooth', vol: 0.05 });
      break;
    case 'revelar':
      [N.G4, N.B4, N.D5, N.G4 * 2].forEach((f, i) => nota(f, t + i * 0.07, 0.5, { vol: 0.09 }));
      break;
    case 'pergunta':
      zabumba(t, true);
      zabumba(t + 0.18, true);
      nota(N.D5, t + 0.18, 0.3, { tipo: 'square', vol: 0.04 });
      break;
    case 'rufar':
      for (let k = 0; k < 40; k++) chiado(t + k * 0.05, 0.06, 0.05 + k * 0.004);
      break;
    case 'fanfarra':
      [[N.G4, 0], [N.C5, 0.15], [N.E5, 0.3], [N.G4 * 2, 0.45]].forEach(([f, d]) => nota(f, t + d, d === 0.45 ? 1.4 : 0.2, { tipo: 'sawtooth', vol: 0.05 }));
      for (const f of [N.C5, N.E5, N.G4 * 2]) nota(f, t + 0.45, 1.4, { tipo: 'triangle', vol: 0.06 });
      break;
    default:
  }
}
