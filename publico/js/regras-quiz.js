// Regras de um quiz válido. Usado pelo servidor (ao salvar e carregar) e pelo editor (ao digitar).

export const TIPOS = {
  quiz: { nome: 'Quiz', dica: 'De 2 a 6 respostas; marque uma ou mais como certa.', tempo: 20, pontua: true },
  vf: { nome: 'Verdadeiro ou falso', dica: 'Uma afirmação; diga se é verdadeira.', tempo: 15, pontua: true },
  digitar: { nome: 'Digitar a resposta', dica: 'Quem joga escreve a resposta. Maiúsculas e acentos não contam.', tempo: 30, pontua: true },
  ordenar: { nome: 'Pôr em ordem', dica: 'De 3 a 4 itens, escritos na ordem certa.', tempo: 30, pontua: true },
  deslizar: { nome: 'Chute no número', dica: 'Quem joga escolhe um número; quanto mais perto, mais pontos.', tempo: 20, pontua: true },
  enquete: { nome: 'Enquete', dica: 'Sem resposta certa. Pode usar os nomes de quem está jogando.', tempo: 20, pontua: false },
  nuvem: { nome: 'Nuvem de palavras', dica: 'Cada pessoa escreve uma palavra; as repetidas ficam maiores.', tempo: 30, pontua: false },
  slide: { nome: 'Slide', dica: 'Uma tela de texto entre as perguntas.', tempo: 0, pontua: false },
};

export const MARGENS = { nenhuma: 'Só o número exato', baixa: 'Pequena (5%)', media: 'Média (10%)', alta: 'Grande (20%)', maxima: 'Qualquer chute pontua' };
export const LIMITES = { pergunta: 120, opcao: 75, digitada: 20, item: 75, corpo: 250, explicacao: 200, fonte: 160, titulo: 60, descricao: 160 };

const texto = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const numero = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(String(v ?? '').replace(',', '.')));

/** Limpa e confere uma pergunta. Devolve { pergunta, erros }. */
export function validarPergunta(bruta, n = 1) {
  const erros = [];
  const falha = (m) => erros.push(`Pergunta ${n}: ${m}`);
  const tipo = TIPOS[bruta?.tipo] ? bruta.tipo : null;
  if (!tipo) return { pergunta: null, erros: [`Pergunta ${n}: tipo desconhecido.`] };
  const p = { tipo, texto: texto(bruta.texto, tipo === 'slide' ? 50 : LIMITES.pergunta) };
  if (!p.texto) falha(tipo === 'slide' ? 'escreva um título.' : 'escreva a pergunta.');
  const emoji = texto(bruta.emoji, 16);
  if (emoji) p.emoji = emoji;
  if (typeof bruta.imagem === 'string' && /^\/imagens\/[\w-]+\.(png|jpe?g|gif|webp)$/i.test(bruta.imagem)) p.imagem = bruta.imagem;
  const explicacao = texto(bruta.explicacao, LIMITES.explicacao);
  if (explicacao && tipo !== 'slide') p.explicacao = explicacao;
  const fonte = texto(bruta.fonte, LIMITES.fonte);
  if (fonte && tipo !== 'slide') p.fonte = fonte;

  if (tipo === 'slide') {
    p.corpo = texto(bruta.corpo, LIMITES.corpo);
    return { pergunta: p, erros };
  }
  const tempo = Math.round(numero(bruta.tempo));
  p.tempo = Number.isFinite(tempo) ? Math.min(240, Math.max(5, tempo)) : TIPOS[tipo].tempo;
  if (TIPOS[tipo].pontua) p.pontos = [0, 1, 2].includes(bruta.pontos) ? bruta.pontos : 1;

  switch (tipo) {
    case 'quiz': {
      p.opcoes = (Array.isArray(bruta.opcoes) ? bruta.opcoes : [])
        .map((o) => ({ texto: texto(o?.texto, LIMITES.opcao), certa: Boolean(o?.certa) }))
        .filter((o) => o.texto)
        .slice(0, 6);
      if (p.opcoes.length < 2) falha('precisa de pelo menos 2 respostas.');
      if (!p.opcoes.some((o) => o.certa)) falha('marque pelo menos uma resposta certa.');
      break;
    }
    case 'enquete': {
      p.jogadores = Boolean(bruta.jogadores);
      if (!p.jogadores) {
        p.opcoes = (Array.isArray(bruta.opcoes) ? bruta.opcoes : [])
          .map((o) => ({ texto: texto(o?.texto ?? o, LIMITES.opcao) }))
          .filter((o) => o.texto)
          .slice(0, 6);
        if (p.opcoes.length < 2) falha('precisa de pelo menos 2 opções.');
      }
      break;
    }
    case 'vf':
      p.resposta = bruta.resposta !== false;
      break;
    case 'digitar':
      p.aceitas = (Array.isArray(bruta.aceitas) ? bruta.aceitas : []).map((a) => texto(a, LIMITES.digitada)).filter(Boolean).slice(0, 4);
      if (!p.aceitas.length) falha('escreva pelo menos uma resposta aceita.');
      break;
    case 'ordenar':
      p.itens = (Array.isArray(bruta.itens) ? bruta.itens : []).map((i) => texto(i, LIMITES.item)).filter(Boolean).slice(0, 4);
      if (p.itens.length < 3) falha('precisa de 3 ou 4 itens.');
      break;
    case 'deslizar': {
      p.min = numero(bruta.min);
      p.max = numero(bruta.max);
      p.certo = numero(bruta.certo);
      p.passo = numero(bruta.passo) > 0 ? numero(bruta.passo) : 1;
      p.margem = MARGENS[bruta.margem] ? bruta.margem : 'media';
      p.unidade = texto(bruta.unidade, 20);
      if (![p.min, p.max, p.certo].every(Number.isFinite)) falha('preencha o mínimo, o máximo e o número certo.');
      else if (p.min >= p.max) falha('o mínimo precisa ser menor que o máximo.');
      else if (p.certo < p.min || p.certo > p.max) falha('o número certo precisa ficar entre o mínimo e o máximo.');
      else if ((p.max - p.min) / p.passo > 10000) falha('o passo é pequeno demais para esse intervalo.');
      break;
    }
    default:
  }
  return { pergunta: p, erros };
}

/** Limpa e confere um quiz inteiro. Devolve { quiz, erros }. */
export function validarQuiz(bruto) {
  const erros = [];
  const quiz = {
    titulo: texto(bruto?.titulo, LIMITES.titulo),
    descricao: texto(bruto?.descricao, LIMITES.descricao),
    emoji: texto(bruto?.emoji, 16) || '🎉',
    perguntas: [],
  };
  // Quiz de mistura: além das próprias perguntas, sorteia as dos outros temas (Conhecimentos gerais).
  if (bruto?.mistura === true) quiz.mistura = true;
  if (!quiz.titulo) erros.push('Dê um nome ao quiz.');
  const lista = Array.isArray(bruto?.perguntas) ? bruto.perguntas.slice(0, 100) : [];
  lista.forEach((b, i) => {
    const r = validarPergunta(b, i + 1);
    erros.push(...r.erros);
    if (r.pergunta) quiz.perguntas.push(r.pergunta);
  });
  if (!quiz.perguntas.some((p) => p.tipo !== 'slide')) erros.push('Adicione pelo menos uma pergunta.');
  return { quiz, erros };
}
