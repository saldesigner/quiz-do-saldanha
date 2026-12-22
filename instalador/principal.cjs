// Programa único do Quiz do Saldanha (Windows). O Node.js e o jogo vão dentro do próprio .exe,
// que é um programa de janela (sem a janela preta do terminal).
//
// - Aberto de qualquer lugar (por exemplo, da pasta Downloads): instala o jogo na pasta do usuário,
//   cria os atalhos na área de trabalho e no menu Iniciar, registra em "Aplicativos instalados"
//   e abre o jogo.
// - Aberto pelo atalho: liga o jogo, abre a tela grande no navegador e põe o ícone do jogo ao lado
//   do relógio. Pelo ícone dá para abrir a tela grande de novo e desligar o jogo.
// - Com --desinstalar (atalho do menu Iniciar ou "Aplicativos instalados"): tira tudo do computador.
//
// O que o jogo escreveria na tela vai para registro.txt, na pasta do programa.
//
// Para testes, estas variáveis trocam os lugares de verdade por pastas de teste:
// QUIZ_PASTA_INSTALACAO, QUIZ_AREA_DE_TRABALHO, QUIZ_MENU_INICIAR, QUIZ_DOCUMENTOS,
// QUIZ_SEM_REGISTRO=1, QUIZ_SEM_DIALOGO=1 (responde "sim"), QUIZ_NAO_ABRIR=1, QUIZ_SEM_NAVEGADOR=1
// e QUIZ_SEM_BANDEJA=1 (sem o ícone ao lado do relógio). QUIZ_ATUALIZACOES troca o endereço onde o jogo
// procura versões novas (o padrão é a última versão publicada no GitHub).

const sea = require('node:sea');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const util = require('node:util');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

const NOME = 'Quiz do Saldanha';
const CHAVE_REGISTRO = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\QuizDoSaldanha';
const env = process.env;
const PASTA = env.QUIZ_PASTA_INSTALACAO || path.join(env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Programs', NOME);
const EXE = path.join(PASTA, `${NOME}.exe`);
const APP = path.join(PASTA, 'app');
const ICONE = path.join(PASTA, 'icone.ico');
const BANDEJA = path.join(PASTA, 'bandeja.ps1');
const REGISTRO = path.join(PASTA, 'registro.txt');
const ORIGINAIS = path.join(APP, 'quizzes-originais.json');
const VERSAO = Buffer.from(sea.getAsset('versao')).toString('utf8');
const VERSAO_CURTA = VERSAO.split('+')[0];
const ATUALIZACOES = env.QUIZ_ATUALIZACOES || 'https://api.github.com/repos/saldesigner/quiz-do-saldanha/releases/latest';
const BOM = Buffer.from([0xef, 0xbb, 0xbf]); // o PowerShell do Windows só lê acentos em .ps1 com BOM

process.title = NOME;
const args = process.argv.slice(2);
const mesmoArquivo = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const hash = (dados) => crypto.createHash('sha256').update(dados).digest('hex');
const semJanela = { windowsHide: true };

// Num programa de janela não há terminal: o que iria para a tela vai para o registro.
function registrarNoArquivo(...partes) {
  try {
    fs.mkdirSync(PASTA, { recursive: true });
    fs.appendFileSync(REGISTRO, `${util.format(...partes)}\n`);
  } catch {}
}
for (const metodo of ['log', 'info', 'warn', 'error']) console[metodo] = registrarNoArquivo;

/** Roda um script do PowerShell sem abrir janela e devolve o que ele escreveu. */
function powershell(script) {
  const arquivo = path.join(os.tmpdir(), `quiz-do-saldanha-${process.pid}-${crypto.randomBytes(4).toString('hex')}.ps1`);
  fs.writeFileSync(arquivo, Buffer.concat([BOM, Buffer.from(`[Console]::OutputEncoding = [Text.Encoding]::UTF8\n${script}`, 'utf8')]));
  try {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', arquivo], { encoding: 'utf8', ...semJanela });
    if (r.status !== 0) throw new Error((r.stderr || r.stdout || 'PowerShell falhou').trim());
    return r.stdout.trim();
  } finally {
    fs.rmSync(arquivo, { force: true });
  }
}
const ps = (texto) => `'${String(texto).replace(/'/g, "''")}'`;

/** Caixa de mensagem do Windows. Devolve true para Sim/OK. */
function avisar(texto, pergunta = false) {
  if (env.QUIZ_SEM_DIALOGO === '1') {
    process.stdout.write(`[aviso] ${texto}\n`);
    return true;
  }
  try {
    const botoes = pergunta ? 'YesNo' : 'OK';
    const icone = pergunta ? 'Question' : 'Information';
    const r = powershell(`Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show(${ps(texto)}, ${ps(NOME)}, '${botoes}', '${icone}')`);
    return r === 'Yes' || r === 'OK';
  } catch (erro) {
    registrarNoArquivo(texto, erro);
    return !pergunta;
  }
}

/** Área de trabalho, menu Iniciar e Documentos de quem usa o computador (também com OneDrive). */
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
  fs.writeFileSync(ICONE, Buffer.from(sea.getAsset('icone.ico')));
  fs.writeFileSync(BANDEJA, Buffer.concat([BOM, Buffer.from(sea.getAsset('bandeja.ps1'))]));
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

/** Desliga o jogo instalado nesta pasta, se estiver ligado. */
function desligarJogoInstalado() {
  try {
    powershell(`Get-CimInstance Win32_Process -Filter "Name='${NOME}.exe'" | Where-Object { $_.ExecutablePath -eq ${ps(EXE)} -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`);
  } catch (erro) {
    registrarNoArquivo('Não consegui desligar o jogo:', erro.message);
  }
}

// ---------- instalar ----------

function criarAtalhos(desktop, menu) {
  const atalho = (arquivo, argumentos, descricao) => `$s = $w.CreateShortcut(${ps(arquivo)}); $s.TargetPath = ${ps(EXE)}; $s.Arguments = ${ps(argumentos)}; $s.WorkingDirectory = ${ps(PASTA)}; $s.IconLocation = ${ps(`${ICONE},0`)}; $s.Description = ${ps(descricao)}; $s.Save()`;
  powershell([
    '$w = New-Object -ComObject WScript.Shell',
    atalho(path.join(desktop, `${NOME}.lnk`), '', `Abrir o ${NOME}`),
    atalho(path.join(menu, `${NOME}.lnk`), '', `Abrir o ${NOME}`),
    atalho(path.join(menu, `Desinstalar o ${NOME}.lnk`), '--desinstalar', `Tirar o ${NOME} deste computador`),
  ].join('\n'));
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
  for (const [nome, tipo, valor] of valores) spawnSync('reg.exe', ['add', CHAVE_REGISTRO, '/v', nome, '/t', tipo, '/d', valor, '/f'], semJanela);
}

function instalar() {
  fs.mkdirSync(PASTA, { recursive: true });
  // Numa atualização, o jogo antigo pode estar ligado: ele é desligado para o arquivo poder ser trocado.
  for (let tentativa = 1; ; tentativa++) {
    try {
      fs.copyFileSync(process.execPath, EXE);
      break;
    } catch (erro) {
      if (!['EBUSY', 'EPERM', 'EACCES'].includes(erro.code)) throw erro;
      if (tentativa === 1) desligarJogoInstalado();
      if (tentativa === 5) {
        avisar(`Não consegui atualizar o ${NOME} porque ele está ligado. Desligue o jogo pelo ícone ao lado do relógio (botão direito > Desligar) e abra este instalador de novo.`);
        process.exit(1);
      }
      spawnSync('ping.exe', ['-n', '2', '127.0.0.1'], semJanela); // espera um segundo
    }
  }
  extrair();
  const { desktop, menu } = pastasDoUsuario();
  fs.mkdirSync(menu, { recursive: true });
  criarAtalhos(desktop, menu);
  registrar();
  registrarNoArquivo(`Instalado em ${PASTA} (versão ${VERSAO})`);
  if (env.QUIZ_NAO_ABRIR === '1') return;
  // Liga o jogo já instalado e fecha o instalador. Numa atualização pelo próprio jogo, a tela grande
  // que já estava aberta recarrega sozinha, então não abre outra aba.
  spawn(EXE, [args.includes('--atualizar') ? '--atualizado' : '--primeira-vez'], { detached: true, stdio: 'ignore', cwd: PASTA }).unref();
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
  // Desliga o jogo, se estiver ligado (o ícone ao lado do relógio some junto).
  desligarJogoInstalado();
  fs.rmSync(path.join(desktop, `${NOME}.lnk`), { force: true });
  fs.rmSync(menu, { recursive: true, force: true });
  if (env.QUIZ_SEM_REGISTRO !== '1') spawnSync('reg.exe', ['delete', CHAVE_REGISTRO, '/f'], semJanela);
  fs.rmSync(APP, { recursive: true, force: true });

  avisar(`O ${NOME} foi desinstalado.${copia ? `\n\nSeus quizzes estão em:\n${copia}` : ''}`);
  // Este próprio .exe só pode ser apagado depois de fechar: um cmd espera um pouco e apaga a pasta.
  spawn('cmd.exe', ['/c', `ping -n 4 127.0.0.1 >nul & rmdir /s /q "${PASTA}"`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true, ...semJanela }).unref();
}

// ---------- atualizações ----------

const novaVersao = { verificada: false, disponivel: false };
let baixando = null;

const numeros = (v) => String(v).replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
function maisNova(a, b) {
  const [x, y] = [numeros(a), numeros(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

/** Pergunta ao GitHub qual é a última versão publicada. Sem internet, não faz nada. */
async function verificarAtualizacao() {
  try {
    const r = await fetch(ATUALIZACOES, { headers: { 'User-Agent': 'quiz-do-saldanha', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`resposta ${r.status}`);
    const ultima = await r.json();
    const instalador = (ultima.assets ?? []).find((a) => /\.exe$/i.test(a.name));
    Object.assign(novaVersao, {
      verificada: true,
      atual: VERSAO_CURTA,
      versao: String(ultima.tag_name ?? '').replace(/^v/i, ''),
      disponivel: Boolean(instalador) && maisNova(ultima.tag_name, VERSAO_CURTA),
      pagina: ultima.html_url,
      endereco: instalador?.browser_download_url,
      resumo: instalador?.digest,
      tamanho: instalador?.size,
    });
    if (novaVersao.disponivel) registrarNoArquivo(`Versão nova disponível: ${novaVersao.versao}`);
  } catch (erro) {
    registrarNoArquivo('Não deu para procurar versão nova:', erro.message);
  }
}

/** Baixa o instalador novo, confere se é o arquivo publicado e abre: ele desliga este jogo, troca e liga de novo. */
function atualizar() {
  baixando ??= (async () => {
    await verificarAtualizacao(); // dados frescos: o arquivo publicado pode ter mudado desde a última procura
    if (!novaVersao.disponivel) throw new Error('Não achei a versão nova no GitHub agora. Confira a internet e tente de novo.');
    const [algoritmo, esperado] = String(novaVersao.resumo ?? '').split(':');
    if (algoritmo !== 'sha256' || !esperado) throw new Error('O GitHub não informou a conferência do arquivo. Baixe a versão nova pela página do jogo.');
    const r = await fetch(novaVersao.endereco, { headers: { 'User-Agent': 'quiz-do-saldanha' }, signal: AbortSignal.timeout(10 * 60 * 1000) });
    if (!r.ok) throw new Error(`O download falhou (${r.status}).`);
    const dados = Buffer.from(await r.arrayBuffer());
    if (hash(dados) !== esperado.toLowerCase()) throw new Error('O arquivo baixado não confere com o publicado. Tente de novo mais tarde.');
    const destino = path.join(os.tmpdir(), `Instalar ${NOME} ${novaVersao.versao}.exe`);
    fs.writeFileSync(destino, dados);
    registrarNoArquivo(`Atualizando para a versão ${novaVersao.versao}`);
    spawn(destino, ['--atualizar'], { detached: true, stdio: 'ignore', cwd: os.tmpdir(), env }).unref();
    return { versao: novaVersao.versao };
  })();
  baixando.catch(() => { baixando = null; });
  return baixando;
}

/** Depois de atualizar, apaga o instalador que ficou na pasta temporária. */
function apagarInstaladoresBaixados() {
  try {
    for (const nome of fs.readdirSync(os.tmpdir())) {
      if (nome.startsWith(`Instalar ${NOME} `) && nome.endsWith('.exe')) fs.rmSync(path.join(os.tmpdir(), nome), { force: true });
    }
  } catch {}
}

// O servidor do jogo usa isto para mostrar o aviso na tela grande.
globalThis.quizDoSaldanha = {
  versao: VERSAO_CURTA,
  atualizacao: () => ({ ...novaVersao, baixando: Boolean(baixando) }),
  atualizar,
};

// ---------- jogar ----------

const abrirNoNavegador = (url) => spawn('cmd.exe', ['/c', 'start', '""', `"${url}"`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true, ...semJanela }).unref();

/** Se o jogo já está ligado, só abre a tela grande de novo em vez de ligar outro. */
function jaLigado() {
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

/** Ícone ao lado do relógio. Quando a pessoa escolhe "Desligar", o jogo termina. */
function mostrarIcone({ porta, ip }) {
  if (env.QUIZ_SEM_BANDEJA === '1') return;
  const parametros = ['-Icone', ICONE, '-Endereco', `http://localhost:${porta}/anfitriao`, '-Jogo', String(process.pid)];
  if (ip) parametros.push('-Celulares', `${ip}:${porta}`);
  if (args.includes('--primeira-vez')) parametros.push('-PrimeiraVez');
  if (args.includes('--atualizado')) parametros.push('-Atualizado', VERSAO_CURTA);
  const bandeja = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', BANDEJA, ...parametros], { stdio: ['ignore', 'ignore', 'pipe'], ...semJanela });
  const inicio = Date.now();
  let erros = '';
  bandeja.stderr.on('data', (c) => { erros += c; });
  bandeja.on('exit', (codigo) => {
    // Se o ícone nem chegou a aparecer, o jogo continua ligado (dá para fechar desligando o computador).
    if (codigo !== 0 && Date.now() - inicio < 5000) return registrarNoArquivo('O ícone não abriu:', codigo, erros);
    registrarNoArquivo('Desligado pelo ícone ao lado do relógio.');
    process.exit(0);
  });
  process.on('exit', () => { try { bandeja.kill(); } catch {} });
}

async function jogar() {
  if (env.QUIZ_SEM_NAVEGADOR !== '1' && await jaLigado()) {
    abrirNoNavegador('http://localhost:3456/anfitriao');
    return;
  }
  let versao = '';
  try { versao = fs.readFileSync(path.join(APP, 'versao.txt'), 'utf8'); } catch {}
  if (versao !== VERSAO || !fs.existsSync(BANDEJA)) extrair();
  fs.writeFileSync(REGISTRO, `${NOME} ${VERSAO}, ligado em ${new Date().toLocaleString('pt-BR')}\n`);
  if (args.includes('--atualizado')) apagarInstaladoresBaixados();
  process.on('quiz:no-ar', mostrarIcone);
  const servidor = path.join(APP, 'servidor.js');
  const abrir = env.QUIZ_SEM_NAVEGADOR !== '1' && !args.includes('--atualizado');
  process.argv = [process.execPath, servidor, ...(abrir ? ['--abrir'] : [])];
  createRequire(servidor)(servidor);
  // Procura versão nova ao ligar e depois a cada 6 horas, enquanto o jogo ficar ligado.
  verificarAtualizacao();
  setInterval(verificarAtualizacao, 6 * 60 * 60 * 1000).unref();
}

// ---------- início ----------

process.on('uncaughtException', (erro) => {
  registrarNoArquivo(erro);
  avisar(`Algo deu errado: ${erro.message}`);
  process.exit(1);
});

(async () => {
  if (args.includes('--desinstalar')) desinstalar();
  else if (!mesmoArquivo(process.execPath, EXE)) instalar();
  else await jogar();
})().catch((erro) => {
  registrarNoArquivo(erro);
  avisar(`Algo deu errado: ${erro.message}`);
  process.exit(1);
});
