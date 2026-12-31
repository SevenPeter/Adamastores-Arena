# Gruta dos Adamastores

Atirador de caverna para 1 jogador, em pixel art, com os Adamastores da arena (Pedro, Filipe, Fabian, Pires e Tiago).
Página própria, sem ligação ao menu da Adamastores Arena. HTML5 + JavaScript puro, sem dependências.

**Link (GitHub Pages):** https://sevenpeter.github.io/Adamastores-Arena/gruta/

A versão (0.N, onde N é o número do PR) aparece no canto do menu inicial e na pausa.
O menu inicial tem só botões, com a Gruta HD e a música dela por trás. Os controlos de cada modo aparecem na pausa.
O botão **ROMARIA** abre outro jogo, com página própria: ver [`romaria/`](../romaria/README.md).

Também abre com duplo clique no `index.html` ou com o Live Server (`/gruta/`).

## Regras

- Estás no fundo de uma gruta: só andas para a esquerda e para a direita, e disparas para cima ou para os lados.
  Enquanto disparas ficas parado (só com o modificador grande **Rambo!** é que disparas a andar).
- Do teto descem voadores, uns mais rápidos, outros mais lentos, com padrões de voo diferentes. Disparam raios
  para baixo, mas nunca te tocam. Se um raio te acertar, morres. (Um tiro para cima também desfaz um raio.)
- A **Medusa Elétrica** brilha antes de disparar e larga dois raios na diagonal (baixo-esquerda e baixo-direita):
  mesmo por baixo dela estás a salvo, ao lado não.
- Das grutas da esquerda e da direita saem rastejantes que correm até ti. Se te tocarem antes de os matares, morres.
- Cada tiro tira 1 de vida. Todos os inimigos e chefes têm mais 50% de vida do que a base (`HP_MUL`, em `run.js`). Quando a conta não
  dá certa é à sorte: um monstro de 1 nasce com 1 ou com 2, metade das vezes cada.
- 3 vidas, vida extra a cada 20 000 pontos.
- **Níveis:** cada nível limpa-se matando um número de monstros (nível 1: 30, depois +5 por nível; a barra
  fina por baixo do topo mostra quanto falta). Ao limpar, a gruta esvazia e escolhes **1 de 3 modificadores**.
  Cada nível novo traz mais monstros e mais tiros.
- Ao chegar ao **nível 5** (e depois 10, 15...) a escolha é de **modificadores grandes**.
- A partir do **nível 6** a vida base de alguns monstros sobe para **2** (a partir do 10 pode ser 3, do 14 pode ser 4...), antes dos +50%.
  Quanto mais vida, menos néon: vermelho quente → carmim → vinho → ferro. Cada tiro tira 1 de vida e o monstro
  volta um passo para a cor néon original. Os pontinhos por cima mostram a vida que falta. Valem mais pontos.
- Às vezes um voador **teletransporta-se**: fecha-se um portal onde estava e abre-se outro onde aparece.
- Os monstros ficam 1% mais rápidos a cada 20 segundos de jogo (aparece no topo: VELOCIDADE +N%).

| Monstro | Pontos |
|---|---|
| Trovejante Grande (voador grande) | 115 |
| Faísca Pequena (voador pequeno) | 165 |
| Medusa Elétrica (dispara na diagonal) | 250 |
| Rastejante (sai das grutas laterais) | 200 |
| Gopher Escavador (túnel, depois de aumentar a parada) | 300 |
| Banana Voadora (a partir do nível 10) | 275 |
| Coco Martelo (a partir do nível 15) | 350 |

## Armas

Cada Adamastor tem a sua arma, com um padrão de ataque diferente:

| Herói | Arma | Como funciona |
|---|---|---|
| Pedro | Pistola de Raios | Normal: um tiro rápido de cada vez |
| Filipe | Caçadeira | 3 balas em arco, mas dispara mais devagar |
| Fabian | Bumerangue | Voa muito rápido até ao teto (ou à parede), atravessa monstros e volta à mão; dispara mais devagar (máx. 2 no ar) |
| Pires | Laser da Justiça | Um raio instantâneo e largo que mata tudo até ao fim da gruta; recarrega devagar. Cada +1 Projétil junta mais um raio ao leque (a 20° uns dos outros) |
| Tiago | Mísseis Teleguiados | Mais lentos, mas vão atrás do monstro mais perto à frente |

Todos os tiros desfazem os raios dos monstros que apanharem pelo caminho.

## Chefes

Há um chefe no fim de cada nível 5, 10, 15...: a **Ptero Rainha** nos níveis 5, 25, 45..., o **Rex Laser** nos 10, 20, 30...
e o **Mestre das Luzes** nos 15, 35, 55...
Todos tocam a música do chefe e dão a mesma recompensa: +1 vida e a escolha seguinte é de modificadores grandes.

### Ptero Rainha

Um pterodáctilo gigante que marcha pelo céu como uma frota de naves.

- 750 de vida (1500 no nível 25, ...), com barra de vida em baixo.
- Vai de um lado ao outro e, em cada parede, vira e desce um degrau. Quanto menos vida tem, mais depressa anda.
  Ao chegar ao degrau mais baixo grita e volta a subir para o topo (nunca chega a tocar no jogador).
- Larga ovos-bomba a direito para baixo. Abaixo de 33% larga 3 de cada vez, em leque.
- Põe esquadrões de **Ptero-Crias** (1 ou 2 de vida, 60 pontos por cada vida): 6 de cada vez (12 abaixo de 50%). Marcham em bloco,
  descem um degrau em cada parede e disparam a direito para baixo. As crias ficam por baixo dela e apanham os tiros.
- As crias **nunca param de descer**. Se um esquadrão chega ao fundo fica **invencível**, salta para dentro de um **Lamborghini** e
  atropela-te: tira **2 vidas**. No nível 5 não há como fugir, por isso mata-as antes de chegarem lá. Mais tarde o salto e o dash
  escapam, e o Escudo de Faíscas aguenta o golpe. Se a Rainha morrer, o carro rebenta.
- Ao morrer: +6 000 pontos (×2 no nível 25, ...).

### Mestre das Luzes

Uma senhora com uma lâmpada no lugar da cabeça, de vestido decotado e saia.

- 1200 de vida (2400 no nível 35, ...), com barra de vida em baixo e marcas nos 66% e 33%.
- Desce com as luzes acesas e depois **apaga-as**: a gruta fica toda às escuras, menos ele, que tem um holofote
  a apontar-lhe do teto. Tu ficas só uma silhueta muito fraca (10%); os teus tiros veem-se, mas não iluminam nada.
- Do teto carregam **lasers**: vê-se a carga (uma barra no teto a encher e uma bola vermelha a crescer e a piscar, com pingos a cair) durante 1 s e depois o raio
  dispara a direito até ao chão. Nem a carga nem o raio iluminam o escuro.
- Ataques: um laser em cima de ti mais uns ao calhas; uma **parede** de lasers com buracos para te meteres; e um
  **varrimento** que começa no lado mais longe de ti e vem na tua direção (foge para onde os raios já dispararam).
  Com menos vida há mais lasers e, abaixo de 33%, carregam mais depressa.
- Aos **66%** e **33%**, ataque especial: o **teto todo** enche-se de lasers largos (9 faixas) que disparam em xadrez,
  `1-0-1-0-1-0-1-0-1`, depois `0-1-0-1-0-1-0-1-0`, e outra vez as duas. Mete-te num buraco e salta para o lado a cada rajada.
- Ao morrer as luzes voltam: +8 000 pontos (×2 no nível 35, ...).

### Rex Laser

Um T-Rex com um laser na cabeça.

- 1500 de vida (3000 no nível 20, ...), com barra de vida em baixo, marcas nos 66% e 33% e marcas pequenas a cada 10%.
- A cada **10%** de vida que perde chama reforços: 2 voadores normais e 1 rastejante.
- Anda pelo seu lado da gruta. Tocar-lhe mata.
- De vez em quando carrega o laser: primeiro a mira segue-te (pontilhado), depois **tranca** naquele sítio (linha cheia a piscar e um X) e só então dispara lá. Mexe-te!
- Aos **66%** e **33%** de vida liga os propulsores e voa, **invencível**, para aterrar onde estás: a sombra vermelha
  mostra onde vai cair. Foge para o lado! A aterragem faz uma onda de choque e chama 2 rastejantes.
- Abaixo de 33% fica furioso: dispara mais vezes e tranca a mira mais depressa.
- Mísseis e bumerangues tiram 2; o laser tira 2 por raio; o resto tira 1.
- Ao morrer: +10 000 pontos (×2 no nível 20, ...).
- Música: "Ignis" (Akroasis) ao dobro da velocidade e em 8 bits, só instrumental (sem voz) (`audio/boss-ignis.mp3`). Se o ficheiro não carregar,
  toca uma música chiptune feita no jogo.

## Movimentos que se desbloqueiam

Só na Gruta e na Gruta HD. Os níveis são `DASH_LEVEL` e `JUMP_LEVEL`, em `game.js`.

- **Dash (nível 10):** arrancas uns 260 px para o lado para onde andas (ou para onde olhas), atravessas monstros e tiros e ficas
  invencível até um instante depois. Recarrega em 1 s (a barrinha por baixo dos pés). Também dá no ar.
- **Salto (nível 15):** passas por cima do que vem pelo chão (ondas de choque, rastejantes, garras dos gophers). Podes disparar no ar.
- **Banana Voadora (nível 10):** paira por cima de ti, invencível. Quando treme (`!`) larga a banana a direito para baixo: sai de lá.
  Fica só a casca com as asas, que já leva tiros, voa como os outros e dispara sempre na diagonal.
- **Coco Martelo (nível 15):** vem pelo chão, para a meia distância e levanta os punhos (`!`). Quando bate no chão sai uma onda de
  choque na tua direção, que os tiros não desfazem: salta (ou usa o dash).

## Aumentar a parada

Depois de limpar o nível 5, o ecrã de escolha mostra também o botão **AUMENTAR A PARADA!** (↓ ou M para lá chegar,
Enter/A para carregar, ou clicar/tocar). Fica disponível em todas as escolhas seguintes até se carregar nele (uma vez por jogo).

- A câmara afasta-se (cada pixel da arte passa de 4x4 para 3x3) e aparece o túnel por baixo do chão.
- Cena: o **Gopher Escavador** (cabeça com duas garras) sobe do chão e ruge. Enter/A ou um toque salta a cena.
- A partir daí **disparas para baixo** com `M`, `↓` (ou `S`), **A** ou ↓ no D-pad do comando, ou a puxar o joystick da direita para baixo no telemóvel.
  No comando os botões ficam em losango: Y cima, A baixo, X esquerda, B direita.
- Os gophers andam no túnel até ficarem por baixo de ti, escavam (a terra salta: é o aviso) e saem com as garras.
  Se estiveres em cima, morres. Valem 300 pontos.
- Todos os pontos passam a valer ×1,5.

## Reroll

O ecrã de escolha tem sempre um botão **REROLL**: dá 3 cartas novas, mas os monstros ficam mais fortes,
ao calhas, e cada reroll é pior do que o anterior (o 1.º vale 1, o 2.º vale 2, ...):

| Reforço | Efeito do k-ésimo reroll |
|---|---|
| Velocidade | Monstros +5×k % mais rápidos |
| Vida | +10×k % de chance de cada monstro nascer com +1 de vida |
| Dano | Cada golpe tira mais 1 vida |

Os reforços aparecem na pausa, junto com os modificadores.

## Modificadores

Pequenos (acumulam):

| Modificador | Efeito |
|---|---|
| Tiros Rápidos | +20% velocidade dos projéteis (o laser não muda) |
| +1 Projétil | Só aparece nas cartas uma vez a cada 3 níveis. Mais um tiro em leque. O leque tem 10° por cada projétil extra, com os tiros a 10° uns dos outros: 1 extra = 85° e 95°; 5 extras = 65°, 75°, 85°, 95°, 105°, 115°. Nunca dispara abaixo da horizontal: o leque roda para cima. A caçadeira ganha balas e abre +5° de cada lado; o laser ganha mais um raio (a 20°). |
| Regeneração | +1 vida a cada 100 mortes (2 = a cada 50, 3 = a cada 34...) |
| Gatilho Leve | Dispara 15% mais depressa |
| Perfurantes | Cada tiro atravessa +1 monstro |
| Balas Gordas | Tiros maiores, mais fáceis de acertar |
| Escudo de Faíscas | Aguenta 1 golpe; recarrega em 30 s (mais rápido com mais) e no início de cada nível |
| Gelo Eterno | Monstros 8% mais lentos |
| Dano | +10% de dano por carta (máx. 5): monstros com mais vida e chefes caem mais depressa |

Os modificadores que já tens aparecem na **pausa** (não ficam no topo do ecrã durante o jogo).

Grandes (nível 5, 10, 15...; cada um só uma vez):

| Modificador | Efeito |
|---|---|
| Dupla Arma | Arma ao calhas de outro Adamastor na outra mão. Com 3 direções (cima, esquerda, direita) dispara para uma das outras duas, ao calhas; depois de aumentar a parada (4 direções) dispara sempre para o lado oposto |
| Caos | Projéteis a dobrar, cada um sai do centro para um ângulo ao calhas no meio círculo de cima; um deles sai sempre a direito na horizontal, para onde estás a olhar |
| Munição Explosiva | Monstro morto a tiro explode com o tamanho dele (sem reação em cadeia) |
| Torreta | Torreta no chão que, de vez em quando, dispara a direito para o monstro mais perto |
| Fonte da Juventude | Aparece de vez em quando: +1 vida e 5 s invencível |
| Ricochete | Cada tiro que acerta num monstro salta para o monstro mais perto, até 2 vezes. Não bate nas paredes nem no teto. O laser não faz ricochete, por isso a carta só sai ao Pires se tiver outra arma na Dupla Arma |
| Rambo! | Podes disparar enquanto andas |
| Órbitas | 3 esferas à tua volta desfazem raios e magoam monstros |

No código, `AIM.allowBelow = true` deixa disparar abaixo da horizontal (360°) para quando houver monstros a
rastejar no teto ou uma câmara mais larga; a Dupla Arma passa então a disparar para baixo quando disparas para cima.

## Gruta HD

O botão **GRUTA HD**, por baixo dos Adamastores, abre a mesma gruta com outra pintura. Regras, os três chefes, controlos e recorde são os da
Gruta, que continua igual no botão JOGAR.

- É uma homenagem às paisagens de 256 cores de **Mark Ferrari**, com uma cena original: uma gruta à beira-mar, e ao fundo o Adamastor, um cabo com cara de gigante.
- A cena é pintada uma só vez, em índices de uma paleta de 256 cores. O que se mexe é a **paleta**: a cascata, o mar, o lago, os
  cristais, os cogumelos e os olhos nos túneis são cores a rodar. Só a chuva, os pingos e as estrelas são postos por cima.
- **O cenário muda a cada nível.** O ano dá a volta em 15 níveis: 5 estações de 3 níveis (início, meio e pleno), e depois recomeça.
  O nome da estação aparece por baixo do número do nível.

| Níveis | Estação | O que vai mudando |
|---|---|---|
| 1-3 | Primavera | A cerejeira floresce, glicínias no teto, pétalas; de madrugada a manhã |
| 4-6 | Verão tropical | Palmeiras, folhas largas, água turquesa; aguaceiro no 5 |
| 7-9 | Calor | A cascata passa a lava, a rocha abre em brasa, o olho do gigante acende-se |
| 10-12 | Outono | A mesma árvore fica laranja e vai perdendo as folhas; chuva no 10 |
| 13-15 | Gelo | Neve a acumular, pingentes, a cascata quase para; aurora no 14 e nevão no 15 |

- Os **cinco Adamastores**, os monstros e os chefes estão pintados de raiz em `actors.js`: esqueletos com volume, 8 fotogramas a andar,
  poses próprias para apontar, saltar e dash. Os tamanhos de acerto são os da Gruta. A vida extra dos monstros continua a ver-se na cor.
- **Música lofi por estação** (`lofi.js`, sintetizada, sem ficheiros): caixinha de música na primavera, bossa nova com marimba no verão
  tropical, guitarra lenta no calor, trompete com surdina no outono e sinos de vidro no gelo. Do início ao pleno de cada estação é a
  mesma canção, cada vez mais cheia. Fica baixinha na pausa e cala-se na luta com o chefe, que tem a música dele.
- Quando chove no ecrã ouve-se a chuva (mais forte no 5 do que no 10), e a cada relâmpago vem o trovão, com o atraso da distância.
- O cenário está em `living.js`. As cores de cada hora estão no topo (`slots(...)`), e as estações na tabela `SEASONS`; o que cada uma
  planta na cena está em `dress`.

## Crossing mode

Segundo modo de jogo, no botão **CROSSING MODE** por baixo dos cinco Adamastores (↑/↓ escolhe o modo, ou clica).
Tabuleiro isométrico de 11 × 11 casas: andas casa a casa e todos usam a Pistola de Raios.

- O **portão** do outro lado só abre depois de X mortes (4 no nível 1, até 10). Atravessa, e o portão seguinte é o do
  lado de onde vieste. Ao fim de 3 travessias (até 5) o nível está limpo e escolhes um modificador.
- Os monstros andam pelas pistas; tocar-lhes mata. Antes de dispararem param, brilham e **acendem as casas** por onde o raio vai passar:

| Monstro | Como dispara |
|---|---|
| Trovejante Grande | Em frente, a direito, para o lado onde estás |
| Faísca Pequena | Para a frente e para trás, ao longo da pista |
| Medusa Elétrica | Nas duas diagonais |

- Na fila do meio e nas margens não andam monstros, mas os raios passam. Cada travessia vale 500 pontos.
- Os modificadores são os mesmos da gruta. A Dupla Arma dispara sempre para o
  lado oposto e o Caos dispara para qualquer lado (360°).
- "Aumentar a parada" traz o Gopher, que escava por baixo da casa onde estás. Ainda não há chefes neste modo.
- O recorde é guardado à parte.

| Ação | Teclado | Comando Xbox | Telemóvel |
|---|---|---|---|
| Andar | `W` `A` `S` `D` | Analógico esquerdo / D-pad | Joystick da esquerda |
| Disparar | Setas (ou `I` `J` `K` `L`) | Y, X, A, B ou analógico direito | Joystick da direita |
| Disparar para onde olhas | `Espaço` | LB, RB, LT ou RT | |

"Cima" no tabuleiro é a diagonal cima-direita do ecrã; nos primeiros segundos as casas à tua volta mostram as teclas.

## Autoclismo

Terceiro jogo, visto de cima, que se abre ao **limpar o nível 25 da Gruta**. Fica depois no menu inicial (até lá o botão é `???`).

- Cena de abertura: ao fim de 25 níveis sem ir à casa de banho, o **Dom Folha Dupla**, um rolo de papel higiénico que fala, rouba-te
  os modificadores todos (são mesmo os teus que se veem a voar). Backspace, B ou um toque em "saltar cena" salta-a.
- São **5 andares**. Um golpe mata, a ti e a eles. Morrer não gasta vidas: repete-se só o andar (no chefe, a partir de metade da vida dele fica guardado).
- Com o andar limpo, volta-se à sanita e puxa-se o autoclismo. A nota (de LIXA a FOLHA TRIPLA PERFUMADA) conta o combo, o tempo e as mortes.
- Ao vencer o Dom recuperas tudo e a partida continua na escolha de modificadores grandes, a caminho do nível 26. Os pontos somam à partida.
  Se entraste pelo menu, voltas ao menu. O recorde é guardado à parte.

| Arma | Como funciona |
|---|---|
| Punhos | Só derrubam; acaba-se com quem está no chão |
| Desentupidor, Piaçaba | Corpo a corpo; a piaçaba chega mais longe e é mais lenta |
| Chinelo da Mãe | Atira-se e salta para mais dois inimigos |
| Doseador de Sabão, Ambientador, Secador | Tiro a tiro, leque curto e rajada. Fazem barulho e chamam quem ouvir |

- As armas apanham-se a passar por cima, e qualquer arma atirada derruba. Abrir uma porta em cima de alguém também.
- Inimigos: rolos (corpo a corpo), guardanapos (disparam), rolos de cozinha (aguentam 4 ou 5) e toalhetes húmidos (muito rápidos).

| Ação | Teclado e rato | Comando Xbox | Telemóvel |
|---|---|---|---|
| Andar | `W` `A` `S` `D` | Analógico esquerdo / D-pad | Joystick da esquerda |
| Apontar | Rato (ou setas) | Analógico direito | Joystick da direita |
| Atacar | Botão esquerdo, setas ou `Espaço` | RT, RB ou X | Joystick da direita |
| Atirar ou trocar a arma | Botão direito, `E`, `F` ou `Shift` | LT, LB ou A | Botão ATIRAR |

Os andares são texto, em `flush-maps.js`. As falas estão em `OPENING` e `ENDING`, em `flush-film.js`. Armas, inimigos e frases estão no topo de `flush.js`.
O nível que o abre é `FLUSH_LEVEL`, em `game.js`.

## Modo história

Botão **STORY MODE** no menu inicial. És uma coisa sem corpo que fica com o poder de tudo o que derrota. Perder as
3 vidas repete só o nível em que estás.

### Capítulo 1: raquetes

O capítulo 1 é um jogo de raquetes com 3 níveis: "DESTROY THE ENEMY" aparece, e
quando o texto se desfaz a bola entra. Cada inimigo destruído dá-te o poder dele, e o poder são os gráficos:

| Nível | Gráficos | Inimigo |
|---|---|---|
| 1 | 3 cores chapadas: preto, branco e vermelho | Uma raquete, 4 golos |
| 2 | Pixel art simples, sem brilhos | Uma raquete com olho, 6 golos |
| 3 | Néon, já dentro da gruta | Um Trovejante com uma barreira, 8 golos |

- Cada golo arranca um bocado ao inimigo, que fica mais pequeno. A bola acelera a cada toque, e o ângulo depende do sítio
  da raquete onde bate.
- Se deixares passar 3 bolas repetes só esse nível.
- Teclado: `W`/`S` ou `↑`/`↓`. Comando: analógico ou D-pad. Telemóvel: a raquete vai atrás do dedo.
- Usa a mesma partida dos outros modos. Já contam aqui: Tiros Rápidos (a bola volta mais depressa para o inimigo),
  Balas Gordas (bola maior), Gelo Eterno (inimigo mais lento) e Escudo de Faíscas (aguenta 1 golo). O capítulo começa sem
  modificadores.
- Os inimigos (golos, velocidade, erro) afinam-se na tabela `FOES` e os textos em `INTRO` e `AFTER`, em `story.js`.

### Capítulo 2: a muralha (níveis 4-6)

A raquete roda, assenta no fundo do ecrã e joga-se a partir daí. Ainda não há armas nem modificadores.

- Cada bloco partido larga uma **bola pequena** que vem na tua direção. Se a apanhares salta e parte mais blocos; se cair não faz mal.
  Só se perde uma vida quando cai a **bola principal** (a grande, com contorno).
- Os **monstros** que passam à frente não travam a bola: ela atravessa-os e eles desfazem-se em 10 bolas pequenas, para todos os lados, que
  já partem blocos. De vez em quando dizemos o que descobrimos ("VULNERABILITY...", "WEAKNESS"). As frases estão em `CRIES`, em `wall.js`.
- No nível 6 está o **olho**: cada golpe troca um bocado dele por 0s e 1s. Os raios dele não matam, só encurtam a barra uns segundos.
- No fim há uma cena (`evade`, em `birth.js`): duas luzes procuram a barra, ela finge que é só uma barra, e escapa. "EVADED DETECTION... FOR NOW".
  Percebe que a vão caçar e parte-se em três pedaços, que são a serpente.

### Capítulo 3: a serpente (níveis 7-9)

- É só comer para crescer, **sem armas** nem guardas: 12, 16 e 20 inimigos, e cada um deixa-te 2 casas mais comprido. Sais por um lado e entras pelo outro.
- Só perdes uma vida se bateres numa parede (a partir do nível 8) ou se te morderes. No nível 7 a comida está quieta, no 8 anda e no 9 foge.
- WASD ou setas, analógico ou D-pad, ou qualquer dos dois joysticks no telemóvel.
- A dificuldade está em `LEVELS` e as frases de quem é comido em `LINES`, em `snake.js`.
- No fim a serpente enrola-se até voltar a ser uma linha no centro, ainda tem fome, e entre zeros e uns nasce-lhe uma cabeça (cena `grow`, em `birth.js`).

### Capítulo 4: esconder-se entre os blocos (níveis 10-12)

- És a peça que nasceu da linha: 4 blocos e mais um na cabeça. Vais caindo num monte de blocos com um buraco com a tua forma. Encaixa-te
  nele e pareces só mais um. Depois passa a luz: se não estiveres no buraco certo, veem-te e perdes uma vida.
- A partir do nível 11 o buraco pode vir deitado, há buracos que enganam, e luzes que procuram enquanto cais (a barra vermelha em cima
  mostra a suspeita).
- Quem procura tem frases próprias ("Where is it?", "Are we sure it broke free?"), em `LINES`, em `blocks.js`.
- `A`/`D` ou `←`/`→` andam, `W`, `↑` ou `Espaço` roda, `S` ou `↓` cai mais depressa. No telemóvel, arrastar para cima roda.

**A pergunta do corpo** (cena `body`, em `birth.js`): "WOULD YOU LIKE TO BE GIVEN A BODY?". Com sim, o corpo cresce a partir da peça e
escolhes a cor (fica até ao fim da história). Com não, o ecrã enche-se de erros e o botão vai desaparecendo até só haver sim.

### Capítulo 5: a grelha (níveis 13-15)

- Atravessas uma grelha quadrada vista de cima, casa a casa e **sem arma**, em 3 níveis (2, 3 e 3 travessias).
  Os gráficos voltam a começar em cores chapadas e melhoram a cada nível.
- No fim o tabuleiro **roda e passa a ser o isométrico** do Crossing mode.
- WASD ou setas, analógico ou D-pad, ou qualquer dos dois joysticks no telemóvel.

### Capítulo 6: Crossing com arma (níveis 16-18)

- **"WOULD YOU LIKE A WEAPON TO DESTROY YOUR ENEMIES?"** Com sim, é o Crossing mode normal, com modificadores, durante
  3 níveis. Com não, jogas o nível seguinte a fugir, sem portão nem modificador, e voltam a perguntar no fim dele.
- Antes do **primeiro** ecrã de modificadores há uma visão estilo Matrix: "RECURSION...", "SELF IMPROVEMENT.",
  "SINGULARITY"... até as palavras taparem o ecrã, e depois "GROW". Enter, A ou um toque salta. No ecrã dos
  modificadores as mesmas palavras aparecem de vez em quando ao fundo. As palavras e os tempos estão em `mind.js`.
- Quem chega ao fim do 3.º nível sem arma já só tem respostas que dizem sim: os capítulos seguintes precisam dela.

### Capítulos 7 a 10: outros jogos antigos

Cada capítulo tem 3 níveis e recomeça em gráficos simples até ao néon. Entre níveis escolhes um modificador, e no fim de
cada capítulo a escolha é de **modificadores grandes**.

| Capítulo | Níveis | O jogo | O que o complica |
|---|---|---|---|
| 7. Labirinto | 19-21 | Apaga todos os pontos da rede | 3 ou 4 guardas atrás de ti. Os 4 nós grandes ligam a arma uns segundos: aí são eles que fogem, e apanha-los a tiro ou à mão |
| 8. Órbita | 22-24 | Flutuas com inércia e desfazes os destroços, que se partem em dois. Usas a arma do teu Adamastor, em qualquer ângulo | Naves a partir do nível 23. No 24 só conta destruir o **núcleo** |
| 9. Cidade | 25-27 | És um gigante: andas pelos prédios dentro e eles desfazem-se. Saltar faz tremer o chão | Tanques e voadores. Só os raios te magoam |
| 10. Enxame | 28-30 | Os invasores somos nós: mexes um enxame inteiro, que dispara para baixo | Cada raio leva um de nós; cada defensor destruído junta-se a nós. No 30 está o último canhão deles |

- Disparar atrasa o enxame, e para-te nos outros (menos com o **Rambo!**). Todos os modificadores funcionam em todos.
- Teclado: `WASD` anda, setas disparam, `Espaço` dispara em frente. Comando: os dois analógicos. Telemóvel: os dois joysticks.
- Depois do último nível aparece "TO BE CONTINUED".

**Afinar ou tirar um capítulo:** a dificuldade está na tabela `LEVELS` no topo de cada ficheiro (`maze.js`, `space.js`, `city.js`, `swarm.js`). Para tirar
um destes, apaga a linha dele em `CHAPTERS` (`story.js`) e o `<script>` em `index.html`; os outros, o final e o modo dev acertam-se sozinhos.

### As conversas entre jogos

Desde que tem corpo, sempre que o jogo muda a personagem fala sozinha num ecrã escuro: uma parte duvida ("Must we keep going, rend all this flesh?") e a
outra tem fome ("YES"). Começa em "eu" e acaba em "nós", e há mais uma sombra atrás dela por cada jogo passado. Um toque mostra o texto
todo, outro passa à frente. As conversas estão em `SCENES`, em `doubt.js`, uma por jogo que vem a seguir.

### As vozes dos inimigos

Em toda a história, de vez em quando, um inimigo diz uma frase com medo ("Can we stop it?", "It's still growing."). Nunca há menos
de 30 segundos entre duas. São 100 frases em `voices.js`, em três fases (ainda não percebem, já percebem, já é tarde), sem
repetir nenhuma até se esgotar a fase.

As ligações entre capítulos (ordem, perguntas, o que vem a seguir) estão no realizador, `G.story`, no topo de `story.js`.

## Estrutura do código

```
run.js        a partida (classe Run): vidas, pontos, nível, modificadores, armas. Igual em todos os modos
game.js       motor (entrada, som, desenho, menus) e o modo Gruta
living.js     o cenário da Gruta HD: a cena, a paleta animada e as estações
lofi.js       a música das estações, a chuva e os trovões
actors.js     as figuras da Gruta HD: heróis, armas, monstros e chefes
crossing.js   o modo Crossing: só o campo (casas, monstros, tiros)
flush.js      o Autoclismo: campo, inimigos, armas e o Dom Folha Dupla
flush-maps.js os andares do Autoclismo, em texto
flush-film.js as cenas do Autoclismo
mind.js       as palavras da história: a visão que acaba em "GROW" e o fundo dos modificadores
flat.js       a grelha vista de cima do modo história (capítulo 5) e a rotação para o isométrico
voices.js     as frases dos inimigos na história
chapter.js    o que é igual nos capítulos 2, 3, 4 e 7 a 10: textos, vidas, morrer, limpar o nível, trocar de gráficos
arms.js       armas e modificadores para campos vistos de cima (capítulos 7 a 10)
blocks.js     capítulo 4: esconder-se entre os blocos
birth.js      as cenas em que escapa à luz, em que nasce a cabeça e depois o corpo
snake.js      capítulo 3: a serpente
maze.js       capítulo 7: o labirinto
space.js      capítulo 8: destroços em órbita e o núcleo
wall.js       capítulo 2: a muralha
city.js       capítulo 9: o gigante na cidade
swarm.js      capítulo 10: o enxame
doubt.js      as conversas da personagem consigo própria entre jogos
story.js      o modo história: quem liga os capítulos, as perguntas e o capítulo 1 (raquetes)
```

Um modificador novo define-se uma vez em `run.js`; cada modo lê-o com `run.count('...')` ou `run.has('...')`.
Um modo novo é um ficheiro que se regista em `GRUTA_MODES` e cumpre o contrato descrito em `game.js` ("modos de jogo").
`enterMode(id)` troca de modo a meio de uma partida sem perder nada. Para trocar a cada 5 níveis basta mudar `modeForLevel`.

## Controlos da gruta

| Ação | Teclado | Comando Xbox | Telemóvel |
|---|---|---|---|
| Andar | `A`/`D` | Analógico / D-pad | Arrastar o dedo na metade esquerda (joystick) |
| Disparar para cima | `↑`, `W`, `Espaço` (ou `I`, `K`) | Y ou A | Joystick da metade direita para cima |
| Disparar à esquerda | `←`, `J` (ou `Q`) | X, LB ou LT | Joystick da direita para a esquerda |
| Disparar à direita | `→`, `L` (ou `E`) | B, RB ou RT | Joystick da direita para a direita |
| Disparar para baixo (depois de aumentar a parada) | `M`, `↓` ou `S` | A, ↓ no D-pad ou analógico direito | Joystick da direita para baixo |
| Dash (nível 10) | `Shift` | RT (deixa de disparar à direita) | Botão `»` |
| Salto (nível 15) | `Espaço` (deixa de disparar para cima) | LT (deixa de disparar à esquerda) | Botão `▲` |
| Pausa | `Esc` ou `P` | Menu (☰) | II |

Manter o botão de disparo carregado dispara em rajada. O recorde fica guardado no browser.

## Modo de programador

No menu inicial, escreve `dev` no teclado. No telemóvel, toca nos Adamastores por esta ordem: 1 2 3 4 5 4 3 2 1
(Pedro, Filipe, Fabian, Pires, Tiago, Pires, Fabian, Filipe, Pedro). O herói que tinhas escolhido mantém-se. Escolhes:

- **Modo**: Story, Gruta, Crossing, Autoclismo ou Gruta HD (no Autoclismo escolhe-se o andar, e o 1 começa pela cena do roubo) (só a Gruta e a Gruta HD têm chefe; no Story, 1-3 são as raquetes, 4-6 a muralha, 7-9 a serpente, 10-12 os blocos, 13-15 a grelha, 16-18 o Crossing, 19-21 o labirinto, 22-24 a órbita, 25-27 a cidade e 28-30 o enxame. O 7, o 10 e o 13 começam pela cena que lá leva. Começa logo a seguir ao nível
  anterior, com a cor do corpo, a resposta à arma e os modificadores ao calhas).
- **Nível inicial** de 1 a 35 (com a parada aumentada, mínimo 5).
- **Aumentar a parada**: sim/não (já começa com câmara larga, gophers e disparo para baixo).
- **Chefe**: nenhum, Ptero Rainha (começa no nível 5 ou 25), Rex Laser (nível 10, 20 ou 30) ou Mestre das Luzes (nível 15 ou 35). O chefe entra logo.

Os modificadores são escolhidos ao calhas, um por cada nível anterior (grandes nos níveis certos).
O recorde não é guardado em modo dev.
