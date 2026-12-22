// Gera dist/Instalar Quiz do Saldanha.exe: um único programa com o Node.js e o jogo dentro.
// Uso (no Windows, com Node.js 25.5 ou mais novo): npm run construir
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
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

// A versão leva um resumo do conteúdo: assim o jogo instalado sabe quando precisa se atualizar.
const resumo = createHash('sha256');
for (const c of arquivos) resumo.update(c).update(readFileSync(join(RAIZ, c)));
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
console.log(`${arquivos.length} arquivos do jogo, versão ${readFileSync(arquivoVersao, 'utf8')}`);
console.log(`${relative(RAIZ, SAIDA)} (${(statSync(SAIDA).size / 1048576).toFixed(1)} MB)`);
