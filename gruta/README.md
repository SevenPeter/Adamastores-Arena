# Gruta dos Adamastores

Atirador de caverna para 1 jogador, em pixel art, com os Adamastores da arena (Pedro, Filipe, Fabian, Pires e Tiago).
Página própria, sem ligação ao menu da Adamastores Arena. HTML5 + JavaScript puro, sem dependências.

**Link (GitHub Pages):** https://sevenpeter.github.io/Adamastores-Arena/gruta/

Também abre com duplo clique no `index.html` ou com o Live Server (`/gruta/`).

## Regras

- Estás no fundo de uma gruta: só andas para a esquerda e para a direita, e disparas para cima ou para os lados.
- Do teto descem voadores, uns mais rápidos, outros mais lentos, com padrões de voo diferentes. Disparam raios
  para baixo, mas nunca te tocam. Se um raio te acertar, morres. (Um tiro para cima também desfaz um raio.)
- A **Medusa Elétrica** brilha antes de disparar e larga dois raios na diagonal (baixo-esquerda e baixo-direita):
  mesmo por baixo dela estás a salvo, ao lado não.
- Das grutas da esquerda e da direita saem rastejantes que correm até ti. Se te tocarem antes de os matares, morres.
- Um tiro mata qualquer monstro.
- 3 vidas, vida extra a cada 20 000 pontos.
- A cada 10 000 pontos sobe o nível: mais monstros e mais tiros.
- Os monstros ficam 1% mais rápidos a cada 20 segundos de jogo (aparece no topo: VELOCIDADE +N%).

| Monstro | Pontos |
|---|---|
| Trovejante Grande (voador grande) | 115 |
| Faísca Pequena (voador pequeno) | 165 |
| Medusa Elétrica (dispara na diagonal) | 250 |
| Rastejante (sai das grutas laterais) | 200 |

## Armas

Cada Adamastor tem a sua arma, com um padrão de ataque diferente:

| Herói | Arma | Como funciona |
|---|---|---|
| Pedro | Pistola de Raios | Normal: um tiro rápido de cada vez |
| Filipe | Caçadeira | 5 balas em arco, mas dispara mais devagar |
| Fabian | Bumerangue | Voa muito rápido até ao teto (ou à parede), atravessa monstros e volta à mão; dispara mais devagar (máx. 2 no ar) |
| Pires | Laser da Justiça | Raios instantâneos e largos, a direito e na diagonal (para cima: 3 raios em leque; para o lado: a direito e na diagonal para cima), que matam tudo até ao fim da gruta; recarrega devagar |
| Tiago | Mísseis Teleguiados | Mais lentos, mas vão atrás do monstro mais perto à frente |

Todos os tiros desfazem os raios dos monstros que apanharem pelo caminho.

## Controlos

| Ação | Teclado | Comando Xbox | Telemóvel |
|---|---|---|---|
| Andar | `A`/`D` ou `←`/`→` | Analógico / D-pad | ◀ ▶ à esquerda |
| Disparar para cima | `W`, `↑`, `Espaço` (ou `I`, `K`) | Y ou A | ▲ |
| Disparar à esquerda | `J` (ou `Q`) | X, LB ou LT | ◀ à direita |
| Disparar à direita | `L` (ou `E`) | B, RB ou RT | ▶ à direita |
| Pausa | `Esc` ou `P` | Menu (☰) | II |

Manter o botão de disparo carregado dispara em rajada. O recorde fica guardado no browser.
