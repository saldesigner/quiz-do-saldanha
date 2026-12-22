// Gera dist/Instalar Quiz do Saldanha.exe: um único programa com o Node.js e o jogo dentro.
// Uso (no Windows, com Node.js 25.5 ou mais novo): npm run construir
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync, rmSync, openSync, readSync, writeSync, closeSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(RAIZ, 'dist');
const SAIDA = join(DIST, 'Instalar Quiz do Saldanha.exe');

// O que o jogo precisa para rodar (sem testes, sem imagens enviadas e sem a lixeira).
const INCLUIR = ['servidor.js', 'package.json', 'LICENSE', 'README.md', 'lib', 'publico', 'vendor', 'quizzes'];
const IGNORAR = /(^|\/)(lixeira|\.DS_Store|Thumbs\.db)(\/|$)/;

function listar(caminho) {
  const completo = join(RAIZ, caminho);
  if (statSync(completo).isFile()) return [caminho];
  return readdirSync(completo).flatMap((nome) => listar(`${caminho}/${nome}`));
}

const arquivos = INCLUIR.flatMap(listar).filter((c) => !IGNORAR.test(c)).sort();
const assets = Object.fromEntries(arquivos.map((c) => [`app/${c}`, join(RAIZ, c)]));
assets['icone.ico'] = join(RAIZ, 'instalador', 'icone.ico');
assets['bandeja.ps1'] = join(RAIZ, 'instalador', 'bandeja.ps1');

// A versão leva um resumo do conteúdo: assim o jogo instalado sabe quando precisa se atualizar.
const resumo = createHash('sha256');
for (const c of [...arquivos, 'instalador/bandeja.ps1', 'instalador/principal.cjs']) resumo.update(c).update(readFileSync(join(RAIZ, c)));
const { version } = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8'));
mkdirSync(DIST, { recursive: true });
const arquivoVersao = join(DIST, 'versao.txt');
writeFileSync(arquivoVersao, `${version}+${resumo.digest('hex').slice(0, 12)}`);
assets.versao = arquivoVersao;

const config = join(DIST, 'sea.json');
writeFileSync(config, JSON.stringify({
  main: join(RAIZ, 'instalador', 'principal.cjs'),
  output: SAIDA,
  disableExperimentalSEAWarning: true,
  useCodeCache: false,
  useSnapshot: false,
  assets,
}, null, 2));

rmSync(SAIDA, { force: true });
execFileSync(process.execPath, ['--build-sea', config], { stdio: 'inherit' });
virarProgramaDeJanela(SAIDA);

/**
 * Marca o .exe como programa de janela (subsistema "Windows GUI") em vez de programa de terminal.
 * Assim o Windows não abre a janela preta: o jogo aparece só no navegador e no ícone do relógio.
 */
function virarProgramaDeJanela(arquivo) {
  const fd = openSync(arquivo, 'r+');
  try {
    const ler = (posicao, tamanho) => { const b = Buffer.alloc(tamanho); readSync(fd, b, 0, tamanho, posicao); return b; };
    const pe = ler(0x3c, 4).readUInt32LE(0);
    if (ler(pe, 4).toString('latin1') !== 'PE\0\0') throw new Error('o .exe gerado não parece um programa do Windows');
    const opcional = pe + 24;
    if (![0x10b, 0x20b].includes(ler(opcional, 2).readUInt16LE(0))) throw new Error('cabeçalho do .exe desconhecido');
    const subsistema = opcional + 68;
    if (ler(subsistema, 2).readUInt16LE(0) !== 3) throw new Error('o .exe gerado não é um programa de terminal');
    const janela = Buffer.alloc(2); janela.writeUInt16LE(2, 0);
    writeSync(fd, janela, 0, 2, subsistema);
  } finally {
    closeSync(fd);
  }
}
console.log(`${arquivos.length} arquivos do jogo, versão ${readFileSync(arquivoVersao, 'utf8')}`);
console.log(`${relative(RAIZ, SAIDA)} (${(statSync(SAIDA).size / 1048576).toFixed(1)} MB)`);
