# Romaria

Atirador na primeira pessoa, à maneira do Doom, num mundo gótico e macabro em pixel art: catedral, capela dos ossos e calvário.
De 2 em 2 minutos, mais ou menos, a imagem **falha** e, durante meio segundo, vê-se a realidade: uma vila normal, com pessoas normais.

Abre-se no botão **ROMARIA** do menu da Gruta, ou diretamente em `/romaria/`. HTML5 + WebGL2 + JavaScript puro, sem dependências nem build.
Também abre com duplo clique no `index.html`. Toda a arte, a música e os sons são feitos por código; só os tipos de letra são ficheiros
(Jacquard 24 e Jersey 10, licença OFL, em `fonts/`).

![À esquerda o jogo, à direita a realidade](jogo-e-realidade.jpg)

## Controlos

| Ação | Teclado e rato | Comando Xbox | Telemóvel |
|---|---|---|---|
| Andar | `W` `A` `S` `D` | Analógico esquerdo | Dedo na metade esquerda |
| Olhar | Rato (ou `←`/`→`) | Analógico direito | Dedo na metade direita |
| Disparar | Botão esquerdo (ou `Ctrl`, `F`) | RT ou RB | FOGO |
| Esquiva | `Shift`, `Espaço` ou botão direito | LT, LB ou A | ESQ. |
| Trocar de arma | Roda, `Q`/`E`, `1` a `4` | X / Y | ARMA |
| Pausa | `Esc` ou `P` | Menu (☰) | II |
| Som | `M` | | |

## Níveis

1. **A Nave**: a catedral.
2. **Os Ossos**: a capela dos ossos.
3. **O Calvário**: ao ar livre, debaixo do sol negro, até ao chefe.

Cada um acaba numa arena que se fecha: entram vagas de monstros e só abre quando morrerem todos. Ao morrer recomeça-se o nível com o que
se tinha à entrada.

## Armas

| Arma | Como funciona |
|---|---|
| Osso Santo | Pistola, nunca fica sem balas |
| Bacamarte | Chumbos em leque; de perto desfaz |
| Órgão de Tubos | Metralhadora |
| Turíbulo | Incensários que explodem (também te magoam) |

## A falha

- Acontece ao fim de 110 a 130 segundos de jogo (`GLITCH_EVERY`, em `game.js`). Se não houver ninguém à vista, espera até 25 s por alguém.
- Dura cerca de 1 segundo, **0,45 s** dos quais são a realidade (`GLITCH`).
- As pessoas estão no sítio e na pose em que estavam os monstros.
- Há mais uma depois do chefe.

## Modo de programador

Escreve `dev` no menu inicial, abre com `?dev` no fim do endereço ou toca 5 vezes seguidas no título. Aparecem botões para começar em qualquer
nível, pôr a falha a cada 15 segundos e ficar invencível. Em jogo, a tecla `G` faz falhar na hora.

## Ficheiros

| Ficheiro | O que tem |
|---|---|
| `util.js` | Contas, ruído e cores |
| `sculpt.js` | Transforma formas 3D simples em sprites de pixel art |
| `actors.js` | Monstros e pessoas, com as mesmas poses |
| `things.js` | Armas, objetos do cenário, tiros e coisas de apanhar |
| `textures.js` | Paredes, chãos e tetos dos dois mundos |
| `levels.js` | Os 3 níveis, a geometria, as colisões e a luz |
| `gl.js` | Motor de desenho e pós-processamento |
| `audio.js` | Música e sons |
| `input.js` | Rato, teclado, comando e toque |
| `game.js` | Regras, armas, monstros, chefe e a falha |
| `hud.js` | HUD e menus |
