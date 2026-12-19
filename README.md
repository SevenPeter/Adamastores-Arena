# Adamastores Arena

Jogo de luta stickman para 1 jogador, contra o CPU ou contra um boneco de treino.
As lutas andam 30% mais devagar que o normal e os saltos chegam à plataforma de cima (salto duplo).
Joga-se com o teclado (o comando Xbox também funciona). HTML5 + JavaScript puro, sem dependências nem build.

## Como jogar (VS Code + Live Server)

1. Abre esta pasta no VS Code (`File > Open Folder…`).
2. Instala a extensão **Live Server** (o VS Code sugere-a sozinho, está em `.vscode/extensions.json`).
3. Abre o `index.html` e clica em **Go Live** na barra de baixo (ou botão direito > *Open with Live Server*).
4. O jogo abre em `http://127.0.0.1:5500`. Usa Chrome ou Edge.

> Abrir o `index.html` com duplo clique **não funciona**: os módulos JavaScript precisam de ser servidos por HTTP.
> Duplo clique dentro do jogo põe-no em ecrã inteiro.

**Contador de fps:** junta `?fps` ao fim do endereço (ex.: `http://127.0.0.1:5500/index.html?fps`)
e aparece um contador no canto de baixo (verde = 60 fps).

## Modos

- **1 Jogador**: escolhes o teu lutador e o do CPU (Fácil, Normal ou Difícil). 3 vidas cada.
- **Treino**: experimenta golpes num boneco que não se mexe. O ultimate carrega 3x mais rápido.

Tudo nos menus funciona com o rato. No ecrã de seleção: `←`/`→` escolhe, `Enter` confirma
(primeiro o teu lutador, depois o do CPU), `↑`/`↓` muda a dificuldade, `Esc` volta.

### 💗 Botão secreto

No ecrã de seleção há um **Botão secreto** cor-de-rosa (canto superior direito, ou tecla `K`).
Desbloqueia as 5 personagens secretas: as namoradas. Fica guardado para a próxima vez.

### 🧺 Modo sexismo (opcional)

Liga-se e desliga-se no botão **Modo sexismo** do menu inicial (ou no ecrã de seleção). Fica guardado.

- Na plataforma de cima há uma **mesa com comida** (aleatória, com o nome por cima) e uma **banca com loiça**.
  À esquerda há uma **máquina de lavar roupa** e à direita uma **casa de banho**. Interage-se com a tecla **M**.
- Comer cura: Tosta mista sem fiambre, Bolo de manteiga, Brownie (50% de estar batizado: atordoa em vez de curar),
  Arroz com feijão, Massa com feijão e ketchup (Filipe Special, cura muito mais o Filipe), Laranja sem glúten
  e Sandes de talos de couve com azeite e sementes. Depois de comer fica loiça por lavar e vem comida nova 8s depois.
- Os homens não têm contratempos nem o debuff de casal.
- As personagens femininas levam **−50% de dano provocado** enquanto houver loiça por lavar, roupa por lavar
  ou enquanto estiverem com o período. De 10 em 10 segundos há 50% de chance de um destes contratempos
  (substituem os normais):
  - **Vai lavar a roupa, mulher!**: aparece roupa suja ao lado da máquina; M na máquina para lavar.
  - **Período**: deixa poças de sangue pela arena até ir à casa de banho (M); aí limpa o sangue todo.
- O CPU também vai comer, lavar e à casa de banho.

## 📱 Jogar no telemóvel

Abre o link do jogo no browser do telemóvel e roda-o para a horizontal.
Os controlos táteis ligam-se sozinhos quando o aparelho tem ecrã tátil:

- **Analógico** à esquerda (aparece onde puseres o dedo): mover, ↓ + Saltar para descer da plataforma.
- **Botões** à direita: A Saltar, X Ataque, Y Especial 1, B Especial 2, RB Ultimate, LB Defender, M Interagir.
- Nos menus toca-se diretamente nos botões do jogo; a pausa é o botão **II** em cima.
- No canto de cima há o botão **🎮/📱** para desligar ou ligar os controlos táteis à mão (fica guardado)
  e o **⛶** para ecrã inteiro. No Android o primeiro toque já põe em ecrã inteiro na horizontal;
  no iPhone o Safari não deixa, mas dá para usar *Partilhar > Adicionar ao ecrã principal*.

## Controlos

| Ação | Teclado | Comando Xbox |
|---|---|---|
| Mover | `A`/`D` ou `←`/`→` | Analógico / D-pad |
| Saltar (2x = salto duplo) | `W`, `↑` ou `Espaço` | A |
| Descer da plataforma | `↓` + saltar | ↓ + A |
| Ataque | `J` (ou `F`, `Z`) | X |
| Especial 1 | `K` (ou `G`, `X`) | Y |
| Especial 2 | `L` (ou `H`, `C`) | B |
| Ultimate (barra cheia) | `U` (ou `T`, `V`) | RB / RT |
| Defender | `Shift` (ou `R`, `I`) | LB / LT |
| Interagir com a arena (Modo sexismo) | `M` | L3 / R3 |
| Pausa | `Esc` ou `P` | Menu (☰) |

## Contratempos

Uma vez por luta, num momento aleatório, cada lutador tem um contratempo de 3 segundos
em que fica parado (e vulnerável):

| | Contratempo |
|---|---|
| Pedro | um velhote pergunta se a mensagem que recebeu é burla |
| Filipe | senta-se a fumar um charro |
| Fabian | um tubarão morde a prancha e ele tem de a consertar |
| Pires | um vizinho pede apoio jurídico à borla e ele tem de dizer que não |
| Tiago | os cães fazem cocó e ele tem de apanhar |
| Patricia | perdeu o meeple amarelo |
| Lara | um gato preto atravessa-se à frente |
| La Mysteria | o Fabian não pára de mandar mensagens |
| Daniela | adormece em cima dos livros |
| Diana | a wedding planner liga por causa da cor dos guardanapos |

## Personagens

| | Passiva | Ultimate |
|---|---|---|
| **Pedro**, Efficiency Master | Pesquisa: cada golpe no mesmo rival dá +6% dano | Eficiência Máxima |
| **Filipe**, Doom of Tomorrow | Metade do dano fica "para amanhã" e cai 4s depois com flash | Pausa para o charro: 5s imune, depois 3s de ressaca (−50% velocidade) |
| **Fabian**, King of the Waves | Desliza na prancha e flutua | Tsunami |
| **Pires**, The Lawman | Mais pesado, é menos empurrado | Sentença |
| **Tiago**, The Beastmaster | 3 gatos e 2 cães que usa nos ataques | Modo Luchador: até cair atira cadeiras e dá cotoveladas (e fica sem ultimate) |

**Secretas** 💗

| | Golpes | Ultimate |
|---|---|---|
| **Patricia**, Rule Master | Meeplada · Manual de Regras (lento + "não entendi essa regra") · "Vamos chegar atrasados!" (dash) | Polimorfia: o rival vira gato 3s |
| **Lara**, Darkness Incarnate | Cristal com maldição aleatória (1 por segundo) · Incenso (buff perto dele, raio grande) · Furacão de livros e morcegos (rápida, imune, sem dano) | Ler a sina: carta de tarot com 1 de 5 maldições até o rival cair |
| **La Mysteria**, Who could it be? (a namorada do Fabian) | Aspeto muda a toda a hora · Milf Strike! · Petra Slide (numa prancha de surf) · "Quem sou eu?" (aparece nas costas do rival) | A Revelação: rufar de tambores e… ninguém sabe quem é |
| **Daniela**, The Judge | Atrás da secretária, 20% mais lenta, −30% dano pela frente · Atirar Leis (curta distância) · Muralha de Sebentas · Directa de Estudo (3s: queima quem está muito perto e leva −50% de dano) | JULGO-TE CULPADO: um polícia prende o rival (indefeso, leva +50%) |
| **Diana**, The Bride | Suplex Nupcial · Dance move! (pirueta com esquiva) · TIAGO!!! (o noivo aparece, bate e vai embora) | Bridesmaids Assemble: 10 damas de honor atacam e insultam |

No menu, cada namorada fica por baixo do namorado: Pedro–Patricia, Filipe–Lara, Fabian–La Mysteria,
Pires–Daniela e Tiago–Diana.

### 💔 Debuff de casal

Quando um namorado luta contra a namorada, ele leva com o debuff
**"−75% dano dos homens: AS MULHERES (pensam elas) TÊM SEMPRE RAZÃO"**, que aparece por cima da cabeça dele.

## Estrutura do código

```
index.html            página (só o canvas)
css/style.css         estilo da página
js/main.js            ciclo do jogo (60 passos/segundo) e contador de fps (?fps)
js/config.js          constantes (tamanho, chão, plataformas) e utilitários
js/state.js           estado partilhado (lutadores, projéteis, efeitos…)
js/input.js           teclado, comando (Gamepad API) e rato
js/audio.js           sons sintetizados
js/fx.js              partículas, textos, balões, carimbos, faixas
js/combat.js          dano, defesa, estados (lento, imune, gato, detido…), K.O.
js/fighter.js         física, movimento, contratempos e leitura dos botões
js/characters.js      índice das personagens (base + secretas)
js/chars/main.js      Pedro, Filipe, Fabian, Pires e Tiago      ← para afinar o equilíbrio
js/chars/secret.js    Patricia, Lara, La Mysteria, Daniela e Diana
js/chars/common.js    ajudas partilhadas (textos, cenas de contratempo)
js/npc.js             figurantes e adereços (noivo, polícia, tubarão, meeple…)
js/draw-fighter.js    desenho dos lutadores
js/ai.js              o CPU
js/world.js           começar a luta, projéteis, golpes, muralhas
js/arena.js           Modo sexismo: mesa, loiça, máquina, casa de banho, contratempos
js/render.js          arena, estados por cima dos bonecos e HUD
js/sprites.js         imagens prontas em memória (painéis, brilhos, títulos) para manter os 60 fps
js/ui.js              menus (título, controlos, seleção, pausa, fim)
```

Para criar uma personagem nova, copia uma das existentes em `js/chars/`,
muda o `id`, nome, cor, golpes e contratempo, e junta-a à lista em `js/characters.js`.
Para um visual próprio, acrescenta o acessório em `drawStickman()` em `js/draw-fighter.js`.
