# Quiz do Saldanha

Quiz em família pela rede de casa. O computador mostra as perguntas na TV e cada pessoa responde pelo próprio celular, entrando pelo QR code. Não precisa de internet: tudo roda no computador de casa.

Serve para qualquer dia: almoço de domingo, aniversário, viagem ou festa de fim de ano.

## Instalar no Windows

1. Baixe o **[Instalar Quiz do Saldanha.exe](https://github.com/saldesigner/quiz-do-saldanha/releases/latest)**.
2. Dê dois cliques nele. O jogo se instala sozinho, cria o atalho **Quiz do Saldanha** na área de trabalho e já abre.

Não precisa instalar mais nada: o programa já leva tudo o que o jogo usa.

Na primeira vez, o Windows pode mostrar avisos:

- **"O Windows protegeu o computador"**: clique em **Mais informações** e depois em **Executar assim mesmo**. O aviso aparece porque o programa é novo e não tem assinatura digital paga.
- **Firewall do Windows**: marque **Redes privadas** e clique em **Permitir**. Sem isso, os celulares não conseguem entrar.

### Ligar e desligar

O jogo não abre janela preta: ele aparece no navegador e com o seu ícone (as quatro formas coloridas) ao lado do relógio do Windows. Se não encontrar o ícone, clique na setinha **^** ao lado do relógio.

- **Abrir a tela grande de novo:** clique duas vezes no ícone, ou no atalho da área de trabalho.
- **Desligar o jogo:** clique com o botão direito no ícone e escolha **Desligar o Quiz do Saldanha**.
- Fechar a aba do navegador não desliga o jogo. Desligar o computador, sim.

### Desinstalar

Abra o menu Iniciar e clique em **Desinstalar o Quiz do Saldanha**. Também dá pelo Windows: **Configurações > Aplicativos > Aplicativos instalados > Quiz do Saldanha > Desinstalar**.

Se você criou ou editou algum quiz, uma cópia fica guardada na pasta **Documentos** antes de o jogo sair do computador.

### Atualizar

Quando sai uma versão nova, a tela grande avisa: aparece **Saiu a versão…** com o botão **Atualizar agora**. O jogo baixa a versão nova, confere se o arquivo é exatamente o publicado aqui no GitHub, desliga, atualiza e liga de novo sozinho. Os quizzes que você criou ou editou continuam do jeito que estão.

Para procurar a versão nova, o jogo consulta a página de versões do GitHub quando liga e a cada 6 horas. Nada sobre você ou sobre as partidas é enviado. Sem internet, o jogo funciona normalmente e só não avisa.

Também dá para atualizar à mão: baixe o instalador novo e abra. Quem está na versão 1.1.2 ou anterior precisa fazer isso uma vez, porque o aviso chegou na 1.2.0.

## Como jogar

1. Dê dois cliques no atalho **Quiz do Saldanha** na área de trabalho. A tela grande abre sozinha no navegador.
2. Escolha um quiz, o jeito de jogar e clique em **Abrir a sala**.
3. Cada pessoa aponta a câmera do celular para o QR code. Quem preferir pode digitar o endereço que aparece na tela (por exemplo `192.168.15.10:3456`) e o PIN.
4. Cada um escolhe o nome e um dos 48 bonecos. Quando todos aparecerem na sala, clique em **Começar**.
5. Para avançar, use o botão no canto de baixo ou a **barra de espaço**.

Os celulares precisam estar no **mesmo Wi-Fi** do computador.

## Jeitos de jogar

| Modo | Como funciona |
|---|---|
| Clássico | Cada um por si. Quem acerta mais rápido ganha mais pontos (até 1.000 por pergunta). |
| Equipes | Cada pessoa no seu celular, somando pela equipe. A pontuação é a média do time. |

Antes de abrir a sala, escolha quantas perguntas a partida terá (10, 15, 20, 30 ou todas). As perguntas são sorteadas a cada partida e seguem a ordem do quiz. Por isso, no tema Música, elas continuam indo do básico ao avançado.

## Temas

São 19 temas, com 50 perguntas cada (950 no total). O **Conhecimentos gerais** sorteia perguntas de todos os temas, e a tela mostra de qual tema veio cada uma:

Conhecimentos gerais, Brasil de ponta a ponta, História, Mundo e geografia, Ciência e espaço, Química, Bichos do mundo, Comidas e sabores, Filmes e desenhos, Música (do básico ao avançado), Música brasileira, Esportes, Futebol, Bíblia (das passagens mais fáceis às mais difíceis), Pequenos gênios, Verdade ou mentira, Contas rápidas, Natal em família e Quem da família?.

Enquanto a pergunta está na tela, aparecem só as quatro formas coloridas pulando. Assim nenhum desenho entrega a resposta.

Depois de cada pergunta, a TV e os celulares mostram a **resposta certa**, uma curiosidade (quando houver) e a **fonte** da informação, para todo mundo aprender.

## Tipos de pergunta

Quiz (uma ou várias certas), verdadeiro ou falso, digitar a resposta, pôr em ordem, chute no número, enquete (que pode usar os nomes de quem está jogando), nuvem de palavras e slide.

Na pergunta de digitar, o anfitrião pode aceitar na hora uma resposta que não estava prevista, com o botão **Aceitar como certa**.

## Criar quizzes

Na tela grande, clique em **Criar ou editar quizzes**. Dá para:

- escrever perguntas de todos os tipos, com imagem e a fonte da resposta;
- colar perguntas de uma planilha (colunas: pergunta, de 2 a 4 respostas, tempo e número da certa);
- duplicar e apagar quizzes.

Cada quiz fica num arquivo da pasta `quizzes` (no jogo instalado, em `%LOCALAPPDATA%\Programs\Quiz do Saldanha\app\quizzes`). Os apagados vão para `quizzes/lixeira`, de onde dá para recuperar.

## Se o celular não conseguir entrar

- Confira se o celular está no mesmo Wi-Fi que o computador, e não nos dados móveis.
- Se o computador tiver mais de uma rede, abra a engrenagem na tela grande e escolha o endereço certo.
- O Firewall do Windows pode bloquear a conexão. Na primeira vez que o jogo abrir, o Windows pode perguntar se permite o acesso: marque **Redes privadas** e clique em Permitir.

## Segurança

A tela grande e o editor só abrem no próprio computador. Assim ninguém pelo celular vê as respostas nem mexe nos quizzes. Para comandar a partida de outro aparelho, inicie com `node servidor.js --anfitriao-na-rede`.

## Para quem mexe no código

- Para rodar sem instalar (em qualquer sistema), instale o [Node.js](https://nodejs.org) 20 ou mais novo, baixe o projeto e rode `npm start`. No Windows, também dá para usar o **Iniciar Quiz do Saldanha.bat**.
- `npm run construir` gera `dist/Instalar Quiz do Saldanha.exe` (precisa do Node.js 25.5 ou mais novo, no Windows). O código do instalador fica em `instalador/`.

- `npm test` roda os testes. Eles jogam partidas inteiras com robôs nos dois modos.
- `node servidor.js --porta 4000` troca a porta (o padrão é 3456).
- As bibliotecas (`ws` e `qrcode-generator`) e as fontes ficam dentro da pasta, com as licenças. Por isso não é preciso rodar `npm install`.

## Licença

Código sob a licença MIT (arquivo `LICENSE`). As bibliotecas e as fontes incluídas mantêm as próprias licenças: `ws` (MIT), `qrcode-generator` (MIT), Familjen Grotesk, Fraunces e Bebas Neue (SIL Open Font License).
