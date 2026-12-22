// Regras de pontuação, seguindo as mecânicas descritas na central de ajuda do Kahoot.

export const PONTOS_BASE = 1000;
export const PONTOS_POR_MARCADA = 500;
const MARGENS = { nenhuma: 0, baixa: 0.05, media: 0.1, alta: 0.2, maxima: 1 };

/** Quanto do valor máximo sobra pela velocidade: 1 no início, 0,5 no fim do tempo. */
export function velocidade(ms, tempoMs) {
  if (!tempoMs || ms < 500) return 1;
  return 1 - Math.min(ms / tempoMs, 1) / 2;
}

/** Iguala maiúsculas, acentos, pontuação e espaços para comparar respostas digitadas. */
export function normalizar(texto) {
  const limpo = String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const semPontuacao = limpo.replace(/[~`!@#$%^&*(){}[\];:"'<,.>?/\\|\-_+=]/g, ' ').replace(/\s+/g, ' ').trim();
  return semPontuacao || limpo.replace(/\s+/g, ' ').trim();
}

export function margemDoControle(p) {
  return (p.max - p.min) * (MARGENS[p.margem] ?? MARGENS.media);
}

/** Confere uma resposta. Devolve { certo, fracao }, onde fracao multiplica os pontos máximos. */
export function conferir(p, valor, ms, tempoMs) {
  const errou = { certo: false, fracao: 0 };
  const v = velocidade(ms, tempoMs);
  switch (p.tipo) {
    case 'quiz': {
      const certas = p.opcoes.filter((o) => o.certa).length;
      if (!valor.length || valor.some((i) => !p.opcoes[i]?.certa)) return errou;
      if (certas === 1) return { certo: true, fracao: v };
      return { certo: true, fracao: v * valor.length * (PONTOS_POR_MARCADA / PONTOS_BASE) };
    }
    case 'vf':
      return valor === p.resposta ? { certo: true, fracao: v } : errou;
    case 'digitar':
      return p.aceitas.some((a) => normalizar(a) === normalizar(valor)) ? { certo: true, fracao: v } : errou;
    case 'ordenar':
      return valor.length === p.itens.length && valor.every((i, pos) => p.embaralhados[i] === p.itens[pos])
        ? { certo: true, fracao: v } : errou;
    case 'deslizar': {
      const distancia = Math.abs(valor - p.certo);
      const margem = margemDoControle(p);
      if (distancia > margem + 1e-9) return errou;
      const precisao = margem ? 1 - distancia / margem : 1;
      return { certo: true, fracao: 0.8 * precisao + 0.2 * v };
    }
    default:
      return errou;
  }
}
