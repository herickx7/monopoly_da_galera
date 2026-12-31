# IFRN Brothers

Jogo de tabuleiro 3D online, de 2 a 6 jogadores, com os bairros de Assú. HTML, CSS e JavaScript puros, sem build, com Three.js (já incluso) e Firebase Realtime Database.

## 1. Firebase (uma vez só)

As chaves já estão em `js/config.js`. No [console do Firebase](https://console.firebase.google.com), no projeto `monopoly-2a657`:

1. **Authentication > Sign-in method**: ative **Anônimo**. Ninguém precisa de cadastro, mas o banco só aceita quem passou por aqui.
2. **Realtime Database > Regras**: apague o que tiver, cole o conteúdo de `database.rules.json` e clique em **Publicar**.

Sem esses dois passos, o botão "Criar sala" dá erro de conexão e a skin não é salva.

## 2. GitHub

Dentro da pasta do projeto:

```bash
git init
git add .
git commit -m "IFRN Brothers"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/ifrn-brothers.git
git push -u origin main
```

Já tinha subido uma versão antiga? Apague os arquivos do repositório, copie os desta pasta pro lugar e faça commit e push. Prefira um repositório privado, porque o tabuleiro usa nomes de lugares reais.

## 3. Vercel

**Add New > Project**, importe o repositório, deixe o Framework Preset em **Other**, sem comando de build, e clique em **Deploy**. Cada push publica de novo.

Depois de atualizar, todo mundo recarrega a página e cria uma sala nova. Sala de versão antiga não abre na nova.

## Rodar no PC

Abrir o `index.html` com dois cliques não funciona, porque o navegador bloqueia módulos. Use:

```bash
npx serve
```

## Atalhos

| Tecla | O que faz |
|---|---|
| Espaço | Joga os dados, passa a vez e acelera a animação |
| C / X | Compra / deixa passar |
| P / T | Propriedades / troca |
| Z / M / F | Zoom / som / tela cheia |
| Esc | Fecha a gaveta |

No tabuleiro, o primeiro toque aproxima. De perto, tocar numa casa abre os detalhes e tocar no miolo afasta. Arrastar espia os lados.

## Personalizar

Quase tudo fica em `js/data.js`: bairros, cores e preços (`BAIRROS`), ordem das casas (`LAYOUT`), cartas da Matutage (`CARDS`), ícones (`ICONS`), tempo de cada vez (`TURN_MS`) e a frase de cada cena (`cena`). Mantenha 40 casas, com um canto a cada 10.

A velocidade do boneco é `STEP`, em `js/director.js`: quanto menor, mais rápido.

Pra pôr uma imagem tua na casa do imposto, coloque o arquivo na pasta do projeto (por exemplo `img/taxa.jpg`) e, na linha `const TAX`, troque `foto: ''` por `foto: 'img/taxa.jpg'`. Use só imagem que tu possa publicar.

Os robôs que completam a mesa pensam em `js/robot.js`. O quanto eles arriscam fica em `reserve` (dinheiro que guardam) e `judge` (quando aceitam troca).

`npm test` joga 1.800 partidas sozinho e confere regras, caixa, falências e as jogadas dos robôs.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `js/data.js` | Casas, cartas, preços e ícones |
| `js/engine.js` | Regras do jogo. Devolve o novo estado e a lista do que aconteceu |
| `js/robot.js` | Cabeça dos robôs |
| `js/net.js` | Salas online e modo local |
| `js/ui.js` | Entrada, sala, comandos e chegada das jogadas |
| `js/director.js` | Transforma cada acontecimento em animação, som e texto |
| `js/hud.js` | Placa da vez, nomes na mesa e botões |
| `js/drawer.js` | Gaveta lateral: propriedades, troca, menu, regras e resultado |
| `js/world.js` | Mesa em 3D: câmera, peças, dados, moedas e jogadores sentados |
| `js/shows.js` | As seis cenas: Educandário, Pedro Igor, Lulinha, Josivan Solar, Vaneide e Bambam |
| `js/board.js` | Pintura do tabuleiro |
| `js/models.js`, `js/fx.js` | Modelos em 3D, sombras e partículas |
| `js/skin.js` | Leitura das skins e bonecos padrão |
| `js/sound.js` | Sons, todos gerados na hora |
| `js/state.js` | Dados que as telas compartilham |
| `js/vendor/three.js` | Three.js (licença MIT), só com as partes usadas aqui |
| `database.rules.json` | Regras de acesso do banco |

## Skins

Na sala, cada jogador pode subir a própria skin em PNG, no formato do Minecraft (64×64 ou 64×32). Ela senta na mesa e vira a peça do jogador. A imagem fica em `rooms/CÓDIGO/skins` no banco e também salva no navegador do dono, pra próxima partida.

## Por que é leve

O cenário parado é desenhado uma vez e vira uma foto. Enquanto a câmera não se mexe, cada quadro é essa foto mais o que está vivo: peças, dados, bonecos e moedas. Não existe luz nem sombra calculada em tempo real. Se o aparelho não acompanhar, a qualidade baixa sozinha.

O menu do jogo tem um contador de quadros por segundo. Se o número ficar baixo no PC, confira se a aceleração de hardware do navegador está ligada.

## Limite conhecido

Os dados são sorteados no navegador de quem joga e o banco não confere as regras. Entre amigos funciona bem. Pra abrir ao público, as jogadas precisam passar por um servidor.
