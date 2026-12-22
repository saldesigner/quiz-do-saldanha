// Motor da partida: guarda o estado, aplica as regras e monta o que cada tela pode ver.
// Não conhece rede: recebe ações e avisa quando algo mudou por aoMudar().

import { randomBytes } from 'node:crypto';
import { conferir, normalizar, PONTOS_BASE } from './pontos.js';

export const MODOS = ['classico', 'equipes'];
export const TIPOS_COM_CERTO = ['quiz', 'vf', 'digitar', 'ordenar', 'deslizar'];
export const QUANTIDADES = [0, 10, 15, 20, 30];
const NOMES_DE_EQUIPE = ['Pipoca', 'Brigadeiro', 'Paçoca', 'Coxinha', 'Pamonha', 'Cocada'];
const MAX_JOGADORES = 60;
const TOLERANCIA_MS = 400;

const PADRAO = {
  mostrarNoCelular: true,
  embaralharPerguntas: false,
  embaralharRespostas: true,
  automatico: false,
  apelidoSorteado: false,
  conversa: true,
  quantidade: 15,
};

const id = (bytes = 4) => randomBytes(bytes).toString('hex');

function embaralhar(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Erro com mensagem que pode ser mostrada para quem está jogando. */
export class Aviso extends Error {}

/** A resposta certa escrita por extenso, para mostrar depois da pergunta. */
export function textoDaRespostaCerta(p) {
  switch (p.tipo) {
    case 'quiz': return p.opcoes.filter((o) => o.certa).map((o) => o.texto).join(', ');
    case 'vf': return p.resposta ? 'Verdadeiro' : 'Falso';
    case 'digitar': return p.aceitas[0];
    case 'ordenar': return p.itens.join(' → ');
    case 'deslizar': return `${String(p.certo).replace('.', ',')}${p.unidade ? ` ${p.unidade}` : ''}`;
    default: return null;
  }
}

export class Partida {
  constructor({ pin, quiz, modo, opcoes, aoMudar = () => {}, agora = Date.now }) {
    this.pin = pin;
    this.chave = id(16);
    this.jogadores = [];
    this.trancada = false;
    this.aoMudar = aoMudar;
    this.agora = agora;
    this.preparar({ quiz, modo, opcoes });
  }

  /** Volta para a sala de espera com um quiz (novo ou o mesmo), mantendo quem já entrou. */
  preparar({ quiz, modo, opcoes }) {
    this.pararRelogio();
    if (!MODOS.includes(modo)) throw new Aviso('Modo de jogo desconhecido.');
    this.quiz = quiz;
    this.modo = modo;
    this.opcoes = { ...PADRAO, ...this.opcoes };
    this.configurarOpcoes(opcoes ?? {});
    this.fase = 'sala';
    this.indice = -1;
    this.perguntas = [];
    this.historico = [];
    this.colocacaoAnterior = new Map();
    this.jogadores = this.jogadores.filter((j) => j.conectado);
    for (const j of this.jogadores) this.zerar(j);
    if (modo !== 'equipes') this.equipes = [];
    else if (!this.equipes?.length) {
      this.equipes = [];
      this.adicionarEquipe();
      this.adicionarEquipe();
    }
    for (const e of this.equipes) e.pontos = 0;
    for (const j of this.jogadores) {
      if (modo !== 'equipes') j.equipe = null;
      else if (!this.equipes.some((e) => e.id === j.equipe)) j.equipe = this.menorEquipe();
    }
    this.aoMudar();
  }

  configurarOpcoes(opcoes) {
    for (const chave of Object.keys(PADRAO)) {
      if (chave === 'quantidade') {
        if (QUANTIDADES.includes(opcoes.quantidade)) this.opcoes.quantidade = opcoes.quantidade;
      } else if (typeof opcoes[chave] === 'boolean') {
        this.opcoes[chave] = opcoes[chave];
      }
    }
  }

  zerar(j) {
    Object.assign(j, { pontos: 0, sequencia: 0, acertos: 0, resposta: null, ganho: null, base: null });
  }

  // ---------- quem joga ----------

  get conectados() {
    return this.jogadores.filter((j) => j.conectado);
  }

  entrar({ nome, avatar }) {
    if (this.trancada) throw new Aviso('A entrada está trancada. Peça para o anfitrião liberar.');
    if (this.jogadores.length >= MAX_JOGADORES) throw new Aviso('A sala está cheia.');
    nome = String(nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 18);
    if (!nome) throw new Aviso('Escreva um nome para entrar.');
    if (this.jogadores.some((j) => normalizar(j.nome) === normalizar(nome))) {
      throw new Aviso('Já tem alguém com esse nome. Tente outro.');
    }
    const j = { id: id(), token: id(16), nome, avatar: limparAvatar(avatar), conectado: true, equipe: null };
    this.zerar(j);
    if (this.modo === 'equipes') j.equipe = this.menorEquipe();
    this.jogadores.push(j);
    this.aoMudar();
    return j;
  }

  voltar(token) {
    const j = this.jogadores.find((x) => x.token === token);
    if (!j) return null;
    j.conectado = true;
    this.aoMudar();
    return j;
  }

  sair(j) {
    j.conectado = false;
    this.aoMudar();
    this.fecharSeTodosResponderam();
  }

  remover(idJogador) {
    const j = this.jogadores.find((x) => x.id === idJogador);
    if (!j) return null;
    this.jogadores = this.jogadores.filter((x) => x !== j);
    this.aoMudar();
    this.fecharSeTodosResponderam();
    return j;
  }

  trocarAvatar(j, avatar) {
    if (this.fase !== 'sala') return;
    j.avatar = limparAvatar(avatar);
    this.aoMudar();
  }

  // ---------- equipes ----------

  menorEquipe() {
    const tamanho = (e) => this.jogadores.filter((j) => j.equipe === e.id).length;
    return [...this.equipes].sort((a, b) => tamanho(a) - tamanho(b))[0]?.id ?? null;
  }

  adicionarEquipe() {
    if (this.equipes.length >= 6) return;
    const nome = NOMES_DE_EQUIPE.find((n) => !this.equipes.some((e) => e.nome === n)) ?? `Equipe ${this.equipes.length + 1}`;
    this.equipes.push({ id: id(), nome, pontos: 0 });
    this.aoMudar();
  }

  removerEquipe(idEquipe) {
    if (this.fase !== 'sala' || this.equipes.length <= 2) return;
    this.equipes = this.equipes.filter((e) => e.id !== idEquipe);
    for (const j of this.jogadores) if (j.equipe === idEquipe) j.equipe = this.menorEquipe();
    this.aoMudar();
  }

  renomearEquipe(idEquipe, nome) {
    const e = this.equipes.find((x) => x.id === idEquipe);
    nome = String(nome ?? '').trim().slice(0, 18);
    if (e && nome) e.nome = nome;
    this.aoMudar();
  }

  escolherEquipe(j, idEquipe) {
    if (this.fase !== 'sala' || !this.equipes.some((e) => e.id === idEquipe)) return;
    j.equipe = idEquipe;
    this.aoMudar();
  }

  // ---------- andamento ----------

  configurar(opcoes) {
    this.configurarOpcoes(opcoes);
    // Ligar o automático no meio de uma tela parada precisa pôr o relógio para andar.
    if (this.opcoes.automatico && !this.prazo) this.agendarAutomatico();
    this.aoMudar();
  }

  trancar(valor) {
    this.trancada = Boolean(valor);
    this.aoMudar();
  }

  /** Escolhe as perguntas da rodada: todas, ou um sorteio mantendo a ordem do quiz (que pode ir do fácil ao difícil). */
  escolherPerguntas() {
    const todas = this.quiz.perguntas.map((p, i) => ({ p, i }));
    const quantas = this.opcoes.quantidade;
    const valendo = todas.filter(({ p }) => p.tipo !== 'slide');
    let escolhidas = todas;
    if (quantas && valendo.length > quantas) {
      const sorteadas = new Set(embaralhar(valendo).slice(0, quantas).map(({ i }) => i));
      escolhidas = todas.filter(({ p, i }) => sorteadas.has(i) || (p.tipo === 'slide' && i === 0));
    }
    const temSlide = escolhidas.some(({ p }) => p.tipo === 'slide');
    if (this.opcoes.embaralharPerguntas && !temSlide) escolhidas = embaralhar(escolhidas);
    return escolhidas.map(({ p }) => p);
  }

  iniciar() {
    if (this.fase !== 'sala') return;
    if (!this.conectados.length) throw new Aviso('Espere pelo menos uma pessoa entrar.');
    this.perguntas = this.escolherPerguntas().map((p) => this.prepararPergunta(p));
    this.proxima();
  }

  prepararPergunta(original) {
    const p = structuredClone(original);
    if (p.tipo === 'quiz' && this.opcoes.embaralharRespostas) p.opcoes = embaralhar(p.opcoes);
    if (p.tipo === 'ordenar') {
      p.embaralhados = embaralhar(p.itens);
      // Uma ordem já certa entregaria a resposta.
      if (p.embaralhados.every((t, i) => t === p.itens[i])) p.embaralhados.push(p.embaralhados.shift());
    }
    return p;
  }

  get pergunta() {
    return this.perguntas[this.indice];
  }

  /** Esta pergunta vale pontos? */
  get valendo() {
    const p = this.pergunta;
    return Boolean(p) && TIPOS_COM_CERTO.includes(p.tipo) && p.pontos !== 0;
  }

  get ultima() {
    return this.indice >= this.perguntas.length - 1;
  }

  mudarFase(fase, ms = null, aoFim = null) {
    this.pararRelogio();
    this.fase = fase;
    this.inicioFase = this.agora();
    this.duracaoFase = ms;
    if (ms != null) this.agendar(ms, aoFim);
    else this.agendarAutomatico();
    this.aoMudar();
  }

  agendar(ms, aoFim) {
    this.pararRelogio();
    this.prazo = setTimeout(() => {
      this.prazo = null;
      aoFim();
    }, ms);
    // O relógio da pergunta não deve, sozinho, manter o programa aberto.
    this.prazo.unref?.();
  }

  agendarAutomatico() {
    const espera = { resultado: 9000, placar: 5000, slide: 10000 }[this.fase];
    if (this.opcoes.automatico && espera) this.agendar(espera, () => this.avancar());
  }

  pararRelogio() {
    clearTimeout(this.prazo);
    this.prazo = null;
  }

  proxima() {
    if (this.ultima) return this.encerrar();
    this.colocacaoAnterior = new Map(this.classificacao().map((c, i) => [c.id, i]));
    this.indice++;
    const p = this.pergunta;
    for (const j of this.jogadores) {
      j.resposta = null;
      j.ganho = null;
      j.base = { pontos: j.pontos, sequencia: j.sequencia, acertos: j.acertos };
    }
    for (const e of this.equipes) e.base = e.pontos;
    this.aceitasNaHora = [];
    if (p.tipo === 'enquete' && p.jogadores) p.opcoes = this.conectados.map((j) => ({ texto: j.nome, avatar: j.avatar }));
    if (p.tipo === 'slide') return this.mudarFase('slide');
    this.mudarFase('pronto', 2600, () => this.abrirLeitura());
    return undefined;
  }

  abrirLeitura() {
    const conversa = this.modo === 'equipes' && this.opcoes.conversa
      ? Math.min(20, Math.max(5, Math.round(this.pergunta.tempo / 3))) * 1000 : 0;
    const leitura = Math.min(7000, 2200 + this.pergunta.texto.length * 45);
    this.mudarFase('leitura', Math.max(leitura, conversa), () => this.abrirRespostas());
  }

  abrirRespostas() {
    this.mudarFase('resposta', this.pergunta.tempo * 1000, () => {
      // Uma folga curta para respostas que saíram do celular no último instante.
      this.agendar(TOLERANCIA_MS, () => this.fechar());
    });
  }

  responder(j, valor) {
    if (this.fase !== 'resposta' || j.resposta) return;
    const limpo = this.lerResposta(valor);
    if (limpo === undefined) return;
    j.resposta = { valor: limpo, ms: this.agora() - this.inicioFase };
    this.aoMudar();
    this.fecharSeTodosResponderam();
  }

  lerResposta(valor) {
    const p = this.pergunta;
    const indices = (total, max) => {
      if (!Array.isArray(valor)) return undefined;
      const unicos = [...new Set(valor)];
      const validos = unicos.every((i) => Number.isInteger(i) && i >= 0 && i < total);
      return validos && unicos.length && unicos.length <= max ? unicos : undefined;
    };
    switch (p.tipo) {
      case 'quiz':
        return indices(p.opcoes.length, p.opcoes.filter((o) => o.certa).length > 1 ? p.opcoes.length : 1);
      case 'enquete':
        return indices(p.opcoes.length, 1);
      case 'ordenar': {
        const ordem = indices(p.itens.length, p.itens.length);
        return ordem?.length === p.itens.length ? ordem : undefined;
      }
      case 'vf':
        return typeof valor === 'boolean' ? valor : undefined;
      case 'deslizar':
        return typeof valor === 'number' && valor >= p.min && valor <= p.max ? valor : undefined;
      case 'digitar':
      case 'nuvem': {
        const texto = typeof valor === 'string' ? valor.replace(/\s+/g, ' ').trim().slice(0, 30) : '';
        return texto || undefined;
      }
      default:
        return undefined;
    }
  }

  respondeu(j) {
    return Boolean(j.resposta);
  }

  fecharSeTodosResponderam() {
    if (this.fase !== 'resposta' || !this.conectados.length) return;
    if (this.conectados.every((j) => this.respondeu(j))) this.fechar();
  }

  fechar() {
    if (this.fase !== 'resposta') return;
    this.apurar();
    this.mudarFase('resultado');
  }

  /** Calcula os ganhos a partir do estado de antes da pergunta; pode rodar de novo sem somar duas vezes. */
  apurar() {
    const p = this.pergunta;
    const tempoMs = p.tempo * 1000;
    const maximo = PONTOS_BASE * (p.pontos ?? 1);
    for (const j of this.jogadores) {
      const base = j.base ?? { pontos: 0, sequencia: 0, acertos: 0 };
      Object.assign(j, base);
      const r = j.resposta;
      const ganho = { respondeu: Boolean(r), certo: false, pontos: 0 };
      if (r && TIPOS_COM_CERTO.includes(p.tipo)) {
        const aceitaNaHora = p.tipo === 'digitar' && this.aceitasNaHora.includes(normalizar(r.valor));
        const alvo = aceitaNaHora ? { ...p, aceitas: [r.valor] } : p;
        const { certo, fracao } = conferir(alvo, r.valor, r.ms, tempoMs);
        ganho.certo = certo;
        if (certo && this.valendo) ganho.pontos = Math.round(maximo * fracao);
      }
      if (this.valendo) {
        j.sequencia = ganho.certo ? base.sequencia + 1 : 0;
        if (ganho.certo) j.acertos++;
      }
      j.pontos = base.pontos + ganho.pontos;
      j.ganho = ganho;
    }
    for (const e of this.equipes) {
      const membros = this.jogadores.filter((j) => j.equipe === e.id && (j.conectado || j.resposta));
      const soma = membros.reduce((t, j) => t + j.ganho.pontos, 0);
      e.ganho = membros.length ? Math.round(soma / membros.length) : 0;
      e.pontos = (e.base ?? 0) + e.ganho;
    }
    if (this.valendo) {
      const responderam = this.jogadores.filter((j) => j.resposta);
      this.historico[this.indice] = {
        texto: p.texto,
        certos: responderam.filter((j) => j.ganho.certo).length,
        total: this.jogadores.filter((j) => j.conectado || j.resposta).length,
      };
    }
  }

  /** O anfitrião aceita uma resposta digitada que não estava na lista. */
  aceitar(texto) {
    if (this.fase !== 'resultado' || this.pergunta.tipo !== 'digitar') return;
    const chave = normalizar(texto);
    if (this.aceitasNaHora.includes(chave)) return;
    this.aceitasNaHora.push(chave);
    this.apurar();
    this.aoMudar();
  }

  avancar() {
    switch (this.fase) {
      case 'sala': return this.iniciar();
      case 'pronto': return this.abrirLeitura();
      case 'leitura': return this.abrirRespostas();
      case 'resposta': return this.fechar();
      case 'resultado':
        if (this.ultima || !this.valendo) return this.proxima();
        return this.mudarFase('placar');
      case 'placar':
      case 'slide': return this.proxima();
      default: return undefined;
    }
  }

  encerrar() {
    if (['sala', 'podio'].includes(this.fase)) return;
    if (this.fase === 'resposta') this.apurar();
    this.mudarFase('podio');
  }

  // ---------- classificação ----------

  classificacao() {
    if (this.modo === 'equipes') {
      return this.equipes
        .map((e) => ({
          id: e.id, nome: e.nome, pontos: e.pontos, ganho: e.ganho ?? 0,
          avatares: this.jogadores.filter((j) => j.equipe === e.id).map((j) => j.avatar).slice(0, 5),
          vazia: !this.jogadores.some((j) => j.equipe === e.id),
        }))
        .filter((e) => !e.vazia)
        .sort((a, b) => b.pontos - a.pontos);
    }
    return this.jogadores
      .map((j) => ({
        id: j.id, nome: j.nome, avatares: [j.avatar], acertos: j.acertos, sequencia: j.sequencia,
        pontos: j.pontos, ganho: j.ganho ? j.ganho.pontos : 0,
      }))
      .sort((a, b) => b.pontos - a.pontos || b.acertos - a.acertos);
  }

  /** Empates dividem a mesma posição. */
  comPosicao(linhas = this.classificacao()) {
    let posicao = 0;
    return linhas.map((l, i) => {
      if (i === 0 || l.pontos !== linhas[i - 1].pontos) posicao = i + 1;
      return { ...l, posicao };
    });
  }

  // ---------- o que cada tela vê ----------

  restante() {
    if (this.duracaoFase == null) return null;
    return Math.max(0, this.duracaoFase - (this.agora() - this.inicioFase));
  }

  verPergunta() {
    const p = this.pergunta;
    if (!p) return null;
    const v = {
      numero: this.indice + 1, total: this.perguntas.length, tipo: p.tipo, texto: p.texto, corpo: p.corpo, tema: p.tema,
      emoji: p.tipo === 'slide' ? p.emoji : undefined, imagem: p.imagem, tempo: p.tempo, pontos: p.pontos ?? 1, valendo: this.valendo,
    };
    if (p.tipo === 'quiz') v.multipla = p.opcoes.filter((o) => o.certa).length > 1;
    if (['quiz', 'enquete'].includes(p.tipo)) v.opcoes = p.opcoes.map((o) => ({ texto: o.texto, avatar: o.avatar }));
    if (p.tipo === 'ordenar') v.opcoes = p.embaralhados.map((texto) => ({ texto }));
    if (p.tipo === 'deslizar') Object.assign(v, { min: p.min, max: p.max, passo: p.passo, unidade: p.unidade });
    return v;
  }

  /** O que se aprende com a pergunta: a resposta certa, a explicação e a fonte. */
  verAprendizado() {
    const p = this.pergunta;
    const a = { certa: textoDaRespostaCerta(p), explicacao: p.explicacao, fonte: p.fonte };
    return a.certa || a.explicacao || a.fonte ? a : null;
  }

  verResultado() {
    const p = this.pergunta;
    const respostas = this.jogadores.filter((j) => j.resposta).map((j) => ({ j, valor: j.resposta.valor }));
    const r = { responderam: respostas.length, aprendizado: this.verAprendizado() };
    if (TIPOS_COM_CERTO.includes(p.tipo)) r.acertaram = respostas.filter(({ j }) => j.ganho?.certo).length;
    switch (p.tipo) {
      case 'quiz':
      case 'enquete':
        r.votos = p.opcoes.map((_, i) => respostas.filter(({ valor }) => valor.includes(i)).length);
        if (p.tipo === 'quiz') r.certas = p.opcoes.map((o) => Boolean(o.certa));
        break;
      case 'vf':
        r.votos = [true, false].map((x) => respostas.filter(({ valor }) => valor === x).length);
        r.certas = [p.resposta, !p.resposta];
        break;
      case 'ordenar':
        r.ordem = p.itens;
        break;
      case 'deslizar':
        r.certo = p.certo;
        r.palpites = respostas.map(({ j, valor }) => ({ valor, nome: j.nome, avatar: j.avatar, certo: j.ganho.certo }));
        break;
      default: {
        const grupos = new Map();
        for (const { j, valor } of respostas) {
          const g = grupos.get(normalizar(valor)) ?? { texto: valor, votos: 0, certo: Boolean(j.ganho?.certo) };
          g.votos++;
          grupos.set(normalizar(valor), g);
        }
        r.textos = [...grupos.values()].sort((a, b) => b.votos - a.votos);
        if (p.tipo === 'digitar') r.aceita = p.aceitas[0];
      }
    }
    return r;
  }

  resumo() {
    const jogadas = this.historico.filter((h) => h && h.total);
    if (!jogadas.length) return null;
    const taxa = (h) => h.certos / h.total;
    const dificil = jogadas.reduce((a, b) => (taxa(b) < taxa(a) ? b : a));
    const certos = jogadas.reduce((t, h) => t + h.certos, 0);
    const total = jogadas.reduce((t, h) => t + h.total, 0);
    return { dificil: { texto: dificil.texto, certos: dificil.certos, total: dificil.total }, acerto: Math.round((certos / total) * 100), valendo: jogadas.length };
  }

  base() {
    return {
      fase: this.fase, modo: this.modo, restante: this.restante(), duracao: this.duracaoFase,
      quiz: { id: this.quiz.id, titulo: this.quiz.titulo, emoji: this.quiz.emoji, total: this.quiz.perguntas.length },
    };
  }

  vistaAnfitriao() {
    const v = {
      ...this.base(), pin: this.pin, trancada: this.trancada, opcoes: this.opcoes, ultima: this.ultima,
      equipes: this.equipes.map(({ id: i, nome }) => ({ id: i, nome })),
      jogadores: this.jogadores.map((j) => ({
        id: j.id, nome: j.nome, avatar: j.avatar, conectado: j.conectado, equipe: j.equipe, respondeu: this.respondeu(j),
      })),
    };
    if (!['sala', 'podio'].includes(this.fase)) v.pergunta = this.verPergunta();
    if (this.fase === 'resultado') v.resultado = this.verResultado();
    if (this.fase === 'placar') {
      v.placar = this.comPosicao().map((l, i) => {
        const antes = this.colocacaoAnterior.get(l.id);
        return { ...l, subiu: antes == null ? 0 : antes - i };
      });
    }
    if (this.fase === 'podio') Object.assign(v, { placar: this.comPosicao(), resumo: this.resumo() });
    return v;
  }

  vistaJogador(j) {
    const v = {
      ...this.base(),
      eu: { id: j.id, nome: j.nome, avatar: j.avatar, equipe: j.equipe, pontos: j.pontos, sequencia: j.sequencia, acertos: j.acertos },
    };
    if (this.modo === 'equipes') {
      v.equipes = this.equipes.map((e) => ({ id: e.id, nome: e.nome, pessoas: this.jogadores.filter((x) => x.equipe === e.id).map((x) => x.nome) }));
    }
    if (!['sala', 'podio'].includes(this.fase)) {
      v.pergunta = this.verPergunta();
      // Listas de texto sempre aparecem no celular quando sem elas não dá para responder.
      const precisaDoTexto = ['ordenar', 'enquete'].includes(v.pergunta.tipo);
      if (!this.opcoes.mostrarNoCelular) {
        delete v.pergunta.texto;
        delete v.pergunta.imagem;
        delete v.pergunta.emoji;
        if (!precisaDoTexto) v.pergunta.opcoes = v.pergunta.opcoes?.map(() => ({}));
      }
      // As opções só chegam quando as respostas abrem, para ninguém espiar antes.
      if (['pronto', 'leitura'].includes(this.fase)) delete v.pergunta.opcoes;
      if (this.fase === 'pronto') delete v.pergunta.texto;
      v.respondi = Boolean(j.resposta);
    }
    if (['resultado', 'placar'].includes(this.fase)) {
      v.ganho = j.ganho ?? { respondeu: false, certo: false, pontos: 0 };
      if (this.modo === 'equipes') v.ganhoEquipe = this.equipes.find((e) => e.id === j.equipe)?.ganho ?? 0;
      if (this.fase === 'resultado') v.aprendizado = this.verAprendizado();
    }
    if (['resultado', 'placar', 'podio'].includes(this.fase)) {
      const linhas = this.comPosicao();
      const eu = linhas.findIndex((l) => l.id === (this.modo === 'equipes' ? j.equipe : j.id));
      if (eu >= 0) {
        v.posicao = linhas[eu].posicao;
        v.participantes = linhas.length;
        v.total = linhas[eu].pontos;
        if (this.modo === 'equipes') v.nomeEquipe = linhas[eu].nome;
        const acima = linhas.slice(0, eu).reverse().find((l) => l.pontos > linhas[eu].pontos);
        if (acima) v.acima = { nome: acima.nome, diferenca: acima.pontos - linhas[eu].pontos };
      }
    }
    return v;
  }
}

const TOTAL_BONECOS = 48; // desenhos em publico/bonecos (ferramentas/bonecos.mjs)

export function limparAvatar(avatar) {
  const n = Number(avatar?.boneco);
  if (Number.isInteger(n) && n >= 0 && n < TOTAL_BONECOS) return { boneco: n };
  // Celular com o modelo antigo (boneco montado por partes): escolhe sempre o mesmo boneco para as mesmas partes.
  const partes = ['pele', 'cabelo', 'corCabelo', 'roupa', 'detalhe'].map((p) => Math.abs(Math.trunc(Number(avatar?.[p]) || 0)) % 100);
  return { boneco: partes.reduce((soma, v) => (soma * 31 + v) % 100003, 7) % TOTAL_BONECOS };
}
