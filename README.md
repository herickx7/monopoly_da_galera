# IFRN Brothers

Jogo de tabuleiro 3D online, de 2 a 6 jogadores, com os bairros de Assú. HTML, CSS e JavaScript puros, sem build, com Three.js (já incluso) e Firebase Realtime Database.

## 1. Firebase (uma vez só)

As chaves já estão em `js/config.js`. No [console do Firebase](https://console.firebase.google.com), no projeto `monopoly-2a657`:

1. **Authentication > Sign-in method**: ative **Anônimo**. Ninguém precisa de cadastro, mas o banco só aceita quem passou por aqui.
2. **Realtime Database > Regras**: apague o que tiver, cole o conteúdo de `database.rules.json` e clique em **Publicar**.

Sem esses dois passos, o botão "Criar sala" dá erro de conexão.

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

Já tinha subido a versão antiga? Apague os arquivos do repositório, copie os desta pasta pro lugar e faça commit e push.

## 3. Vercel

**Add New > Project**, importe o repositório, deixe o Framework Preset em **Other**, sem comando de build, e clique em **Deploy**. Cada push publica de novo.

## Rodar no PC

Abrir o `index.html` com dois cliques não funciona, porque o navegador bloqueia módulos. Use:

```bash
npx serve
```

## Personalizar

Tudo fica em `js/data.js`: bairros, cores e preços (`BAIRROS`), ordem das casas (`LAYOUT`), cartas de Matutage (`CARDS`) e ícones (`ICONS`). Mantenha 40 casas, com um canto a cada 10.

`npm test` põe robôs pra jogar 1.300 partidas e confere as regras.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `js/data.js` | Casas, cartas, preços e ícones |
| `js/engine.js` | Regras do jogo |
| `js/net.js` | Salas online e modo local |
| `js/scene.js` | Mesa, tabuleiro, câmera e animações em 3D |
| `js/models.js` | Personagens, casas, dados e objetos em 3D |
| `js/scenes.js` | Ceninhas animadas de cada casa e as falas |
| `js/skin.js` | Leitura e conferência das skins |
| `js/ui.js` | Telas, botões e som |
| `js/vendor/three.js` | Three.js (licença MIT) |
| `database.rules.json` | Regras de acesso do banco |

## Colocar uma imagem tua na casa do imposto

Ponha o arquivo na pasta do projeto (por exemplo `img/taxa.jpg`) e, em `js/data.js`, na linha `const TAX`, troque `foto: ''` por `foto: 'img/taxa.jpg'`. Use só imagem que tu possa publicar.

## Skins

Na sala, cada jogador pode subir a própria skin em PNG, que senta na mesa e vira a peça do jogador, no formato do Minecraft (64×64 ou 64×32). A imagem fica em `rooms/CÓDIGO/skins` no banco e também salva no navegador do dono, pra próxima partida. **Isso precisa das regras novas:** publique de novo o `database.rules.json` no Firebase.

## Desempenho

O jogo só desenha quando algo se mexe e baixa a resolução e as sombras sozinho em aparelho mais fraco. Se travar no PC, confira se a aceleração de hardware do navegador está ligada.

## Limite conhecido

Os dados são sorteados no navegador de quem joga e o banco não confere as regras. Entre amigos funciona bem. Pra abrir ao público, as jogadas precisam passar por um servidor.
