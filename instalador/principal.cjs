// Programa único do Quiz do Saldanha (Windows). O Node.js e o jogo vão dentro do próprio .exe.
//
// - Aberto de qualquer lugar (por exemplo, da pasta Downloads): instala o jogo na pasta do usuário,
//   cria os atalhos na área de trabalho e no menu Iniciar, registra em "Aplicativos instalados"
//   e abre o jogo.
// - Aberto pelo atalho: abre o jogo.
// - Com --desinstalar (atalho do menu Iniciar ou "Aplicativos instalados"): tira tudo do computador.
//
// Para testes, estas variáveis trocam os lugares de verdade por pastas de teste:
// QUIZ_PASTA_INSTALACAO, QUIZ_AREA_DE_TRABALHO, QUIZ_MENU_INICIAR, QUIZ_DOCUMENTOS,
// QUIZ_SEM_REGISTRO=1, QUIZ_SEM_DIALOGO=1 (responde "sim"), QUIZ_NAO_ABRIR=1 e QUIZ_SEM_NAVEGADOR=1.

const sea = require('node:sea');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

const NOME = 'Quiz do Saldanha';
const CHAVE_REGISTRO = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\QuizDoSaldanha';
const env = process.env;
const PASTA = env.QUIZ_PASTA_INSTALACAO || path.join(env.LOCALAPPDATA || path.join(env.USERPROFILE || '.', 'AppData', 'Local'), 'Programs', NOME);
const EXE = path.join(PASTA, `${NOME}.exe`);
const APP = path.join(PASTA, 'app');
const ICONE = path.join(PASTA, 'icone.ico');
const ORIGINAIS = path.join(APP, 'quizzes-originais.json');
const VERSAO = Buffer.from(sea.getAsset('versao')).toString('utf8');

process.title = NOME;
const args = process.argv.slice(2);
const mesmoArquivo = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const hash = (dados) => crypto.createHash('sha256').update(dados).digest('hex');

function powershell(script) {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || 'PowerShell falhou').trim());
  return r.stdout.trim();
}
const ps = (texto) => `'${String(texto).replace(/'/g, "''")}'`;

/** Caixa de mensagem do Windows. Devolve true para Sim/OK. */
function avisar(texto, pergunta = false) {
  if (env.QUIZ_SEM_DIALOGO === '1') {
    console.log(`[aviso] ${texto}`);
    return true;
  }
  try {
    const botoes = pergunta ? 'YesNo' : 'OK';
    const icone = pergunta ? 'Question' : 'Information';
    const r = powershell(`Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show(${ps(texto)}, ${ps(NOME)}, '${botoes}', '${icone}')`);
    return r === 'Yes' || r === 'OK';
  } catch {
    console.log(texto);
    return !pergunta;
  }
}

function pastasDoUsuario() {
  const lidas = (env.QUIZ_AREA_DE_TRABALHO && env.QUIZ_MENU_INICIAR && env.QUIZ_DOCUMENTOS)
    ? {}
    : JSON.parse(powershell("@{ desktop = [Environment]::GetFolderPath('Desktop'); programas = [Environment]::GetFolderPath('Programs'); documentos = [Environment]::GetFolderPath('MyDocuments') } | ConvertTo-Json"));
  return {
    desktop: env.QUIZ_AREA_DE_TRABALHO || lidas.desktop,
    menu: path.join(env.QUIZ_MENU_INICIAR || lidas.programas, NOME),
    documentos: env.QUIZ_DOCUMENTOS || lidas.documentos,
  };
}

// ---------- arquivos do jogo ----------

function lerJson(arquivo, padrao) {
  try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch { return padrao; }
}

/** Escreve os arquivos do jogo. Quizzes que a pessoa editou no editor não são trocados. */
function extrair() {
  for (const parte of ['lib', 'publico', 'vendor', 'testes']) fs.rmSync(path.join(APP, parte), { recursive: true, force: true });
  const originais = lerJson(ORIGINAIS, {});
  for (const chave of sea.getAssetKeys()) {
    if (!chave.startsWith('app/')) continue;
    const relativo = chave.slice(4);
    const destino = path.join(APP, ...relativo.split('/'));
    const dados = Buffer.from(sea.getAsset(chave));
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    if (relativo.startsWith('quizzes/')) {
      if (fs.existsSync(destino)) {
        const atual = hash(fs.readFileSync(destino));
        if (originais[relativo] && atual !== originais[relativo]) continue; // editado pela pessoa: fica como está
      }
      originais[relativo] = hash(dados);
    }
    fs.writeFileSync(destino, dados);
  }
  fs.writeFileSync(ORIGINAIS, JSON.stringify(originais, null, 2));
  fs.writeFileSync(path.join(APP, 'versao.txt'), VERSAO);
}

/** Quizzes criados ou editados pela pessoa (para guardar uma cópia ao desinstalar). */
function quizzesDaPessoa() {
  const pasta = path.join(APP, 'quizzes');
  const originais = lerJson(ORIGINAIS, {});
  let nomes = [];
  try { nomes = fs.readdirSync(pasta).filter((f) => f.endsWith('.json')); } catch { return []; }
  return nomes.filter((f) => originais[`quizzes/${f}`] !== hash(fs.readFileSync(path.join(pasta, f)))).map((f) => path.join(pasta, f));
}

// ---------- instalar ----------

function criarAtalho(arquivo, alvo, argumentos, descricao) {
  powershell(`$s = (New-Object -ComObject WScript.Shell).CreateShortcut(${ps(arquivo)}); $s.TargetPath = ${ps(alvo)}; $s.Arguments = ${ps(argumentos)}; $s.WorkingDirectory = ${ps(PASTA)}; $s.IconLocation = ${ps(`${ICONE},0`)}; $s.Description = ${ps(descricao)}; $s.Save()`);
}

function registrar() {
  if (env.QUIZ_SEM_REGISTRO === '1') return;
  const tamanhoKb = Math.round(fs.statSync(EXE).size / 1024) + 2048;
  const valores = [
    ['DisplayName', 'REG_SZ', NOME], ['DisplayVersion', 'REG_SZ', VERSAO.split('+')[0]], ['Publisher', 'REG_SZ', 'saldesigner'],
    ['DisplayIcon', 'REG_SZ', ICONE], ['InstallLocation', 'REG_SZ', PASTA], ['UninstallString', 'REG_SZ', `"${EXE}" --desinstalar`],
    ['URLInfoAbout', 'REG_SZ', 'https://github.com/saldesigner/quiz-do-saldanha'],
    ['NoModify', 'REG_DWORD', '1'], ['NoRepair', 'REG_DWORD', '1'], ['EstimatedSize', 'REG_DWORD', String(tamanhoKb)],
  ];
  for (const [nome, tipo, valor] of valores) spawnSync('reg.exe', ['add', CHAVE_REGISTRO, '/v', nome, '/t', tipo, '/d', valor, '/f'], { windowsHide: true });
}

function instalar() {
  console.log(`\n  Instalando o ${NOME}...\n`);
  fs.mkdirSync(PASTA, { recursive: true });
  try {
    fs.copyFileSync(process.execPath, EXE);
  } catch (erro) {
    if (['EBUSY', 'EPERM', 'EACCES'].includes(erro.code)) {
      avisar(`O ${NOME} está aberto. Feche a janela do jogo e abra este instalador de novo.`);
      process.exit(1);
    }
    throw erro;
  }
  extrair();
  fs.writeFileSync(ICONE, Buffer.from(sea.getAsset('icone.ico')));
  const { desktop, menu } = pastasDoUsuario();
  fs.mkdirSync(menu, { recursive: true });
  criarAtalho(path.join(desktop, `${NOME}.lnk`), EXE, '', 'Abrir o Quiz do Saldanha');
  criarAtalho(path.join(menu, `${NOME}.lnk`), EXE, '', 'Abrir o Quiz do Saldanha');
  criarAtalho(path.join(menu, `Desinstalar o ${NOME}.lnk`), EXE, '--desinstalar', 'Tirar o Quiz do Saldanha deste computador');
  registrar();
  console.log(`  Pronto! O atalho "${NOME}" está na área de trabalho.\n`);
  if (env.QUIZ_NAO_ABRIR === '1') return;
  // Abre o jogo já instalado, numa janela própria, e fecha o instalador.
  spawn('cmd.exe', ['/c', 'start', '""', `"${EXE}"`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
}

// ---------- desinstalar ----------

function desinstalar() {
  const minhas = quizzesDaPessoa();
  const extra = minhas.length ? `\n\nOs ${minhas.length === 1 ? 'quiz que você criou ou editou vai' : `${minhas.length} quizzes que você criou ou editou vão`} ser guardados na pasta Documentos.` : '';
  if (!avisar(`Tirar o ${NOME} deste computador?${extra}`, true)) return;

  const { desktop, menu, documentos } = pastasDoUsuario();
  let copia = null;
  if (minhas.length) {
    const hoje = new Date();
    const data = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
    copia = path.join(documentos, `Quizzes do Saldanha (cópia ${data})`);
    fs.mkdirSync(copia, { recursive: true });
    for (const f of minhas) fs.copyFileSync(f, path.join(copia, path.basename(f)));
  }
  // Fecha o jogo, se estiver aberto em outra janela.
  spawnSync('taskkill.exe', ['/f', '/fi', `IMAGENAME eq ${NOME}.exe`, '/fi', `PID ne ${process.pid}`], { windowsHide: true });
  fs.rmSync(path.join(desktop, `${NOME}.lnk`), { force: true });
  fs.rmSync(menu, { recursive: true, force: true });
  if (env.QUIZ_SEM_REGISTRO !== '1') spawnSync('reg.exe', ['delete', CHAVE_REGISTRO, '/f'], { windowsHide: true });
  fs.rmSync(APP, { recursive: true, force: true });
  fs.rmSync(ICONE, { force: true });

  avisar(`O ${NOME} foi desinstalado.${copia ? `\n\nSeus quizzes estão em:\n${copia}` : ''}`);
  // Este próprio .exe só pode ser apagado depois de fechar: um cmd espera um pouco e apaga a pasta.
  spawn('cmd.exe', ['/c', `ping -n 3 127.0.0.1 >nul & rmdir /s /q "${PASTA}"`], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref();
}

// ---------- jogar ----------

/** Se o jogo já está aberto, só abre a tela grande de novo em vez de ligar outro servidor. */
function jaAberto() {
  return new Promise((resolver) => {
    const pedido = http.get({ host: '127.0.0.1', port: 3456, path: '/api/info', headers: { host: 'localhost:3456' }, timeout: 800 }, (res) => {
      let corpo = '';
      res.on('data', (c) => { corpo += c; });
      res.on('end', () => { try { resolver(JSON.parse(corpo).porta === 3456); } catch { resolver(false); } });
    });
    pedido.on('timeout', () => pedido.destroy());
    pedido.on('error', () => resolver(false));
  });
}

async function jogar() {
  if (env.QUIZ_SEM_NAVEGADOR !== '1' && await jaAberto()) {
    spawn('cmd.exe', ['/c', 'start', '""', '"http://localhost:3456/anfitriao"'], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
    return;
  }
  let versao = '';
  try { versao = fs.readFileSync(path.join(APP, 'versao.txt'), 'utf8'); } catch {}
  if (versao !== VERSAO) extrair();
  const servidor = path.join(APP, 'servidor.js');
  process.argv = [process.execPath, servidor, ...(env.QUIZ_SEM_NAVEGADOR === '1' ? [] : ['--abrir']), ...args];
  createRequire(servidor)(servidor);
}

// ---------- início ----------

(async () => {
  try {
    if (args.includes('--desinstalar')) desinstalar();
    else if (!mesmoArquivo(process.execPath, EXE)) instalar();
    else await jogar();
  } catch (erro) {
    console.error(erro);
    avisar(`Algo deu errado: ${erro.message}`);
    process.exit(1);
  }
})();
