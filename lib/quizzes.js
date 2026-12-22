// Guarda cada quiz como um arquivo .json na pasta quizzes/. Apagar move o arquivo para quizzes/lixeira/.

import { readdir, readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { validarQuiz } from '../publico/js/regras-quiz.js';

const ID_VALIDO = /^[a-z0-9][a-z0-9-]{0,59}$/;

export function criarAcervo(pasta) {
  const caminho = (id) => {
    if (!ID_VALIDO.test(id)) throw new Error('Nome de quiz inválido.');
    return join(pasta, `${id}.json`);
  };

  async function ler(id) {
    const bruto = JSON.parse(await readFile(caminho(id), 'utf8'));
    const { quiz, erros } = validarQuiz(bruto);
    return { id, ...quiz, ordem: bruto.ordem ?? 999, problemas: erros };
  }

  async function listar() {
    await mkdir(pasta, { recursive: true });
    const arquivos = (await readdir(pasta)).filter((f) => f.endsWith('.json'));
    const quizzes = [];
    for (const arquivo of arquivos) {
      const id = arquivo.slice(0, -5);
      if (!ID_VALIDO.test(id)) continue;
      try {
        quizzes.push(await ler(id));
      } catch (erro) {
        quizzes.push({ id, titulo: arquivo, perguntas: [], ordem: 9999, problemas: [`Arquivo com defeito: ${erro.message}`] });
      }
    }
    return quizzes.sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo, 'pt-BR'));
  }

  function criarId(titulo, existentes) {
    const base = titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'quiz';
    let id = base;
    for (let n = 2; existentes.includes(id); n++) id = `${base}-${n}`;
    return id;
  }

  async function salvar(id, bruto) {
    const { quiz, erros } = validarQuiz(bruto);
    if (erros.length) return { erros };
    if (!id) id = criarId(quiz.titulo, (await listar()).map((q) => q.id));
    let ordem = 500;
    try {
      ordem = JSON.parse(await readFile(caminho(id), 'utf8')).ordem ?? ordem;
    } catch { /* quiz novo */ }
    await writeFile(caminho(id), `${JSON.stringify({ ...quiz, ordem }, null, 2)}\n`, 'utf8');
    return { id };
  }

  async function apagar(id) {
    await mkdir(join(pasta, 'lixeira'), { recursive: true });
    await rename(caminho(id), join(pasta, 'lixeira', `${id}-${Date.now()}.json`));
  }

  /** Perguntas de um quiz de mistura: as dele e as que valem pontos de todos os outros temas, já embaralhadas. */
  async function misturar(quiz) {
    const todos = (await listar()).filter((q) => q.id !== quiz.id && !q.mistura && !q.problemas.length);
    return { ...quiz, perguntas: juntarPerguntas(quiz, todos) };
  }

  return { listar, ler, salvar, apagar, misturar };
}

const TIPOS_QUE_VALEM = ['quiz', 'vf', 'digitar', 'ordenar', 'deslizar'];

/** Junta as perguntas que valem pontos, marcando de qual tema cada uma veio, em ordem sorteada. */
export function juntarPerguntas(base, outros, sortear = Math.random) {
  const lista = [];
  for (const q of [base, ...outros]) {
    for (const p of q.perguntas) if (TIPOS_QUE_VALEM.includes(p.tipo) && p.pontos !== 0) lista.push({ ...p, tema: q.titulo });
  }
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(sortear() * (i + 1));
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
}
