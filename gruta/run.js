// Partida (Run): tudo o que o jogador leva consigo de um modo de jogo para o outro.
//
// Os modificadores, a vida, a pontuação, o nível e os reforços dos monstros vivem aqui e em mais
// lado nenhum. Um modo (a gruta, a travessia, os que vierem) só tem o seu campo: posições,
// monstros, tiros. Trocar de modo a meio de uma partida é trocar o campo e ficar com a mesma Run.
//
// Medidas: as armas dão velocidades em "px da gruta" por passo (60 passos = 1 s). Um modo com
// outra escala multiplica-as pela sua (ver UNIT em crossing.js).
//
// Script normal (não é módulo) para o jogo continuar a abrir com duplo clique no index.html.

window.GRUTA_CORE = (() => {
  'use strict';

  const LIVES = 3;
  const EXTRA_LIFE = 20000;
  const BIG_EVERY = 5; // ao chegar ao nível 5, 10, 15... o modificador é GRANDE
  const ANTE_POINTS = 1.5; // depois de aumentar a parada os pontos valem mais 50%
  const SPEED_EVERY = 20 * 60; // a cada 20 s de jogo os monstros ficam 1% mais rápidos
  const MULTI_EVERY = 3; // o +1 Projétil só aparece nas cartas uma vez a cada 3 níveis
  const HP_MUL = 1.5; // vida de todos os inimigos e chefes, em todos os modos (1 = a original)
  /** Vida n já multiplicada por HP_MUL. O que sobra é à sorte: 1 dá 1 ou 2, metade das vezes cada (em média, 1,5). */
  const scaleHp = (n) => Math.floor(n * HP_MUL) + (Math.random() < (n * HP_MUL) % 1 ? 1 : 0);
  const DEG = Math.PI / 180;
  const ARC_PER_EXTRA = 10 * DEG; // cada projétil extra abre o leque 10° (tiros a 10° uns dos outros)
  const LASER_FAN = 20 * DEG; // os raios do laser ficam mais afastados do que os tiros

  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  // Os 5 Adamastores da arena (cores iguais às dos lutadores)
  // Cada um tem a sua arma, com um padrão de ataque diferente.
  const HEROES = [
    { id: 'pedro', name: 'Pedro', color: '#3da5ff', weapon: 'blaster' },
    { id: 'filipe', name: 'Filipe', color: '#ff8a00', weapon: 'shotgun' },
    { id: 'fabian', name: 'Fabian', color: '#22d3ee', weapon: 'boomerang' },
    { id: 'pires', name: 'Pires', color: '#c084fc', weapon: 'laser' },
    { id: 'tiago', name: 'Tiago', color: '#4ade80', weapon: 'missile' },
  ];

  // cool = passos entre disparos (60 passos = 1 s); len = comprimento da arma em pixels da arte
  const BOOM_SPEED = 28; // bumerangue: px por passo
  const WEAPONS = {
    blaster: { name: 'Pistola de Raios', desc: 'Normal: um tiro rápido de cada vez', cool: 13, len: 5, sfx: 'shoot', flash: 120 },
    shotgun: { name: 'Caçadeira', desc: '3 balas em arco, mas dispara mais devagar', cool: 36, len: 7, sfx: 'shotgun', flash: 170, rumble: [0.25, 60] },
    boomerang: { name: 'Bumerangue', desc: 'Voa muito rápido até ao fim da gruta, atravessa monstros e volta à mão', cool: 30, len: 2, max: 2, sfx: 'boom', flash: 80 },
    laser: { name: 'Laser da Justiça', desc: 'Um raio que atravessa tudo até ao fim da gruta', cool: 34, len: 5, sfx: 'laser', flash: 160, rumble: [0.2, 80] },
    missile: { name: 'Mísseis Teleguiados', desc: 'Lentos, mas vão atrás do monstro mais perto', cool: 24, len: 6, sfx: 'missile', flash: 110 },
  };

  // ==================================================================== modificadores
  // Pequenos: um a escolher entre 3 sempre que se limpa um nível (acumulam até "max").
  const MODS = {
    speed: { name: 'Tiros Rápidos', desc: ['+20% velocidade dos', 'projéteis', '(não muda o laser)'], max: 6, color: '#67e8f9' },
    multi: { name: '+1 Projétil', desc: ['mais um tiro em leque', 'cada extra abre +10°', '(só 1 vez a cada 3 níveis)'], max: 8, color: '#fde047' },
    dmg: { name: 'Dano', desc: ['+10% de dano', 'em cada tiro'], max: 5, color: '#ef4444' },
    regen: { name: 'Regeneração', desc: ['+1 vida a cada', '100 mortes', '(mais: menos mortes)'], max: 4, color: '#4ade80' },
    rate: { name: 'Gatilho Leve', desc: ['disparas 15%', 'mais depressa'], max: 5, color: '#f472b6' },
    pierce: { name: 'Perfurantes', desc: ['cada tiro atravessa', '+1 monstro'], max: 4, color: '#c084fc' },
    fat: { name: 'Balas Gordas', desc: ['tiros maiores:', 'acertam mais fácil'], max: 4, color: '#fca5a5' },
    shield: { name: 'Escudo de Faíscas', desc: ['aguenta 1 golpe', 'recarrega em 30 s', '(mais: mais rápido)'], max: 3, color: '#93c5fd' },
    frost: { name: 'Gelo Eterno', desc: ['monstros 8% mais', 'lentos'], max: 4, color: '#bae6fd' },
  };
  // Grandes: ao chegar ao nível 5 (e depois a cada 5). Cada um só uma vez.
  const BIGS = {
    dual: { tag: 'DUPLA', name: 'Dupla Arma', desc: ['arma de outro Adamastor', 'na outra mão: dispara', 'para o lado oposto'], color: '#f59e0b' },
    chaos: { tag: 'CAOS', name: 'Caos', desc: ['projéteis a dobrar,', 'cada um para um lado', 'ao calhas'], color: '#f43f5e' },
    explode: { tag: 'EXPLOSIVA', name: 'Munição Explosiva', desc: ['monstro morto a tiro', 'explode do tamanho', 'dele'], color: '#f97316' },
    turret: { tag: 'TORRETA', name: 'Torreta', desc: ['uma torreta no chão', 'dispara de vez em', 'quando a um monstro'], color: '#a3e635' },
    fountain: { tag: 'FONTE', name: 'Fonte da Juventude', desc: ['aparece às vezes:', '+1 vida e 5 s', 'invencível'], color: '#38bdf8' },
    rambo: { tag: 'RAMBO', name: 'Rambo!', desc: ['podes disparar', 'enquanto andas'], color: '#84cc16' },
    bounce: { tag: 'RICOCHETE', name: 'Ricochete', desc: ['cada tiro salta para', 'o monstro mais perto', '(2 vezes)'], color: '#fb923c' },
    orbit: { tag: 'ÓRBITAS', name: 'Órbitas', desc: ['3 esferas à tua volta', 'desfazem raios e', 'magoam monstros'], color: '#2dd4bf' },
  };

  // Ricochete: o tiro salta de um monstro para outro (nunca nas paredes). O laser não faz ricochete.
  const RICO_HOPS = 2; // saltos por tiro
  const RICO_RANGE = 420; // até onde salta, em px da gruta
  /** Vira o tiro para (dx, dy) e gasta um salto. Devolve a direção; a velocidade no campo é com o modo. */
  function ricochet(sh, dx, dy) {
    sh.bounce--;
    sh.a = Math.atan2(dy, dx);
    sh.front = [Math.cos(sh.a), Math.sin(sh.a)];
    if (sh.life !== undefined) sh.life = Math.max(sh.life, 40);
    return sh.front;
  }

  /** Desvios (rad) de n projéteis em leque: arco total (n-1)*10°, igualmente espaçados à volta de 0.
   *  n=2 -> -5°,+5° · n=6 -> -25,-15,-5,5,15,25. */
  function fanOffsets(n, step = ARC_PER_EXTRA) {
    const out = [];
    for (let i = 0; i < n; i++) out.push((i - (n - 1) / 2) * step);
    return out;
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ==================================================================== a partida
  class Run {
    constructor(hero = 0) {
      this.hero = hero; // índice em HEROES
      this.score = 0;
      this.lives = LIVES;
      this.nextLife = EXTRA_LIFE;
      this.level = 1;
      this.playT = 0;
      this.speedMul = 1;
      this.kills = 0;
      this.regenKills = 0;
      this.mods = {}; // pequenos: { chave: quantos }
      this.bigs = {}; // grandes: { chave: true }
      this.offWeapon = null; // arma da Dupla Arma
      this.shield = false;
      this.shieldT = 0;
      this.multiSeen = undefined;
      this.ante = false;
      this.rerolls = 0;
      this.mon = { speed: 0, hp: 0, dmg: 0 }; // reforços dos monstros comprados com rerolls
      this.bossReward = false; // a próxima escolha é de modificadores grandes
      this.devRun = false;
      this.bodyColor = null; // cor do corpo escolhida na história (null = a do Adamastor)
      this.home = 'cave'; // gruta a que se volta depois do Autoclismo ('cave' ou 'living')
      this.flushDone = false; // já passou pelo Autoclismo (flush.js)
      this.stolen = null; // o que o Dom Folha Dupla levou, enquanto não se recupera
      this.armed = true; // false: ainda não aceitou a arma (história)
    }

    /** Autoclismo: ficam-te com os modificadores todos... */
    stealPower() {
      if (this.stolen) return;
      const { mods, bigs, offWeapon } = this;
      this.stolen = { mods, bigs, offWeapon };
      Object.assign(this, { mods: {}, bigs: {}, offWeapon: null, shield: false });
    }
    /** ...e depois devolvem. */
    returnPower() {
      if (!this.stolen) return;
      Object.assign(this, this.stolen);
      this.stolen = null;
      this.fillShield();
    }

    /** O Adamastor escolhido, com a cor de corpo desta partida. */
    look() { return this.bodyColor ? { ...HEROES[this.hero], color: this.bodyColor } : HEROES[this.hero]; }

    // ---- o que cada modificador vale (igual em todos os modos)
    count(k) { return this.mods[k] || 0; }
    has(k) { return !!this.bigs[k]; }
    projSpeed() { return 1 + 0.2 * this.count('speed'); }
    shotPad() { return 8 * this.count('fat'); }
    coolMul() { return Math.pow(0.85, this.count('rate')); }
    dmgMul() { return 1 + 0.1 * this.count('dmg'); }
    /** Velocidade dos monstros: tempo de jogo, rerolls e Gelo Eterno. */
    monsterMul() { return this.speedMul * (1 + this.mon.speed) * Math.pow(0.92, this.count('frost')); }
    regenEvery() { return Math.ceil(100 / this.count('regen')); }
    shieldEvery() { return Math.round((30 * 60) / this.count('shield')); }
    cooldown(wk) { return Math.round(WEAPONS[wk].cool * this.coolMul()); }
    boomMax() { return WEAPONS.boomerang.max * (1 + this.count('multi')); }

    // ---- escudo
    fillShield() { if (this.count('shield')) { this.shield = true; this.shieldT = 0; } }
    /** Um passo de recarga. Devolve true no passo em que o escudo volta. */
    tickShield() {
      if (!this.count('shield') || this.shield || --this.shieldT > 0) return false;
      this.shield = true;
      return true;
    }
    /** Gasta o escudo, se houver. Devolve true se aguentou o golpe. */
    absorbHit() {
      if (!this.shield) return false;
      this.shield = false;
      this.shieldT = this.shieldEvery();
      return true;
    }

    // ---- contagens
    /** Um passo de jogo: os monstros aceleram 1% a cada 20 s. Devolve true quando a velocidade muda. */
    tickSpeed() {
      this.playT++;
      const mul = 1 + 0.01 * Math.floor(this.playT / SPEED_EVERY);
      if (mul === this.speedMul) return false;
      this.speedMul = mul;
      return true;
    }
    /** Conta uma morte. Devolve true se a Regeneração deu uma vida. */
    countKill() {
      this.kills++;
      if (!this.count('regen') || ++this.regenKills < this.regenEvery()) return false;
      this.regenKills = 0;
      return true;
    }
    points(n) { return this.ante ? Math.round(n * ANTE_POINTS) : n; }

    // ---- vida dos monstros
    // Até ao nível 5 a base é 1 de vida. Depois há um patamar novo a cada 4 níveis (2 de vida a partir
    // do 6, 3 do 10, 4 do 14...), sempre ao calhas: a chance cresce 5% por nível, até 75%.
    // A base passa por scaleHp (+50% em média), por isso já no nível 1 metade dos monstros aguenta 2 tiros.
    rollHp() {
      const L = this.level;
      let hp = 1;
      for (let tier = 1; tier < 20; tier++) {
        const start = 2 + 4 * tier;
        if (L < start) break;
        if (Math.random() < Math.min(0.75, 0.2 + 0.05 * (L - start))) hp++;
        else break;
      }
      const extra = this.mon.hp; // reroll: chance de +1 vida (acima de 100% é +1 certo e o resto é chance)
      return scaleHp(hp) + Math.floor(extra) + (Math.random() < extra % 1 ? 1 : 0);
    }

    // ---- armas
    /** Desvios de cada projétil de uma arma em relação à direção do tiro. */
    weaponOffsets(wk) {
      const n = 1 + this.count('multi');
      if (wk === 'shotgun') { // 3 balas em ±20°; cada extra é mais uma bala e +5° de cada lado
        const half = 20 * DEG + (n - 1) * 5 * DEG;
        const k = 2 + n;
        return fanOffsets(k, (2 * half) / (k - 1));
      }
      if (wk === 'laser') return fanOffsets(n, LASER_FAN); // 1 raio; cada +1 Projétil é mais um raio no leque
      return fanOffsets(n);
    }
    /**
     * Projéteis de um disparo, um por ângulo, já com os modificadores. Sem posição: é o modo que os põe
     * no campo. a = ângulo, v = velocidade (px por passo). O laser não tem projéteis: devolve null.
     */
    volley(wk, angles, owner, color) {
      if (wk === 'laser') return null;
      const S = this.projSpeed();
      const base = { owner, color, pad: this.shotPad(), pierce: this.count('pierce'), hit: null, bounce: this.has('bounce') ? RICO_HOPS : 0 };
      return angles.map((a) => {
        switch (wk) {
          case 'shotgun': return { ...base, type: 'pellet', a, v: rnd(12.5, 14) * S, life: 46 };
          case 'boomerang': return { ...base, type: 'boom', a, v: BOOM_SPEED * S, sp: BOOM_SPEED * S, back: false, spin: 0, hit: new Set(), t: 0 };
          case 'missile': return { ...base, type: 'missile', a, v: 5 * S, vmax: 11 * S, life: 130, front: [Math.cos(a), Math.sin(a)] };
          default: return { ...base, type: 'bolt', a, v: 16 * S };
        }
      });
    }

    // ---- cartas
    /** 3 cartas ao calhas. mainWeapon = arma da mão principal neste modo (a Dupla Arma dá sempre outra). */
    dealCards(big, mainWeapon = HEROES[this.hero].weapon) {
      const multiOk = this.multiSeen === undefined || this.level === this.multiSeen || this.level - this.multiSeen >= MULTI_EVERY;
      const smalls = shuffle(Object.keys(MODS).filter((k) => this.count(k) < MODS[k].max && (k !== 'multi' || multiOk))).map((k) => ({ k, big: false }));
      let cards = [];
      // o laser não faz ricochete: só com outra arma na Dupla Arma é que a carta serve para alguma coisa
      const noRico = mainWeapon === 'laser' && (!this.offWeapon || this.offWeapon === 'laser');
      if (big) cards = shuffle(Object.keys(BIGS).filter((k) => !this.has(k) && !(k === 'bounce' && noRico))).slice(0, 3).map((k) => ({ k, big: true }));
      cards = cards.concat(smalls).slice(0, 3);
      if (cards.some((c) => c.k === 'multi')) this.multiSeen = this.level; // o +1 Projétil só volta daqui a 3 níveis
      for (const c of cards) { // escolhe já a arma para a carta a mostrar
        if (c.k === 'dual') c.weapon = pick(HEROES.filter((h, i) => i !== this.hero && h.weapon !== mainWeapon)).weapon;
      }
      return cards;
    }
    /** A escolha ao limpar o nível atual é de modificadores grandes? */
    bigNext() { return (this.level + 1) % BIG_EVERY === 0 || this.bossReward; }
    applyCard(c) {
      if (c.big) {
        this.bigs[c.k] = true;
        if (c.k === 'dual') this.offWeapon = c.weapon;
      } else {
        this.mods[c.k] = this.count(c.k) + 1;
        if (c.k === 'shield') this.fillShield();
      }
    }
    /** Reroll: os monstros ficam mais fortes ao calhas, e o k-ésimo reroll dá k vezes mais. Devolve o texto. */
    reroll() {
      const k = ++this.rerolls;
      switch (pick(['speed', 'hp', 'dmg'])) {
        case 'speed': this.mon.speed += 0.05 * k; return `MONSTROS +${5 * k}% VELOCIDADE`;
        case 'hp': this.mon.hp += 0.1 * k; return `MONSTROS: +${10 * k}% CHANCE DE +1 VIDA`;
        default: this.mon.dmg += 1; return `MONSTROS: CADA GOLPE TIRA ${1 + this.mon.dmg} VIDAS`;
      }
    }
  }

  return { HP_MUL, scaleHp, Run, HEROES, WEAPONS, MODS, BIGS, EXTRA_LIFE, BIG_EVERY, BOOM_SPEED, RICO_RANGE, ricochet, DEG, rnd, pick, shuffle };
})();

/** Modos de jogo em ficheiros próprios: cada um regista aqui uma função que recebe as ferramentas de game.js. */
window.GRUTA_MODES = {};
