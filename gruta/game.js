// Gruta dos Adamastores: atirador de caverna para 1 jogador, em pixel art.
//
// Anda-se só para a esquerda e para a direita e dispara-se para cima ou para os lados.
// Do teto descem criaturas voadoras que largam raios (a Medusa Elétrica dispara na diagonal);
// das grutas laterais saem rastejantes que correm até nós. Cada tiro tira 1 de vida.
// Teclado, comando Xbox e ecrã tátil.
//
// A partida (vidas, pontos, nível, modificadores) vive em run.js e é igual em todos os modos de jogo.
// Este ficheiro tem o motor (entrada, som, desenho, menus) e o modo Gruta; crossing.js tem a Travessia.
//
// Pixel art: o jogo pensa em 1280x720, mas tudo é desenhado numa grelha de 320x180
// (cada "pixel" da arte = 4x4 pixels do ecrã). Só o brilho (bloom) dos tiros é suave.

(() => {
  'use strict';

  const { Run, HEROES, WEAPONS, MODS, BIGS, EXTRA_LIFE, BIG_EVERY, BOOM_SPEED, RICO_RANGE, ricochet, DEG, rnd, pick, scaleHp } = window.GRUTA_CORE;

  // ==================================================================== constantes
  const VERSION = '0.37'; // 0.<número do PR que trouxe esta versão>
  const PAINT = window.GRUTA_LIVING; // o cenário da Gruta HD (living.js)...
  const CAST = window.GRUTA_ACTORS; // ...e as figuras (actors.js)
  const W = 1280;
  const H = 720;
  const PX = 4; // tamanho de um pixel da arte
  const GROUND = 640;
  const MIN_X = 120;
  const MAX_X = W - 120;
  const levelQuota = (L) => 25 + 5 * L; // mortes para limpar o nível L (30, 35, 40...)
  const DEEP = 950; // fundo do túnel por baixo do chão (só se vê depois de "Aumentar a parada")
  const TUN_Y = 850; // altura dos gophers no túnel
  const ANTE_ZOOM = 0.75; // câmara afastada: cada pixel da arte passa a 3x3 (continua nítido)
  const FLYER_FLOOR = 430; // os voadores nunca descem abaixo disto (nunca nos tocam)
  const DARK = '#0d0f1a';
  // Movimentos que se desbloqueiam na Gruta, cada um com o monstro que o pede
  const FLUSH_LEVEL = 25; // limpar este nível abre o Autoclismo (flush.js)
  const DASH_LEVEL = 10; // dash e Banana Voadora (o nível do Rex)
  const JUMP_LEVEL = 15; // salto e Coco Martelo
  const DASH_T = 12; // passos que dura o dash
  const DASH_V = 22; // px por passo
  const DASH_GRACE = 8; // passos invencível depois de acabar
  const DASH_COOL = 60; // passos até poder repetir
  const JUMP_V = 10.5; // com GRAV dá ~110 px de altura e 0,7 s no ar
  const GRAV = 0.5;

  const MONSTERS = {
    big: { name: 'Trovejante Grande', points: 115 },
    small: { name: 'Faísca Pequena', points: 165 },
    medusa: { name: 'Medusa Elétrica', points: 250 },
    runner: { name: 'Rastejante', points: 200 },
    gopher: { name: 'Gopher Escavador', points: 300 },
    mini: { name: 'Ptero-Cria', points: 60 },
    banana: { name: 'Banana Voadora', points: 275 },
    coco: { name: 'Coco Martelo', points: 350 },
  };

  const weaponOf = (hero) => WEAPONS[hero.weapon];
  const BEAM_HALF = 7.5; // laser: meia largura extra de acerto (antes 6, +25%)

  // ==================================================================== pontaria (leques de projéteis)
  // Ângulos no ecrã: 0 = direita, -90° = cima, 180° = esquerda, +90° = baixo.
  // Para os leques usamos a "elevação" u = ângulo + 90°: u = 0 é para cima, -90° esquerda, +90° direita.
  // Por agora não se dispara abaixo da horizontal (|u| <= 90°). Para rastejantes no teto/chão e
  // uma câmara mais larga basta pôr AIM.allowBelow = true: passa a valer o círculo todo (360°).
  const AIM = { allowBelow: false };
  /** Converte elevações (u) em ângulos do ecrã, empurrando o leque todo para dentro dos limites
   *  (sem se sobrepor): se uma ponta passava abaixo da horizontal, o leque roda para cima. */
  function fitAim(us) {
    if (!AIM.allowBelow && us.length) {
      const lim = Math.PI / 2;
      let lo = Math.min(...us);
      let hi = Math.max(...us);
      if (hi - lo > 2 * lim) { // leque maior que 180°: aperta-o
        const mid = (hi + lo) / 2;
        const k = (2 * lim) / (hi - lo);
        us = us.map((u) => (u - mid) * k);
        lo = -lim; hi = lim;
      }
      const shift = lo < -lim ? -lim - lo : hi > lim ? lim - hi : 0;
      us = us.map((u) => u + shift);
    }
    return us.map((u) => u - Math.PI / 2);
  }
  /** Ângulo aleatório dentro da zona de pontaria (Caos): meio círculo de cima, ou 360°. */
  const randomAim = () => (AIM.allowBelow ? rnd(-Math.PI, Math.PI) : rnd(-Math.PI / 2, Math.PI / 2)) - Math.PI / 2;
  const elevation = (a) => { let u = a + Math.PI / 2; while (u > Math.PI) u -= 2 * Math.PI; while (u <= -Math.PI) u += 2 * Math.PI; return u; };

  // ==================================================================== modificadores
  // As contas estão todas na Run (run.js); aqui só há atalhos para a partida atual.
  const modN = (k) => G.run.count(k);
  const hasBig = (k) => G.run.has(k);
  const shotPad = () => G.run.shotPad();
  const monsterMul = () => G.run.monsterMul();

  // ==================================================================== vida dos monstros
  // Cor por vida: 1 = néon original. Quanto mais vida, menos néon e mais "blindado"
  // (vermelho quente -> carmim -> vinho -> ferro). Cada golpe volta um passo para o néon.
  // Para mais patamares basta acrescentar cores aqui (o último serve para tudo acima).
  const HP_TINT = [null, null, ['#ff3b5c', 0.45], ['#c81e3a', 0.6], ['#6b2140', 0.72], ['#78716c', 0.8]];
  const hpTint = (hp) => (hp <= 1 ? null : HP_TINT[Math.min(hp, HP_TINT.length - 1)]);
  function mix(a, b, k) {
    const x = parseInt(a.slice(1), 16);
    const y = parseInt(b.slice(1), 16);
    const ch = (s) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k);
    return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  }
  /** Paleta tingida conforme a vida (as chaves em "keep" ficam: olhos e escuros). */
  function tintPal(pal, hp, keep = '', white = false) {
    const t = hpTint(hp);
    if (!t && !white) return pal;
    const out = {};
    for (const k in pal) out[k] = keep.includes(k) && !white ? pal[k] : white ? mix(pal[k], '#ffffff', 0.85) : mix(pal[k], t[0], t[1]);
    return out;
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const snap = (v) => Math.round(v / PX); // coordenada do ecrã -> coordenada da grelha

  const store = {
    get(k, d) { try { const v = localStorage.getItem('gruta.' + k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('gruta.' + k, String(v)); } catch (e) { /* sem localStorage */ } },
  };

  // ==================================================================== som (WebAudio, sem ficheiros)
  let ac = null;
  function ensureAudio() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { /* sem som */ }
  }
  const SOUNDS = {
    shoot: [900, 380, 0.08, 'square', 0.05],
    zap: [1400, 300, 0.14, 'sawtooth', 0.04],
    zap2: [700, 1600, 0.16, 'triangle', 0.06],
    pop: [520, 90, 0.16, 'square', 0.09],
    popBig: [300, 50, 0.25, 'sawtooth', 0.11],
    runner: [180, 60, 0.2, 'square', 0.1],
    die: [500, 30, 0.9, 'sawtooth', 0.14],
    life: [600, 1500, 0.35, 'triangle', 0.1],
    level: [300, 1200, 0.5, 'square', 0.06],
    select: [520, 760, 0.06, 'square', 0.05],
    clink: [2200, 1800, 0.05, 'sine', 0.06],
    shotgun: [220, 40, 0.22, 'sawtooth', 0.12],
    boom: [500, 900, 0.12, 'triangle', 0.07],
    catch: [900, 1300, 0.06, 'square', 0.04],
    laser: [1800, 200, 0.28, 'sawtooth', 0.07],
    missile: [200, 600, 0.25, 'square', 0.06],
    roar: [170, 38, 1.3, 'sawtooth', 0.2],
    roar2: [95, 30, 1.3, 'square', 0.12],
    dig: [140, 70, 0.08, 'square', 0.04],
    dash: [260, 1300, 0.14, 'sawtooth', 0.06],
    jump: [260, 640, 0.14, 'square', 0.05],
    portal: [300, 1400, 0.22, 'sine', 0.07],
    horn: [440, 415, 0.5, 'sawtooth', 0.09],
    rev: [55, 210, 0.5, 'sawtooth', 0.13],
    skid: [3200, 1500, 0.5, 'noise', 0.35],
    screech: [1300, 2600, 0.5, 'sawtooth', 0.07],
    screech2: [2400, 900, 0.45, 'square', 0.05],
    egg: [600, 250, 0.12, 'triangle', 0.06],
    // modo história: bips secos
    paddle: [480, 470, 0.07, 'square', 0.06],
    paddle2: [360, 350, 0.07, 'square', 0.06],
    wall: [240, 235, 0.04, 'square', 0.05],
    score: [700, 1100, 0.3, 'square', 0.07],
    miss: [220, 90, 0.4, 'square', 0.08],
    power: [120, 1600, 0.9, 'sawtooth', 0.07],
    heart: [70, 38, 0.16, 'sine', 0.3],
    bone: [1100, 70, 0.09, 'square', 0.12],
    bone2: [160, 1500, 0.07, 'sawtooth', 0.1],
    flesh: [95, 28, 0.55, 'sawtooth', 0.2],
    squish: [260, 60, 0.12, 'triangle', 0.14],
    error: [196, 185, 0.16, 'square', 0.07],
    // Autoclismo ('noise' = ruído filtrado, a frequência é a do filtro)
    swing: [2600, 700, 0.12, 'noise', 0.25],
    rip: [5200, 1400, 0.24, 'noise', 0.5],
    thud: [420, 110, 0.16, 'noise', 0.8],
    spray: [6500, 2600, 0.22, 'noise', 0.4],
    soap: [760, 210, 0.1, 'square', 0.07],
    dryer: [340, 180, 0.07, 'sawtooth', 0.07],
    door: [160, 70, 0.14, 'square', 0.1],
    flush: [2600, 160, 1.7, 'noise', 0.9],
    talkHero: [300, 330, 0.04, 'square', 0.035],
    talkDom: [125, 105, 0.06, 'sawtooth', 0.07],
  };
  let noiseBuf = null;
  function noiseBuffer() {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  function sfx(name) {
    if (!ac || ac.state !== 'running') return;
    const [f0, f1, dur, type, vol] = SOUNDS[name];
    const t = ac.currentTime;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o = type === 'noise' ? ac.createBufferSource() : ac.createOscillator();
    let pitch = o.frequency;
    if (type === 'noise') {
      o.buffer = noiseBuffer();
      o.loop = true;
      const f = ac.createBiquadFilter();
      f.type = 'bandpass';
      pitch = f.frequency;
      o.connect(f).connect(g).connect(ac.destination);
    } else {
      o.type = type;
      o.connect(g).connect(ac.destination);
    }
    pitch.setValueAtTime(f0, t);
    pitch.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // ==================================================================== entrada
  // Ações: left, right, up (disparar para cima), fl (disparar à esquerda), fr (disparar à direita),
  // ok (confirmar), back, pause.
  // Modos em grelha (mode.grid): left/right/mu/md andam nas 4 direções e gl/gr/gu/gd disparam;
  // gf dispara para onde se está a olhar.
  const KEYMAP = {
    left: ['KeyA'], // andar só com A/D; as setas só disparam
    right: ['KeyD'],
    up: ['KeyW', 'ArrowUp', 'Space', 'KeyI', 'KeyK'],
    down: ['KeyM', 'ArrowDown', 'KeyS'], // disparar para baixo (depois de aumentar a parada)
    fl: ['KeyJ', 'KeyQ', 'ArrowLeft'],
    fr: ['KeyL', 'KeyE', 'ArrowRight'],
    ok: ['Enter', 'NumpadEnter', 'Space'],
    back: ['Escape', 'Backspace'],
    pause: ['Escape', 'KeyP'],
    mu: ['KeyW'],
    md: ['KeyS'],
    gu: ['ArrowUp', 'KeyI'],
    gd: ['ArrowDown', 'KeyK'],
    gl: ['ArrowLeft', 'KeyJ'],
    gr: ['ArrowRight', 'KeyL'],
    gf: ['Space'],
    dash: ['ShiftLeft', 'ShiftRight'],
    grab: ['KeyE', 'KeyF', 'ShiftLeft', 'ShiftRight'], // apanhar ou atirar a arma (mode.brawl)
    jump: ['Space'], // só com o salto desbloqueado; aí o Espaço deixa de disparar para cima (ver poll)
  };
  /**
   * Direção na grelha isométrica para um analógico (dx, dy no ecrã, dy para baixo): 0 cima, 1 direita,
   * 2 baixo, 3 esquerda. Na grelha "cima" é a diagonal cima-direita, por isso tanto vale empurrar a
   * direito para cima como seguir a diagonal do chão.
   */
  function isoSector(dx, dy) {
    const a = (Math.atan2(-dy, dx) * 180) / Math.PI;
    return a > 10 && a <= 100 ? 0 : a > -80 && a <= 10 ? 1 : a > -170 && a <= -80 ? 2 : 3;
  }
  /** O mesmo para grelhas vistas de cima (mode.grid === 'square'). */
  const squareSector = (dx, dy) => (Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 0 : 2) : dx > 0 ? 1 : 3);
  const sector = (dx, dy) => (mode.grid === 'square' ? squareSector : isoSector)(dx, dy);
  const MOVE4 = ['mu', 'right', 'md', 'left'];
  const FIRE4 = ['gu', 'gr', 'gd', 'gl'];
  const gridPlay = () => !!mode && mode.grid && G.scene === 'play' && !G.paused && !G.pick && !G.ask;
  // Modos na vertical (mode.vertical): só se anda para cima e para baixo (mu/md), com o analógico a
  // dar a velocidade ou, no telemóvel, atrás do dedo.
  const verticalPlay = () => !!mode && mode.vertical && G.scene === 'play' && !G.paused && !G.pick && !G.ask;
  let stickY = 0; // -1 cima .. 1 baixo
  // Modos livres (mode.free): anda-se e dispara-se em qualquer ângulo; ver vec().
  const freePlay = () => !!mode && mode.free && G.scene === 'play' && !G.paused && !G.pick && !G.ask && !G.film;
  let padVec = { move: null, fire: null };
  // Dash e salto: só na Gruta e só depois de desbloqueados.
  const cavePlay = () => !!mode && mode.cave && G.scene === 'play' && !G.paused && !G.pick && !G.ask && !G.cut;
  const canDash = () => cavePlay() && G.level >= DASH_LEVEL;
  const canJump = () => cavePlay() && G.level >= JUMP_LEVEL;
  const ACTIONS = Object.keys(KEYMAP);
  const keys = {};
  let tapped = new Set();
  // Modo de programador: escrever "dev" no menu inicial, ou tocar nos heróis pela ordem DEV_TAPS (telemóvel).
  let devBuf = '';
  let devHero = null;
  const DEV_TAPS = '012343210';
  let devTaps = []; // últimos heróis tocados: { i, was = o herói que estava escolhido antes }
  function openDev(hero) {
    G.dev = { row: 0, mode: Math.min(G.modeSel, DEV_MODES.length - 1), level: 1, ante: 0, boss: 0 };
    if (hero !== null) G.devHero = hero;
    devBuf = '';
    devTaps = [];
  }
  function devTap(i) {
    devTaps = [...devTaps, { i, was: G.hero }].slice(-DEV_TAPS.length);
    if (devTaps.map((q) => q.i).join('') === DEV_TAPS) openDev(devTaps[0].was);
  }
  addEventListener('keydown', (e) => {
    if (typeof G !== 'undefined' && G.scene === 'title' && !e.repeat && /^Key[A-Z]$/.test(e.code)) {
      const ch = e.code.slice(3).toLowerCase();
      if (ch === 'd') devHero = G.hero; // o D e o E também mudam de herói: repõe-se no fim
      devBuf = (devBuf + ch).slice(-3);
      if (devBuf === 'dev' && !G.dev) openDev(devHero);
    }
    if (!e.repeat) tapped.add(e.code);
    keys[e.code] = true;
    ensureAudio();
    if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Backspace') e.preventDefault();
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  /** Estado do ecrã tátil (preenchido pelos botões HTML). */
  const touch = { held: new Set(), tapped: new Set(), y: null, vec: { move: null, fire: null } }; // y = altura do dedo (modos na vertical); vec = joysticks nos modos livres

  let cur = {};
  let prev = {};
  let lastPads = [];
  let usingPad = false;

  function poll() {
    const s = {};
    stickY = 0;
    padVec = { move: null, fire: null };
    const tapNow = tapped;
    tapped = new Set();
    const down = (k) => keys[k] || tapNow.has(k);
    for (const a of ACTIONS) s[a] = KEYMAP[a].some(down);
    if (canJump()) s.up = KEYMAP.up.some((k) => k !== 'Space' && down(k));
    // Comandos (mapeamento "standard" do Xbox: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu)
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    lastPads = pads.filter((p) => p && p.connected);
    for (const gp of lastPads) {
      const btn = (i) => { const b = gp.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };
      const ax = gp.axes[0] || 0;
      if (gridPlay()) {
        const stick = (x, y, acts) => { if (Math.hypot(x, y) > 0.5) s[acts[sector(x, y)]] = true; };
        stick(ax, gp.axes[1] || 0, MOVE4);
        stick(gp.axes[2] || 0, gp.axes[3] || 0, FIRE4);
        [12, 15, 13, 14].forEach((b, i) => { if (btn(b)) s[MOVE4[i]] = true; });
        [3, 1, 0, 2].forEach((b, i) => { if (btn(b)) s[FIRE4[i]] = true; });
        if ([4, 5, 6, 7].some(btn)) s.gf = true;
        if (btn(9)) s.pause = true;
        if (gp.buttons.some((b) => b && b.pressed) || Math.abs(ax) > 0.5) { usingPad = true; ensureAudio(); }
        continue;
      }
      if (freePlay()) {
        const stick = (kind, x, y) => { const d = Math.hypot(x, y); if (d > 0.35) padVec[kind] = [x / d, y / d]; };
        stick('move', ax, gp.axes[1] || 0);
        stick('fire', gp.axes[2] || 0, gp.axes[3] || 0);
        [12, 15, 13, 14].forEach((b, i) => { if (btn(b)) s[MOVE4[i]] = true; });
        if (mode.brawl) { // o analógico direito só aponta: RT/RB/X atacam, LT/LB/A apanham e atiram a arma
          if ([2, 5, 7].some(btn)) s.gf = true;
          if ([0, 4, 6].some(btn)) s.grab = true;
        } else {
          [3, 1, 0, 2].forEach((b, i) => { if (btn(b)) s[FIRE4[i]] = true; });
          if ([4, 5, 6, 7].some(btn)) s.gf = true;
        }
        if (btn(9)) s.pause = true;
        if (gp.buttons.some((b) => b && b.pressed) || padVec.move || padVec.fire) { usingPad = true; ensureAudio(); }
        continue;
      }
      if (verticalPlay()) {
        for (const y of [gp.axes[1] || 0, gp.axes[3] || 0]) if (Math.abs(y) > 0.2 && Math.abs(y) > Math.abs(stickY)) stickY = y;
        if (btn(12)) s.mu = true;
        if (btn(13)) s.md = true;
        if (btn(0)) s.ok = true;
        if (btn(9)) s.pause = true;
        if (gp.buttons.some((b) => b && b.pressed) || stickY) { usingPad = true; ensureAudio(); }
        continue;
      }
      if (ax < -0.4 || btn(14)) s.left = true;
      if (ax > 0.4 || btn(15)) s.right = true;
      // Depois de aumentar a parada os botões ficam em losango: Y cima, A baixo, X esquerda, B direita
      if (btn(3) || btn(12) || (btn(0) && !AIM.allowBelow)) s.up = true;
      if (btn(13) || (gp.axes[3] || 0) > 0.6 || (btn(0) && AIM.allowBelow)) s.down = true;
      // Os gatilhos disparam para os lados até se desbloquear o que passam a fazer: RT dash, LT salto
      if (btn(7) && canDash()) s.dash = true;
      if (btn(6) && canJump()) s.jump = true;
      if (btn(2) || btn(4) || (btn(6) && !canJump())) s.fl = true;
      if (btn(1) || btn(5) || (btn(7) && !canDash())) s.fr = true;
      if (btn(0)) s.ok = true;
      if (btn(1) || btn(8)) s.back = true;
      if (btn(9)) s.pause = true;
      if (gp.buttons.some((b) => b && b.pressed)) { usingPad = true; ensureAudio(); }
    }
    for (const a of touch.held) s[a] = true;
    for (const a of touch.tapped) s[a] = true;
    touch.tapped.clear();
    prev = cur;
    cur = s;
  }
  const held = (a) => !!cur[a];
  const pressed = (a) => !!cur[a] && !prev[a];
  /** Direção livre de 'move' ou 'fire' como [x, y] de comprimento 1, ou null: joystick, analógico ou teclas (8 direções). */
  function vec(kind) {
    if (touch.vec[kind] || padVec[kind]) return touch.vec[kind] || padVec[kind];
    const [u, r, d, l] = (kind === 'move' ? MOVE4 : FIRE4).map(held);
    const x = r - l;
    const y = d - u;
    const n = Math.hypot(x, y);
    return n ? [x / n, y / n] : null;
  }

  function rumble(strength, ms) {
    for (const gp of lastPads) {
      try { gp.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength }); } catch (e) { /* sem vibração */ }
    }
    if (touchOn) navigator.vibrate?.(Math.min(ms, 120));
  }

  // ==================================================================== canvas
  const canvas = document.getElementById('game');
  let ctx = canvas.getContext('2d', { alpha: false }); // na Gruta HD os atores passam por outra tela (ver drawCave)
  function resize() {
    const scale = Math.min(innerWidth / W, innerHeight / H);
    canvas.style.width = `${W * scale}px`;
    canvas.style.height = `${H * scale}px`;
  }
  addEventListener('resize', resize);
  resize();
  canvas.addEventListener('dblclick', () => { if (!touchOn) toggleFullscreen(); });

  // Rato / toque nos menus (coordenadas do jogo)
  const clicks = [];
  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    const r = canvas.getBoundingClientRect();
    clicks.push({ x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H });
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // Rato durante o jogo (mode.brawl): posição, botões e quando mexeu pela última vez
  const mouse = { x: W / 2, y: H / 2, left: false, right: false, t: -9999 };
  const mouseEvent = (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = canvas.getBoundingClientRect();
    Object.assign(mouse, { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H, left: !!(e.buttons & 1), right: !!(e.buttons & 2), t: G.tick });
  };
  for (const k of ['pointerdown', 'pointermove', 'pointerup']) addEventListener(k, mouseEvent);
  addEventListener('blur', () => { mouse.left = mouse.right = false; });

  function goFullscreen() {
    const d = document.documentElement;
    const req = d.requestFullscreen || d.webkitRequestFullscreen;
    if (!req || document.fullscreenElement || document.webkitFullscreenElement) return;
    try {
      const p = req.call(d, { navigationUI: 'hide' });
      p?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
    } catch (e) { /* iPhone não deixa */ }
  }
  function toggleFullscreen() {
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    else goFullscreen();
  }

  // ==================================================================== controlos táteis
  const coarse = matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  const savedTouch = store.get('touch', null);
  let touchOn = savedTouch === null ? coarse : savedTouch === '1';
  let touchChosen = savedTouch !== null;
  let touchRoot;
  let toggleBtn;

  function el(tag, cls, parent, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    parent.appendChild(e);
    return e;
  }
  function releaseTouch() {
    for (const r of sticks) r();
    touch.held.clear();
    touchRoot?.querySelectorAll('.tbtn.down').forEach((b) => b.classList.remove('down'));
  }
  function setTouch(on, byUser) {
    touchOn = on;
    if (byUser) { touchChosen = true; store.set('touch', on ? '1' : '0'); }
    document.body.classList.toggle('touch-on', on);
    toggleBtn.textContent = on ? '🎮' : '📱';
    toggleBtn.title = on ? 'Desligar controlos táteis' : 'Ligar controlos táteis';
    if (!on) releaseTouch();
  }
  function touchButton(parent, action, label, sub, cls = '') {
    const b = el('div', `tbtn ${cls}`, parent, `<b>${label}</b>${sub ? `<small>${sub}</small>` : ''}`);
    const ids = new Set();
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      ensureAudio();
      b.setPointerCapture(e.pointerId);
      ids.add(e.pointerId);
      touch.held.add(action);
      touch.tapped.add(action);
      b.classList.add('down');
      navigator.vibrate?.(8);
    });
    const up = (e) => {
      if (!ids.delete(e.pointerId) || ids.size) return;
      touch.held.delete(action);
      b.classList.remove('down');
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
  }
  /**
   * Joystick flutuante: nasce onde o dedo toca e segue o arrasto.
   * 'move': só conta o eixo horizontal (esquerda / direita).
   * 'fire': a direção dominante dispara (cima, esquerda, direita e baixo se já houver);
   *         enquanto o dedo estiver puxado dispara em rajada.
   */
  const STICK_R = 56; // raio do joystick em px do ecrã
  const STICK_DEAD = 14; // zona morta
  function joystick(zone, kind) {
    const base = el('div', `tstick ${kind}`, zone);
    const knob = el('div', 'tknob', base);
    let id = null;
    let ox = 0;
    let oy = 0;
    let acts = [];
    const set = (list) => {
      for (const a of acts) if (!list.includes(a)) touch.held.delete(a);
      for (const a of list) if (!acts.includes(a)) { touch.held.add(a); touch.tapped.add(a); }
      acts = list;
    };
    const update = (x, y) => {
      if (verticalPlay()) {
        const r = canvas.getBoundingClientRect();
        touch.y = ((y - r.top) / r.height) * H;
        return;
      }
      let dx = x - ox;
      let dy = y - oy;
      const d = Math.hypot(dx, dy);
      if (d > STICK_R) { dx = (dx / d) * STICK_R; dy = (dy / d) * STICK_R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      if (freePlay()) { touch.vec[kind] = d < STICK_DEAD ? null : [dx / Math.min(d, STICK_R), dy / Math.min(d, STICK_R)]; return; }
      if (gridPlay()) { set(d < STICK_DEAD ? [] : [(kind === 'move' ? MOVE4 : FIRE4)[sector(dx, dy)]]); return; }
      if (kind === 'move') { set(dx < -STICK_DEAD ? ['left'] : dx > STICK_DEAD ? ['right'] : []); return; }
      if (d < STICK_DEAD) { set([]); return; }
      const down = dy > Math.abs(dx);
      if (down && AIM.allowBelow) set(['down']);
      else if (-dy > Math.abs(dx) * 0.7) set(['up']); // para cima tem um pouco mais de margem
      else set([dx < 0 ? 'fl' : 'fr']);
    };
    zone.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      e.preventDefault();
      ensureAudio();
      id = e.pointerId;
      try { zone.setPointerCapture(id); } catch (err) { /* sem captura */ }
      ox = e.clientX;
      oy = e.clientY;
      base.style.left = `${ox}px`;
      base.style.top = `${oy}px`;
      base.classList.add('on');
      update(ox, oy);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) update(e.clientX, e.clientY); });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      touch.y = null;
      touch.vec[kind] = null;
      set([]);
      knob.style.transform = '';
      base.classList.remove('on');
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    sticks.push(() => { id = null; touch.y = null; touch.vec[kind] = null; set([]); knob.style.transform = ''; base.classList.remove('on'); });
  }
  const sticks = [];

  function initTouch() {
    touchRoot = el('div', 'touch-ui', document.body);
    // Dois joysticks que aparecem onde se põe o dedo: metade esquerda anda, metade direita dispara.
    joystick(el('div', 'tzone tz-move', touchRoot), 'move');
    joystick(el('div', 'tzone tz-fire', touchRoot), 'fire');
    touchButton(touchRoot, 'pause', 'II', '', 'tpause');
    touchButton(touchRoot, 'dash', '»', 'DASH', 'tdash');
    touchButton(touchRoot, 'jump', '▲', 'SALTO', 'tjump');
    touchButton(touchRoot, 'grab', '✋', 'ATIRAR', 'tgrab');

    const corner = el('div', 'tcorner', document.body);
    const fs = el('button', 'tsmall tfs', corner, '⛶');
    fs.title = 'Ecrã inteiro';
    fs.addEventListener('click', toggleFullscreen);
    toggleBtn = el('button', 'tsmall', corner);
    toggleBtn.addEventListener('click', () => setTouch(!touchOn, true));
    el('div', 'trotate', document.body, '<div>📱↻</div><p>Roda o telemóvel para jogar na horizontal</p>');

    addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      if (!touchOn && !touchChosen) setTouch(true, false);
      if (touchOn && !e.target.closest?.('.tcorner')) goFullscreen();
    }, { capture: true });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    addEventListener('blur', releaseTouch);
    document.addEventListener('visibilitychange', () => { releaseTouch(); if (document.hidden && G.scene === 'play') G.paused = true; if (document.hidden && lofi) lofi.hush(); });
    setTouch(touchOn, false);
  }
  function syncTouch() {
    const show = touchOn && G.scene === 'play' && !G.paused && !G.pick && !G.ask && !G.film;
    touchRoot.classList.toggle('nofire', !!mode && (!!mode.noGun || !G.run.armed));
    touchRoot.classList.toggle('can-dash', canDash());
    touchRoot.classList.toggle('can-jump', canJump());
    touchRoot.classList.toggle('can-grab', !!mode && !!mode.brawl);
    touchRoot.classList.toggle('slide', !!mode && !!mode.vertical);
    if (touchRoot.classList.contains('show') !== show) {
      touchRoot.classList.toggle('show', show);
      if (!show) releaseTouch();
    }
  }

  // ==================================================================== estado
  const G = {
    scene: 'title', // title | play | over
    tick: 0,
    hero: clamp(+store.get('hero', 4) || 0, 0, HEROES.length - 1),
    best: 0, // recorde do modo atual (ver bestOf)
    paused: false,
    story: null, // realizador do modo história (ver story.js); null nos outros modos
    ask: null, // pergunta por cima do jogo: { step(), draw() }; enquanto estiver aberta o campo para
    film: false, // true = o modo está a mostrar uma cena: não há joysticks e o A confirma
    after: null, // o que fazer quando este passo acabar (ver later)
    modeSel: 0, // botão de modo escolhido no menu inicial
    run: null, // a partida: tudo o que passa de um modo para o outro
  };
  G.run = new Run(G.hero);
  // Atalhos: G.score, G.level, G.mods... leem e escrevem sempre na partida atual.
  for (const k of Object.keys(G.run)) {
    if (k !== 'hero') Object.defineProperty(G, k, { get: () => G.run[k], set: (v) => { G.run[k] = v; } });
  }

  // ==================================================================== modos de jogo
  // Um modo é um objeto com o seu campo. Contrato:
  //   id, name            identificação (o recorde de cada modo fica guardado à parte)
  //   cave                true = é a gruta (a antiga ou a HD): chefes, dash, salto e dicas
  //   grid                true = anda-se em 4 direções numa grelha isométrica; 'square' = numa grelha vista de cima
  //   noGun               true = neste modo não se dispara
  //   free                true = anda-se e dispara-se em qualquer ângulo (kit.vec)
  //   brawl               true (com free) = aponta-se com o analógico direito ou o rato e ataca-se à parte; há botão de apanhar/atirar
  //   vertical            true = só se anda para cima e para baixo (mu/md, analógico ou dedo)
  //   ownHud              true = o modo desenha o ecrã todo (sem barra do topo nem "NÍVEL N")
  //   voices()            inimigos que podem falar no modo história: [{ at(), ok() }] (ver voices.js)
  //   weapon()            arma da mão principal
  //   enter() / exit()    montar o campo a partir de G.run / arrumar a casa
  //   step() / draw()     um passo de jogo / desenhar a cena (sem HUD nem menus)
  //   body()              { x, y, floor } do jogador no ecrã, para os efeitos
  //   clearField()        nível limpo: tirar os monstros
  //   nextLevel()         preparar o campo para G.level
  //   respawn()           voltar a pôr o jogador depois de perder uma vida
  //   onCard(c)           um modificador acabado de escolher precisa de algo no campo (ex.: Torreta)
  //   startAnte()         "Aumentar a parada"; anteText = o que muda
  //   progress()          { k: 0..1, label } da barra do nível
  //   help(touch)         controlos, para mostrar na pausa
  const MODES = {};
  let mode = null;
  // a Gruta HD é o mesmo jogo, por isso partilha o recorde da Gruta
  const bestKey = (id) => (id === 'cave' || id === 'living' ? 'best' : `best.${id}`);
  const bestOf = (id) => +store.get(bestKey(id), 0) || 0;

  /** Entra num modo com a partida atual. É só isto que é preciso para trocar de modo a meio. */
  function enterMode(id) {
    if (mode) mode.exit();
    mode = MODES[id];
    Object.assign(G, { parts: [], texts: [], flashes: [], rings: [], portals: [], clearT: 0, deathT: 0 });
    G.best = bestOf(id);
    mode.enter();
  }
  /** Modo do próximo nível. Por agora fica-se sempre no mesmo; é aqui que se decide trocar a cada N níveis. */
  const modeForLevel = () => mode.id;

  function newGame(id = mode ? mode.id : 'cave') {
    G.run = new Run(G.hero);
    Object.assign(G, {
      scene: 'play',
      paused: false,
      speedBlink: 0,
      pick: null,
      story: null,
      ask: null,
      after: null,
      banner: { text: 'NÍVEL 1', t: 120 },
      shake: 0,
      flash: 0,
      overT: 0,
      newBest: false,
    });
    enterMode(id);
    if (id === 'living') PAINT.setLevel(1, true);
  }
  function toTitle() {
    G.scene = 'title';
    G.story = G.ask = G.after = null;
    if (mode) mode.exit();
  }

  /** Campo da gruta, montado a partir da partida (serve para começar e para entrar a meio). */
  function enterCave() {
    Object.assign(G, {
      player: { x: W / 2, facing: 1, walk: 0, vx: 0, cool: 0, cool2: 0, aim: null, aimT: 0, inv: 120, star: 0, dead: false, h: 0, vh: 0, dashT: 0, dashCool: 0, dashDir: 1, trail: [] }, // h = altura acima do chão
      levelKills: 0,
      intro: null, // monstro novo que ainda falta mostrar
      turret: null,
      fountain: null,
      fountainT: 5 * 60,
      orbA: 0,
      cut: null,
      camZ: 1,
      hints: [],
      waves: [],
      cars: [],
      gophers: [],
      gopherT: 0,
      shots: [],
      beams: [],
      bolts: [],
      flyers: [],
      runners: [],
      explosions: [],
      boss: null,
      bossDone: false,
      flyerT: 60,
      runnerT: 240,
    });
    if (hasBig('turret')) placeTurret();
    if (G.ante) openTunnel();
  }
  function nextLevelCave() {
    G.bossDone = false;
    G.levelKills = 0;
    G.flyerT = 50;
    G.runnerT = 200;
    if (G.level === DASH_LEVEL) introDash();
    if (G.level === JUMP_LEVEL) introJump();
  }
  /** Mostra uma dica de duas linhas; se já houver uma no ecrã, espera pela vez. */
  function addHint(l1, l2, t = 420) { G.hints.push({ l1, l2, t }); }
  function introDash() {
    addHint(touchOn ? 'NOVO: DASH! BOTÃO »' : usingPad ? 'NOVO: DASH! CARREGA EM RT' : 'NOVO: DASH! SHIFT ESQUERDO', 'ATRAVESSAS MONSTROS E TIROS SEM MORRER');
    addHint('NOVO MONSTRO: BANANA VOADORA', 'INVENCÍVEL ATÉ LARGAR A BANANA. DEPOIS DISPARA-LHE PARA CIMA');
    G.intro = 'banana';
  }
  function introJump() {
    addHint(touchOn ? 'NOVO: SALTO! BOTÃO ▲' : usingPad ? 'NOVO: SALTO! CARREGA EM LT' : 'NOVO: SALTO! ESPAÇO', touchOn || usingPad ? 'SALTA POR CIMA DO QUE VEM PELO CHÃO' : 'SALTA POR CIMA DO QUE VEM PELO CHÃO · PARA CIMA DISPARAS COM ↑ OU W');
    addHint('NOVO MONSTRO: COCO MARTELO', 'QUANDO LEVANTA OS PUNHOS VEM AÍ UMA ONDA PELO CHÃO: SALTA!');
    G.intro = 'coco';
  }
  function exitCave() {
    bossMusic.stop();
    AIM.allowBelow = false;
    document.body.classList.remove('ante');
    G.camZ = 1;
    G.boss = null;
    G.cut = null; // saiu-se a meio da cena do Gopher
    G.hints = [];
  }

  MODES.cave = {
    id: 'cave',
    name: 'Gruta',
    cave: true,
    grid: false,
    weapon: () => HEROES[G.hero].weapon,
    enter: enterCave,
    exit: exitCave,
    step: stepCave,
    draw: drawCave,
    body: () => ({ x: G.player.x, y: GROUND - 50 - G.player.h, floor: GROUND }),
    clearField: clearCave,
    nextLevel: nextLevelCave,
    respawn: respawnCave,
    onCard(c) {
      if (c.k === 'turret') placeTurret();
      if (c.k === 'fountain') G.fountainT = 5 * 60;
    },
    startAnte: startCaveAnte,
    anteText: 'NOVO MONSTRO · CÂMARA MAIS LARGA · DISPARAS PARA BAIXO · PONTOS ×1,5',
    progress() {
      const q = levelQuota(G.level);
      return { k: G.levelKills / q, label: G.boss ? '' : `${Math.min(G.levelKills, q)}/${q}` };
    },
  };

  /** Gruta HD: as mesmas regras, com o cenário de living.js. */
  MODES.living = { ...MODES.cave, id: 'living', name: 'Gruta HD' };
  const living = () => G.scene === 'title' || mode.id === 'living'; // o menu também se passa na Gruta HD
  const MENU_STAGE = 25 * 60; // passos que cada nível do ano fica no menu
  /** O cenário muda com o nível (5 estações de 3 níveis, sempre à volta). No menu vai passando. */
  const yearLevel = () => (G.scene === 'title' ? 1 + Math.floor(G.tick / MENU_STAGE) % 15 : G.level);
  function stepSeason() {
    if (living()) PAINT.setLevel(yearLevel());
  }

  // Música da estação e som do tempo que faz (lofi.js). Só na Gruta HD e no menu; na luta com o chefe toca a dele.
  let lofi = null;
  function stepLofi() {
    if (!ac || ac.state !== 'running') return;
    const on = living();
    if (!lofi) { if (!on) return; lofi = window.GRUTA_LOFI.make(ac); }
    const sky = PAINT.sky();
    const year = (yearLevel() - 1) % 15;
    lofi.set({
      season: on && !bossMusic.on ? Math.floor(year / 3) : -1,
      stage: year % 3,
      rain: on ? sky.rain : 0,
      duck: G.scene === 'play' && !!G.paused,
    });
    if (on && sky.strike) lofi.thunder();
    lofi.pump();
  }

  // Dificuldade: sobe a cada nível limpo (mais monstros, mais tiros).
  // A velocidade dos monstros sobe à parte: +1% a cada 20 s de jogo (G.speedMul).
  const diff = () => {
    const L = G.level;
    return {
      maxFlyers: Math.min(2 + L, 9),
      flyerEvery: Math.max(30, 120 - L * 10),
      shootEvery: Math.max(45, 170 - L * 13),
      boltSpeed: Math.min(9, 4.2 + L * 0.45),
      runnerEvery: Math.max(55, 250 - L * 22),
      smallChance: Math.min(0.5, 0.26 + L * 0.03),
      medusaChance: Math.min(0.3, 0.1 + L * 0.03),
      maxMedusas: 1 + Math.floor(L / 3),
    };
  };

  // ==================================================================== efeitos
  function burst(x, y, colors, n = 18, speed = 5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rnd(1, speed);
      G.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(20, 40), color: pick(colors), size: Math.random() < 0.3 ? 2 : 1, g: 0.12 });
    }
  }
  /** Clarão com brilho (bloom): tiros, raios a sair, explosões. */
  function flashAt(x, y, color, size = 70, t = 7) {
    G.flashes.push({ x, y, color, size, t, max: t });
  }
  function popText(x, y, text, color = '#fde047') {
    G.texts.push({ x, y, text, color, t: 60 });
  }

  function addScore(n, x, y) {
    n = G.run.points(n);
    G.score += n;
    popText(x, y, `+${n}`);
    while (G.score >= G.nextLife) {
      G.nextLife += EXTRA_LIFE;
      gainLife('VIDA EXTRA!');
    }
  }
  function gainLife(text) {
    G.lives++;
    sfx('life');
    const b = mode.body();
    popText(b.x, b.y - 80, text, '#4ade80');
  }

  // ==================================================================== monstros
  const FLYER_R = { big: 34, small: 20, medusa: 24, banana: 30 };

  function hpFields() {
    const hp = G.run.rollHp();
    return { hp, maxHp: hp, hitT: 0 };
  }

  /** plain = só os voadores de sempre (reforços do Rex). */
  function spawnFlyer(plain = false) {
    const d = diff();
    if (!plain && wantBanana()) { spawnBanana(); return; }
    const medusas = G.flyers.filter((f) => f.kind === 'medusa').length;
    let kind = Math.random() < d.smallChance ? 'small' : 'big';
    if (medusas < d.maxMedusas && Math.random() < d.medusaChance) kind = 'medusa';
    const pattern = kind === 'medusa' ? 'float'
      : pick(kind === 'small' ? ['zigzag', 'weave', 'swoop', 'dart'] : ['weave', 'drift', 'swoop', 'zigzag']);
    const x = rnd(160, W - 160);
    G.flyers.push({
      kind, pattern, x, y: -40, baseX: x,
      cruise: kind === 'medusa' ? rnd(120, 280) : rnd(90, kind === 'small' ? 360 : 300),
      vx: (Math.random() < 0.5 ? -1 : 1) * (kind === 'small' ? 3 : 1.6),
      speed: kind === 'small' ? 2.2 : kind === 'medusa' ? 1 : 1.1,
      t: rnd(0, 100),
      ph: rnd(0, 100),
      phase: 'enter',
      shootT: rnd(40, d.shootEvery),
      r: FLYER_R[kind],
      ...hpFields(),
    });
  }

  // Banana Voadora: paira por cima de nós, invencível, tranca e larga a banana a direito para baixo. Fica só a
  // casca com as asas, que voa como os outros e já leva tiros; dispara sempre na diagonal, nunca a direito.
  const BANANA_Y = 150; // altura a que paira
  const BANANA_AIM = 110; // passos a seguir o jogador
  const BANANA_LOCK = 20; // passos parada a tremer antes de largar
  function wantBanana() {
    if (G.level < DASH_LEVEL) return false;
    if (G.intro === 'banana') { G.intro = null; return true; }
    return G.flyers.filter((f) => f.kind === 'banana').length < 1 + Math.floor((G.level - DASH_LEVEL) / 4) && Math.random() < 0.16;
  }
  function spawnBanana() {
    const x = rnd(160, W - 160);
    G.flyers.push({ kind: 'banana', pattern: pick(['weave', 'drift', 'swoop']), x, y: -50, baseX: x, vx: 2 * (Math.random() < 0.5 ? -1 : 1), speed: 1.2, t: 0, ph: 0, phase: 'hover', aimT: 0, shootT: 90, r: FLYER_R.banana, ...hpFields() });
  }
  /** Ainda tem a banana dentro: os tiros fazem faísca e não a magoam. */
  const shielded = (e) => e.phase === 'hover' || e.phase === 'lock' || e.phase === 'board'; // board: Ptero-Cria a caminho do Lamborghini
  function hoverBanana(f) {
    const m = monsterMul();
    f.t++;
    if (f.phase === 'hover') {
      f.x = clamp(f.x + clamp((G.player.x - f.x) * 0.12, -7 * m, 7 * m), 70, W - 70);
      f.y += (BANANA_Y + Math.sin(f.t * 0.1) * 8 - f.y) * 0.06;
      if (!G.player.dead && ++f.aimT >= BANANA_AIM / m) { f.phase = 'lock'; f.t = 0; sfx('screech2'); }
      return;
    }
    if (f.t < BANANA_LOCK) return;
    G.bolts.push({ kind: 'banana', x: f.x, y: f.y + 20, vx: 0, vy: 13, t: 0, hp: 3, hw: 24, color: '#fde047' }); // 3 tiros para a desfazer
    flashAt(f.x, f.y + 20, '#fde047', 150, 9);
    burst(f.x, f.y + 10, ['#fde047', '#fef9c3'], 12, 4);
    sfx('egg');
    Object.assign(f, { phase: 'fly', baseX: f.x, baseY: f.y, t: 0, ph: 0, shootT: rnd(60, 110) });
  }

  function flyerShoot(f, d) {
    if (f.kind === 'banana') { // na diagonal, para o lado do jogador (20° a 55° da vertical)
      const dx = G.player.x - f.x;
      const a = clamp(Math.atan2(Math.abs(dx), GROUND - 50 - f.y), 20 * DEG, 55 * DEG);
      const s = Math.sign(dx) || pick([-1, 1]);
      G.bolts.push({ x: f.x + s * 12, y: f.y + 18, vx: s * Math.sin(a) * d.boltSpeed, vy: Math.cos(a) * d.boltSpeed, t: 0, color: '#facc15' });
      flashAt(f.x + s * 12, f.y + 18, '#facc15', 70, 7);
      sfx('zap');
      return;
    }
    if (f.kind === 'medusa') { // par de raios na diagonal (para baixo-esquerda e baixo-direita)
      const v = d.boltSpeed * 0.75;
      for (const s of [-1, 1]) G.bolts.push({ x: f.x + s * 14, y: f.y + 16, vx: s * v, vy: v, t: 0, color: '#6ee7b7' });
      flashAt(f.x, f.y + 16, '#34d399', 90, 8);
      sfx('zap2');
      return;
    }
    const aim = clamp((G.player.x - f.x) / 260, -1, 1) * (f.kind === 'small' ? 1.4 : 0.6);
    const y = f.y + f.r * 0.6;
    G.bolts.push({ x: f.x, y, vx: aim, vy: d.boltSpeed * (f.kind === 'small' ? 1.15 : 1), t: 0, color: '#fde047' });
    flashAt(f.x, y, '#fde047', 60, 6);
    sfx('zap');
  }

  /** Portal à saída (a fechar) e à chegada (a abrir), roxo e ciano. */
  function openPortal(x0, y0, x1, y1, r) {
    G.portals.push({ x: x0, y: y0, r: r + 10, t: 26, max: 26, open: false });
    G.portals.push({ x: x1, y: y1, r: r + 10, t: 26, max: 26, open: true });
    burst(x0, y0, ['#c084fc', '#22d3ee', '#ffffff'], 10, 3);
    burst(x1, y1, ['#c084fc', '#22d3ee', '#ffffff'], 14, 4);
    flashAt(x1, y1, '#a78bfa', 140, 10);
    sfx('portal');
    G.portalCount = (G.portalCount || 0) + 1;
  }

  function updateFlyer(f) {
    if (f.kind === 'mini') { updateMini(f); return; }
    if (shielded(f)) { hoverBanana(f); return; }
    const d = diff();
    const m = monsterMul();
    const sp = f.speed * m;
    if (f.hitT > 0) f.hitT--;
    f.t++;
    f.ph += sp;
    if (f.phase === 'enter') {
      f.y += 2.5 * sp;
      f.x = f.baseX + Math.sin(f.t * 0.04) * 30;
      if (f.y >= f.cruise) { f.phase = 'fly'; f.baseY = f.cruise; f.baseX = f.x; }
      return;
    }
    const ox = f.x;
    const oy = f.y;
    switch (f.pattern) {
      case 'weave': // onda larga
        f.x += f.vx * 0.8 * m;
        f.y = f.baseY + Math.sin(f.ph * 0.05) * 40;
        break;
      case 'drift': // lento, a pairar e a seguir o jogador
        f.x += clamp((G.player.x - f.x) * 0.01, -sp, sp);
        f.y = f.baseY + Math.sin(f.t * 0.03) * 25;
        break;
      case 'zigzag': { // diagonais em dente de serra
        f.x += f.vx * m;
        const z = (f.ph * 2) % 120;
        f.y = f.baseY + (z < 60 ? z : 120 - z) - 30;
        break;
      }
      case 'swoop': { // mergulha (sem nunca nos tocar) e volta a subir
        f.x += f.vx * 0.7 * m;
        const cyc = f.ph % 360;
        f.y = cyc < 180 ? f.baseY + Math.sin((cyc / 180) * Math.PI) * (FLYER_FLOOR - f.baseY) : f.baseY + Math.sin(f.t * 0.06) * 12;
        break;
      }
      case 'dart': // pára, escolhe um ponto e dispara para lá
        if (!f.target || Math.hypot(f.target[0] - f.x, f.target[1] - f.y) < 8) {
          f.wait = (f.wait || 0) + 1;
          if (f.wait > 40 / sp) { f.wait = 0; f.target = [rnd(140, W - 140), rnd(80, FLYER_FLOOR - 40)]; }
        } else {
          const a = Math.atan2(f.target[1] - f.y, f.target[0] - f.x);
          f.x += Math.cos(a) * 6 * sp;
          f.y += Math.sin(a) * 6 * sp;
        }
        break;
      case 'float': // Medusa: desliza devagar até um ponto, a pulsar
        if (!f.target || Math.abs(f.target[0] - f.x) < 6) {
          f.wait = (f.wait || 0) + 1;
          if (f.wait > 70 / sp) { f.wait = 0; f.target = [rnd(160, W - 160), clamp(f.baseY + rnd(-50, 50), 100, 320)]; }
        } else {
          f.x += clamp((f.target[0] - f.x) * 0.02, -1.8 * sp, 1.8 * sp);
          f.y += clamp((f.target[1] - f.y) * 0.02, -sp, sp);
        }
        f.y += Math.sin(f.t * 0.08) * 0.5;
        break;
    }
    if (f.x < 70) { f.x = 70; f.vx = Math.abs(f.vx); }
    if (f.x > W - 70) { f.x = W - 70; f.vx = -Math.abs(f.vx); }
    f.y = Math.min(f.y, FLYER_FLOOR);

    // "Teletransporte": os padrões calculam o y a partir do baseY e da fase (f.ph), que já vem
    // a contar desde que o voador nasceu. Quando passa de 'enter' para 'fly' (e, no swoop, a meio
    // de um mergulho) o y salta de repente dezenas ou centenas de pixels. Fica como feature:
    // qualquer salto muito maior do que o voador consegue andar num passo abre um portal.
    const jump = Math.hypot(f.x - ox, f.y - oy);
    if (jump > Math.max(28, 9 * sp)) openPortal(ox, oy, f.x, f.y, f.r);

    // Disparo para baixo
    if (--f.shootT <= 0 && !G.player.dead) {
      f.shootT = rnd(0.6, 1.4) * d.shootEvery * (f.kind === 'small' ? 0.85 : f.kind === 'medusa' ? 1.3 : 1);
      flyerShoot(f, d);
    }
  }

  /** plain = só rastejantes (reforços do Rex). */
  function spawnRunner(plain = false) {
    const side = Math.random() < 0.5 ? -1 : 1; // -1 = gruta da esquerda
    if (!plain && wantCoco()) {
      G.runners.push({ kind: 'coco', x: side < 0 ? 20 : W - 20, dir: -side, speed: 1.7, walk: 0, emerge: 30, turnT: 0, state: 'walk', t: 0, r: 34, ...hpFields() });
      return;
    }
    G.runners.push({ kind: 'runner', x: side < 0 ? 20 : W - 20, dir: -side, speed: 2.5 * rnd(0.85, 1.15), walk: 0, emerge: 30, turnT: 0, r: 30, ...hpFields() });
  }

  // Coco Martelo: vem pelo chão, para a meia distância, levanta os punhos e bate no chão. A onda de choque corre
  // rente ao chão para o lado do jogador e os tiros não a desfazem: salta-se por cima (ou passa-se com o dash).
  const COCO_WIND = 40; // passos com os punhos no ar
  const WAVE_V = 7; // px por passo
  const WAVE_H = 34; // altura da onda
  function wantCoco() {
    if (G.level < JUMP_LEVEL) return false;
    if (G.intro === 'coco') { G.intro = null; return true; }
    return G.runners.filter((r) => r.kind === 'coco').length < 1 + Math.floor((G.level - JUMP_LEVEL) / 4) && Math.random() < 0.3;
  }
  function updateCoco(r) {
    const m = monsterMul();
    const dx = G.player.x - r.x;
    r.t++;
    if (r.state === 'walk') {
      r.dir = Math.sign(dx) || r.dir;
      if (Math.abs(dx) > 300) { r.x += r.dir * r.speed * m; r.walk += 0.1; }
      if (r.t > 70 && Math.abs(dx) < 560 && !G.player.dead) { r.state = 'wind'; r.t = 0; sfx('roar2'); }
    } else if (r.state === 'wind') {
      if (r.t < COCO_WIND) return;
      r.state = 'slam';
      r.t = 0;
      G.waves.push({ x: r.x + r.dir * 40, dir: r.dir, t: 0 });
      G.shake = Math.max(G.shake, 10);
      burst(r.x + r.dir * 30, GROUND - 6, ['#6b4f2a', '#a16207', '#fde68a'], 20, 6);
      sfx('popBig');
      rumble(0.4, 150);
    } else if (r.t > 45) { r.state = 'walk'; r.t = 0; }
  }
  function updateWaves() {
    const p = G.player;
    for (const w of G.waves) {
      w.t++;
      w.x += w.dir * WAVE_V;
      if (w.t % 3 === 0) G.parts.push({ x: w.x, y: GROUND - 6, vx: -w.dir * rnd(0, 2), vy: rnd(-4, -1.5), life: 22, color: pick(['#6b4f2a', '#a16207', '#fde68a']), size: 1, g: 0.25 });
      if (!p.dead && p.inv <= 0 && p.h < WAVE_H && Math.abs(w.x - p.x) < 20) killPlayer();
      if (w.x < 30 || w.x > W - 30) w.dead = true;
    }
    G.waves = G.waves.filter((w) => !w.dead);
  }

  function updateRunner(r) {
    const sp = r.speed * monsterMul();
    if (r.hitT > 0) r.hitT--;
    r.walk += 0.06 + sp * 0.02;
    if (r.emerge > 0) { r.emerge--; r.x += r.dir * 0.8; return; }
    if (r.kind === 'coco') { updateCoco(r); return; }
    const want = Math.sign(G.player.x - r.x) || r.dir;
    if (want !== r.dir) { // demora um pouco a virar
      if (++r.turnT > 14) { r.dir = want; r.turnT = 0; }
    } else r.turnT = 0;
    r.x += r.dir * sp * (r.turnT ? 0.3 : 1);
  }

  // ==================================================================== gophers (túnel por baixo do chão)
  // Andam no túnel até ficarem por baixo do jogador, escavam para cima (a terra treme: é o aviso),
  // saem com as garras e voltam para baixo. Dispara-se para baixo (M / ↓) para os apanhar no túnel.
  function spawnGopher() {
    const side = Math.random() < 0.5 ? -1 : 1;
    G.gophers.push({ kind: 'gopher', x: side < 0 ? 30 : W - 30, y: TUN_Y, dir: -side, speed: 1.7 * rnd(0.85, 1.2), phase: 'tunnel', cd: rnd(30, 90), t: 0, r: 28, ...hpFields() });
  }
  function updateGopher(g) {
    const p = G.player;
    const m = monsterMul();
    if (g.hitT > 0) g.hitT--;
    g.t++;
    if (g.phase === 'tunnel') {
      const dx = p.x - g.x;
      if (Math.abs(dx) > 6) { g.dir = Math.sign(dx); g.x += g.dir * g.speed * m; }
      g.y = TUN_Y + Math.sin(g.t * 0.15) * 2;
      if (Math.abs(dx) < 16 && !p.dead && --g.cd <= 0) { g.phase = 'dig'; g.t = 0; }
    } else if (g.phase === 'dig') { // sobe a direito (fica com o x fixo: dá para fugir)
      g.y -= 2.4 * m;
      if (g.t % 6 === 0) {
        sfx('dig');
        for (let i = 0; i < 3; i++) G.parts.push({ x: g.x + rnd(-26, 26), y: GROUND - 2, vx: rnd(-1.5, 1.5), vy: rnd(-4, -1.5), life: 26, color: pick(['#6b4f2a', '#a16207', '#4a3b7a']), size: 1, g: 0.25 });
      }
      if (g.y <= GROUND - 34) { g.y = GROUND - 34; g.phase = 'out'; g.t = 0; G.shake = Math.max(G.shake, 8); burst(g.x, GROUND - 6, ['#6b4f2a', '#a16207', '#fde68a'], 16, 5); sfx('runner'); }
    } else if (g.phase === 'out') { // garras de fora: se estiveres em cima, morres
      if (g.t > 4 && g.t < 34 && !p.dead && p.h < 60 && Math.abs(p.x - g.x) < 44) killPlayer();
      if (g.t >= 50) { g.phase = 'back'; g.t = 0; }
    } else if (g.phase === 'back') {
      g.y += 3 * m;
      if (g.y >= TUN_Y) { g.y = TUN_Y; g.phase = 'tunnel'; g.cd = rnd(90, 200); }
    }
  }
  const hitsGopher = (x, y, g, pad = 0) => Math.abs(x - g.x) <= 30 + pad && Math.abs(y - g.y) <= 26 + pad;

  // ==================================================================== aumentar a parada
  function startCaveAnte() {
    G.cut = { t: 0 };
    sfx('level');
  }
  /** Câmara afastada, túnel dos gophers à vista e disparo para baixo. */
  function openTunnel() {
    AIM.allowBelow = true;
    document.body.classList.add('ante');
    G.camZ = ANTE_ZOOM;
    G.gopherT = 240;
  }
  function endAnte() {
    G.cut = null;
    G.ante = true;
    openTunnel();
    addHint(...downHintLines(), 600);
    if (G.pick) { G.pick.ante = false; G.pick.row = 0; }
  }
  const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
  function updateCut() {
    const c = G.cut;
    c.t++;
    G.camZ = 1 - (1 - ANTE_ZOOM) * easeInOut(clamp(c.t / 70, 0, 1));
    if (c.t === 150) { // RUGIDO
      sfx('roar'); sfx('roar2');
      G.shake = 40;
      rumble(1, 900);
      for (let i = 0; i < 3; i++) G.rings.push({ x: W / 2, y: GROUND - 90, r: 260 + i * 140, t: 30 + i * 8, max: 30 + i * 8, color: '#f59e0b' });
      burst(W / 2, GROUND - 4, ['#6b4f2a', '#a16207', '#fde68a'], 50, 9);
    }
    if (c.t === 90) { G.shake = 14; sfx('popBig'); }
    if (c.t >= 420 || (c.t > 1 && (pressed('ok') || clicks.length))) endAnte();
  }
  /** Posição do gopher gigante da cena: sobe do túnel, ruge, volta a descer. */
  function cutBoss(t) {
    if (t < 80) return null;
    const up = clamp((t - 80) / 50, 0, 1);
    const down = clamp((t - 340) / 60, 0, 1);
    const top = GROUND - 120;
    return { y: DEEP + 60 - (DEEP + 60 - top) * easeInOut(up) + (DEEP + 60 - top) * easeInOut(down), roar: t >= 145 && t < 230 };
  }


  // ==================================================================== chefe: Rex Laser (fim do nível 10, 20, 30...)
  // T-Rex com um laser na cabeça. 1000 de vida (×2 no nível 20, ...), barra de vida em baixo.
  // A cada 10% de vida que perde chama monstros normais (2 voadores e 1 rastejante).
  // Anda pelo seu lado da gruta; de vez em quando carrega o laser (linha de mira vermelha) e dispara.
  // Aos 66% e 33% de vida liga os propulsores, voa (invencível) e aterra onde estás: foge para o lado!
  // Extras: entrada com rugido, sombra no chão onde vai aterrar, onda de choque e 2 rastejantes
  // a cada aterragem, fúria abaixo de 33% (laser mais frequente e a varrer), recompensa grande.
  // Um chefe no fim de cada nível 5, 10, 15...: Rex Laser nos 10, 20, 30...; nos outros alternam
  // a Ptero Rainha (5, 25, 45...) e o Mestre das Luzes (15, 35, 55...).
  const BOSS_EVERY = 5;
  const REX_EVERY = 10;
  const BOSS_HP = 1500; // Rex Laser (×2 no nível 20, ...)
  const PTERO_HP = 750; // Ptero Rainha (×2 no nível 25, ...)
  const LIGHTS_HP = 1200; // Mestre das Luzes (×2 no nível 35, ...)
  const bossType = (L) => (L % REX_EVERY === 0 ? 'rex' : L % 20 === 15 ? 'lights' : 'ptero');
  const BOSS_NAMES = { ptero: 'PTERO RAINHA', rex: 'REX LASER', lights: 'MESTRE DAS LUZES' };
  const REX_PAL = { o: '#052e16', g: '#22c55e', b: '#bbf7d0', s: '#a3e635', w: '#f8fafc', k: '#0b0f0a', e: '#ef4444', c: '#e2e8f0', m: '#94a3b8', d: '#475569', l: '#f43f5e' };
  const REX_ROWS = [
    [
      '........................................ooo.............',
      '......................................oommmooooooooooo..',
      '.....................................ommmmmmmmmmmmmmllo.',
      '.....................................omdddddmmmmmmmmllo.',
      '.................................ooooommmmmmmooooooooo..',
      '................................ogggggggggggggggggggo...',
      '..............................oogggggggggggggggggggggo..',
      '.............................osoggggggggggggggeegggggo..',
      '.............................osoggggggggggggggekgggkgo..',
      '..............................oogggggggggggggggggggggo..',
      '..............o...o...o...o...oggggggggggggggggggggggo..',
      '.............oso.oso.oso.oso..oggggggggggggggggggggggo..',
      '..........o..oso.oso.oso.oso..ogggggggggggggggggggggo...',
      '.........oso..o...o.ooooogooooogggggwgwgwgwgwgwgwgwo....',
      '.........oso....oooogggggggggggggggggggggggggggggggo....',
      '..........oooooogggggggggggggggggggggggggggggggggggo....',
      '.......ooooggggggggggggggggggggggggggggggggggggggggo....',
      '...ooooggggggggggggggggggggggggggggggggggggggggggoo.....',
      'ooogggggggggggggggggggggggggggggggggggooooooooooo.......',
      'ggggggggggggggggggggggggggggggggggggggo.................',
      'gggggggggggggggggggggggggggggbggggggggo.................',
      'ooggggggggggggggggggggggggbbbbbgggggggo.................',
      '..oooogggggggggggggggggggbbbbbbbbbggggo.................',
      '......ooooggggggggggggggbbbbbbbbbbbgoogo................',
      '..........ooogggggggggggbbbbbbbbbbbgo.ogo...............',
      '.............ooggggggggbbbbbbbbbbbbbo..ogo..............',
      '...............oggggggggbbbbbbbbbbbo...occo.............',
      '...............oggggggggbbbbbbbbbbbo....oo..............',
      '...............ogggggggggbbbbbbbbbo.....................',
      '...............oggggggggggbbbbbboo......................',
      '..............oggggggggggggggbgo........................',
      '...............ogggggggggggoggggo.......................',
      '...............ogggggggggggoggggo.......................',
      '...............ogggggggggggoggggo.......................',
      '................ogggggggggooggggo.......................',
      '.................ogggggggo.oggggo.......................',
      '.................oggggggo..oggggo.......................',
      '.................oggggggo..oggggo.......................',
      '.................oggggggo..oggggo.......................',
      '.................oggggggo..oggggo.......................',
      '................ooggggggooooggggoooo....................',
      '...............oggggggggggggggggggggo...................',
      '...............ogggggggggccgggggggcco...................',
      '................oooooooooooooooooooo....................'
    ],
    [
      '........................................ooo.............',
      '......................................oommmooooooooooo..',
      '.....................................ommmmmmmmmmmmmmllo.',
      '.....................................omdddddmmmmmmmmllo.',
      '.................................ooooommmmmmmooooooooo..',
      '................................ogggggggggggggggggggo...',
      '..............................oogggggggggggggggggggggo..',
      '.............................osoggggggggggggggeegggggo..',
      '.............................osoggggggggggggggekgggkgo..',
      '..............................oogggggggggggggggggggggo..',
      '..............o...o...o...o...oggggggggggggggggggggggo..',
      '.............oso.oso.oso.oso..oggggggggggggggggggggggo..',
      '..........o..oso.oso.oso.oso..ogggggggggggggggggggggo...',
      '.........oso..o...o.ooooogooooogggggwgwgwgwgwgwgwgwo....',
      '.........oso....oooogggggggggggggggggggggggggggggggo....',
      '..........oooooogggggggggggggggggggggggggggggggggggo....',
      '.......ooooggggggggggggggggggggggggggggggggggggggggo....',
      '...ooooggggggggggggggggggggggggggggggggggggggggggoo.....',
      'ooogggggggggggggggggggggggggggggggggggooooooooooo.......',
      'ggggggggggggggggggggggggggggggggggggggo.................',
      'gggggggggggggggggggggggggggggbggggggggo.................',
      'ooggggggggggggggggggggggggbbbbbgggggggo.................',
      '..oooogggggggggggggggggggbbbbbbbbbggggo.................',
      '......ooooggggggggggggggbbbbbbbbbbbgoogo................',
      '..........ooogggggggggggbbbbbbbbbbbgo.ogo...............',
      '.............ooggggggggbbbbbbbbbbbbbo..ogo..............',
      '...............oggggggggbbbbbbbbbbbo...occo.............',
      '...............oggggggggbbbbbbbbbbbo....oo..............',
      '...............ogggggggggbbbbbbbbbo.....................',
      '...............oggggggggggbbbbbboo......................',
      '..............oggggggggggggggbgo........................',
      '...............oggggggggggggggo.........................',
      '...............oggggggggggggggo.........................',
      '...............oggggggggggggggo.........................',
      '................ogggggggggggggo.........................',
      '.................oggggggggggggo.........................',
      '..................ooggggggggggo.........................',
      '...................oggggggggggo.........................',
      '...................oggggggggggo.........................',
      '...................oggggggggggo.........................',
      '..................ooggggggggggoooo......................',
      '.................oggggggggggggggggo.....................',
      '.................ogggggggggccgggcco.....................',
      '..................oooooooooooooooo......................'
    ],
    [
      '........................................ooo.............',
      '......................................oommmooooooooooo..',
      '.....................................ommmmmmmmmmmmmmllo.',
      '.....................................omdddddmmmmmmmmllo.',
      '.................................ooooommmmmmmooooooooo..',
      '................................ogggggggggggggggggggo...',
      '..............................oogggggggggggggggggggggo..',
      '.............................osoggggggggggggggeegggggo..',
      '.............................osoggggggggggggggekgggkgo..',
      '..............................oogggggggggggggggggggggo..',
      '..............o...o...o...o...oggggggggggggggggggggggo..',
      '.............oso.oso.oso.oso..oggggggggggggggggggggggo..',
      '..........o..oso.oso.oso.oso..ogggggggggggggggggggggo...',
      '.........oso..o...o.ooooogooooogggggkwkwkwkwkwkwkwko....',
      '.........oso....ooooggggggggggggggggkkwkwkwkwkwkwkk.....',
      '..........oooooogggggggggggggggggggggggggggggggggggo....',
      '.......ooooggggggggggggggggggggggggggggggggggggggggo....',
      '...ooooggggggggggggggggggggggggggggggggggggggggggggo....',
      'oooggggggggggggggggggggggggggggggggggggggggggggggggo....',
      'gggggggggggggggggggggggggggggggggggggggggggggggggoo.....',
      'gggggggggggggggggggggggggggggbggggggggooooooooooo.......',
      'ooggggggggggggggggggggggggbbbbbgggggggo.................',
      '..oooogggggggggggggggggggbbbbbbbbbggggo.................',
      '......ooooggggggggggggggbbbbbbbbbbbgoogo................',
      '..........ooogggggggggggbbbbbbbbbbbgo.ogo...............',
      '.............ooggggggggbbbbbbbbbbbbbo..ogo..............',
      '...............oggggggggbbbbbbbbbbbo...occo.............',
      '...............oggggggggbbbbbbbbbbbo....oo..............',
      '...............ogggggggggbbbbbbbbbo.....................',
      '...............oggggggggggbbbbbboo......................',
      '..............oggggggggggggggbgo........................',
      '...............ogggggggggggoggggo.......................',
      '...............ogggggggggggoggggo.......................',
      '...............ogggggggggggoggggo.......................',
      '................ogggggggggooggggo.......................',
      '.................ogggggggo.oggggo.......................',
      '.................oggggggo..oggggo.......................',
      '.................oggggggo..oggggo.......................',
      '.................oggggggo..oggggo.......................',
      '.................oggggggo..oggggo.......................',
      '................ooggggggooooggggoooo....................',
      '...............oggggggggggggggggggggo...................',
      '...............ogggggggggccgggggggcco...................',
      '................oooooooooooooooooooo....................'
    ]
  ];
  const REX_W = 56;
  const REX_H = 44;
  const flipRows = (rows) => rows.map((r) => [...r].reverse().join(''));
  // [direção 1 = direita, -1 = esquerda][frame] e as versões brancas (a piscar quando leva um tiro)
  const REX = { 1: REX_ROWS.map((r) => sprite(r, REX_PAL)), '-1': REX_ROWS.map((r) => sprite(flipRows(r), REX_PAL)) };
  const REX_WHITE = { 1: REX_ROWS.map((r) => sprite(r, tintPal(REX_PAL, 1, '', true))), '-1': REX_ROWS.map((r) => sprite(flipRows(r), tintPal(REX_PAL, 1, '', true))) };
  const REX_CY = GROUND - (REX_H / 2) * PX; // centro do sprite com os pés no chão
  const ZONE = (cx) => [clamp(cx - 170, 250, W - 250), clamp(cx + 170, 250, W - 250)];

  /** Ponta do laser (lente no canhão da cabeça). */
  const rexLens = (b) => ({ x: b.x + b.dir * (53 - REX_W / 2) * PX, y: b.y - (REX_H / 2 - 2.5) * PX + REX_CY - GROUND });

  /** Multiplicador do chefe: 1 na primeira vez, 2 na segunda, ... */
  const bossMul = (type, L) => Math.max(1, Math.round(type === 'rex' ? L / REX_EVERY : type === 'ptero' ? (L + 15) / 20 : (L + 5) / 20));

  function startBoss(type = bossType(G.level)) {
    for (const f of G.flyers) killFlyer(f, true);
    for (const r of G.runners) killRunner(r, true);
    for (const g of G.gophers) killGopher(g, true);
    for (const b of G.bolts) cancelBolt(b);
    G.flyers = []; G.runners = []; G.gophers = []; G.bolts = []; G.waves = []; G.cars = [];
    const mul = bossMul(type, G.level);
    if (type === 'ptero') {
      const hp = PTERO_HP * mul;
      G.boss = {
        type, mul, x: W / 2, y: -120, dir: Math.random() < 0.5 ? -1 : 1,
        hp, max: hp, shown: 0, state: 'enter', t: 0, walk: 0, hitT: 0,
        row: 0, rowY: PTERO_TOP, stepT: 0, rise: false,
        eggT: 120, waveT: 60, fleets: [], jumps: [], summons: [], laser: null, jump: null,
      };
      G.banner = { text: 'CHEFE: PTERO RAINHA', t: 160 };
      G.shake = 14;
      sfx('screech'); sfx('screech2');
    } else if (type === 'lights') {
      const hp = LIGHTS_HP * mul;
      G.boss = {
        type, mul, x: W / 2, y: -140, dir: 1, goal: W / 2,
        hp, max: hp, shown: 0, state: 'enter', t: 0, walk: 0, hitT: 0,
        dark: 0, rays: [], atkT: 150, special: 0, laser: null,
        jumps: [0.66, 0.33], summons: [], // aos 66% e 33%: ataque especial (o teto todo em xadrez)
      };
      G.banner = { text: 'CHEFE: MESTRE DAS LUZES', t: 160 };
      G.shake = 10;
      sfx('zap2'); sfx('portal');
    } else {
      const fromRight = G.player.x < W / 2;
      const hp = BOSS_HP * mul;
      G.boss = {
        type, mul, x: fromRight ? W + 160 : -160, y: GROUND, dir: fromRight ? -1 : 1,
        hp, max: hp, shown: 0, state: 'enter', t: 0, walk: 0, hitT: 0,
        zone: ZONE(fromRight ? W - 330 : 330), goal: fromRight ? W - 330 : 330,
        laserT: 200, laser: null, jumps: [0.66, 0.33], jump: null, deadT: 0,
        summons: [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1], // chama monstros a cada 10% perdidos
      };
      G.banner = { text: 'CHEFE: REX LASER', t: 160 };
      G.shake = 20;
      sfx('roar'); sfx('roar2');
    }
    rumble(0.8, 600);
    bossMusic.play();
  }

  /** O Rex chama reforços: 2 voadores normais e 1 rastejante. */
  function rexSummon(b) {
    spawnFlyer(true);
    spawnFlyer(true);
    spawnRunner(true);
    popText(b.x, b.y - 200, 'REFORÇOS!', '#fca5a5');
    sfx('roar2');
    G.shake = Math.max(G.shake, 8);
  }

  const bossInvulnerable = (b) => b.state !== 'fight' || b.hp <= 0;
  /** Centro do corpo (para mísseis, torreta, laser e explosões de morte). */
  const bossCenter = (b) => (b.type === 'rex' ? { x: b.x, y: b.y - 90 } : { x: b.x, y: b.y });
  const bossBox = (b) => (b.type === 'ptero'
    ? { x0: b.x - 88, x1: b.x + 88, y0: b.y - 48, y1: b.y + 44 }
    : b.type === 'lights'
      ? { x0: b.x - 72, x1: b.x + 72, y0: b.y - 136, y1: b.y + 116 }
      : { x0: b.x - 100, x1: b.x + 100, y0: b.y - 176, y1: b.y - 4 });
  const inBoss = (b, x, y, pad = 0) => { const q = bossBox(b); return x >= q.x0 - pad && x <= q.x1 + pad && y >= q.y0 - pad && y <= q.y1 + pad; };

  /** Um golpe no chefe. Devolve true se o tiro "gastou" (acertou no corpo). */
  function hurtBoss(dmg, x, y) {
    const b = G.boss;
    if (!b || b.hp <= 0) return false;
    if (bossInvulnerable(b)) { // a voar / a entrar: os tiros fazem faísca
      if (G.tick % 3 === 0) { burst(x, y, ['#93c5fd', '#ffffff'], 4, 3); sfx('clink'); }
      return true;
    }
    b.hp = Math.max(0, b.hp - dmg * G.run.dmgMul());
    b.hitT = 4;
    if (G.tick % 2 === 0) burst(x, y, ['#a3e635', '#ffffff', '#22c55e'], 4, 3);
    if (b.hp <= 0) { b.state = 'dying'; b.t = 0; b.laser = null; if (b.rays) b.rays = []; bossMusic.stop(); sfx(b.type === 'ptero' ? 'screech' : b.type === 'lights' ? 'portal' : 'roar'); G.shake = 30; return true; }
    // Rex: a cada 10% perdidos chama monstros; aos 66% e 33% salta com os propulsores
    while (b.summons.length && b.hp <= b.max * b.summons[0]) { b.summons.shift(); rexSummon(b); }
    if (b.jumps.length && b.hp <= b.max * b.jumps[0]) { b.jumps.shift(); if (b.type === 'lights') startSpecial(b, b.hp <= b.max * 0.33); else startJump(b); }
    return true;
  }

  function startJump(b) {
    const p = G.player;
    b.state = 'jump';
    b.laser = null;
    const tx = clamp(p.x, 250, W - 250); // aterra onde estás: corre!
    b.jump = { phase: 'ignite', t: 0, x0: b.x, tx, top: GROUND - 300 };
    sfx('roar2');
  }

  function bossLaserStart(b) {
    b.laser = { phase: 'charge', t: 0, a: 0, sweep: 0 };
    sfx('zap2');
  }

  /** Morte de qualquer chefe: explosões em cadeia, depois a recompensa. */
  function bossDying(b) {
    const c = bossCenter(b);
    const ptero = b.type === 'ptero';
    const lights = b.type === 'lights';
    if (ptero) { b.y += 0.6; b.x += Math.sin(b.t * 0.3) * 2; } // cai a rodopiar
    if (lights) b.dark = Math.max(0, b.dark - 0.02); // as luzes voltam
    const cols = ptero ? ['#f97316', '#fde047', '#ffffff', '#a78bfa'] : lights ? ['#fde047', '#fef9c3', '#ffffff', '#6366f1'] : ['#f97316', '#fde047', '#ffffff', '#22c55e'];
    if (b.t % 6 === 0) {
      const ex = c.x + rnd(-90, 90);
      const ey = c.y + rnd(-80, 80) * (ptero ? 0.5 : 1);
      burst(ex, ey, cols, 18, 6);
      flashAt(ex, ey, '#f97316', 160, 10);
      sfx('popBig');
      G.shake = Math.max(G.shake, 10);
    }
    if (b.t === 130) {
      burst(c.x, c.y, ptero ? ['#a78bfa', '#f97316', '#fde047', '#ffffff'] : lights ? ['#fde047', '#6366f1', '#fef9c3', '#ffffff'] : ['#22c55e', '#a3e635', '#fde047', '#ffffff'], 90, 12);
      flashAt(c.x, c.y, '#ffffff', 600, 20);
      G.flash = 14;
      G.shake = 40;
      rumble(1, 700);
      addScore((ptero ? 6000 : lights ? 8000 : 10000) * b.mul, c.x, c.y - 110);
      gainLife('CHEFE DERROTADO! +1 VIDA');
      G.boss = null;
      G.bossDone = true;
      G.bossReward = true; // a escolha a seguir é de modificadores grandes
      startClear();
    }
  }

  // ==================================================================== chefe: Ptero Rainha (fim do nível 5, 15, 25...)
  // Pterodáctilo gigante que marcha em fila pelo céu, como uma frota de naves: vai de um lado ao
  // outro, desce um degrau em cada parede e acelera à medida que perde vida.
  // Larga ovos-bomba a direito para baixo (3 em leque quando está furiosa, abaixo de 33%) e põe
  // esquadrões de Ptero-Crias que também marcham em bloco e disparam para baixo. As crias nunca param de
  // descer: o esquadrão que chega ao fundo mete-se num Lamborghini e atropela-nos (updateCars).
  // Quando chega ao degrau mais baixo grita e volta a subir para o topo.
  const PTERO_TOP = 150;
  const PTERO_STEP = 40;
  const PTERO_ROWS_MAX = 5; // degraus até voltar ao topo (o mais baixo fica bem acima do jogador)
  const PTERO_PAL = { o: '#1a0b2e', w: '#7c3aed', m: '#a78bfa', s: '#fde68a', b: '#f97316', l: '#fdba74', c: '#ef4444', r: '#fca5a5', y: '#fde047', e: '#22d3ee', k: '#0b0f0a' };
  const PTERO_ROWS = [
    [
      '.o...................ocr',
      'osooo................ocr',
      '.ossso...............ocr',
      '..owwsooooo.........occr',
      '..owwwssssso........obbb',
      '...owwwwwsooo......obkbb',
      '....owwwwwssso.....obebb',
      '....ommwwwwwwsooo..obbbb',
      '.....owmmmwwwwssso..oyyy',
      '......owwwmmwwwwwsooobyy',
      '.......owwwwmmmwwwssbbyy',
      '.......owwwwwwwmmmwobbby',
      '........owwwwwwwwwmmbbly',
      '.........owwwmmmwwwbbbll',
      '..........owwwwwmmmbblll',
      '...........ooowwwwwbblll',
      '..............ooowwoblll',
      '.................ooobbll',
      '...................obbll',
      '....................obbl',
      '....................obbb',
      '...................oboob',
      '...................oboob',
      '..................osssob',
      '...................oooob',
      '.....................ocb',
      '......................oc'
    ],
    [
      '.....................ocr',
      '.....................ocr',
      '.....................ocr',
      '....................occr',
      '....................obbb',
      '...................obkbb',
      '...................obebb',
      '........oo.........obbbb',
      'oooooooosso.........oyyy',
      'ssssssssssooooooooooobyy',
      'owwwwwwwwwssssssssssbbyy',
      '.owwwwwwwwwwwwwwwwwobbby',
      '..owwwwwwwwwmmmmmmmmbbly',
      '...ommmmmmmmwwwwwwwbbbll',
      '....owwwwwwwwwwwwmmbblll',
      '.....owwwwwwwwmmmwwbblll',
      '......owwwwmmmwwwwwoblll',
      '.......ooooooooooooobbll',
      '...................obbll',
      '....................obbl',
      '....................obbb',
      '...................oboob',
      '...................oboob',
      '..................osssob',
      '...................oooob',
      '.....................ocb',
      '......................oc'
    ],
    [
      '.....................ocr',
      '.....................ocr',
      '.....................ocr',
      '....................occr',
      '....................obbb',
      '...................obkbb',
      '...................obebb',
      '...................obbbb',
      '....................oyyy',
      '..................ooobyy',
      '................oowsbbyy',
      '..............oowssobbby',
      '.........oo.oowsswwmbbly',
      '........ossowsswwmmbbbll',
      '.........owsswwmmwwbblll',
      '.......oosswwmmwwwmbblll',
      '.....oosswwwmwwwwmwoblll',
      '...oosswwwmmwwwwmwoobbll',
      '..osswwwmmwwwwwmoo.obbll',
      '.oswwwmmwwwwwwmo....obbl',
      '..ooomwwwwwwomo.....obbb',
      '.....ooowwoomo.....oboob',
      '........oo..o......oboob',
      '..................osssob',
      '...................oooob',
      '.....................ocb',
      '......................oc'
    ]
  ];
  const PTERO_SPR = PTERO_ROWS.map((r) => sprite(r, PTERO_PAL, true));
  const PTERO_WHITE = PTERO_ROWS.map((r) => sprite(r, tintPal(PTERO_PAL, 1, '', true), true));

  function pteroWave(b, rows) {
    const cols = 6;
    const y = clamp(b.y + 70, 200, FLYER_FLOOR - 60);
    const fleet = { cx: b.x, y, ty: y, dir: -b.dir, n: 0 }; // ty = altura do degrau para onde desce
    b.fleets.push(fleet);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        fleet.n++;
        const hp = scaleHp(1);
        G.flyers.push({
          kind: 'mini', pattern: 'march', fleet, sx: (i - (cols - 1) / 2) * 62, sy: j * 44,
          x: b.x + rnd(-20, 20), y: b.y + 20, phase: 'enter', t: 0, ph: 0,
          shootT: rnd(160, 520), r: 20, hp, maxHp: hp, hitT: 0, speed: 1,
        });
      }
    }
    burst(b.x, b.y + 30, ['#a78bfa', '#f97316', '#ffffff'], 24, 5);
    flashAt(b.x, b.y + 30, '#a78bfa', 200, 12);
    sfx('screech2');
  }

  /** Esquadrões: cada um anda em bloco, vira e desce um degrau quando bate numa parede. Quanto mais baixo, mais depressa. */
  function updateFleets(b, m) {
    for (const fl of b.fleets) {
      const ms = G.flyers.filter((f) => !f.dead && f.fleet === fl);
      fl.n = ms.length;
      if (!ms.length) continue;
      fl.y = Math.min(fl.ty, fl.y + 2);
      if (fl.y + Math.max(...ms.map((f) => f.sy)) >= FLEET_BOTTOM) { callCar(fl, ms); continue; }
      fl.cx += fl.dir * (1.2 + 0.9 * (1 - b.hp / b.max) + 1.2 * clamp((fl.y - 200) / 300, 0, 1)) * m;
      let lo = Infinity;
      let hi = -Infinity;
      for (const f of ms) { lo = Math.min(lo, fl.cx + f.sx); hi = Math.max(hi, fl.cx + f.sx); }
      if ((lo < 70 && fl.dir < 0) || (hi > W - 70 && fl.dir > 0)) {
        fl.dir = -fl.dir;
        fl.ty += FLEET_STEP;
      }
    }
    b.fleets = b.fleets.filter((fl) => fl.n > 0 && !fl.gone);
  }

  // ---- o Lamborghini das crias
  // Um esquadrão que chega ao fundo fica invencível, salta todo para dentro de um Lamborghini e atravessa a gruta
  // de um lado ao outro. Antes de haver salto ou dash não há como fugir: é preciso matar as crias antes.
  const FLEET_STEP = 40; // quanto desce em cada parede
  const FLEET_BOTTOM = 490; // altura da fila de baixo a que o esquadrão chama o carro
  const CAR_HALF = 100; // meio comprimento
  const CAR_H = 56; // altura do carro: um salto por cima disto escapa
  const CAR_LIVES = 2; // vidas que tira
  const CAR_JUMP = 50; // passos a brilhar antes de a primeira cria saltar
  const CAR_REV = 55; // passos a acelerar parado antes de arrancar

  function callCar(fl, crew) {
    const dir = G.player.x < W / 2 ? -1 : 1; // estaciona no lado mais longe do jogador
    crew.forEach((f, i) => Object.assign(f, { phase: 'board', t: 0, wait: CAR_JUMP + i * 5, hitT: 0 }));
    fl.gone = true;
    G.cars.push({ x: dir > 0 ? -140 : W + 140, park: dir > 0 ? 124 : W - 124, dir, state: 'park', t: 0, v: 0, crew, spin: 0 });
    popText(clamp(fl.cx, 200, W - 200), FLEET_BOTTOM - 60, 'INVENCÍVEIS!', '#fde047');
    sfx('screech2'); sfx('skid');
  }
  /** Cria invencível: brilha e treme no sítio, depois salta em arco para dentro do carro. */
  function boardMini(f, c) {
    f.t++;
    if (f.t < f.wait) {
      if (f.t % 8 === 0) burst(f.x, f.y, ['#fde047', '#ffffff'], 3, 2);
      f.x += (f.t >> 1) & 1 ? 2 : -2;
      f.x0 = f.x; f.y0 = f.y;
      return;
    }
    const k = Math.min(1, (f.t - f.wait) / 28);
    f.x = f.x0 + (c.x - f.x0) * k;
    f.y = f.y0 + (GROUND - 44 - f.y0) * k - Math.sin(k * Math.PI) * 90;
    if (k < 1) return;
    f.dead = true; // já está lá dentro
    burst(c.x, GROUND - 50, ['#fde047', '#a78bfa', '#ffffff'], 8, 3);
    sfx('door');
  }
  function wreckCar(c) {
    c.dead = true;
    for (const f of c.crew) if (!f.dead) killFlyer(f, true);
    burst(c.x, GROUND - 30, ['#facc15', '#f97316', '#ffffff', '#334155'], 50, 9);
    flashAt(c.x, GROUND - 30, '#f97316', 300, 14);
    sfx('popBig');
  }
  function updateCars() {
    const p = G.player;
    for (const c of G.cars) {
      if (!G.boss || G.boss.state === 'dying') { wreckCar(c); continue; } // sem a Rainha acaba-se a boleia
      c.t++;
      if (c.state === 'park') {
        c.v = (c.park - c.x) * 0.09;
        c.x += c.v;
        for (const f of c.crew) if (!f.dead) boardMini(f, c);
        if (c.crew.every((f) => f.dead)) { c.state = 'rev'; c.t = 0; sfx('horn'); }
      } else if (c.state === 'rev') {
        c.v = 12; // as rodas patinam
        if (c.t % 18 === 1) { sfx('rev'); rumble(0.3, 120); }
        if (c.t % 3 === 0) G.parts.push({ x: c.x - c.dir * 80, y: GROUND - 6, vx: -c.dir * rnd(2, 5), vy: rnd(-2.5, -0.5), life: 26, color: pick(['#cbd5e1', '#94a3b8', '#64748b']), size: 2, g: -0.02 });
        // espera se o jogador acabou de perder uma vida e ainda está a piscar
        if (c.t >= CAR_REV && !p.dead && (p.inv <= 0 || p.star > 0)) { c.state = 'go'; c.v = 6; sfx('skid'); sfx('rev'); }
      } else {
        c.v = Math.min(24, c.v + 0.9);
        c.x += c.dir * c.v;
        G.shake = Math.max(G.shake, 4);
        G.parts.push({ x: c.x - c.dir * 96, y: GROUND - 14, vx: -c.dir * rnd(1, 3), vy: rnd(-1, 0.5), life: 16, color: pick(['#f97316', '#fde047', '#ef4444']), size: 1, g: 0 });
        if (!p.dead && p.inv <= 0 && p.h < CAR_H - 8 && Math.abs(p.x - c.x) < CAR_HALF) {
          killPlayer(CAR_LIVES);
          if (p.dead) popText(p.x, GROUND - 130, `ATROPELADO! -${CAR_LIVES + G.mon.dmg} VIDAS`, '#ef4444');
        }
        if (c.x < -160 || c.x > W + 160) c.dead = true;
      }
      c.spin += Math.abs(c.v) * 0.05;
    }
    G.cars = G.cars.filter((c) => !c.dead);
  }
  /** O carro para os tiros (faz faísca). */
  const hitsCar = (x, y, pad) => G.cars.some((c) => Math.abs(x - c.x) <= CAR_HALF + pad && y >= GROUND - CAR_H - pad);
  function drawCar(c) {
    const jig = c.state === 'rev' ? ((G.tick >> 1) & 1) * PX : 0;
    drawCast(CAST.mob('lambo', Math.floor(c.spin) & 3), c.x, GROUND - jig, c.dir);
    if (c.state === 'rev' && (G.tick >> 3) & 1) text('!', c.x, GROUND - 130, 6, '#ef4444', 'center');
  }

  function updateMini(f) {
    if (f.phase === 'board') return; // o carro trata dela (boardMini)
    if (f.hitT > 0) f.hitT--;
    f.t++;
    const tx = f.fleet.cx + f.sx;
    const ty = f.fleet.y + f.sy;
    if (f.phase === 'enter') { // sai da Rainha e voa até ao seu lugar no bloco
      f.x += (tx - f.x) * 0.08;
      f.y += (ty - f.y) * 0.08;
      if (Math.hypot(tx - f.x, ty - f.y) < 3 || f.t > 90) f.phase = 'fly';
      return;
    }
    f.x = tx;
    f.y = ty + Math.sin((f.t + f.sx) * 0.12) * 2;
    if (--f.shootT <= 0 && !G.player.dead && f.y <= FLYER_FLOOR) { // mais abaixo já não dava tempo para fugir
      f.shootT = rnd(360, 720);
      G.bolts.push({ x: f.x, y: f.y + 12, vx: 0, vy: diff().boltSpeed * 0.9, t: 0, color: '#c4b5fd' });
      sfx('zap');
    }
  }

  function updatePtero(b, enraged) {
    const m = 1 + G.mon.speed;
    b.walk += 0.1 + (1 - b.hp / b.max) * 0.08;
    if (b.state === 'enter') { // desce do céu a gritar
      b.y += (PTERO_TOP - b.y) * 0.035;
      if (b.t % 40 === 0) sfx('screech2');
      if (b.t > 120) { b.state = 'fight'; b.t = 0; b.y = PTERO_TOP; }
      return;
    }
    updateFleets(b, m);
    // marcha: anda de lado e, em cada parede, vira e desce um degrau (mais depressa com menos vida)
    const sp = (1.5 + 2.5 * (1 - b.hp / b.max)) * m;
    b.x += b.dir * sp;
    if ((b.x > W - 140 && b.dir > 0) || (b.x < 140 && b.dir < 0)) {
      b.dir = -b.dir;
      if (b.rise || b.row >= PTERO_ROWS_MAX) { b.rise = true; b.row = 0; sfx('screech'); }
      else { b.row++; sfx('screech2'); }
    }
    const want = PTERO_TOP + b.row * PTERO_STEP;
    b.y += clamp(want - b.y, b.rise ? -3 : -1.5, 1.5);
    if (b.rise && Math.abs(want - b.y) < 2) b.rise = false;
    const bobY = Math.sin(b.walk * 1.4) * 3;
    b.y += bobY * 0.1;
    // ovos-bomba a direito para baixo
    if (--b.eggT <= 0) {
      const v = diff().boltSpeed * 1.1;
      const spread = enraged ? [-1.4, 0, 1.4] : [0];
      for (const vx of spread) G.bolts.push({ x: b.x, y: b.y + 50, vx, vy: v, t: 0, color: '#fb923c' });
      flashAt(b.x, b.y + 50, '#fb923c', 90, 8);
      sfx('egg');
      b.eggT = (enraged ? rnd(55, 85) : rnd(80, 130)) / m;
    }
    // esquadrões de crias (no máximo 18 no ecrã)
    const minis = G.flyers.filter((f) => !f.dead && f.kind === 'mini').length;
    if (--b.waveT <= 0) {
      if (minis <= 6) pteroWave(b, b.hp <= b.max * 0.5 ? 2 : 1);
      b.waveT = (enraged ? 360 : 480) / m;
    }
  }

  function updateBoss() {
    const b = G.boss;
    if (!b) return;
    const p = G.player;
    b.t++;
    if (b.hitT > 0) b.hitT--;
    if (b.shown < b.max) b.shown = Math.min(b.max, b.shown + b.max / 90); // barra a encher na entrada
    const enraged = b.hp <= b.max * 0.33;

    if (b.state === 'dying') { bossDying(b); return; }
    if (b.type === 'ptero') { updatePtero(b, enraged); return; }
    if (b.type === 'lights') { updateLights(b, enraged); return; }
    if (b.state === 'enter') {
      const dx = b.goal - b.x;
      b.x += Math.sign(dx) * Math.min(Math.abs(dx), 3);
      b.walk += 0.12;
      if (b.t % 22 === 0) { G.shake = Math.max(G.shake, 6); sfx('runner'); }
      if (Math.abs(dx) < 2 && b.t > 100) { b.state = 'fight'; b.t = 0; b.laserT = 90; }
      return;
    }
    if (b.state === 'jump') {
      const j = b.jump;
      j.t++;
      // propulsores: fumo e chamas
      if (G.tick % 2 === 0) for (const fx of [-22, 14]) G.parts.push({ x: b.x + fx * b.dir * -1 + rnd(-6, 6), y: b.y - 2, vx: rnd(-1, 1), vy: rnd(2, 5), life: 24, color: pick(['#f97316', '#fde047', '#ffffff', '#94a3b8']), size: Math.random() < 0.4 ? 2 : 1, g: 0.05 });
      if (j.phase === 'ignite') {
        b.y = GROUND - (j.t % 6 < 3 ? 2 : 0);
        if (j.t % 8 === 0) sfx('missile');
        if (j.t >= 45) { j.phase = 'fly'; j.t = 0; }
      } else if (j.phase === 'fly') {
        const k = clamp(j.t / 80, 0, 1);
        b.x = j.x0 + (j.tx - j.x0) * easeInOut(k);
        b.y = GROUND - Math.sin(k * Math.PI) * (GROUND - j.top);
        b.dir = Math.sign(j.tx - j.x0) || b.dir;
        if (j.t % 10 === 0) sfx('missile');
        if (k >= 1) { // aterragem
          b.y = GROUND;
          G.shake = 34;
          rumble(1, 400);
          sfx('popBig'); sfx('roar2');
          burst(b.x, GROUND - 6, ['#6b4f2a', '#a16207', '#fde68a', '#94a3b8'], 50, 9);
          G.rings.push({ x: b.x, y: GROUND - 10, r: 180, t: 20, max: 20, color: '#fde68a' });
          if (!p.dead && Math.abs(p.x - b.x) < 130) killPlayer();
          for (const s of [-1, 1]) { // chama dois rastejantes
            G.runners.push({ kind: 'runner', x: s < 0 ? 20 : W - 20, dir: -s, speed: 2.5 * rnd(0.9, 1.1), walk: 0, emerge: 30, turnT: 0, r: 30, ...hpFields() });
          }
          b.zone = ZONE(b.x);
          b.goal = b.x;
          b.state = 'fight';
          b.t = 0;
          b.laserT = 70;
          b.jump = null;
        }
      }
      return;
    }

    // --- a lutar: anda pela sua zona, de frente para o jogador
    b.dir = p.x >= b.x ? 1 : -1;
    if (!b.laser) {
      if (Math.abs(b.goal - b.x) < 4 || b.t % 180 === 0) b.goal = rnd(b.zone[0], b.zone[1]);
      const sp = (enraged ? 1.8 : 1.2) * (1 + G.mon.speed);
      const dx = b.goal - b.x;
      if (Math.abs(dx) > 2) { b.x += Math.sign(dx) * Math.min(Math.abs(dx), sp); b.walk += 0.1; }
      if (--b.laserT <= 0) bossLaserStart(b);
    } else {
      const L = b.laser;
      L.t++;
      const lens = rexLens(b);
      const want = Math.atan2(GROUND - 40 - lens.y, p.x - lens.x);
      if (L.phase === 'charge') { // mira a seguir o jogador
        L.a = want;
        if (L.t >= (enraged ? 30 : 45)) { L.phase = 'lock'; L.t = 0; sfx('select'); sfx('zap2'); }
      } else if (L.phase === 'lock') { // TRANCA a mira naquele sítio e carrega: tempo para fugir
        if (L.t >= (enraged ? 30 : 42)) { L.phase = 'fire'; L.t = 0; sfx('laser'); sfx('roar2'); G.shake = Math.max(G.shake, 10); rumble(0.6, 300); }
      } else if (L.phase === 'fire') {
        // acerta no jogador?
        const ux = Math.cos(L.a);
        const uy = Math.sin(L.a);
        const px = p.x - lens.x;
        const py = GROUND - 45 - p.h - lens.y;
        if (!p.dead && px * ux + py * uy > 0 && Math.abs(py * ux - px * uy) < 26) killPlayer();
        for (const bo of G.bolts) if (!bo.dead) { const qx = bo.x - lens.x; const qy = bo.y - lens.y; if (Math.abs(qy * ux - qx * uy) < 20) bo.dead = true; }
        if (G.tick % 3 === 0) { // faíscas onde o raio bate no chão
          const tHit = uy > 0.05 ? (GROUND - lens.y) / uy : 2000;
          const hx = lens.x + ux * tHit;
          if (hx > 0 && hx < W) burst(hx, GROUND - 4, ['#f43f5e', '#fde047', '#ffffff'], 4, 4);
        }
        if (L.t >= 42) { b.laser = null; b.laserT = enraged ? rnd(130, 200) : rnd(220, 330); }
      }
    }
    // tocar no T-Rex = morrer
    if (!p.dead && p.inv <= 0 && Math.abs(p.x - b.x) < 78) killPlayer();
  }

  // ==================================================================== chefe: Mestre das Luzes (fim do nível 15, 35, 55...)
  // Uma senhora com uma lâmpada no lugar da cabeça, de vestido e saia. Ao entrar apaga as luzes: a gruta fica toda às
  // escuras menos ele, que tem um holofote a apontar-lhe do teto. Do teto carregam lasers (vê-se a
  // carga durante 1 s e depois o disparo a direito para baixo), mas nem a carga nem o raio iluminam
  // o escuro. Padrões: mira em ti, parede de raios com buracos, e varrimento de um lado ao outro.
  // Aos 66% e 33%: ataque especial. O teto todo enche-se de lasers largos que disparam em xadrez,
  // 1-0-1-0-1-0-1-0-1 e depois 0-1-0-1-0-1-0-1-0 (duas vezes): tens de saltar de buraco em buraco.
  const LIGHTS_Y = 250; // altura a que flutua
  const CEIL_Y = 60; // de onde saem os lasers do teto
  const RAY_HALF = 26; // meia largura do laser do teto (para acertar no jogador)
  const RAY_FIRE = 18; // passos que o raio fica aceso
  const LIGHTS_PAL = { o: '#0b0715', b: '#fef9c3', w: '#ffffff', f: '#f59e0b', m: '#94a3b8', d: '#475569', r: '#be185d', n: '#831843', h: '#f472b6', g: '#fbbf24', y: '#fde047', s: '#f5c9a6', t: '#d69e7a', k: '#1e1b4b' };
  // metade esquerda + coluna do meio (o resto é espelhado): cabeça de lâmpada, vestido decotado e saia
  const LIGHTS_BODY = [
    '.........oooo',
    '.......oobbbb',
    '......obbbbbb',
    '.....obwbbbbb',
    '.....obwbbbbb',
    '.....obbbbbbb',
    '.....obbbffbb',
    '.....obbfbbfb',
    '......obbffbb',
    '.......obbbbb',
    '........ommmm',
    '........odddd',
    '........ommmm',
    '.........osss',
    '......ooosttt',
    '....oosssssss',
    '...ossoosssss',
    '..oss.orrrrro',
    '..os.orhhrrrn',
    '..os.orhrrrrr',
    '..os.orrrrrrr',
    '..os.onrrrrrr',
    '..os..onrrrnr',
    '.yys...onnnrr',
    '.yy.....orrrr',
    '........ogggg',
    '.......orrrrr',
    '......orrhrrr',
    '.....orrhrrrr',
    '....orrhrrrrr',
    '...orrhrrrrrr',
    '..ogggggggggg',
  ];
  const LIGHTS_LEGS = [ // pernas a baloiçar (2 frames)
    ['........oso..', '........oso..', '.......okko..'],
    ['........oso..', '.......oso...', '......okko...'],
  ];
  const LIGHTS_SPR = LIGHTS_LEGS.map((l) => sprite([...LIGHTS_BODY, ...l], LIGHTS_PAL, true));
  const LIGHTS_WHITE = LIGHTS_LEGS.map((l) => sprite([...LIGHTS_BODY, ...l], tintPal(LIGHTS_PAL, 1, '', true), true));
  const LIGHTS_SCALE = PX * 2; // desenhado ao dobro: 25x35 pixels da arte -> 200x280

  function addRay(b, x, charge, wait = 0, half = RAY_HALF) {
    b.rays.push({ x: clamp(x, 30, W - 30), wait, t: 0, charge, phase: 'charge', half });
  }

  /** Escolhe o próximo ataque de lasers do teto. */
  function lightsAttack(b, enraged, kind) {
    const p = G.player;
    const ch = enraged ? 48 : 60; // carga de 1 s (menos quando está furioso)
    const k = b.hp / b.max;
    kind ||= k > 0.85 ? 'aim' : pick(k < 0.5 ? ['aim', 'wall', 'sweep', 'sweep'] : ['aim', 'aim', 'wall', 'sweep']);
    let busy = ch + RAY_FIRE;
    if (kind === 'aim') { // um em cima de ti e mais uns ao calhas
      addRay(b, p.x, ch);
      const extra = k < 0.33 ? 3 : k < 0.66 ? 2 : 1;
      for (let i = 0; i < extra; i++) addRay(b, rnd(MIN_X, MAX_X), ch);
    } else if (kind === 'wall') { // parede de raios com buracos para te meteres
      const gap = enraged ? 160 : 190;
      const off = rnd(0, gap);
      for (let x = off; x < W; x += gap) addRay(b, x, ch);
    } else { // varrimento: começa no lado longe de ti e vem na tua direção
      const fromLeft = p.x > W / 2;
      const step = 100;
      const delay = enraged ? 8 : 11;
      const n = Math.ceil((MAX_X - MIN_X) / step) + 1;
      for (let i = 0; i < n; i++) addRay(b, fromLeft ? MIN_X + i * step : MAX_X - i * step, ch, i * delay);
      busy += n * delay;
    }
    sfx('zap2');
    b.atkT = busy + (enraged ? rnd(40, 80) : rnd(80, 130)) / (1 + G.mon.speed);
  }

  // Ataque especial (66% e 33%): o teto todo em xadrez. SLOTS faixas de lasers largos;
  // disparam as ímpares (1-0-1-0...) e depois as pares (0-1-0-1...), duas vezes.
  const SLOTS = 9;
  const SLOT_W = W / SLOTS;
  function startSpecial(b, enraged) {
    const gap = enraged ? 46 : 54; // passos entre rajadas: tempo para mudar de buraco
    const ch = 70; // a primeira carga é mais longa (o teto todo acende-se)
    const half = SLOT_W / 2 - 14;
    b.rays = []; // limpa o que estava a carregar
    for (let v = 0; v < 4; v++) {
      for (let i = 0; i < SLOTS; i++) if ((i + v) % 2 === 0) addRay(b, (i + 0.5) * SLOT_W, ch, v * gap, half);
    }
    b.atkT = ch + 3 * gap + RAY_FIRE + 70;
    b.special = 90; // aviso no ecrã
    popText(W / 2, 420, 'O TETO TODO! SALTA DE BURACO EM BURACO!', '#fb7185');
    sfx('zap2'); sfx('portal');
    G.shake = Math.max(G.shake, 10);
  }

  function updateRays(b) {
    const p = G.player;
    let boom = false;
    for (const r of b.rays) {
      if (r.wait > 0) { r.wait--; continue; }
      r.t++;
      if (r.phase === 'charge') {
        if (r.t >= r.charge) { r.phase = 'fire'; r.t = 0; boom = true; }
      } else {
        if (r.t <= 10 && !p.dead && Math.abs(p.x - r.x) < r.half + 12) killPlayer();
        if (r.t >= RAY_FIRE) r.done = true;
      }
    }
    if (boom) { sfx('laser'); G.shake = Math.max(G.shake, 6); rumble(0.3, 120); }
    b.rays = b.rays.filter((r) => !r.done);
  }

  function updateLights(b, enraged) {
    const p = G.player;
    b.walk += 0.08;
    updateRays(b);
    if (b.state === 'enter') { // desce com as luzes acesas... e depois apaga-as
      b.y += (LIGHTS_Y - b.y) * 0.04;
      if (b.t === 130) { sfx('clink'); sfx('popBig'); G.shake = 8; } // CLAC
      if (b.t > 130) b.dark = Math.min(1, b.dark + 0.05);
      if (b.t > 170) { b.state = 'fight'; b.t = 0; b.y = LIGHTS_Y; }
      return;
    }
    if (b.special > 0) b.special--;
    // a lutar: flutua de um lado para o outro e lança lasers do teto
    if (Math.abs(b.goal - b.x) < 4 || b.t % 240 === 0) b.goal = rnd(220, W - 220);
    const sp = (enraged ? 2 : 1.2) * (1 + G.mon.speed);
    const dx = b.goal - b.x;
    b.x += Math.sign(dx) * Math.min(Math.abs(dx), sp);
    b.y = LIGHTS_Y + Math.sin(b.walk) * 10;
    if (--b.atkT <= 0 && !p.dead) lightsAttack(b, enraged);
  }

  /** Visibilidade do holofote: pisca quando lança o ataque especial. */
  const spotOn = (b) => (b.special > 60 && (b.special >> 2) & 1 ? 0.4 : 1);

  function drawLights(b) {
    const on = spotOn(b);
    if (on <= 0) return;
    const fr = Math.floor(b.walk * 1.5) & 1;
    const white = b.hitT > 0 && (b.hitT & 2);
    let a = on;
    if (b.state === 'dying' && (b.t >> 2) & 1) a *= 0.6;
    if (b.state === 'enter') a *= 0.5 + 0.5 * ((b.t >> 2) & 1);
    ctx.globalAlpha = a;
    if (painted) drawCast(CAST.mob('lights', Math.floor(b.walk * 3) & 7, white ? 'white' : null), b.x, b.y);
    else drawSpr((white ? LIGHTS_WHITE : LIGHTS_SPR)[fr], b.x, b.y, LIGHTS_SCALE);
    ctx.globalAlpha = 1;
  }

  // Escuridão desenhada numa grelha pequena (1 px = 1 pixel da arte) para o holofote ficar em pixel art.
  const darkCv = document.createElement('canvas');
  const darkG = darkCv.getContext('2d');
  /** Gruta às escuras menos o holofote que vem do teto até ao Mestre das Luzes. */
  function drawDarkness(b) {
    if (!b.dark) return;
    const top = -100 / PX;
    const gw = Math.ceil((W + 800) / PX); // inclui as paredes de fora (câmara afastada)
    const gh = Math.ceil((DEEP + 160) / PX);
    if (darkCv.width !== gw || darkCv.height !== gh) { darkCv.width = gw; darkCv.height = gh; }
    const g = darkG;
    const ox = 400 / PX; // a grelha começa 400 px à esquerda do ecrã
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, gw, gh);
    g.fillStyle = `rgba(2,2,6,${0.97 * b.dark})`;
    g.fillRect(0, 0, gw, gh);
    const on = spotOn(b);
    if (on > 0) {
      g.globalCompositeOperation = 'destination-out';
      const cx = b.x / PX + ox;
      const cy = b.y / PX - top;
      const ceil = CEIL_Y / PX - top;
      // feixe do holofote: do teto até ao chefe, a abrir
      g.globalAlpha = 0.45 * on;
      g.beginPath();
      g.moveTo(cx - 3, ceil); g.lineTo(cx + 3, ceil);
      g.lineTo(cx + 26, cy); g.lineTo(cx - 26, cy);
      g.closePath();
      g.fill();
      // círculo de luz à volta dele
      g.globalAlpha = on;
      const rg = g.createRadialGradient(cx, cy, 10, cx, cy, 36);
      rg.addColorStop(0, 'rgba(0,0,0,1)');
      rg.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(cx - 40, cy - 40, 80, 80);
      g.globalAlpha = 1;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(darkCv, -400, -100, gw * PX, gh * PX);
    // um véu amarelo muito leve no feixe (é luz, mas só ali)
    if (on > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.07 * on * b.dark;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(b.x - 12, CEIL_Y); ctx.lineTo(b.x + 12, CEIL_Y);
      ctx.lineTo(b.x + 104, b.y); ctx.lineTo(b.x - 104, b.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // o holofote no teto
      ctx.fillStyle = '#475569';
      for (let i = -2; i <= 2; i++) dot(snap(b.x) + i, snap(CEIL_Y) - 1);
      ctx.fillStyle = '#fef9c3';
      for (let i = -1; i <= 1; i++) dot(snap(b.x) + i, snap(CEIL_Y));
    }
  }

  /** Lasers do teto: a carga (bola a crescer no teto) e o raio. Não iluminam nada à volta. */
  function drawRays(b) {
    const floor = snap(GROUND);
    const cy = snap(CEIL_Y);
    for (const r of b.rays) {
      if (r.wait > 0) continue;
      const gx = snap(r.x);
      if (r.phase === 'charge') {
        const k = r.t / r.charge;
        const fast = k > 0.65;
        const blink = fast ? (G.tick >> 1) & 1 : (G.tick >> 3) & 1;
        // barra no teto com a largura do raio, a encher do meio para fora
        const hw = Math.max(2, Math.round(r.half / PX));
        const fill = Math.round(hw * k);
        ctx.fillStyle = '#4c0519';
        ctx.fillRect((gx - hw) * PX, cy * PX, (2 * hw + 1) * PX, 2 * PX);
        ctx.fillStyle = blink ? '#ffffff' : '#f43f5e';
        ctx.fillRect((gx - fill) * PX, cy * PX, (2 * fill + 1) * PX, 2 * PX);
        // bola a crescer e a pulsar por baixo
        const rad = Math.round(2 + k * 4 + (fast && blink ? 1 : 0));
        const by = cy + 2 + rad;
        ctx.fillStyle = blink ? '#fb7185' : '#f43f5e';
        for (let y = -rad; y <= rad; y++) {
          const w = Math.round(Math.sqrt(rad * rad - y * y));
          ctx.fillRect((gx - w) * PX, (by + y) * PX, (2 * w + 1) * PX, PX);
        }
        ctx.fillStyle = '#ffffff';
        const core = Math.max(1, rad >> 1);
        ctx.fillRect((gx - core + 1) * PX, (by - core + 1) * PX, (2 * core - 1) * PX, (2 * core - 1) * PX);
        // pingos a cair da bola (mostra para onde vai o raio)
        ctx.fillStyle = blink ? '#fecdd3' : '#f43f5e';
        for (let i = 0; i < 3; i++) dot(gx, by + rad + 2 + i * 3 + ((G.tick >> 1) % 3));
        // faíscas a ser sugadas para a carga
        ctx.fillStyle = '#fecdd3';
        for (let i = 0; i < 4; i++) {
          const a = (G.tick * 0.3 + i * 1.6 + r.x) % (Math.PI * 2);
          const d = rad + 2 + ((G.tick + i * 5) % 7);
          dot(gx + Math.round(Math.cos(a) * d), by + Math.round(Math.sin(a) * d));
        }
      } else {
        const k = 1 - r.t / RAY_FIRE;
        const wide = Math.max(11, Math.round((2 * r.half) / PX));
        for (const [size, col] of [[k > 0.3 ? wide : wide >> 1, '#f43f5e'], [k > 0.3 ? Math.round(wide * 0.45) : 2, '#ffffff']]) {
          ctx.fillStyle = col;
          const o = size >> 1;
          ctx.fillRect((gx - o) * PX, cy * PX, size * PX, (floor - cy) * PX);
        }
        // salpicos onde bate no chão
        ctx.fillStyle = (G.tick & 2) ? '#fde047' : '#ffffff';
        const sw = Math.round(wide / 2);
        for (let i = 1; i < 5; i++) { dot(gx - sw - i, floor - (i & 1)); dot(gx + sw + i, floor - ((i + 1) & 1)); }
      }
    }
  }

  // ==================================================================== música do chefe
  // "Ignis" (Akroasis, a banda do Pedro) ao dobro da velocidade e em 8 bits, só instrumental: audio/boss-ignis.mp3
  // (voz tirada com separação de faixas, UVR-MDX-NET-Inst_HQ_3, a partir do original)
  // (feito com ffmpeg: atempo=2, mono, 11 025 Hz, amostras de 8 bits). Se o ficheiro não carregar,
  // toca a música chiptune BOSS_SONG abaixo.
  const bossMusic = (() => {
    let el = null;
    let fallback = false;
    return {
      on: false,
      play() {
        this.on = true;
        if (fallback) { music.play(BOSS_SONG); return; }
        try {
          if (!el) {
            el = new Audio('audio/boss-ignis.mp3');
            el.loop = true;
            el.volume = 0.6;
            el.addEventListener('error', () => { fallback = true; if (G.boss) music.play(BOSS_SONG); });
          }
          el.currentTime = 0;
          const pr = el.play();
          pr?.catch?.(() => { fallback = true; music.play(BOSS_SONG); });
        } catch (e) { fallback = true; music.play(BOSS_SONG); }
      },
      stop() {
        this.on = false;
        if (el) el.pause();
        music.stop();
      },
    };
  })();

  // ==================================================================== música 8 bits (WebAudio, sem ficheiros)
  // Canções em texto: cada nota é "NOTA+OITAVA:duração" (duração em semicolcheias), "-" é pausa.
  // A melodia do Pedro pode substituir BOSS_SONG.lead / .bass sem mexer em mais nada.
  // speed: 2 = o dobro da velocidade (pedido para a luta com o chefe).
  const BOSS_SONG = {
    bpm: 128,
    speed: 2,
    // MARCADOR DE POSIÇÃO: melodia original até termos a do Pedro
    lead: 'E5:2 G5:2 A5:2 G5:2 E5:2 D5:2 E5:4 - :2 E5:2 G5:2 B5:2 A5:2 G5:2 E5:4 ' +
          'D5:2 E5:2 G5:2 E5:2 D5:2 B4:2 D5:4 - :2 B4:2 D5:2 E5:2 G5:2 A5:2 B5:4 ' +
          'C6:2 B5:2 A5:2 G5:2 A5:2 G5:2 E5:4 - :2 E5:2 G5:2 A5:2 B5:2 G5:2 E5:4 ' +
          'D5:2 E5:2 D5:2 B4:2 A4:2 B4:2 D5:2 E5:2 - :4 E5:1 E5:1 E5:2 - :8',
    bass: 'E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 E2:2 E3:2 C2:2 C3:2 C2:2 C3:2 C2:2 C3:2 C2:2 C3:2 ' +
          'G2:2 G3:2 G2:2 G3:2 G2:2 G3:2 G2:2 G3:2 D2:2 D3:2 D2:2 D3:2 D2:2 D3:2 D2:2 D3:2',
    drums: 'k:2 h:2 s:2 h:2 k:2 k:2 s:2 h:2', // k bombo, s tarola, h prato
  };
  const NOTE_IDX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  function parseTrack(str) {
    return str.trim().split(/\s+/).map((tok) => {
      const [n, d] = tok.split(':');
      const dur = +d || 1;
      if (n === '-' || n === '') return { f: 0, dur };
      if (/^[ksh]$/.test(n)) return { drum: n, dur };
      const m = /^([A-G]#?)(\d)$/.exec(n);
      if (!m) return { f: 0, dur };
      const midi = 12 * (+m[2] + 1) + NOTE_IDX[m[1]];
      return { f: 440 * 2 ** ((midi - 69) / 12), dur };
    });
  }
  const music = (() => {
    let song = null;
    let tracks = [];
    let timer = null;
    let nextT = 0;
    let gain = null;
    let noise = null;
    function blip(type, f, t, len, vol) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(gain);
      o.start(t);
      o.stop(t + len + 0.02);
    }
    function drum(kind, t) {
      if (kind === 'k') { // bombo: seno a descer
        const o = ac.createOscillator(); const g = ac.createGain();
        o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
        g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        o.connect(g).connect(gain); o.start(t); o.stop(t + 0.16);
        return;
      }
      const s = ac.createBufferSource();
      s.buffer = noise;
      const f = ac.createBiquadFilter();
      f.type = kind === 'h' ? 'highpass' : 'bandpass';
      f.frequency.value = kind === 'h' ? 7000 : 1800;
      const g = ac.createGain();
      const len = kind === 'h' ? 0.04 : 0.1;
      g.gain.setValueAtTime(kind === 'h' ? 0.12 : 0.3, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      s.connect(f).connect(g).connect(gain);
      s.start(t); s.stop(t + len + 0.02);
    }
    function tick() {
      if (!song || !ac) return;
      const step = 60 / (song.bpm * song.speed) / 4; // uma semicolcheia
      while (nextT < ac.currentTime + 0.15) {
        for (const tr of tracks) {
          if (tr.wait > 0) { tr.wait--; continue; }
          const ev = tr.ev[tr.i];
          tr.i = (tr.i + 1) % tr.ev.length;
          tr.wait = ev.dur - 1;
          const len = ev.dur * step * 0.9;
          if (ev.drum) drum(ev.drum, nextT);
          else if (ev.f) blip(tr.type, ev.f, nextT, len, tr.vol);
        }
        nextT += step;
      }
    }
    return {
      play(s) {
        if (!ac) return;
        this.stop();
        song = s;
        if (!noise) {
          noise = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
          const d = noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        gain = ac.createGain();
        gain.gain.value = 0.16;
        gain.connect(ac.destination);
        tracks = [
          { ev: parseTrack(s.lead), type: 'square', vol: 0.32 },
          { ev: parseTrack(s.bass), type: 'triangle', vol: 0.55 },
          { ev: parseTrack(s.drums), type: 'drum', vol: 1 },
        ].map((t) => ({ ...t, i: 0, wait: 0 }));
        nextT = ac.currentTime + 0.05;
        timer = setInterval(tick, 40);
        tick();
      },
      stop() {
        if (timer) clearInterval(timer);
        timer = null;
        song = null;
        if (gain) { try { gain.gain.setTargetAtTime(0, ac.currentTime, 0.05); } catch (e) { /* já parou */ } gain = null; }
      },
    };
  })();

  // ==================================================================== jogador
  /** Ponta da arma (onde nascem os tiros) para a direção dada.
   *  x/facing permitem usar a mesma conta para a segunda arma; len = comprimento da arma. */
  function muzzle(dir, x = G.player.x, facing = G.player.facing, len = weaponOf(G.run.look()).len) {
    const feet = GROUND - G.player.h;
    if (dir === 'up') return { x: x + facing * 4 * PX + PX / 2, y: feet - (22 + len) * PX, a: -Math.PI / 2 };
    if (dir === 'down') return { x: x + facing * 3 * PX + PX / 2, y: feet - (9 - len) * PX, a: Math.PI / 2 }; // depois de aumentar a parada
    const s = dir === 'left' ? -1 : 1;
    return { x: x + s * (7 + len) * PX, y: feet - 15 * PX + PX / 2, a: s < 0 ? Math.PI : 0 };
  }
  /** Direção da segunda arma (Dupla Arma).
   *  Com 4 direções (depois de aumentar a parada): sempre a oposta.
   *  Com 3 direções (cima, esquerda, direita): uma das outras duas, ao calhas. */
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const oppositeDir = (dir) => (AIM.allowBelow ? OPPOSITE[dir] : pick(['up', 'left', 'right'].filter((d) => d !== dir)));

  const boomsOut = (owner = 'main') => G.shots.filter((s) => s.type === 'boom' && s.owner === owner).length;
  const boomMax = () => G.run.boomMax();

  /**
   * Dispara a arma wk a partir de m (ponta da arma: x, y, a).
   * owner: 'main' (jogador), 'off' (segunda arma), 'turret'.
   */
  function emit(wk, m, owner, color) {
    const p = G.player;
    const u0 = elevation(m.a);
    let angles;
    let ox = m.x;
    let oy = m.y;
    const offs = G.run.weaponOffsets(wk);
    if (hasBig('chaos')) { // o dobro dos projéteis, cada um para um lado ao calhas, a sair do centro
      angles = [];
      for (let i = 0; i < offs.length * 2; i++) angles.push(randomAim());
      // pelo menos um tiro sai sempre a direito na horizontal, para onde se está a olhar
      // (se se disparou para um lado é esse; senão é para onde a personagem está virada)
      const cx0 = Math.cos(m.a);
      const look = Math.abs(cx0) > 0.5 ? Math.sign(cx0) : p.facing;
      angles[0] = look > 0 ? 0 : Math.PI;
      ox = p.x;
      oy = GROUND - p.h - 15 * PX;
    } else angles = fitAim(offs.map((o) => u0 + o));
    const vol = G.run.volley(wk, angles, owner, color);
    if (vol) {
      for (const sh of vol) {
        const ux = Math.cos(sh.a);
        const uy = Math.sin(sh.a);
        const d = sh.type === 'bolt' ? 8 : 0;
        G.shots.push({ ...sh, x: ox + ux * d, y: oy + uy * d, vx: ux * sh.v, vy: uy * sh.v });
      }
    } else for (const a of angles) G.beams.push({ a, x: ox, y: oy, t: 12, max: 12, color, hit: new Set() });
    return weaponFx(wk);
  }
  /** Som e vibração de uma arma. Devolve o tamanho do clarão. */
  function weaponFx(wk) {
    const wpn = WEAPONS[wk];
    sfx(wpn.sfx);
    if (wpn.rumble) rumble(...wpn.rumble);
    return wpn.flash;
  }

  function fire(dir) {
    const p = G.player;
    const hero = G.run.look();
    const wpn = weaponOf(hero);
    if (hero.weapon === 'boomerang' && boomsOut() >= boomMax()) return;
    p.cool = G.run.cooldown(hero.weapon);
    p.aim = dir;
    p.aimT = Math.max(14, Math.min(wpn.cool, 24));
    if (dir !== 'up') p.facing = dir === 'left' ? -1 : 1;
    const m = muzzle(dir);
    const flash = emit(hero.weapon, m, 'main', hero.color);
    flashAt(m.x, m.y, hero.color, flash, 9);
  }

  /** Segunda arma (Dupla Arma): dispara para o lado oposto, com o seu próprio ritmo. */
  function fireOff(dir) {
    const p = G.player;
    const wk = G.offWeapon;
    if (!wk) return;
    const wpn = WEAPONS[wk];
    if (wk === 'boomerang' && boomsOut('off') >= boomMax()) return;
    p.cool2 = G.run.cooldown(wk);
    const od = oppositeDir(dir);
    const m = muzzle(od, p.x, od === 'left' ? -1 : od === 'right' ? 1 : -p.facing, wpn.len);
    const color = HEROES.find((h) => h.weapon === wk).color;
    const flash = emit(wk, m, 'off', color);
    flashAt(m.x, m.y, color, flash * 0.8, 8);
  }

  /** cost = vidas que o golpe tira (o Lamborghini tira 2). */
  function killPlayer(cost = 1) {
    const p = G.player;
    if (p.dead || p.inv > 0) return;
    const { x, y, floor } = mode.body();
    if (G.run.absorbHit()) { // o Escudo de Faíscas aguenta o golpe
      p.inv = 60;
      G.shake = 10;
      burst(x, y, ['#93c5fd', '#ffffff'], 26, 6);
      flashAt(x, y, '#93c5fd', 220, 12);
      popText(x, y - 80, 'ESCUDO!', '#93c5fd');
      sfx('zap2');
      rumble(0.6, 150);
      return;
    }
    p.dead = true;
    G.deathCost = cost;
    G.deathT = 110;
    G.shake = 22;
    G.flash = 10;
    sfx('die');
    rumble(1, 400);
    const c = G.run.look().color;
    burst(x, y, [c, '#f8fafc', '#fde047'], 40, 8);
    flashAt(x, y, c, 260, 14);
    // pedaços do stickman a voar
    for (let i = 0; i < 6; i++) {
      G.parts.push({ x: x + rnd(-10, 10), y: floor - rnd(20, 80), vx: rnd(-6, 6), vy: rnd(-10, -4), life: 80, color: c, limb: 4, rot: rnd(0, 6), vr: rnd(-0.3, 0.3), g: 0.4, floor });
    }
  }

  function respawn() {
    G.lives -= (G.deathCost || 1) + G.mon.dmg; // reroll "dano": cada golpe tira mais vidas
    if (G.lives <= 0 && G.story) { G.story.retry(); return; } // na história repete-se só o nível
    if (G.lives <= 0) {
      G.scene = 'over';
      bossMusic.stop();
      G.overT = 0;
      if (G.score > G.best && !G.devRun) { G.best = G.score; G.newBest = true; store.set(bestKey(mode.id), G.best); }
      return;
    }
    mode.respawn();
  }
  /** Limpa os perigos imediatos e recomeça no meio. */
  function respawnCave() {
    const p = G.player;
    G.bolts = [];
    G.runners = [];
    G.waves = [];
    G.runnerT = 200;
    G.gophers = [];
    G.gopherT = 240;
    if (G.boss && G.boss.laser) { G.boss.laser = null; G.boss.laserT = 120; }
    if (G.boss && G.boss.rays) { G.boss.rays = []; G.boss.atkT = 120; }
    const safeX = G.boss ? (G.boss.x < W / 2 ? W - 200 : 200) : W / 2; // longe do chefe
    Object.assign(p, { x: safeX, dead: false, inv: 120, star: 0, cool: 0, cool2: 0, aim: null, vx: 0, h: 0, vh: 0, dashT: 0, dashCool: 0, trail: [] });
  }

  // ==================================================================== tiros do jogador
  const FLYER_COLS = { banana: ['#fde047', '#a16207', '#fff'], mini: ['#a78bfa', '#f97316', '#fff'], small: ['#fde047', '#f0abfc', '#fff'], medusa: ['#34d399', '#a7f3d0', '#fff'], big: ['#67e8f9', '#a78bfa', '#fff'] };
  const onFoot = (e) => e.kind === 'runner' || e.kind === 'coco';
  const enemyY = (e) => (onFoot(e) ? GROUND - 30 : e.y);
  const allEnemies = () => [...G.flyers, ...G.runners, ...G.gophers];

  function killGopher(g, quiet) {
    g.dead = true;
    burst(g.x, g.y, ['#f59e0b', '#a16207', '#fde68a', '#fff'], 28, 6);
    flashAt(g.x, g.y, '#f59e0b', 170, 10);
    if (quiet) return;
    addScore(MONSTERS.gopher.points * g.maxHp, g.x, g.y - 40);
    sfx('popBig');
    rumble(0.4, 100);
  }

  function killFlyer(f, quiet) {
    f.dead = true;
    const cols = FLYER_COLS[f.kind];
    const tiny = f.kind === 'small' || f.kind === 'mini';
    burst(f.x, f.y, cols, tiny ? 18 : 28);
    flashAt(f.x, f.y, cols[0], tiny ? 120 : 170, 10);
    if (quiet) return;
    addScore(MONSTERS[f.kind].points * f.maxHp, f.x, f.y - 30);
    sfx(tiny ? 'pop' : 'popBig');
    rumble(0.3, 80);
  }
  function killRunner(r, quiet) {
    r.dead = true;
    burst(r.x, GROUND - 25, r.kind === 'coco' ? ['#92400e', '#f5f5f4', '#fde68a'] : ['#f97316', '#dc2626', '#fde68a'], 22);
    flashAt(r.x, GROUND - 25, '#f97316', 150, 10);
    if (quiet) return;
    addScore(MONSTERS[r.kind].points * r.maxHp, r.x, GROUND - 80);
    sfx('runner');
    rumble(0.35, 90);
  }

  /**
   * Tira vida a um monstro (1 por golpe). src: 'shot' (qualquer arma), 'boom' (explosão), 'orb'.
   * Com mais de 1 de vida o monstro pisca, perde cor (volta para o néon) e continua.
   */
  function damage(e, src = 'shot', dmg = 1) {
    if (e.dead) return false;
    if (shielded(e)) {
      if (G.tick % 3 === 0) { burst(e.x, e.y, ['#fde047', '#ffffff'], 4, 3); sfx('clink'); }
      return false;
    }
    e.hp = Math.round((e.hp - dmg * G.run.dmgMul()) * 1000) / 1000; // Dano: +10% por carta (a vida pode ficar com décimas)
    if (e.hp > 0) {
      e.hitT = 8;
      const y = enemyY(e);
      burst(e.x, y, ['#ffffff', '#e2e8f0'], 8, 3);
      flashAt(e.x, y, '#ffffff', 80, 6);
      sfx('clink');
      return false;
    }
    if (onFoot(e)) killRunner(e); else if (e.kind === 'gopher') killGopher(e); else killFlyer(e);
    onKill(e, src);
    return true;
  }

  /** Uma morte conta para a partida (Regeneração) em qualquer modo. */
  function countKill() {
    if (G.run.countKill()) gainLife('REGENERAÇÃO +1');
  }
  function onKill(e, src) {
    countKill();
    G.levelKills++;
    if (src === 'shot' && hasBig('explode')) G.explosions.push({ x: e.x, y: enemyY(e), r: e.r * 2 });
  }

  /** Munição Explosiva: rebenta com o tamanho do monstro (não faz explodir os outros em cadeia). */
  function explode(ex) {
    burst(ex.x, ex.y, ['#f97316', '#fde047', '#ffffff', '#dc2626'], 26, 7);
    flashAt(ex.x, ex.y, '#f97316', ex.r * 4, 12);
    G.rings.push({ x: ex.x, y: ex.y, r: ex.r, t: 14, max: 14, color: '#fb923c' });
    G.shake = Math.max(G.shake, 6);
    sfx('popBig');
    for (const f of G.flyers) if (!f.dead && Math.hypot(f.x - ex.x, f.y - ex.y) <= ex.r + f.r * 0.7) damage(f, 'boom');
    for (const r of G.runners) if (!r.dead && Math.abs(r.x - ex.x) <= ex.r + 24 && Math.abs(GROUND - 30 - ex.y) <= ex.r + 30) damage(r, 'boom');
    for (const g of G.gophers) if (!g.dead && Math.hypot(g.x - ex.x, g.y - ex.y) <= ex.r + 24) damage(g, 'boom');
    for (const b of G.bolts) if (!b.dead && Math.hypot(b.x - ex.x, b.y - ex.y) <= ex.r) cancelBolt(b);
  }

  function cancelBolt(b) {
    if (b.hp > 1) { b.hp--; burst(b.x, b.y, [b.color, '#fff'], 4, 3); sfx('clink'); return; }
    b.dead = true;
    burst(b.x, b.y, [b.color, '#fff'], 6, 3);
    flashAt(b.x, b.y, b.color, 70, 6);
    sfx('clink');
  }
  const hitsFlyer = (x, y, f, pad = 0) => Math.abs(x - f.x) <= f.r + pad && Math.abs(y - f.y) <= f.r * 0.8 + pad;
  const hitsRunner = (x, y, r, pad = 0) => Math.abs(x - r.x) <= 30 + pad && y > GROUND - 64 - pad;

  /** Monstro mais perto à frente do míssil (no meio-plano para onde foi disparado). */
  function missileTarget(m) {
    let best = null;
    let bd = Infinity;
    const consider = (x, y, o) => {
      const dx = x - m.x;
      const dy = y - m.y;
      if (dx * m.front[0] + dy * m.front[1] <= 0) return;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = o; }
    };
    for (const f of G.flyers) if (!f.dead && f.phase !== 'enter' && !shielded(f)) consider(f.x, f.y, { x: f.x, y: f.y });
    for (const r of G.runners) if (!r.dead) consider(r.x, GROUND - 30, { x: r.x, y: GROUND - 30 });
    for (const g of G.gophers) if (!g.dead) consider(g.x, g.y, { x: g.x, y: g.y });
    if (G.boss && G.boss.hp > 0) { const c = bossCenter(G.boss); consider(c.x, c.y, c); }
    return best;
  }

  /** Onde o bumerangue volta: mão do jogador. */
  function boomHome(sh, p) {
    return { x: p.x + p.facing * 6 * PX, y: GROUND - p.h - 13 * PX };
  }

  function moveShot(sh, p) {
    if (sh.type === 'boom') {
      sh.t++;
      sh.spin += 0.45;
      if (!sh.back) { // vai a direito até ao teto ou à parede e depois volta
        if (sh.y <= 64 || sh.x <= 28 || sh.x >= W - 28 || sh.y >= (AIM.allowBelow ? DEEP - 30 : GROUND - 4)) { sh.back = true; sh.vx *= 0.25; sh.vy *= 0.25; }
      } else {
        if (p.dead) { sh.dead = true; return; }
        const h = boomHome(sh, p);
        const dx = h.x - sh.x;
        const dy = h.y - sh.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(sh.sp + 2, Math.hypot(sh.vx, sh.vy) + 2.2);
        sh.vx = (dx / d) * sp;
        sh.vy = (dy / d) * sp;
        if (d < 26 + sh.sp - BOOM_SPEED) { sh.dead = true; sfx('catch'); return; } // apanhado!
      }
      sh.x += sh.vx;
      sh.y += sh.vy;
      return;
    }
    if (sh.type === 'missile') {
      const tg = missileTarget(sh);
      if (tg) {
        let da = Math.atan2(tg.y - sh.y, tg.x - sh.x) - sh.a;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        sh.a += clamp(da, -0.09, 0.09);
      }
      sh.v = Math.min(sh.vmax, sh.v + 0.25);
      sh.vx = Math.cos(sh.a) * sh.v;
      sh.vy = Math.sin(sh.a) * sh.v;
      if (G.tick % 2 === 0) G.parts.push({ x: sh.x - sh.vx * 1.5, y: sh.y - sh.vy * 1.5, vx: rnd(-0.4, 0.4), vy: rnd(-0.6, 0), life: 22, color: pick(['#94a3b8', '#64748b', '#f97316']), size: 1, g: -0.02 });
    }
    sh.x += sh.vx;
    sh.y += sh.vy;
    if (sh.life !== undefined && --sh.life <= 0) sh.dead = true;
    if (sh.y > (AIM.allowBelow ? DEEP : GROUND - 2)) { // bala no chão (ou no fundo do túnel)
      sh.dead = true;
      burst(sh.x, GROUND - 4, ['#fde68a', '#94a3b8'], 4, 2);
    }
    if (sh.y < -20 || sh.x < -20 || sh.x > W + 20) sh.dead = true;
  }

  /** Ricochete: salta para o monstro mais perto em que este tiro ainda não bateu. */
  function hop(sh) {
    if (!(sh.bounce > 0) || sh.back) return false;
    const tg = nearestEnemy(sh.x, sh.y, (e) => !sh.hit.has(e));
    if (!tg || Math.hypot(tg.x - sh.x, tg.y - sh.y) > RICO_RANGE) return false;
    const v = Math.hypot(sh.vx, sh.vy);
    const [ux, uy] = ricochet(sh, tg.x - sh.x, tg.y - sh.y);
    sh.vx = ux * v;
    sh.vy = uy * v;
    burst(sh.x, sh.y, [sh.color, '#ffffff'], 4, 2);
    sfx('clink');
    return true;
  }
  /** O tiro acertou: o bumerangue segue sempre; os outros seguem se ainda puderem perfurar. */
  function spendShot(sh) {
    if (sh.type === 'boom') return false;
    if (sh.pierce > 0) { sh.pierce--; return false; }
    sh.dead = true;
    if (sh.type === 'missile') flashAt(sh.x, sh.y, '#f97316', 140, 9);
    return true;
  }

  function shotHits(sh) {
    const pad = sh.pad || 0;
    if (G.boss && G.boss.hp > 0 && !(sh.hit && sh.hit.has(G.boss)) && inBoss(G.boss, sh.x, sh.y, pad)) {
      (sh.hit ||= new Set()).add(G.boss);
      // mísseis e bumerangues são mais lentos: valem 2 no chefe
      if (hurtBoss(sh.type === 'missile' || sh.type === 'boom' ? 2 : 1, sh.x, sh.y) && (hop(sh) || spendShot(sh))) return;
    }
    if (G.cars.length && hitsCar(sh.x, sh.y, pad)) {
      if (G.tick % 3 === 0) { burst(sh.x, sh.y, ['#fde047', '#ffffff'], 4, 3); sfx('clink'); }
      if (sh.type !== 'boom') { sh.dead = true; return; }
    }
    const test = (e) => !e.dead && !(sh.hit && sh.hit.has(e));
    for (const f of G.flyers) {
      if (!test(f) || !hitsFlyer(sh.x, sh.y, f, pad)) continue;
      (sh.hit ||= new Set()).add(f);
      damage(f);
      if (hop(sh) || spendShot(sh)) return;
    }
    for (const r of G.runners) {
      if (!test(r) || !hitsRunner(sh.x, sh.y, r, pad)) continue;
      (sh.hit ||= new Set()).add(r);
      damage(r);
      if (hop(sh) || spendShot(sh)) return;
    }
    for (const g of G.gophers) {
      if (!test(g) || !hitsGopher(sh.x, sh.y, g, pad)) continue;
      (sh.hit ||= new Set()).add(g);
      damage(g);
      if (hop(sh) || spendShot(sh)) return;
    }
    // um tiro também desfaz um raio dos monstros (o bumerangue continua)
    for (const b of G.bolts) {
      if (b.dead || Math.abs(sh.x - b.x) >= (b.hw || 14) + pad || Math.abs(sh.y - b.y) >= 22 + pad) continue;
      cancelBolt(b);
      if (spendShot(sh)) return;
    }
  }

  /** Laser: acerta uma vez em tudo ao longo do raio (a direito ou na diagonal). */
  function beamHits(bm) {
    const ux = Math.cos(bm.a);
    const uy = Math.sin(bm.a);
    const pad = shotPad();
    // t = distância ao longo do raio; perp = distância ao raio
    const inBeam = (x, y, back, half) => {
      const dx = x - bm.x;
      const dy = y - bm.y;
      return dx * ux + dy * uy >= -back && Math.abs(dy * ux - dx * uy) <= half;
    };
    const zap = (e) => { bm.hit.add(e); damage(e); };
    if (G.boss && G.boss.hp > 0 && !bm.hit.has(G.boss)) { // o laser atravessa o chefe (1 golpe por raio)
      const c = bossCenter(G.boss);
      if (inBeam(c.x, c.y, 100, ({ ptero: 48, lights: 64 }[G.boss.type] || 95) + pad)) { bm.hit.add(G.boss); hurtBoss(2, c.x, c.y); }
    }
    for (const f of G.flyers) if (!f.dead && !bm.hit.has(f) && inBeam(f.x, f.y, f.r, f.r * 0.7 + BEAM_HALF + pad)) zap(f);
    if (Math.abs(uy) < 0.9) for (const r of G.runners) if (!r.dead && !bm.hit.has(r) && inBeam(r.x, GROUND - 40, 30, 30 + pad)) zap(r);
    for (const g of G.gophers) if (!g.dead && !bm.hit.has(g) && inBeam(g.x, g.y, 30, 26 + BEAM_HALF + pad)) zap(g);
    for (const b of G.bolts) if (!b.dead && inBeam(b.x, b.y, 12, BEAM_HALF * 2 + pad)) cancelBolt(b);
  }

  // ==================================================================== ajudas grandes
  /** Inimigo mais perto de (x, y) (para a torreta e o Ricochete); ok(e) pode recusar alguns. */
  function nearestEnemy(x, y, ok = () => true) {
    let best = null;
    let bd = Infinity;
    for (const f of G.flyers) {
      if (f.dead || f.phase === 'enter' || shielded(f) || !ok(f)) continue;
      const d = Math.hypot(f.x - x, f.y - y);
      if (d < bd) { bd = d; best = { x: f.x, y: f.y }; }
    }
    for (const r of G.runners) {
      if (r.dead || r.emerge > 0 || !ok(r)) continue;
      const d = Math.hypot(r.x - x, GROUND - 30 - y);
      if (d < bd) { bd = d; best = { x: r.x, y: GROUND - 30 }; }
    }
    for (const g of G.gophers) {
      if (g.dead || !ok(g)) continue;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d < bd) { bd = d; best = { x: g.x, y: g.y }; }
    }
    if (G.boss && G.boss.hp > 0 && ok(G.boss)) {
      const c = bossCenter(G.boss);
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  /** A torreta fica do lado oposto ao do jogador. */
  function placeTurret() {
    G.turret = { x: G.player.x < W / 2 ? W * 0.68 : W * 0.32, cool: 60, a: -Math.PI / 2, recoil: 0 };
  }
  const TURRET_EVERY = 100; // passos entre tiros (~1,7 s)
  function updateTurret() {
    const t = G.turret;
    if (!t) return;
    if (t.recoil > 0) t.recoil--;
    if (--t.cool > 0) return;
    const tg = nearestEnemy(t.x, GROUND - 40);
    if (!tg) { t.cool = 10; return; }
    t.cool = TURRET_EVERY;
    t.a = Math.atan2(tg.y - (GROUND - 40), tg.x - t.x);
    if (!AIM.allowBelow && t.a > 0) t.a = t.x < tg.x ? 0 : -Math.PI;
    const ux = Math.cos(t.a);
    const uy = Math.sin(t.a);
    const x = t.x + ux * 28;
    const y = GROUND - 40 + uy * 28;
    G.shots.push({ type: 'bolt', owner: 'turret', color: '#a3e635', pad: shotPad(), pierce: 0, hit: null, x, y, vx: ux * 18, vy: uy * 18 });
    t.recoil = 8;
    flashAt(x, y, '#a3e635', 110, 8);
    sfx('shoot');
  }

  function updateFountain() {
    if (!hasBig('fountain')) return;
    const p = G.player;
    const fo = G.fountain;
    if (!fo) {
      if (--G.fountainT <= 0) {
        G.fountain = { x: clamp(rnd(MIN_X + 60, MAX_X - 60), MIN_X, MAX_X), t: 600 };
        flashAt(G.fountain.x, GROUND - 30, '#38bdf8', 220, 14);
        sfx('level');
      }
      return;
    }
    fo.t--;
    if (G.tick % 3 === 0) G.parts.push({ x: fo.x + rnd(-6, 6), y: GROUND - 44, vx: rnd(-1.4, 1.4), vy: rnd(-4.5, -2.5), life: 34, color: pick(['#38bdf8', '#7dd3fc', '#e0f2fe']), size: 1, g: 0.2 });
    if (!p.dead && Math.abs(p.x - fo.x) < 40) { // bebe!
      gainLife('+1 VIDA · INVENCÍVEL');
      p.inv = Math.max(p.inv, 300);
      p.star = 300;
      burst(fo.x, GROUND - 40, ['#38bdf8', '#e0f2fe', '#fde047'], 30, 6);
      flashAt(fo.x, GROUND - 40, '#38bdf8', 260, 14);
      G.fountain = null;
      G.fountainT = rnd(20, 35) * 60;
    } else if (fo.t <= 0) {
      G.fountain = null;
      G.fountainT = rnd(20, 35) * 60;
    }
  }

  const ORB_R = 70;
  const orbPos = (i) => {
    const a = G.orbA + (i * Math.PI * 2) / 3;
    return { x: G.player.x + Math.cos(a) * ORB_R, y: GROUND - G.player.h - 15 * PX + Math.sin(a) * ORB_R * 0.8 };
  };
  function updateOrbs() {
    if (!hasBig('orbit') || G.player.dead) return;
    G.orbA += 0.07;
    for (let i = 0; i < 3; i++) {
      const o = orbPos(i);
      if (G.boss && G.tick % 20 === i && inBoss(G.boss, o.x, o.y, 6)) hurtBoss(1, o.x, o.y);
      for (const b of G.bolts) if (!b.dead && Math.hypot(b.x - o.x, b.y - o.y) < 18) cancelBolt(b);
      for (const e of allEnemies()) {
        if (e.dead || (e.orbT || 0) > G.tick) continue;
        const hit = onFoot(e) ? hitsRunner(o.x, o.y, e, 10) : e.kind === 'gopher' ? hitsGopher(o.x, o.y, e, 10) : hitsFlyer(o.x, o.y, e, 10);
        if (hit) { e.orbT = G.tick + 30; damage(e, 'orb'); }
      }
    }
  }

  // ==================================================================== níveis e modificadores
  function startClear() {
    G.clearT = 80;
    G.banner = { text: `NÍVEL ${G.level} LIMPO!`, t: 80 };
    sfx('level');
    rumble(0.4, 200);
    mode.clearField();
  }
  function clearCave() {
    for (const f of G.flyers) killFlyer(f, true);
    for (const r of G.runners) killRunner(r, true);
    for (const g of G.gophers) killGopher(g, true);
    for (const b of G.bolts) cancelBolt(b);
    G.flyers = [];
    G.runners = [];
    G.gophers = [];
    G.bolts = [];
    G.waves = [];
    G.cars = [];
  }

  /** Abre a escolha: 3 cartas ao calhas (grandes ao chegar ao nível 5, 10, ...). */
  const dealCards = (big) => G.run.dealCards(big, mode.weapon());
  function openPick() {
    if (G.story && G.story.cleared()) return; // a história decide o que vem a seguir
    if (mode.cave && G.level === FLUSH_LEVEL && !G.run.flushDone) { // roubam-te os poderes: vai buscá-los
      G.run.home = mode.id;
      G.run.flushDone = true;
      if (!G.devRun) store.set('flush', '1');
      later(() => enterMode('flush'));
      return;
    }
    const big = G.run.bigNext();
    G.bossReward = false;
    const cards = dealCards(big);
    if (!cards.length) { nextLevel(); return; }
    // "Aumentar a parada": a partir do nível 5, até se carregar nele (uma vez por jogo)
    G.pick = { cards, sel: Math.min(1, cards.length - 1), big, t: 0, ante: !G.ante && G.level >= 5, row: 0, bsel: 0, buff: null };
    sfx(big ? 'life' : 'select');
  }

  // Reroll: cartas novas, mas os monstros ficam mais fortes ao calhas (ver Run.reroll).
  function reroll() {
    const pk = G.pick;
    const txt = G.run.reroll();
    pk.cards = dealCards(pk.big);
    pk.sel = Math.min(pk.sel, pk.cards.length - 1);
    pk.buff = { text: txt, t: 180 };
    G.shake = 12;
    sfx('roar2');
    rumble(0.5, 200);
  }
  /** Botões por baixo das cartas: reroll (sempre) e aumentar a parada (quando houver). */
  function pickButtons(pk) {
    const list = ['reroll'];
    if (pk.ante) list.push('ante');
    const ws = { reroll: 300, ante: 420 };
    const gap = 24;
    const total = list.reduce((s2, k) => s2 + ws[k], 0) + gap * (list.length - 1);
    let x = (W - total) / 2;
    return list.map((k) => { const b = { k, x, y: 566, w: ws[k], h: 56 }; x += ws[k] + gap; return b; });
  }
  function pressButton(k) { if (k === 'reroll') reroll(); else mode.startAnte(); }

  function applyCard(c) {
    G.run.applyCard(c);
    mode.onCard(c);
  }
  function takeCard(c) {
    applyCard(c);
    const info = c.big ? BIGS[c.k] : MODS[c.k];
    const b = mode.body();
    popText(b.x, b.y - 100, info.name.toUpperCase(), info.color);
    G.pick = null;
    nextLevel();
  }

  function nextLevel() {
    if (G.story && G.story.advance()) return; // acabou o capítulo
    G.level++;
    G.banner = { text: `NÍVEL ${G.level}`, t: 120 };
    const next = modeForLevel(G.level);
    if (next !== mode.id) enterMode(next);
    else mode.nextLevel();
    G.player.inv = Math.max(G.player.inv, 60);
    G.run.fillShield();
    sfx('level');
  }

  const pickCard = (i, n) => {
    const w = 340;
    const gap = 36;
    const x0 = (W - (n * w + (n - 1) * gap)) / 2;
    return { x: x0 + i * (w + gap), y: 238, w, h: 300 };
  };

  function updatePick() {
    const pk = G.pick;
    pk.t++;
    if (G.story) G.story.motifs.step();
    if (pk.buff && pk.buff.t > 0) pk.buff.t--;
    const n = pk.cards.length;
    const btns = pickButtons(pk);
    pk.bsel = Math.min(pk.bsel, btns.length - 1);
    for (const c of clicks) {
      for (let i = 0; i < n; i++) if (hit(c, pickCard(i, n))) { takeCard(pk.cards[i]); return; }
      for (const b of btns) if (hit(c, b)) { pressButton(b.k); return; }
    }
    if (pressed('ok')) { if (pk.row === 1) pressButton(btns[pk.bsel].k); else takeCard(pk.cards[pk.sel]); return; }
    if (pressed('down') && pk.row === 0) { pk.row = 1; sfx('select'); }
    if (pressed('up') && pk.row === 1) { pk.row = 0; sfx('select'); }
    const L = pressed('left') || pressed('fl');
    const R = pressed('right') || pressed('fr');
    if (pk.row === 0) {
      if (L) { pk.sel = (pk.sel + n - 1) % n; sfx('select'); }
      if (R) { pk.sel = (pk.sel + 1) % n; sfx('select'); }
    } else if (L || R) {
      pk.bsel = (pk.bsel + (R ? 1 : btns.length - 1)) % btns.length;
      sfx('select');
    }
  }

  // ==================================================================== passo de jogo
  function updatePlay() {
    if (pressed('pause')) { G.paused = !G.paused; sfx('select'); return; }
    if (G.paused) {
      if (pressed('back') && !pressed('pause')) G.paused = false;
      if (clicks.length) {
        const c = clicks[clicks.length - 1];
        if (hit(c, BTN_RESUME)) G.paused = false;
        else if (hit(c, BTN_QUIT)) { toTitle(); }
      }
      return;
    }
    if (G.cut) { updateCut(); updateFx(); if (G.shake > 0) G.shake--; return; }
    if (G.pick) { updatePick(); updateFx(); } else if (G.ask) { G.ask.step(); updateFx(); } else {
      mode.step();
      if (G.story) G.story.tick(mode);
    }
    const f = G.after;
    G.after = null;
    if (f) f();
  }
  /** Fim do Autoclismo: volta-se à escolha que tinha ficado por fazer, ou ao menu se se entrou por lá. */
  function endFlush(score) {
    if (score > bestOf('flush') && !G.devRun) store.set(bestKey('flush'), score);
    if (!G.run.flushDone) { toTitle(); return; }
    enterMode(G.run.home);
    openPick();
  }
  /** Adia uma troca de modo ou uma pergunta para o fim do passo, quando já ninguém está a usar o campo. */
  const later = (f) => { G.after = f; };

  /** Relógios comuns a todos os modos: velocidade dos monstros (+1% a cada 20 s). */
  function tickRun() {
    if (G.run.tickSpeed()) G.speedBlink = 90;
    if (G.speedBlink > 0) G.speedBlink--;
  }
  function tickScreen() {
    updateFx();
    if (G.banner) G.banner.t--;
    if (G.shake > 0) G.shake--;
    if (G.flash > 0) G.flash--;
  }

  /** Dash e salto. Durante o dash (e um instante depois) nada nos toca e no ar não se cai. */
  function movePlayer(p) {
    for (const q of p.trail) q.t--;
    p.trail = p.trail.filter((q) => q.t > 0);
    if (p.dashCool > 0 && --p.dashCool === 0) sfx('catch');
    if (p.dashT > 0) {
      p.dashT--;
      p.trail.push({ x: p.x, h: p.h, t: 12 });
    } else if (canDash() && pressed('dash') && p.dashCool <= 0) {
      p.dashDir = (held('right') ? 1 : 0) - (held('left') ? 1 : 0) || p.facing;
      p.facing = p.dashDir;
      p.dashT = DASH_T;
      p.dashCool = DASH_COOL;
      p.aimT = 0;
      p.inv = Math.max(p.inv, DASH_T + DASH_GRACE);
      flashAt(p.x, GROUND - 50 - p.h, G.run.look().color, 160, 8);
      sfx('dash');
      rumble(0.25, 80);
    }
    if (canJump() && pressed('jump') && p.h <= 0) { p.vh = JUMP_V; sfx('jump'); }
    if (p.dashT > 0) { p.vh = Math.min(p.vh, 0); return; }
    if (p.vh || p.h > 0) {
      p.h += p.vh;
      p.vh -= GRAV;
      if (p.h <= 0) {
        p.h = p.vh = 0;
        burst(p.x, GROUND - 2, ['#4a3b7a', '#94a3b8'], 6, 2);
      }
    }
  }

  function stepCave() {
    if (G.hints.length && --G.hints[0].t <= 0) G.hints.shift();

    const p = G.player;
    const d = diff();
    const clearing = G.clearT > 0;

    tickRun();

    // --- jogador
    if (!p.dead) {
      // a disparar fica-se parado (só o Rambo! dispara a andar)
      movePlayer(p);
      const want = p.dashT > 0 ? null : held('up') ? 'up' : held('down') && AIM.allowBelow ? 'down' : held('fl') ? 'left' : held('fr') ? 'right' : null;
      const mv = want && !hasBig('rambo') ? 0 : (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
      p.vx = p.dashT > 0 ? p.dashDir * DASH_V : mv * 5.4;
      p.x = clamp(p.x + p.vx, MIN_X, MAX_X);
      if (mv && !p.dashT) { p.walk += 0.11; if (p.aimT <= 0) p.facing = mv; }
      if (p.cool > 0) p.cool--;
      if (p.cool2 > 0) p.cool2--;
      if (p.aimT > 0) p.aimT--;
      if (p.inv > 0) p.inv--;
      if (p.star > 0) p.star--;
      if (G.run.tickShield()) sfx('catch');
      // tocar dispara logo; manter carregado dispara em rajada
      if (want && p.cool <= 0) fire(want);
      if (want && G.offWeapon && p.cool2 <= 0) fireOff(want);
    } else if (--G.deathT <= 0) {
      respawn();
      if (G.scene !== 'play') return;
    }

    // --- monstros (param de aparecer enquanto se festeja o nível limpo)
    if (clearing) {
      if (--G.clearT <= 0) openPick();
    } else if (!G.boss && --G.flyerT <= 0) {
      G.flyerT = d.flyerEvery * rnd(0.7, 1.3);
      if (G.flyers.length < d.maxFlyers) spawnFlyer();
    }
    if (!clearing && !G.boss && --G.runnerT <= 0) {
      G.runnerT = d.runnerEvery * rnd(0.7, 1.4);
      if (!p.dead && G.runners.length < 2 + (G.level >> 1)) spawnRunner();
    }
    G.flyers.forEach(updateFlyer);
    if (G.ante && !clearing && !G.boss && --G.gopherT <= 0) {
      G.gopherT = Math.max(150, 420 - G.level * 15) * rnd(0.7, 1.3);
      if (!p.dead && G.gophers.length < 1 + Math.floor(G.level / 4)) spawnGopher();
    }
    G.runners.forEach(updateRunner);
    G.gophers.forEach(updateGopher);
    updateWaves();
    updateBoss();
    updateCars();
    updateTurret();
    updateFountain();
    updateOrbs();

    // --- tiros do jogador
    for (const sh of G.shots) moveShot(sh, p);
    for (const sh of G.shots) if (!sh.dead) shotHits(sh);
    for (const bm of G.beams) { bm.t--; if (bm.t > bm.max - 4) beamHits(bm); }
    G.beams = G.beams.filter((bm) => bm.t > 0);
    const exs = G.explosions;
    G.explosions = [];
    exs.forEach(explode);

    // --- raios dos voadores
    for (const b of G.bolts) {
      b.t++;
      b.x += b.vx;
      b.y += b.vy;
      if (b.y > GROUND) {
        b.dead = true;
        burst(b.x, GROUND - 2, [b.color, '#67e8f9'], 5, 2.5);
      }
      if (b.x < 0 || b.x > W) b.dead = true;
      if (!p.dead && p.inv <= 0 && Math.abs(b.x - p.x) < (b.hw || 14) && b.y > GROUND - 92 - p.h && b.y < GROUND - p.h) {
        b.dead = true;
        killPlayer();
      }
    }

    // --- rastejantes tocam no jogador
    if (!p.dead && p.inv <= 0 && p.h < 50) {
      for (const r of G.runners) if (!r.dead && r.emerge <= 0 && Math.abs(r.x - p.x) < 30) { killPlayer(); break; }
    }

    tickScreen();

    const alive = (o) => !o.dead;
    G.shots = G.shots.filter(alive);
    G.bolts = G.bolts.filter(alive);
    G.flyers = G.flyers.filter(alive);
    G.runners = G.runners.filter(alive);
    G.gophers = G.gophers.filter(alive);

    // --- nível limpo: festeja e depois escolhe-se um modificador
    if (!clearing && !G.boss && G.clearT <= 0 && G.levelKills >= levelQuota(G.level) && !p.dead) {
      if (G.level % BOSS_EVERY === 0 && !G.bossDone) startBoss(); // fim do nível 5, 10, 15...: chefe!
      else startClear();
    }
  }

  function updateFx() {
    for (const q of G.parts) {
      q.x += q.vx; q.y += q.vy; q.vy += q.g || 0; q.vx *= 0.98;
      if (q.limb) { q.rot += q.vr; if (q.y > q.floor - 3) { q.y = q.floor - 3; q.vy *= -0.35; q.vx *= 0.7; q.vr *= 0.7; } }
      q.life--;
    }
    for (const t of G.texts) { t.t--; t.y -= 0.7; }
    for (const f of G.flashes) f.t--;
    for (const r of G.rings) r.t--;
    for (const q of G.portals) q.t--;
    G.portals = G.portals.filter((q) => q.t > 0);
    G.rings = G.rings.filter((r) => r.t > 0);
    G.parts = G.parts.filter((q) => q.life > 0);
    G.texts = G.texts.filter((t) => t.t > 0);
    G.flashes = G.flashes.filter((f) => f.t > 0);
  }

  // ==================================================================== menus
  // Botões por baixo dos heróis: um por modo de jogo. As duas grutas em cima, os outros jogos em baixo
  const MODE_BTNS = [
    { id: 'living', label: 'GRUTA HD', x: 196, y: 532, w: 432, h: 68 },
    { id: 'cave', label: 'JOGAR', x: 652, y: 532, w: 432, h: 68 },
    { id: 'story', label: 'STORY MODE', x: 196, y: 620, w: 200, h: 68 },
    { id: 'crossing', label: 'CROSSING MODE', x: 412, y: 620, w: 240, h: 68 },
    { id: 'flush', label: 'AUTOCLISMO', x: 668, y: 620, w: 200, h: 68 },
    { id: 'romaria', label: 'ROMARIA', x: 884, y: 620, w: 200, h: 68, page: '../romaria/index.html' }, // jogo à parte, noutra página
  ];
  const DEV_MODES = MODE_BTNS.filter((b) => !b.page); // os que o modo dev sabe começar
  const locked = (id) => id === 'flush' && store.get('flush', '') !== '1';
  const BTN_RESUME = { x: 460, y: 340, w: 360, h: 56 };
  const BTN_QUIT = { x: 460, y: 412, w: 360, h: 56 };
  const BTN_AGAIN = { x: 340, y: 520, w: 288, h: 60 };
  const BTN_MENU = { x: 652, y: 520, w: 288, h: 60 };
  const heroCard = (i) => ({ x: 308 + i * 136, y: 356, w: 120, h: 152 });
  const hit = (c, b) => c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h;

  // ==================================================================== modo de programador
  const DEV_BOSSES = ['NENHUM', 'PTERO RAINHA', 'REX LASER', 'MESTRE DAS LUZES'];
  const DEV_BOSS_LEVELS = [null, [5, 25], [10, 20, 30], [15, 35]]; // níveis onde cada chefe aparece
  const DEV_ROWS = ['mode', 'level', 'ante', 'boss', 'play'];
  /** Limites do nível conforme a parada (a parada só existe a partir do 5) e o chefe (nível 10 ou 20). */
  const devMode = (d) => MODES[DEV_MODES[d.mode].id];
  function devFix(d) {
    if (devMode(d).levels) d.ante = 0;
    const lo = d.ante ? 5 : 1;
    d.level = clamp(d.level, lo, devMode(d).levels || 35);
    const ls = DEV_BOSS_LEVELS[d.boss];
    if (ls) d.level = ls.reduce((a, L) => (Math.abs(L - d.level) < Math.abs(a - d.level) ? L : a), ls[0]); // o nível do chefe mais perto
  }
  function devStep(d, dir) {
    const r = DEV_ROWS[d.row];
    if (r === 'mode') { d.mode = (d.mode + DEV_MODES.length + dir) % DEV_MODES.length; d.boss = 0; }
    if (r === 'level') {
      const ls = DEV_BOSS_LEVELS[d.boss];
      if (ls) d.level = ls[(ls.indexOf(d.level) + ls.length + dir) % ls.length];
      else d.level += dir;
    }
    if (r === 'ante') d.ante = d.ante ? 0 : 1;
    if (r === 'boss' && devMode(d).cave) d.boss = (d.boss + DEV_BOSSES.length + dir) % DEV_BOSSES.length;
    devFix(d);
    sfx('select');
  }
  const devRowBox = (i) => ({ x: 340, y: 236 + i * 76, w: 600, h: 60 });
  const BTN_DEV_EXIT = { x: 24, y: 24, w: 160, h: 60 };
  function updateDev() {
    const d = G.dev;
    if (G.devHero !== undefined) { G.hero = G.devHero; delete G.devHero; }
    if (pressed('back')) { G.dev = null; sfx('select'); return; }
    if (pressed('ok')) { if (DEV_ROWS[d.row] === 'play') devStart(); else devStep(d, 1); return; }
    if (pressed('up')) { d.row = (d.row + DEV_ROWS.length - 1) % DEV_ROWS.length; sfx('select'); }
    if (pressed('down')) { d.row = (d.row + 1) % DEV_ROWS.length; sfx('select'); }
    if (pressed('left') || pressed('fl')) devStep(d, -1);
    if (pressed('right') || pressed('fr')) devStep(d, 1);
    for (const c of clicks) {
      if (hit(c, BTN_DEV_EXIT)) { G.dev = null; sfx('select'); return; }
      DEV_ROWS.forEach((r, i) => {
        const b = devRowBox(i);
        if (!hit(c, b)) return;
        d.row = i;
        if (r === 'play') devStart();
        else devStep(d, c.x < b.x + b.w / 2 ? -1 : 1);
      });
    }
  }
  function randomCard(big) {
    const cards = dealCards(big);
    if (cards.length) applyCard(pick(cards));
  }
  /** Começa no nível escolhido com modificadores ao calhas (um por nível já "limpo"). */
  function devStart() {
    const d = G.dev;
    G.dev = null;
    store.set('hero', G.hero);
    ensureAudio();
    sfx('level');
    newGame(DEV_MODES[d.mode].id);
    G.devRun = true;
    if (mode.levels) { mode.startAt(d.level); return; } // história: trata ela das escolhas pelo caminho
    const cave = !!mode.cave;
    for (let L = 1; L < d.level; L++) {
      randomCard((L + 1) % BIG_EVERY === 0 || (L % BOSS_EVERY === 0));
    }
    G.level = d.level;
    G.banner = { text: `NÍVEL ${G.level}`, t: 120 };
    if (!cave) mode.nextLevel();
    if (d.ante && !cave) mode.startAnte();
    else if (d.ante) { G.cut = null; endAnte(); G.hints[0].t = 300; }
    if (cave && G.level >= DASH_LEVEL) introDash();
    if (cave && G.level >= JUMP_LEVEL) introJump();
    if (d.boss) { G.levelKills = levelQuota(G.level); G.flyerT = G.runnerT = 9999; } // o chefe entra logo
  }

  function updateTitle() {
    if (G.dev) { updateDev(); return; }
    if (pressed('left') || pressed('fl')) { G.hero = (G.hero + HEROES.length - 1) % HEROES.length; sfx('select'); }
    if (pressed('right') || pressed('fr')) { G.hero = (G.hero + 1) % HEROES.length; sfx('select'); }
    let start = pressed('ok');
    if (!start && (pressed('up') || pressed('down'))) { G.modeSel = (G.modeSel + (pressed('up') ? MODE_BTNS.length - 1 : 1)) % MODE_BTNS.length; sfx('select'); }
    for (const c of clicks) {
      HEROES.forEach((h, i) => { if (hit(c, heroCard(i))) { devTap(i); G.hero = i; sfx('select'); } });
      MODE_BTNS.forEach((b, i) => { if (hit(c, b)) { G.modeSel = i; start = true; } });
    }
    if (start && locked(MODE_BTNS[G.modeSel].id)) { sfx('error'); return; }
    if (start) { store.set('hero', G.hero); store.set('mode', MODE_BTNS[G.modeSel].id); ensureAudio(); sfx('level'); if (MODE_BTNS[G.modeSel].page) { location.href = MODE_BTNS[G.modeSel].page; return; } newGame(MODE_BTNS[G.modeSel].id); }
  }

  function updateOver() {
    G.overT++;
    updateFx();
    if (G.overT < 50) return;
    if (pressed('ok') || pressed('up')) { newGame(); return; }
    if (pressed('back')) { G.scene = 'title'; return; }
    for (const c of clicks) {
      if (hit(c, BTN_AGAIN)) { newGame(); return; }
      if (hit(c, BTN_MENU)) { G.scene = 'title'; return; }
    }
  }

  function step() {
    G.tick++;
    poll();
    stepSeason();
    stepLofi();
    if (G.scene === 'title') updateTitle();
    else if (G.scene === 'play') updatePlay();
    else updateOver();
    clicks.length = 0;
  }

  // ==================================================================== pixel art: ferramentas
  /** Um pixel da arte na grelha (gx, gy), com a cor atual. */
  const dot = (gx, gy) => ctx.fillRect(gx * PX, gy * PX, PX, PX);

  /** Linha de pixels (Bresenham) na grelha. */
  function pline(x0, y0, x1, y1) {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let i = 0; i < 200; i++) {
      dot(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Converte desenhos em texto num sprite (canvas de 1 px por pixel da arte).
   *  Com mirror=true cada linha é a metade esquerda + a coluna do meio, e o resto é espelhado. */
  function sprite(rows, pal, mirror = false) {
    const full = rows.map((r) => (mirror ? r + [...r.slice(0, -1)].reverse().join('') : r));
    const w = Math.max(...full.map((r) => r.length));
    const h = full.length;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    full.forEach((r, y) => [...r].forEach((ch, x) => {
      if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); }
    }));
    return { c, w, h };
  }

  let painted = false; // true = figuras pintadas (Gruta HD)
  /** Figura de actors.js com a origem em (x, y) do ecrã, virada para dir. */
  function drawCast(s, x, y, dir = 1) {
    const left = snap(x);
    const top = (snap(y) - s.oy) * PX;
    if (dir > 0) { ctx.drawImage(s.c, (left - s.ox) * PX, top, s.w * PX, s.h * PX); return; }
    ctx.save();
    ctx.translate((left + 1) * PX, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(s.c, -s.ox * PX, top, s.w * PX, s.h * PX);
    ctx.restore();
  }
  /** Monstro pintado: a cor segue a vida (HP_TINT) e fica branco quando leva um tiro. */
  const castTint = (e) => (e.hitT > 0 && (e.hitT >> 1) % 2 === 0 ? 'white' : hpTint(Math.ceil(e.hp || 1)));
  const drawMob = (e, kind, f, x, y, dir) => drawCast(CAST.mob(kind, f, castTint(e)), x, y, dir);

  /** Desenha um sprite centrado em (x, y) do ecrã, alinhado à grelha. */
  function drawSpr(s, x, y, scale = PX) {
    const left = (Math.round(x / scale) - (s.w >> 1)) * scale;
    const top = (Math.round(y / scale) - (s.h >> 1)) * scale;
    ctx.drawImage(s.c, left, top, s.w * scale, s.h * scale);
  }

  // Brilho (bloom): texturas de gradiente radial por cor, somadas com 'lighter'
  const glowCache = new Map();
  function glowTex(color) {
    let c = glowCache.get(color);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const n = parseInt(color.slice(1), 16);
    const rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${rgb},1)`);
    gr.addColorStop(0.2, `rgba(${rgb},.55)`);
    gr.addColorStop(0.55, `rgba(${rgb},.15)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    glowCache.set(color, c);
    return c;
  }
  /** Brilho comprido (para os raios laser): gradiente só na largura. */
  const lineGlowCache = new Map();
  function lineGlowTex(color) {
    let c = lineGlowCache.get(color);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = 4;
    c.height = 64;
    const g = c.getContext('2d');
    const n = parseInt(color.slice(1), 16);
    const rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, `rgba(${rgb},0)`);
    gr.addColorStop(0.3, `rgba(${rgb},.25)`);
    gr.addColorStop(0.5, `rgba(${rgb},.8)`);
    gr.addColorStop(0.7, `rgba(${rgb},.25)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 64);
    lineGlowCache.set(color, c);
    return c;
  }
  function glow(x, y, color, size, alpha) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(glowTex(color), x - size / 2, y - size / 2, size, size);
  }

  // ==================================================================== pixel art: letra
  // Letra de 5x7 (só maiúsculas; os acentos e a cedilha são desenhados por cima/baixo).
  const GLYPHS = {
    A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
    C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
    E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
    G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
    I: '01110 00100 00100 00100 00100 00100 01110', J: '00111 00010 00010 00010 00010 10010 01100',
    K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
    M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001',
    O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
    Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
    S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
    U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
    W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001',
    Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
    0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110',
    2: '01110 10001 00001 00010 00100 01000 11111', 3: '11111 00010 00100 00010 00001 10001 01110',
    4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
    6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000',
    8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100',
    '.': '00000 00000 00000 00000 00000 01100 01100', ',': '00000 00000 00000 00000 01100 00100 01000',
    ':': '00000 01100 01100 00000 01100 01100 00000', '!': '00100 00100 00100 00100 00100 00000 00100',
    '?': '01110 10001 00001 00010 00100 00000 00100', '-': '00000 00000 00000 11111 00000 00000 00000',
    '+': '00000 00100 00100 11111 00100 00100 00000', '/': '00001 00010 00010 00100 01000 01000 10000',
    '(': '00010 00100 01000 01000 01000 00100 00010', ')': '01000 00100 00010 00010 00010 00100 01000',
    '·': '00000 00000 00000 01100 01100 00000 00000', "'": '00100 00100 01000 00000 00000 00000 00000',
    '%': '11000 11001 00010 00100 01000 10011 00011', '×': '00000 10001 01010 00100 01010 10001 00000',
    '=': '00000 00000 11111 00000 11111 00000 00000', '#': '01010 11111 01010 01010 01010 11111 01010',
    '"': '01010 01010 01010 00000 00000 00000 00000',
    '←': '00000 00100 01000 11111 01000 00100 00000', '→': '00000 00100 00010 11111 00010 00100 00000',
    '↑': '00100 01110 10101 00100 00100 00100 00000', '↓': '00000 00100 00100 00100 10101 01110 00100',
    '▲': '00000 00100 00100 01110 01110 11111 00000', '◀': '00010 00110 01110 11110 01110 00110 00010',
    '▶': '01000 01100 01110 01111 01110 01100 01000', '☰': '00000 11111 00000 11111 00000 11111 00000',
    '♥': '00000 01010 11111 11111 01110 00100 00000', '°': '01100 10010 10010 01100 00000 00000 00000',
    '▼': '00000 11111 01110 01110 00100 00100 00000',
    '★': '00100 00100 11111 01110 01110 11011 10001',
  };
  const MARKS = { // acentos (2 linhas por cima) e cedilha (2 linhas por baixo)
    '\u0301': ['00010', '00100'], '\u0300': ['01000', '00100'], '\u0302': ['00100', '01010'],
    '\u0303': ['01101', '10110'], '\u0327': ['00100', '01000'],
  };
  const textCache = new Map();
  function textCanvas(str, color) {
    const key = str + '|' + color;
    let c = textCache.get(key);
    if (c) return c;
    if (textCache.size > 500) textCache.clear();
    const chars = [...str.toUpperCase().normalize('NFD')];
    const cells = [];
    for (const ch of chars) {
      if (MARKS[ch] && cells.length) cells[cells.length - 1].marks.push(ch);
      else cells.push({ ch, marks: [] });
    }
    const adv = (cell) => (cell.ch === ' ' ? 4 : 6);
    const w = Math.max(1, cells.reduce((s, cell) => s + adv(cell), 0) - 1);
    c = document.createElement('canvas');
    c.width = w;
    c.height = 11;
    const g = c.getContext('2d');
    g.fillStyle = color;
    let x = 0;
    for (const cell of cells) {
      const gl = GLYPHS[cell.ch];
      if (gl) gl.split(' ').forEach((row, y) => [...row].forEach((b, i) => { if (b === '1') g.fillRect(x + i, y + 2, 1, 1); }));
      for (const m of cell.marks) {
        const y0 = m === '\u0327' ? 9 : 0;
        MARKS[m].forEach((row, y) => [...row].forEach((b, i) => { if (b === '1') g.fillRect(x + i, y0 + y, 1, 1); }));
      }
      x += adv(cell);
    }
    c.textW = w;
    textCache.set(key, c);
    return c;
  }
  /** Texto em pixel art. y = topo das maiúsculas; s = tamanho de cada pixel da letra. */
  function text(str, x, y, s, color, align = 'left', shadow = '#000') {
    const c = textCanvas(str, color);
    const w = c.textW * s;
    let left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    left = Math.round(left / s) * s;
    const top = Math.round(y / s) * s - 2 * s;
    if (shadow) ctx.drawImage(textCanvas(str, shadow), left + s, top + s, c.width * s, c.height * s);
    ctx.drawImage(c, left, top, c.width * s, c.height * s);
    return w;
  }
  /** Título com duas cores (cima / baixo). */
  function titleText(str, x, y, s, top, bottom) {
    text(str, x, y, s, top, 'center', '#1e1240');
    const c = textCanvas(str, bottom);
    const w = c.textW * s;
    const left = Math.round((x - w / 2) / s) * s;
    const ty = Math.round(y / s) * s - 2 * s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, ty + 6 * s, W, 6 * s);
    ctx.clip();
    ctx.drawImage(c, left, ty, c.width * s, c.height * s);
    ctx.restore();
  }

  /** Caixa com cantos recortados (estilo pixel). */
  function pbox(b, fill, border) {
    const { x, y, w, h } = b;
    ctx.fillStyle = border;
    ctx.fillRect(x + PX, y, w - 2 * PX, h);
    ctx.fillRect(x, y + PX, w, h - 2 * PX);
    ctx.fillStyle = fill;
    ctx.fillRect(x + 2 * PX, y + PX, w - 4 * PX, h - 2 * PX);
    ctx.fillRect(x + PX, y + 2 * PX, w - 2 * PX, h - 4 * PX);
  }
  function button(b, label, hot) {
    pbox(b, hot ? '#0e7490' : '#0f1228', '#67e8f9');
    if (hot) { ctx.fillStyle = '#22d3ee'; ctx.fillRect(b.x + 2 * PX, b.y + PX, b.w - 4 * PX, PX); }
    text(label, b.x + b.w / 2, b.y + b.h / 2 - 10, 3, '#f8fafc', 'center');
  }

  // ==================================================================== pixel art: monstros
  // Arte dos voadores guardada para se poder tingir conforme a vida (ver HP_TINT).
  const ART = { banana: [], coco: [], big: [], small: [], medusa: [], gopher: [], mini: [] };
  const ART_KEEP = { banana: 'kwvyc', coco: 'kwrbh', big: 'ky', small: 'k', medusa: 'kw', gopher: 'krwc', mini: 'ek' }; // olhos e escuros não mudam de cor (a banana continua amarela e o coco castanho)
  function art(kind, rows, pal, mirror) {
    ART[kind].push({ rows, pal, mirror });
    return sprite(rows, pal, mirror);
  }
  const tintCache = new Map();
  /** Sprite do voador kind (frame i) com a cor da vida hp; white = a piscar porque levou um tiro. */
  function flyerSpr(kind, i, hp, white) {
    const tier = white ? 'w' : Math.min(hp, HP_TINT.length - 1);
    const key = kind + i + tier;
    let s = tintCache.get(key);
    if (!s) {
      const a = ART[kind][i];
      s = sprite(a.rows, tintPal(a.pal, hp, ART_KEEP[kind], white), a.mirror);
      tintCache.set(key, s);
    }
    return s;
  }
  /** Pontinhos de vida por cima de um monstro com mais de 1 de vida. */
  function drawPips(x, y, e) {
    if (!e.maxHp || e.maxHp <= 1) return;
    const n = e.maxHp;
    const gx = snap(x) - (n - 1);
    const gy = snap(y);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i < Math.ceil(e.hp) ? '#f8fafc' : '#334155';
      dot(gx + i * 2, gy);
    }
  }

  const BAT_PAL = { p: '#5b21b6', c: '#67e8f9', v: '#a78bfa', k: DARK, y: '#fde047' };
  const BAT = [
    art('big', [
      'c..........',
      'cc.....v...',
      '.cpc....v..',
      '.cppc...vvv',
      '..cppc.vkkk',
      '..cpppcvkyk',
      '...cpppvkkk',
      '...cpcpvkck',
      '....c.c.vkk',
      '.........vv',
      '.........v.',
      '........v..',
    ], BAT_PAL, true),
    art('big', [
      '...........',
      '.......v...',
      '........v..',
      '........vvv',
      '.......vkkk',
      '....cccvkyk',
      '..ccpppvkkk',
      '.cpppppvkck',
      'cppppcc.vkk',
      'cpcc.....vv',
      'cc.......v.',
      'c.......v..',
    ], BAT_PAL, true),
  ];
  const SPARK_PAL = { m: '#f0abfc', y: '#fde047', k: DARK, w: '#fff7cc' };
  const SPARK = [
    art('small', [
      '...m..',
      'mm..y.',
      'mmm.yy',
      '.mmykk',
      '...ykm',
      '...ykk',
      '....yy',
      '.....y',
      '.....y',
    ], SPARK_PAL, true),
    art('small', [
      '...m..',
      '....y.',
      '....yy',
      '...ykk',
      '.mmykm',
      'mmmykk',
      'mm..yy',
      '.....y',
      '......',
    ], SPARK_PAL, true),
  ];
  // Ptero-Cria (as crias da Ptero Rainha): pequena, de frente, asas para cima e para baixo
  const MINI_PAL = { w: '#7c3aed', m: '#a78bfa', b: '#f97316', c: '#ef4444', e: '#22d3ee', y: '#fde047', k: DARK };
  const MINI = [
    art('mini', [
      'm......',
      'mm...cc',
      '.mmmbeb',
      '..wwbbb',
      '....bby',
      '......y',
    ], MINI_PAL, true),
    art('mini', [
      '.......',
      '.....cc',
      '....beb',
      '.wwmbbb',
      'mmw.bby',
      'm.....y',
    ], MINI_PAL, true),
  ];
  const MEDUSA_PAL = { g: '#34d399', l: '#a7f3d0', k: '#06231b', w: '#ecfeff', t: '#2dd4bf' };
  const MEDUSA_TOP = [
    '....ggg',
    '..gglll',
    '.gkkkkk',
    '.gkkwkk',
    'gkkkkkk',
    'ggggggg',
  ];
  const MEDUSA = [
    art('medusa', [...MEDUSA_TOP, '.t.t.t.', '.t..t.t', 't...t..', '.t.....'], MEDUSA_PAL, true),
    art('medusa', [...MEDUSA_TOP, '.t.t.t.', '..t.t..', '.t...t.', '..t....'], MEDUSA_PAL, true),
  ];
  const MEDUSA_CHARGE = sprite(MEDUSA_TOP.map((r) => r.replace(/k/g, 'g').replace(/w/g, 'w')), { ...MEDUSA_PAL, g: '#ecfeff', l: '#ffffff' }, true);

  // Banana Voadora: 0-1 inteira, 2-3 só a casca (asas para cima e para baixo). y banana, d sombra, b pontas, w/v asas.
  const BANANA_PAL = { y: '#fde047', d: '#ca8a04', b: '#713f12', k: DARK, w: '#f8fafc', v: '#94a3b8', c: '#fef3c7' };
  const BANANA = [
    [
      'w.......bb......w',
      'ww.....yyd.....ww',
      'www...yyyd....www',
      '.wwwwyyyyd.wwwww.',
      '.vwwwykykdwwwwwv.',
      '..vvwyyyydwwwvv..',
      '.....ykkydvv.....',
      '.....yyyyyd......',
      '......yyyyyd.....',
      '.......yyyyydb...',
      '.........yyybb...',
    ],
    [
      '........bb.......',
      '.......yyd.......',
      '......yyyd.......',
      '.....yyyyd.......',
      '...wwykykdww.....',
      '.wwwwyyyydwwwww..',
      'wwwvvykkydvvwwww.',
      'wwv..yyyyyd..vww.',
      'wv....yyyyyd..vw.',
      '.......yyyyydb...',
      '.........yyybb...',
    ],
    [
      'w.......b.......w',
      'ww.....ybd.....ww',
      'www...yyyyd...www',
      '.wwwwyykykydwwww.',
      '.vwwyyyyyyyydwwv.',
      '..vyydckkkcyydv..',
      '..yyd..ccc..yyd..',
      '.yyd...yyd...yyd.',
      '.yd....yyd....yd.',
      '........yd.......',
    ],
    [
      '........b........',
      '.......ybd.......',
      '......yyyyd......',
      '...wwyykykydww...',
      '.wwwyyyyyyyydwww.',
      'wwvyydckkkcyydvww',
      'wv.yyd.ccc..yydvw',
      '..yyd..yyd...yyd.',
      '..yd...yyd....yd.',
      '........yd.......',
    ],
  ].map((rows) => art('banana', rows, BANANA_PAL, false));
  const BANANA_DROP = sprite(['..b..', '.ccd.', '.ccd.', 'cccd.', 'cccd.', '.cccd', '..ccd', '...b.'], { c: '#fef3c7', d: '#facc15', b: '#713f12' });

  // Coco Martelo: 0-1 a andar, 2 punhos no ar, 3 a bater no chão
  const COCO_PAL = { o: '#451a03', b: '#92400e', h: '#b45309', k: DARK, r: '#ef4444', w: '#f5f5f4', a: '#fde68a' };
  const COCO_HEAD = ['....ooooo', '..oobhbbb', '.obbhbbbb', '.obkkbbbb', '.obkrkbbb', '.obbkkbbb'];
  const COCO = [
    [...COCO_HEAD, 'aobbbbbkk', 'aobbkwkwk', 'aaobbkkkk', 'aa.oobbbb', '....ooooo', '...aa....', '..aaa....'],
    [...COCO_HEAD, 'aobbbbbkk', 'aobbkwkwk', 'aaobbkkkk', 'aa.oobbbb', '....ooooo', '....aa...', '....aaa..'],
    ['aa.......', 'aaa.ooooo', 'aaoobhbbb', '.abbhbbbb', '.obkkbbbb', '.obkrkbbb', '.obbkkkkk', '.obbkwkwk', '..obbkkkk', '...oobbbb', '....ooooo', '....aa...', '...aaa...'],
    [...COCO_HEAD, '.obbbbbkk', '.obbkwkwk', 'a.obbkkkk', 'aa.oobbbb', 'aaa.ooooo', 'aaa.aa...', 'aa.aaa...'],
  ].map((rows) => art('coco', rows, COCO_PAL, true));
  function drawCoco(r) {
    const hp = Math.ceil(r.hp || 1);
    const white = r.hitT > 0 && (r.hitT >> 1) % 2 === 0;
    const i = r.state === 'wind' ? 2 : r.state === 'slam' ? 3 : Math.floor(r.walk) & 1;
    const x = r.x + (r.state === 'wind' && (r.t >> 1) & 1 ? PX : 0);
    if (painted) drawMob(r, 'coco', i > 1 ? i + 6 : Math.floor(r.walk * 4) & 7, x, GROUND, r.dir);
    else {
      const s = hp <= 1 && !white ? COCO[i] : flyerSpr('coco', i, hp, white);
      drawSpr(s, x, GROUND - (s.h >> 1) * PX);
    }
    if (r.state === 'wind') text('!', r.x, GROUND - 100, 4, '#ef4444', 'center');
  }
  /** Onda de choque do Coco: uma crista de terra a correr rente ao chão. */
  const WAVE_COLS = [2, 3, 5, 7, 8, 6, 3]; // altura de cada coluna, de trás para a frente
  function drawWave(w) {
    const gx = snap(w.x);
    WAVE_COLS.forEach((n, i) => {
      const h = n + ((w.t >> 1) + i) % 2;
      for (let y = 1; y <= h; y++) {
        ctx.fillStyle = y === h ? '#fef3c7' : y > h - 3 ? '#f59e0b' : '#92400e';
        dot(gx + (i - 3) * w.dir, GROUND / PX - y);
      }
    });
  }

  // Gopher Escavador: cabeça grande com duas garras (b pelo, d sombra, k escuro, r olhos, p nariz, w dentes, c garras)
  const GOPHER_PAL = { b: '#f59e0b', d: '#b45309', k: DARK, r: '#ef4444', p: '#f472b6', w: '#fff7ed', c: '#e2e8f0' };
  const GOPHER = [
    art('gopher', [
      '.......d..',
      '......dbb.',
      'c.c..bbbbb',
      'c.c.bbbbbb',
      'ccc.bbrrbb',
      '.cc.bbrkbb',
      '.cbbbbbbbb',
      '..bb.bbbpp',
      '......bbww',
      '.......dbb',
    ], GOPHER_PAL, true),
    art('gopher', [ // a rugir: garras no ar, boca aberta
      'c.c....d..',
      'c.c...dbb.',
      'ccc..bbbbb',
      '.cc.bbbbbb',
      '.cb.bbrrbb',
      '..bbbbrkbb',
      '...bbbbbbb',
      '.....bbbpp',
      '......bwww',
      '......bkkk',
      '......bwww',
      '.......dbb',
    ], GOPHER_PAL, true),
  ];
  function drawGopher(g) {
    if (painted) { drawMob(g, 'gopher', ((g.t >> 2) & 3) + (g.phase === 'out' ? 4 : 0), g.x, g.y); return; }
    const hp = Math.ceil(g.hp || 1);
    const white = g.hitT > 0 && (g.hitT >> 1) % 2 === 0;
    const i = g.phase === 'out' ? 1 : 0;
    drawSpr(hp <= 1 && !white ? GOPHER[i] : flyerSpr('gopher', i, hp, white), g.x, g.y);
  }

  /** Voador da Gruta HD: 8 fotogramas por batida, cada um no seu tempo. */
  function drawFlyerCast(f) {
    const t = G.tick + ((f.baseX || f.sx || 0) | 0);
    const lock = f.phase === 'lock';
    const i = f.kind === 'big' ? (t >> 2) & 7
      : f.kind === 'small' ? (t >> 1) & 7
        : f.kind === 'mini' ? (t >> 2) & 7
          : f.kind === 'banana' ? ((t >> 2) & 7) + (shielded(f) ? 0 : 8)
            : ((t >> 3) & 7) + (f.shootT !== undefined && f.shootT < 24 && (f.shootT >> 2) % 2 === 0 ? 8 : 0);
    drawMob(f, f.kind, i, f.x + (lock && (f.t >> 1) & 1 ? PX : 0), f.y);
    if (lock) text('!', f.x, f.y - 76, 4, '#ef4444', 'center');
  }
  function drawFlyer(f, frameT = G.tick) {
    if (painted) { drawFlyerCast(f); return; }
    const hp = Math.ceil(f.hp || 1);
    const white = f.hitT > 0 && (f.hitT >> 1) % 2 === 0;
    const plain = hp <= 1 && !white;
    if (f.kind === 'big') { const i = (frameT >> 3) & 1; drawSpr(plain ? BAT[i] : flyerSpr('big', i, hp, white), f.x, f.y); }
    else if (f.kind === 'small') { const i = (frameT >> 2) & 1; drawSpr(plain ? SPARK[i] : flyerSpr('small', i, hp, white), f.x, f.y); }
    else if (f.kind === 'mini') { const i = ((frameT + (f.sx | 0)) >> 3) & 1; drawSpr(plain ? MINI[i] : flyerSpr('mini', i, hp, white), f.x, f.y); }
    else if (f.kind === 'banana') {
      const i = ((frameT >> 2) & 1) + (shielded(f) ? 0 : 2);
      const x = f.x + (f.phase === 'lock' && (f.t >> 1) & 1 ? PX : 0);
      drawSpr(plain || shielded(f) ? BANANA[i] : flyerSpr('banana', i, hp, white), x, f.y);
      if (f.phase === 'lock') text('!', f.x, f.y - 76, 4, '#ef4444', 'center');
    } else {
      const i = (frameT >> 4) & 1;
      drawSpr(plain ? MEDUSA[i] : flyerSpr('medusa', i, hp, white), f.x, f.y);
      if (f.shootT !== undefined && f.shootT < 24 && (f.shootT >> 2) % 2 === 0) { // a carregar o disparo
        ctx.globalAlpha = 0.7;
        drawSpr(MEDUSA_CHARGE, f.x, f.y - 2 * PX);
        ctx.globalAlpha = 1;
      }
    }
  }

  /** Rastejante: bicho de quatro patas em stickman (linhas de pixels). gx, gy = pés, na grelha. */
  const RUNNER_PAL = { b: '#f97316', e: '#fde047', m: '#dc2626', s: '#7c2d12' };
  const runnerPalCache = new Map();
  function runnerPal(hp, white) {
    const key = white ? 'w' : Math.min(hp || 1, HP_TINT.length - 1);
    let p = runnerPalCache.get(key);
    if (!p) { p = tintPal(RUNNER_PAL, hp || 1, 'e', white); runnerPalCache.set(key, p); }
    return p;
  }
  function drawRunnerPx(gx, gy, dir, walk, pal = RUNNER_PAL) {
    const fr = Math.floor(walk) & 3;
    const P = (x, y) => dot(gx + x * dir, gy + y);
    const L = (x0, y0, x1, y1) => pline(gx + x0 * dir, gy + y0, gx + x1 * dir, gy + y1);
    ctx.fillStyle = pal.b;
    // corpo e cauda
    L(-5, -7, 4, -8);
    L(-5, -7, -8, -10);
    L(-8, -10, -10, -9 + (fr & 1));
    // patas (pares desencontrados)
    const OFF = [[-3, 2], [-1, 1], [2, -3], [1, -1]][fr];
    for (const [hx, hy] of [[-5, -7], [4, -8]]) {
      OFF.forEach((o, i) => {
        const oo = hx > 0 ? -o : o;
        const kx = hx + Math.round(oo / 2) + (i ? 1 : 0);
        L(hx, hy, kx, -4);
        L(kx, -4, hx + oo, -1);
      });
    }
    // pescoço e cabeça
    L(4, -8, 5, -9);
    ctx.fillStyle = DARK;
    for (let y = -12; y <= -10; y++) for (let x = 6; x <= 8; x++) P(x, y);
    ctx.fillStyle = pal.b;
    for (let x = 6; x <= 8; x++) { P(x, -13); P(x, -9); }
    for (let y = -12; y <= -10; y++) { P(5, y); P(9, y); }
    ctx.fillStyle = pal.e;
    P(8, -12);
    ctx.fillStyle = pal.m; // boca aberta
    P(9, -10); P(10, -10 - (fr & 1)); P(10, -9);
    ctx.fillStyle = pal.s; // espinhos
    P(-3, -8); P(-3, -9); P(0, -9); P(0, -10); P(3, -9); P(3, -10);
  }

  // ==================================================================== pixel art: heróis (stickman da arena)
  // Pernas e braços: [joelho/cotovelo, pé/mão] para a frente e para trás, olhando para a direita.
  const LEGS = [
    [[[1, -5], [2, -1]], [[-1, -5], [-2, -1]]], // parado
    [[[2, -5], [4, -1]], [[-1, -5], [-3, -1]]],
    [[[1, -5], [1, -1]], [[0, -5], [-1, -2]]],
    [[[-1, -5], [-3, -1]], [[2, -5], [4, -1]]],
    [[[0, -5], [-1, -2]], [[1, -5], [1, -1]]],
  ];
  const ARMS = {
    idle: { back: [[-2, -12], [-3, -10]], front: [[2, -12], [4, -11]] },
    walkA: { back: [[-2, -12], [-2, -9]], front: [[2, -12], [4, -10]] },
    walkB: { back: [[-3, -12], [-4, -10]], front: [[1, -12], [3, -10]] },
    side: { back: [[2, -14], [5, -14]], front: [[3, -15], [6, -15]] },
    up: { back: [[-2, -12], [-3, -10]], front: [[4, -17], [4, -21]] },
    down: { back: [[-2, -12], [-3, -10]], front: [[2, -12], [3, -9]] },
    isoUp: { back: [[2, -14], [4, -16]], front: [[3, -16], [5, -18]] }, // ao longo da grelha isométrica
    isoDown: { back: [[2, -13], [4, -12]], front: [[3, -14], [5, -12]] },
  };

  /** Arma na mão. Q(a, b) pinta um pixel: a = ao longo do cano, b = de lado (para baixo / para a frente). */
  function drawGun(weapon, up, aimed, ready, Q) {
    const run = (col, pts) => { ctx.fillStyle = col; for (const [a, b] of pts) Q(a, b); };
    const span = (a0, a1, b = 0) => { const r = []; for (let a = a0; a <= a1; a++) r.push([a, b]); return r; };
    const n = (full, short) => (up || aimed ? full : short);
    if (weapon === 'blaster') {
      const k = n(5, 3);
      run('#475569', span(1, k - 1)); run('#1e293b', [[1, 1]]); run('#67e8f9', [[k, 0]]);
    } else if (weapon === 'shotgun') {
      const k = n(7, 5);
      run('#64748b', span(1, k - 1)); run('#92400e', [[2, 1], [3, 1], [0, 1], [-1, 1]]); run('#cbd5e1', [[k, 0]]);
    } else if (weapon === 'boomerang') {
      if (!ready) return; // os bumerangues estão no ar
      run('#f59e0b', [[2, -1], [3, -2], [2, 1], [3, 2]]); run('#fde68a', [[1, 0]]);
    } else if (weapon === 'laser') {
      const k = n(5, 4);
      run('#6d28d9', span(1, k - 1)); run('#7c3aed', [[2, -1], [3, -1]]); run('#4c1d95', [[1, 1]]);
      run('#a78bfa', [[k, -1], [k, 1]]); run('#f0abfc', [[k, 0]]);
    } else if (weapon === 'missile') {
      const k = n(6, 4);
      run('#3f6212', [...span(0, k - 1), ...span(0, k - 1, 1)]); run('#1e293b', [[1, 2]]);
      run('#ef4444', [[k, 0], [k, 1]]);
    }
  }

  /** Herói da Gruta HD. Além do que drawHero usa: air (velocidade no ar, ou null) e dash. */
  function drawHeroCast(x, y, hero, o) {
    const act = o.dash ? 'dash' : o.air != null ? (o.air > 0 ? 'jump' : 'fall') : o.moving ? 'walk' : 'idle';
    const f = act === 'walk' ? Math.floor(o.walk * 2) & 7 : act === 'idle' ? (G.tick >> 3) & 7 : 0;
    const aim = o.aim === 'left' || o.aim === 'right' ? 'side' : o.aim || null;
    drawCast(CAST.hero(hero.id, { act, f, aim, gun: hero.weapon, off: o.off || null, ready: o.ready }), x, y, o.facing);
  }
  /** Desenha um herói com os pés em (x, y) do ecrã. o: { facing, walk, moving, aim } */
  function drawHero(x, y, hero, o) {
    if (painted) { drawHeroCast(x, y, hero, o); return; }
    const gx = snap(x);
    const gy = snap(y);
    const s = o.facing;
    const P = (px, py) => dot(gx + px * s, gy + py);
    const L = (a, b) => pline(gx + a[0] * s, gy + a[1], gx + b[0] * s, gy + b[1]);
    const c = hero.color;
    const fr = o.moving ? 1 + (Math.floor(o.walk) & 3) : 0;
    const arms = o.aim === 'up' ? ARMS.up : o.aim === 'down' ? ARMS.down : o.aim ? ARMS[o.aim] || ARMS.side : o.moving ? (fr <= 2 ? ARMS.walkA : ARMS.walkB) : ARMS.idle;
    const sh = [0, -15];

    ctx.fillStyle = c;
    const back = o.off && o.aim ? [[-2, -14], [-5, -14]] : arms.back; // Dupla Arma: braço de trás aponta para trás
    L(sh, back[0]); L(back[0], back[1]);
    if (o.off) {
      const [bx, by] = back[1];
      drawGun(o.off, false, !!o.aim, true, (a, b) => P(bx - a, by + b));
      ctx.fillStyle = c;
    }
    for (const [knee, foot] of LEGS[fr]) {
      L([0, -9], knee); L(knee, foot);
      P(foot[0] + 1, foot[1]); // pé
    }
    L([0, -16], [0, -9]); // tronco

    // cabeça: contorno da cor do herói, cheia de escuro
    ctx.fillStyle = DARK;
    for (let yy = -22; yy <= -18; yy++) for (let xx = -2; xx <= 2; xx++) P(xx, yy);
    ctx.fillStyle = c;
    for (let xx = -1; xx <= 1; xx++) { P(xx, -23); P(xx, -17); }
    P(-2, -22); P(2, -22); P(-2, -18); P(2, -18);
    for (let yy = -21; yy <= -19; yy++) { P(-3, yy); P(3, yy); }

    // braço da frente e a arma de cada um
    L(sh, arms.front[0]); L(arms.front[0], arms.front[1]);
    const [hx, hy] = arms.front[1];
    const Q = o.aim === 'up' ? (a, b) => P(hx + b, hy - a) : o.aim === 'down' ? (a, b) => P(hx - b, hy + a)
      : o.aim === 'isoUp' ? (a, b) => P(hx + a, hy + b - (a >> 1)) : o.aim === 'isoDown' ? (a, b) => P(hx + a, hy + b + (a >> 1))
        : (a, b) => P(hx + a, hy + b);
    drawGun(hero.weapon, o.aim === 'up' || o.aim === 'down', !!o.aim, o.ready !== false, Q);

    // acessórios de cada um (os mesmos da arena)
    if (hero.id === 'pedro') { // óculos e gravata
      ctx.fillStyle = '#e0f2fe'; P(0, -20); P(1, -20); P(2, -20); P(-1, -20);
      ctx.fillStyle = DARK; P(0, -20);
      ctx.fillStyle = '#fde047'; P(0, -15); P(0, -14); P(1, -13);
    } else if (hero.id === 'filipe') { // capacete de ciclista
      ctx.fillStyle = '#ff8a00';
      for (let xx = -2; xx <= 2; xx++) P(xx, -24);
      for (let xx = -3; xx <= 3; xx++) P(xx, -23);
      ctx.fillStyle = '#fdba74'; P(-1, -24); P(0, -24);
      ctx.fillStyle = DARK; P(-1, -23); P(1, -23);
      ctx.fillStyle = '#e5e7eb'; P(3, -22); P(4, -22);
    } else if (hero.id === 'fabian') { // cabelo de surfista
      ctx.fillStyle = '#fde047';
      [[0, -24], [-1, -24], [-2, -24], [-1, -25], [-3, -25], [-3, -24], [-4, -23], [-5, -24], [-4, -22], [-5, -22], [1, -24]].forEach(([a, b]) => P(a, b));
    } else if (hero.id === 'pires') { // peruca de juiz
      ctx.fillStyle = '#f1f5f9';
      [[-4, -22], [-5, -21], [-4, -20], [-5, -19], [-4, -18], [-5, -17], [-4, -16], [-1, -24], [0, -24], [1, -24], [0, -25], [-2, -24]].forEach(([a, b]) => P(a, b));
    } else if (hero.id === 'tiago') { // boné verde
      ctx.fillStyle = '#166534';
      for (let xx = -2; xx <= 2; xx++) P(xx, -24);
      for (let xx = -3; xx <= 3; xx++) P(xx, -23);
      for (let xx = 2; xx <= 6; xx++) P(xx, -22);
    }
  }

  // ==================================================================== pixel art: gruta
  const GW = W / PX; // 320
  const GH = H / PX; // 180
  const GG = GROUND / PX; // 160
  const bg = document.createElement('canvas');
  bg.width = GW;
  bg.height = GH;
  (function paintCave() {
    const g = bg.getContext('2d');
    let seed = 11;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    // fundo em faixas com pontilhado (dither)
    const bands = ['#05040b', '#0a0816', '#0f0c20', '#15112b', '#1b1533'];
    for (let y = 0; y < GH; y++) {
      const t = (y / GG) * (bands.length - 1);
      const i = Math.min(bands.length - 2, Math.floor(t));
      const f = t - i;
      for (let x = 0; x < GW; x++) {
        g.fillStyle = f * 16 > BAYER[y & 3][x & 3] ? bands[i + 1] : bands[i];
        g.fillRect(x, y, 1, 1);
      }
    }
    // camadas de rocha ao fundo
    const layers = [['#110d1f', '#1b1530', 75], ['#171229', '#241c3d', 95], ['#1f1836', '#2e244d', 115]];
    for (const [col, edge, base] of layers) {
      let y = base;
      for (let x = 0; x < GW; x++) {
        if (x % 3 === 0) y = clamp(y + Math.round((r() - 0.5) * 5), base - 14, base + 14);
        g.fillStyle = col;
        g.fillRect(x, y, 1, GG - y);
        g.fillStyle = edge;
        g.fillRect(x, y, 1, 1);
      }
    }
    // estalactites
    g.fillStyle = '#0b0915';
    g.fillRect(0, 0, GW, 5);
    for (let i = 0; i < 44; i++) {
      const cx = Math.floor(r() * GW);
      const w = 3 + Math.floor(r() * 9);
      const h = 6 + Math.floor(r() * (i % 5 === 0 ? 34 : 16));
      const col = r() < 0.5 ? '#1a1530' : '#231c3c';
      for (let y = 0; y < h; y++) {
        const hw = Math.max(0, Math.round((w / 2) * (1 - y / h)));
        g.fillStyle = col;
        g.fillRect(cx - hw, 4 + y, hw * 2 + 1, 1);
        g.fillStyle = '#3b2f63';
        if (hw > 0) g.fillRect(cx - hw, 4 + y, 1, 1);
      }
    }
    // paredes laterais com as entradas das grutas
    for (const side of [0, 1]) {
      const x0 = side ? GW - 28 : 0;
      g.fillStyle = '#16112a';
      g.fillRect(x0, 0, 28, GG);
      g.fillStyle = '#2a2147';
      g.fillRect(side ? x0 : x0 + 27, 0, 1, GG);
      for (let i = 0; i < 26; i++) {
        g.fillStyle = r() < 0.5 ? '#0d0a18' : '#221a3a';
        g.fillRect(x0 + Math.floor(r() * 24), Math.floor(r() * (GG - 10)), 2 + Math.floor(r() * 5), 1 + Math.floor(r() * 3));
      }
      // boca da gruta (elipse em pixels)
      const cx = side ? GW - 10 : 10;
      const rx = 24;
      const ry = 30;
      for (let y = GG - ry; y < GG; y++) {
        for (let x = cx - rx; x <= cx + rx; x++) {
          const d = ((x - cx) / rx) ** 2 + ((y - GG) / ry) ** 2;
          if (d <= 1) { g.fillStyle = d > 0.82 ? '#2d2350' : d > 0.6 ? '#07050d' : '#000'; g.fillRect(x, y, 1, 1); }
        }
      }
    }
    // chão
    for (let y = GG; y < GH; y++) {
      const t = (y - GG) / (GH - GG);
      for (let x = 0; x < GW; x++) {
        g.fillStyle = t * 16 > BAYER[y & 3][x & 3] + 2 ? '#120e22' : '#2b2148';
        g.fillRect(x, y, 1, 1);
      }
    }
    g.fillStyle = '#4a3b7a';
    g.fillRect(0, GG, GW, 1);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = r() < 0.5 ? '#1a1430' : '#3a2e5e';
      g.fillRect(Math.floor(r() * GW), GG + 2 + Math.floor(r() * 17), 1 + Math.floor(r() * 3), 1);
    }
  })();

  // Subsolo (só depois de aumentar a parada): terra com o túnel dos gophers.
  const UNDER_TOP = H; // começa onde acaba o fundo normal
  const under = document.createElement('canvas');
  under.width = GW;
  under.height = 70;
  (function paintUnder() {
    const g = under.getContext('2d');
    let seed = 7;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    const tTop = (TUN_Y - 50 - UNDER_TOP) / PX;
    const tBot = (TUN_Y + 40 - UNDER_TOP) / PX;
    let a = 0;
    let b = 0;
    for (let x = 0; x < GW; x++) {
      if (x % 4 === 0) { a = Math.round((r() - 0.5) * 4); b = Math.round((r() - 0.5) * 3); }
      for (let y = 0; y < under.height; y++) {
        const inTun = y > tTop + a && y < tBot + b;
        if (inTun) g.fillStyle = (y - tTop) * 3 > BAYER[y & 3][x & 3] + 30 ? '#07050d' : '#0d0a18';
        else g.fillStyle = (y < tTop ? y / tTop : 1 - (y - tBot) / 30) * 16 > BAYER[y & 3][x & 3] ? '#1e1633' : '#120e22';
        g.fillRect(x, y, 1, 1);
      }
      g.fillStyle = '#3a2e5e';
      g.fillRect(x, Math.round(tTop + a), 1, 1);
      g.fillStyle = '#2b2148';
      g.fillRect(x, Math.round(tBot + b), 1, 1);
    }
    for (let i = 0; i < 70; i++) { // pedras e raízes
      g.fillStyle = pick(['#2b2148', '#3a2e5e', '#4a3520', '#1a1430']);
      const y = r() < 0.5 ? Math.floor(r() * tTop) : Math.floor(tBot + 2 + r() * 20);
      g.fillRect(Math.floor(r() * GW), y, 1 + Math.floor(r() * 3), 1);
    }
  })();

  // cristais que brilham (paleta alterna entre duas versões)
  const CRYSTAL_ROWS = [
    '...b...',
    '..ab...',
    '..ab.b.',
    '.aab.ab',
    '.aab.ab',
    'aaabaab',
    'aaabaab',
  ];
  const CRYSTALS = [
    [sprite(CRYSTAL_ROWS, { a: '#0e7490', b: '#22d3ee' }), sprite(CRYSTAL_ROWS, { a: '#0891b2', b: '#a5f3fc' }), '#22d3ee'],
    [sprite(CRYSTAL_ROWS, { a: '#5b21b6', b: '#a78bfa' }), sprite(CRYSTAL_ROWS, { a: '#6d28d9', b: '#ddd6fe' }), '#a78bfa'],
  ];
  const CRYSTAL_X = [152, 332, 520, 792, 1000, 1136];
  function drawCrystals(bloom) {
    CRYSTAL_X.forEach((x, i) => {
      const [dim, lit, col] = CRYSTALS[i % 2];
      const on = Math.sin(G.tick * 0.03 + i * 1.7);
      if (bloom) glow(x, GROUND - 14, col, 90, 0.12 + 0.1 * (on + 1));
      else drawSpr(on > 0.3 ? lit : dim, x, GROUND - 14);
    });
  }

  // ==================================================================== desenho: jogo
  function drawBolt(b) {
    if (b.kind === 'banana') { if (painted) drawCast(CAST.mob('drop', 0), b.x, b.y); else drawSpr(BANANA_DROP, b.x, b.y); return; }
    // raio em ziguezague, 7 pixels para trás ao longo da direção
    const v = Math.hypot(b.vx, b.vy) || 1;
    const ux = b.vx / v;
    const uy = b.vy / v;
    const flick = (b.t >> 1) & 1;
    ctx.fillStyle = b.color;
    for (let i = 0; i < 7; i++) {
      const side = ((i >> 1) + flick) % 2 ? 1 : -1;
      const x = b.x - ux * i * PX + -uy * side * PX * 0.9;
      const y = b.y - uy * i * PX + ux * side * PX * 0.9;
      dot(snap(x), snap(y));
    }
    ctx.fillStyle = '#ffffff';
    dot(snap(b.x), snap(b.y));
  }

  // Bumerangue a rodar: 4 posições do "V" (rodado 90° de cada vez)
  const BOOM_PTS = [[-1, 0], [0, -1], [1, -2], [0, 1], [1, 2]];
  function drawShot(s) {
    const gx = snap(s.x);
    const gy = snap(s.y);
    if (s.type === 'boom') {
      const k = Math.floor(s.spin) & 3;
      BOOM_PTS.forEach(([x, y], i) => {
        let [rx, ry] = [x, y];
        for (let j = 0; j < k; j++) [rx, ry] = [-ry, rx];
        ctx.fillStyle = i === 0 ? '#fde68a' : '#f59e0b';
        dot(gx + rx, gy + ry);
      });
      return;
    }
    const v = Math.hypot(s.vx, s.vy) || 1;
    const ux = s.vx / v;
    const uy = s.vy / v;
    const at = (i) => dot(snap(s.x - ux * i * PX), snap(s.y - uy * i * PX));
    if (s.type === 'missile') {
      ctx.fillStyle = (G.tick >> 1) & 1 ? '#fde047' : '#f97316'; at(3);
      ctx.fillStyle = '#475569'; at(2);
      ctx.fillStyle = '#94a3b8'; at(1);
      ctx.fillStyle = '#ef4444'; at(0);
      return;
    }
    const c = s.color || G.run.look().color;
    if (s.type === 'pellet') {
      ctx.fillStyle = c; at(1);
      ctx.fillStyle = '#ffffff'; at(0);
      return;
    }
    ctx.fillStyle = c; at(3); at(4);
    ctx.fillStyle = '#ffffff'; at(0); at(1); at(2);
  }

  /** Laser: raio de pixels (a direito ou em escada na diagonal), a ficar mais fino. */
  function drawBeam(bm) {
    const k = bm.t / bm.max;
    const ux = Math.cos(bm.a);
    const uy = Math.sin(bm.a);
    const diag = Math.abs(ux) > 0.3 && Math.abs(uy) > 0.3;
    // largura em pixels da arte (25% mais largo que o raio antigo); na diagonal o pincel é menor
    // porque um quadrado arrastado na diagonal fica √2 mais largo
    const outer = k > 0.55 ? (diag ? 4 : 6) : (diag ? 3 : 4);
    const inner = k > 0.55 ? (diag ? 3 : 4) : (diag ? 1 : 2);
    const m = Math.max(Math.abs(ux), Math.abs(uy));
    const sx = ux / m;
    const sy = uy / m;
    const gx = snap(bm.x);
    const gy = snap(bm.y);
    for (const [size, col] of [[outer, bm.color || G.run.look().color], [inner, '#ffffff']]) {
      ctx.fillStyle = col;
      const o = size >> 1;
      const steps = bm.len ? (bm.len / PX) * m : 400; // len: comprimento no ecrã (sem ele vai até ao fim)
      for (let i = 0; i < steps; i++) {
        const cx = gx + Math.round(i * sx);
        const cy = gy + Math.round(i * sy);
        if (cx < -4 || cx > GW + 4 || cy < -4 || cy > (AIM.allowBelow || bm.len ? DEEP / PX : GG)) break;
        ctx.fillRect((cx - o) * PX, (cy - o) * PX, size * PX, size * PX);
      }
    }
  }

  /** Torreta (Torreta): base no chão e cano a apontar para o último alvo. */
  function drawTurret(t) {
    const gx = snap(t.x);
    ctx.fillStyle = '#3f3f46';
    for (let x = -5; x <= 5; x++) dot(gx + x, GG - 1);
    for (let x = -4; x <= 4; x++) dot(gx + x, GG - 2);
    ctx.fillStyle = '#52525b';
    for (let y = 3; y <= 7; y++) for (let x = -2; x <= 2; x++) dot(gx + x, GG - y);
    ctx.fillStyle = '#a3e635';
    dot(gx, GG - 5);
    ctx.fillStyle = '#71717a';
    for (let x = -3; x <= 3; x++) dot(gx + x, GG - 8);
    for (let x = -2; x <= 2; x++) dot(gx + x, GG - 9);
    const len = 7 - (t.recoil > 4 ? 2 : 0);
    const ux = Math.cos(t.a);
    const uy = Math.sin(t.a);
    ctx.fillStyle = '#d4d4d8';
    for (let i = 1; i <= len; i++) dot(gx + Math.round(ux * i), GG - 10 + Math.round(uy * i));
    ctx.fillStyle = '#a3e635';
    dot(gx + Math.round(ux * (len + 1)), GG - 10 + Math.round(uy * (len + 1)));
  }

  /** Fonte da Juventude: taça de pedra com água a brilhar (pisca nos últimos 2 s). */
  function drawFountain(fo) {
    if (fo.t < 120 && (fo.t >> 3) % 2) return;
    const gx = snap(fo.x);
    ctx.fillStyle = '#64748b';
    for (let x = -3; x <= 3; x++) dot(gx + x, GG - 1);
    for (let y = 2; y <= 5; y++) { dot(gx - 1, GG - y); dot(gx + 1, GG - y); }
    ctx.fillStyle = '#94a3b8';
    for (let x = -6; x <= 6; x++) dot(gx + x, GG - 7);
    for (let x = -5; x <= 5; x++) dot(gx + x, GG - 6);
    dot(gx - 6, GG - 8); dot(gx + 6, GG - 8);
    ctx.fillStyle = (G.tick >> 3) & 1 ? '#7dd3fc' : '#38bdf8';
    for (let x = -5; x <= 5; x++) dot(gx + x, GG - 8);
    ctx.fillStyle = '#e0f2fe';
    dot(gx, GG - 9); dot(gx, GG - 10); dot(gx, GG - 11);
  }

  function drawShield(x, y) {
    const gx = snap(x);
    const gy = snap(y);
    ctx.fillStyle = (G.tick >> 3) & 1 ? '#93c5fd' : '#bfdbfe';
    ctx.globalAlpha = 0.7;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + G.tick * 0.02;
      if (i % 2) continue;
      dot(gx + Math.round(Math.cos(a) * 9), gy + Math.round(Math.sin(a) * 13));
    }
    ctx.globalAlpha = 1;
  }

  function drawOrbs() {
    for (let i = 0; i < 3; i++) {
      const o = orbPos(i);
      const gx = snap(o.x);
      const gy = snap(o.y);
      ctx.fillStyle = '#2dd4bf';
      dot(gx - 1, gy); dot(gx + 1, gy); dot(gx, gy - 1); dot(gx, gy + 1);
      ctx.fillStyle = '#ffffff';
      dot(gx, gy);
    }
  }

  function drawPtero(b) {
    const fr = [0, 1, 2, 1][Math.floor(b.walk * 1.4) & 3];
    const white = b.hitT > 0 && (b.hitT & 2);
    if (b.state === 'dying' && (b.t >> 2) & 1) ctx.globalAlpha = 0.6;
    if (b.state === 'enter') ctx.globalAlpha = 0.5 + 0.5 * ((b.t >> 2) & 1); // a piscar: ainda não leva dano
    if (painted) drawCast(CAST.mob('ptero', Math.floor(b.walk * 2.8) & 7, white ? 'white' : null), b.x, b.y);
    else drawSpr((white ? PTERO_WHITE : PTERO_SPR)[fr], b.x, b.y);
    ctx.globalAlpha = 1;
  }

  function drawBoss(b) {
    if (b.type === 'ptero') { drawPtero(b); return; }
    if (b.type === 'lights') { drawLights(b); return; }
    // sombra onde vai aterrar
    if (b.jump) {
      const k = b.jump.phase === 'fly' ? clamp(b.jump.t / 80, 0, 1) : 0;
      const w = Math.round((30 + 20 * k) * (G.tick % 10 < 5 ? 1 : 0.9));
      ctx.fillStyle = (G.tick >> 2) & 1 ? '#7f1d1d' : '#dc2626';
      ctx.globalAlpha = 0.35 + 0.5 * k;
      for (let x = -w; x <= w; x += 2) dot(snap(b.jump.tx) + x, GG - 1);
      ctx.globalAlpha = 1;
      text('!', b.jump.tx, GROUND - 40, 4, '#ef4444', 'center');
    }
    const frame = b.state === 'enter' && b.t < 60 ? 2 : b.laser && b.laser.phase === 'fire' ? 2 : b.jump ? 0 : (Math.floor(b.walk * 2) & 1);
    const white = b.hitT > 0 && (b.hitT & 2);
    const set = white ? REX_WHITE : REX;
    if (b.state === 'dying' && (b.t >> 2) & 1) ctx.globalAlpha = 0.6;
    if (painted) drawCast(CAST.mob('rex', b.jump ? 2 : (Math.floor(b.walk * 3) & 7) + (frame === 2 ? 8 : 0), white ? 'white' : null), b.x, b.y, b.dir);
    else drawSpr(set[b.dir][frame], b.x, b.y - (REX_H / 2) * PX);
    ctx.globalAlpha = 1;
    // propulsores (chamas pixel por baixo dos pés)
    if (b.jump) {
      for (const fx of [-22, 14]) {
        const gx = snap(b.x + fx * -b.dir);
        const gy = snap(b.y);
        const len = 3 + ((G.tick >> 1) % 3) + (b.jump.phase === 'fly' ? 4 : 0);
        for (let i = 0; i < len; i++) {
          ctx.fillStyle = i < 2 ? '#ffffff' : i < 4 ? '#fde047' : '#f97316';
          dot(gx, gy + i); if (i < len - 2) { dot(gx - 1, gy + i); dot(gx + 1, gy + i); }
        }
      }
      if (b.state === 'jump') { // escudo enquanto voa (invencível)
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#93c5fd';
        const cx = snap(b.x);
        const cy = snap(b.y - 90);
        for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2 + G.tick * 0.05; if (i % 2) dot(cx + Math.round(Math.cos(a) * 30), cy + Math.round(Math.sin(a) * 26)); }
        ctx.globalAlpha = 1;
      }
    }
    // laser: mira (fina, a piscar) e raio
    if (b.laser) {
      const L = b.laser;
      const lens = rexLens(b);
      const ux = Math.cos(L.a);
      const uy = Math.sin(L.a);
      const m = Math.max(Math.abs(ux), Math.abs(uy));
      const sx = ux / m;
      const sy = uy / m;
      const gx = snap(lens.x);
      const gy = snap(lens.y);
      const floor = AIM.allowBelow ? DEEP / PX : GG;
      if (L.phase === 'charge' || L.phase === 'lock') {
        // a seguir: pontilhado; trancado: linha cheia a piscar cada vez mais depressa
        const lock = L.phase === 'lock';
        const blink = lock ? (L.t > 24 ? 1 : 2) : 2;
        ctx.fillStyle = (G.tick >> blink) & 1 ? '#ef4444' : lock ? '#ffffff' : '#fca5a5';
        for (let i = 2; i < 400; i += lock ? 1 : 3) {
          const cx = gx + Math.round(i * sx); const cy = gy + Math.round(i * sy);
          if (cx < 0 || cx > GW || cy > floor) break;
          dot(cx, cy);
        }
        if (lock) { // alvo no fim da linha
          const tHit = uy > 0.05 ? (GROUND - lens.y) / uy : 1400;
          text('X', lens.x + ux * tHit, Math.min(GROUND - 30, lens.y + uy * tHit - 30), 3, '#ef4444', 'center');
        }
      } else {
        const k = 1 - L.t / 42;
        for (const [size, col] of [[k > 0.2 ? 9 : 5, '#f43f5e'], [k > 0.2 ? 5 : 2, '#ffffff']]) {
          ctx.fillStyle = col;
          const o = size >> 1;
          for (let i = 0; i < 400; i++) {
            const cx = gx + Math.round(i * sx); const cy = gy + Math.round(i * sy);
            if (cx < -4 || cx > GW + 4 || cy > floor) break;
            ctx.fillRect((cx - o) * PX, (cy - o) * PX, size * PX, size * PX);
          }
        }
      }
    }
  }

  /** Portal: elipse de pixels a rodar (abre à chegada, fecha à saída). */
  function drawPortal(q) {
    const k = q.t / q.max; // 1 -> 0
    const grow = q.open ? Math.min(1, (1 - k) * 4) * (k < 0.3 ? k / 0.3 : 1) : k;
    const rx = (q.r * grow) / PX;
    const ry = rx * 1.35;
    if (rx < 1) return;
    const n = Math.max(10, Math.round(rx * 4));
    const gx = snap(q.x);
    const gy = snap(q.y);
    ctx.fillStyle = '#1e0b3a';
    for (let y = -Math.floor(ry) + 1; y < ry - 1; y++) {
      const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2))) - 1;
      if (w > 0) ctx.fillRect((gx - w) * PX, (gy + y) * PX, (2 * w + 1) * PX, PX);
    }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + G.tick * 0.25;
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 2 ? '#c084fc' : '#22d3ee';
      dot(gx + Math.round(Math.cos(a) * rx), gy + Math.round(Math.sin(a) * ry));
    }
  }

  /** Anel de pixels a crescer (explosões). */
  function drawRing(r) {
    const k = 1 - r.t / r.max;
    const rad = (r.r * (0.4 + 0.6 * k)) / PX;
    ctx.fillStyle = k < 0.5 ? '#fde047' : r.color;
    ctx.globalAlpha = 1 - k * 0.7;
    const n = Math.max(12, Math.round(rad * 3));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      dot(snap(r.x) + Math.round(Math.cos(a) * rad), snap(r.y) + Math.round(Math.sin(a) * rad));
    }
    ctx.globalAlpha = 1;
  }

  function drawFlashCore(f) {
    // estrela de pixels no sítio do disparo
    const k = f.t / f.max;
    const gx = snap(f.x);
    const gy = snap(f.y);
    const r = k > 0.6 ? 2 : 1;
    ctx.fillStyle = '#ffffff';
    dot(gx, gy);
    ctx.fillStyle = f.color;
    for (let i = 1; i <= r; i++) { dot(gx + i, gy); dot(gx - i, gy); dot(gx, gy + i); dot(gx, gy - i); }
  }

  /** Brilho dos tiros, lasers, raios e clarões (coordenadas do ecrã; igual em todos os modos). */
  function bloomShots(shots, beams, bolts) {
    const c = G.run.look().color;
    const big = 1 + 0.25 * modN('fat');
    for (const s of shots) {
      const sc = s.color || c;
      if (s.type === 'boom') glow(s.x, s.y, '#f59e0b', 60 * big, 0.35);
      else if (s.type === 'missile') glow(s.x - s.vx * 2, s.y - s.vy * 2, '#f97316', 70 * big, 0.5);
      else if (s.type === 'pellet') glow(s.x, s.y, sc, 44 * big, 0.5);
      else { glow(s.x - s.vx * 0.4, s.y - s.vy * 0.4, sc, 70 * big, 0.55); glow(s.x, s.y, '#ffffff', 26 * big, 0.35); }
    }
    for (const bm of beams) { // o laser brilha ao longo de todo o raio
      const k = bm.t / bm.max;
      ctx.save();
      ctx.globalAlpha = 0.65 * k;
      ctx.translate(bm.x, bm.y);
      ctx.rotate(bm.a);
      ctx.drawImage(lineGlowTex(bm.color || c), -10, -62 * k, bm.len || 1800, 124 * k);
      ctx.drawImage(lineGlowTex('#ffffff'), -10, -20 * k, bm.len || 1800, 40 * k);
      ctx.restore();
    }
    for (const b of bolts) glow(b.x - b.vx * 1.5, b.y - b.vy * 1.5, b.color, 64, 0.45);
    for (const f of G.flashes) {
      const k = f.t / f.max;
      glow(f.x, f.y, f.color, f.size * (0.6 + 0.4 * k), 0.75 * k);
      glow(f.x, f.y, '#ffffff', f.size * 0.3 * k, 0.6 * k);
    }
    for (const r of G.rings) glow(r.x, r.y, r.color, r.r * 3, 0.5 * (r.t / r.max));
  }
  /** Brilho somado por cima da arte da gruta. */
  function drawBloom() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (living()) for (const l of PAINT.lights) glow(l.x * PX, (l.y - 6) * PX, l.c ? '#a78bfa' : '#22d3ee', l.r * 9, 0.13 + 0.05 * Math.sin(G.tick * 0.035 + l.c * 2.2));
    else drawCrystals(true);
    bloomShots(G.shots, G.beams, G.bolts);
    if (G.boss && G.boss.laser) {
      const L = G.boss.laser;
      const lens = rexLens(G.boss);
      glow(lens.x, lens.y, '#f43f5e', L.phase === 'charge' ? 60 + L.t * 2 : L.phase === 'lock' ? 150 + L.t * 3 : 200, 0.7);
      if (L.phase === 'fire') {
        ctx.save();
        ctx.globalAlpha = 0.8 * (1 - L.t / 42);
        ctx.translate(lens.x, lens.y);
        ctx.rotate(L.a);
        ctx.drawImage(lineGlowTex('#f43f5e'), 0, -80, 1800, 160);
        ctx.restore();
      }
    }
    for (const q of G.portals) glow(q.x, q.y, '#a78bfa', q.r * 4, 0.45 * (q.t / q.max));
    if (G.fountain) glow(G.fountain.x, GROUND - 30, '#38bdf8', 150, 0.35 + 0.1 * Math.sin(G.tick * 0.2));
    if (hasBig('orbit') && !G.player.dead) for (let i = 0; i < 3; i++) { const o = orbPos(i); glow(o.x, o.y, '#2dd4bf', 64, 0.55); }
    if (G.player.star > 0 && !G.player.dead) glow(G.player.x, GROUND - 50 - G.player.h, '#fde047', 170, 0.3 + 0.15 * Math.sin(G.tick * 0.4));
    if (G.shield && !G.player.dead) glow(G.player.x, GROUND - 50 - G.player.h, '#93c5fd', 140, 0.18);
    for (const c of G.cars) glow(c.x + c.dir * 96, GROUND - 24, '#fef9c3', c.state === 'park' ? 120 : 260, 0.6);
    for (const f of G.flyers) if (f.phase === 'board') glow(f.x, f.y, '#fde047', 110, 0.5 + 0.3 * Math.sin(f.t * 0.6));
    for (const w of G.waves) glow(w.x, GROUND - 14, '#f59e0b', 110, 0.45);
    for (const fl of G.flyers) { // a Medusa brilha enquanto carrega
      if (fl.kind === 'medusa' && fl.shootT < 24) glow(fl.x, fl.y, '#34d399', 120, 0.25 + 0.2 * Math.sin(G.tick * 0.6));
    }
    ctx.restore();
  }

  function drawWorld() {
    ctx.imageSmoothingEnabled = false;
    if (living()) { PAINT.draw(ctx, G.tick, G.scene !== 'title' && G.camZ < 1); return; }
    if (G.camZ < 1) ctx.drawImage(under, 0, UNDER_TOP, W, under.height * PX);
    ctx.drawImage(bg, 0, 0, W, H);
    drawCrystals(false);
  }

  /** Tremor do ecrã (alinhado à grelha de pixels). */
  function shakeScreen() {
    if (G.shake > 0) ctx.translate(Math.round(rnd(-1, 1) * G.shake * 0.15) * PX, Math.round(rnd(-1, 1) * G.shake * 0.15) * PX);
  }
  function drawParts() {
    for (const q of G.parts) {
      ctx.globalAlpha = clamp(q.life / 25, 0, 1);
      ctx.fillStyle = q.color;
      if (q.limb) {
        const dx = Math.round(Math.cos(q.rot) * 2);
        const dy = Math.round(Math.sin(q.rot) * 2);
        pline(snap(q.x) - dx, snap(q.y) - dy, snap(q.x) + dx, snap(q.y) + dy);
      } else {
        const gx = snap(q.x);
        const gy = snap(q.y);
        ctx.fillRect(gx * PX, gy * PX, q.size * PX, q.size * PX);
      }
    }
    ctx.globalAlpha = 1;
  }
  function drawTexts() {
    for (const t of G.texts) {
      ctx.globalAlpha = clamp(t.t / 20, 0, 1);
      text(t.text, t.x, t.y, 3, t.color, 'center');
    }
    ctx.globalAlpha = 1;
  }

  function drawCave() {
    const z = G.camZ;
    const art = living();
    const screen = ctx;
    if (z < 1) { // câmara afastada: o que fica fora da gruta é rocha
      ctx.fillStyle = '#0b0915';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.save();
    if (z < 1) { ctx.translate((W / 2) * (1 - z), 0); ctx.scale(z, z); }
    shakeScreen();
    drawWorld();
    if (z < 1 && !art) { // paredes laterais continuam para fora do ecrã antigo
      ctx.fillStyle = '#16112a';
      ctx.fillRect(-400, 0, 400, DEEP + 60);
      ctx.fillRect(W, 0, 400, DEEP + 60);
    }
    if (art) { ctx = PAINT.begin(); painted = true; } // daqui até ao end() desenha-se na tela dos atores
    for (const g of G.gophers) { drawGopher(g); drawPips(g.x, g.y - 34, g); }

    if (G.fountain) drawFountain(G.fountain);
    if (G.turret) drawTurret(G.turret);
    for (const r of G.runners) {
      if (r.emerge > 0) ctx.globalAlpha = 1 - r.emerge / 30;
      const white = r.hitT > 0 && (r.hitT >> 1) % 2 === 0;
      if (r.kind === 'coco') drawCoco(r);
      else if (art) drawMob(r, 'runner', Math.floor(r.walk * 2) & 7, r.x, GROUND, r.dir);
      else drawRunnerPx(snap(r.x), GG, r.dir, r.walk, r.hp > 1 || white ? runnerPal(Math.ceil(r.hp), white) : RUNNER_PAL);
      drawPips(r.x, GROUND - 64, r);
      ctx.globalAlpha = 1;
    }
    G.waves.forEach(drawWave);
    G.portals.forEach(drawPortal);
    if (G.boss) drawBoss(G.boss);
    for (const f of G.flyers) { drawFlyer(f); if (!shielded(f)) drawPips(f.x, f.y - f.r - 6, f); }
    G.cars.forEach(drawCar);
    G.bolts.forEach(drawBolt);
    G.shots.forEach(drawShot);
    G.beams.forEach(drawBeam);

    const p = G.player;
    const hero = G.run.look();
    const aim = p.aimT > 0 ? p.aim : null;
    for (const q of p.trail) { // rasto do dash
      ctx.globalAlpha = (q.t / 12) * 0.35;
      drawHero(q.x, GROUND - q.h, hero, { facing: p.dashDir, walk: 1, moving: true, aim: null, off: G.offWeapon, dash: true });
    }
    ctx.globalAlpha = 1;
    if (!p.dead && p.dashCool > 0) { // o dash a recarregar
      ctx.fillStyle = '#334155';
      ctx.fillRect(p.x - 5 * PX, GROUND + 2 * PX, 10 * PX, PX);
      ctx.fillStyle = hero.color;
      ctx.fillRect(p.x - 5 * PX, GROUND + 2 * PX, Math.round(10 * (1 - p.dashCool / DASH_COOL)) * PX, PX);
    }
    if (!p.dead && !(p.inv > 0 && p.star <= 0 && p.dashT <= 0 && (G.tick >> 2) % 2)) {
      const ready = hero.weapon !== 'boomerang' || boomsOut() < boomMax();
      drawHero(p.x, GROUND - p.h, hero, { facing: p.facing, walk: p.h > 0 ? 0 : p.walk, moving: p.vx !== 0 || p.h > 0, aim, ready, off: G.offWeapon, air: p.h > 0 ? p.vh : null, dash: p.dashT > 0 });
      if (G.shield) drawShield(p.x, GROUND - 50 - p.h);
    }
    if (hasBig('orbit') && !p.dead) drawOrbs();
    if (G.cut) {
      const bo = cutBoss(G.cut.t);
      if (bo) {
        const jig = bo.roar ? Math.round(rnd(-1, 1)) * 8 : 0;
        if (art) drawCast(CAST.mob('gopher', bo.roar ? 4 + ((G.tick >> 2) & 3) : 0, null, 4), W / 2 + jig, bo.y);
        else drawSpr(GOPHER[bo.roar ? 1 : 0], W / 2 + jig, bo.y, PX * 6);
      }
    }
    if (art) { ctx = screen; PAINT.end(ctx); }
    G.rings.forEach(drawRing);

    drawParts();
    G.flashes.forEach(drawFlashCore);
    drawBloom();
    ctx.globalAlpha = 1;
    if (G.boss && G.boss.type === 'lights') { // Mestre das Luzes: tudo às escuras menos ele
      const b = G.boss;
      drawDarkness(b);
      drawRays(b); // os lasers do teto passam por trás dele
      if (b.dark > 0) {
        drawLights(b); // o holofote mostra-o por inteiro
        G.shots.forEach(drawShot); // os teus tiros veem-se, mas não iluminam
        G.beams.forEach(drawBeam);
        if (!p.dead && !(p.inv > 0 && (G.tick >> 2) % 2)) { // tu: só uma silhueta muito fraca (10%)
          ctx.globalAlpha = 0.1 * b.dark;
          drawHero(p.x, GROUND - p.h, hero, { facing: p.facing, walk: p.walk, moving: p.vx !== 0, aim, ready: true, off: G.offWeapon });
          ctx.globalAlpha = 1;
        }
      }
    }

    painted = false;
    drawTexts();
    ctx.restore();
  }

  /** Um fotograma de jogo: a cena do modo, e por cima o que é comum (HUD, cartas, pausa). */
  function drawPlay() {
    mode.draw();
    if (G.story && !G.pick && !G.ask) G.story.voice.draw();
    if (G.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${G.flash / 25})`; ctx.fillRect(0, 0, W, H); }
    if (!mode.ownHud) drawHud();
    if (!mode.ownHud && G.banner && G.banner.t > 0) {
      ctx.globalAlpha = clamp(G.banner.t / 30, 0, 1);
      text(G.banner.text, W / 2, 220, 8, '#67e8f9', 'center', '#1e1240');
      if (living() && G.banner.text === `NÍVEL ${G.level}`) text(PAINT.seasonName(G.level), W / 2, 300, 3, '#fde68a', 'center', '#1e1240');
      ctx.globalAlpha = 1;
    }
    if (G.boss) drawBossBar(G.boss);
    if (G.cut) drawCut();
    else if (mode.cave && G.hints.length && !G.pick) drawHint(G.hints[0].l1, G.hints[0].l2, clamp(G.hints[0].t / 40, 0, 1));
    if (G.pick && !G.cut && !G.paused) drawPick();
    if (G.ask) G.ask.draw();
    if (G.paused) drawPause();
  }

  function drawBossBar(b) {
    const bx = 240;
    const bw = W - 480;
    const by = H - 26; // em baixo, para não tapar as etiquetas do topo
    const ptero = b.type === 'ptero';
    const lights = b.type === 'lights';
    const C = ptero ? ['#c4b5fd', '#2e1065', '#8b5cf6', '#ddd6fe'] : lights ? ['#fde047', '#422006', '#eab308', '#fef9c3'] : ['#a3e635', '#14532d', '#22c55e', '#bbf7d0'];
    text(`${BOSS_NAMES[b.type]}${b.mul > 1 ? ' ×' + b.mul : ''}`, bx, by - 24, 3, C[0], 'left');
    ctx.fillStyle = '#0b0f0a';
    ctx.fillRect(bx - PX, by - PX, bw + 2 * PX, 5 * PX);
    ctx.fillStyle = C[1];
    ctx.fillRect(bx, by, bw, 3 * PX);
    const k = Math.min(b.hp, b.shown) / b.max;
    ctx.fillStyle = b.hp <= b.max * 0.33 ? ((G.tick >> 3) & 1 ? '#ef4444' : '#f97316') : C[2];
    ctx.fillRect(bx, by, Math.round((bw * k) / PX) * PX, 3 * PX);
    ctx.fillStyle = C[3];
    ctx.fillRect(bx, by, Math.round((bw * k) / PX) * PX, PX);
    if (lights) {
      ctx.fillStyle = '#fde047'; // marcas do ataque especial (66% e 33%)
      for (const m of [0.66, 0.33]) ctx.fillRect(bx + Math.round((bw * m) / PX) * PX, by - PX, PX, 5 * PX);
    } else if (!ptero) {
      ctx.fillStyle = '#7f1d1d'; // marcas dos reforços (a cada 10%)
      for (let i = 1; i < 10; i++) ctx.fillRect(bx + Math.round((bw * i) / 10 / PX) * PX, by + 2 * PX, PX, PX);
      ctx.fillStyle = '#fde047'; // marcas dos saltos (66% e 33%)
      for (const m of [0.66, 0.33]) ctx.fillRect(bx + Math.round((bw * m) / PX) * PX, by - PX, PX, 5 * PX);
    }
    if (b.state === 'jump' || b.state === 'enter') text('INVENCÍVEL', bx + bw, by - 20, 2, '#93c5fd', 'right');
    else text(`${Math.ceil(b.hp)}/${b.max}`, bx + bw, by - 20, 2, '#bbf7d0', 'right');
  }

  function drawHud() {
    ctx.fillStyle = 'rgba(5,4,12,.8)';
    ctx.fillRect(0, 0, W, 48);
    ctx.fillStyle = '#2d2350';
    ctx.fillRect(0, 48, W, PX);
    const left = touchOn ? 72 : 24;
    text(String(G.score).padStart(6, '0'), left, 12, 4, '#fde047');
    text(`RECORDE ${Math.max(G.best, G.score)}`, left + 176, 18, 2, '#94a3b8');
    text(`NÍVEL ${G.level}`, W / 2, 12, 4, '#67e8f9', 'center');
    const pct = Math.round((G.speedMul - 1) * 100);
    const blink = G.speedBlink > 0 && (G.speedBlink >> 3) % 2;
    text(`VELOCIDADE +${pct}%`, W / 2 + 112, 18, 2, blink ? '#ffffff' : '#f472b6');
    // vidas: cabecinhas do herói em pixel art
    const c = G.run.look().color;
    const n = Math.min(G.lives, 8);
    const right = W - (touchOn ? 112 : 36);
    for (let i = 0; i < n; i++) {
      const gx = snap(right - i * 32);
      ctx.fillStyle = DARK;
      ctx.fillRect((gx - 2) * PX, 2 * PX, 5 * PX, 5 * PX);
      ctx.fillStyle = c;
      for (let k = -1; k <= 1; k++) { dot(gx + k, 1); dot(gx + k, 7); dot(gx - 3, 3 + k + 1); dot(gx + 3, 3 + k + 1); }
      dot(gx - 2, 2); dot(gx + 2, 2); dot(gx - 2, 6); dot(gx + 2, 6);
    }
    if (G.lives > 8) text(`×${G.lives}`, right - 8 * 32 + 8, 18, 2, c, 'right');

    // progresso do nível (mortes que faltam) numa barra fina por baixo
    const pr = mode.progress();
    const k = clamp(pr.k, 0, 1);
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(0, 48, Math.round((W * k) / PX) * PX, PX);
    if (pr.label) text(pr.label, W / 2, 58, 2, '#67e8f9', 'center');
    // os modificadores que já temos só aparecem na pausa
    if (G.shield === false && modN('shield')) text('ESCUDO A CARREGAR', W - (touchOn ? 112 : 36), 58, 2, '#475569', 'right');
  }

  /** Etiquetas curtas dos modificadores (HUD e pausa). */
  function modTags() {
    const out = G.devRun ? [['DEV', '#a3e635']] : [];
    const short = { speed: 'VEL', multi: 'PROJ', regen: 'REGEN', rate: 'RITMO', pierce: 'PERF', fat: 'GORDAS', shield: 'ESCUDO', frost: 'GELO', dmg: 'DANO' };
    for (const k in MODS) if (modN(k)) out.push([`${short[k]}${modN(k) > 1 ? ' ×' + modN(k) : ''}`, MODS[k].color]);
    for (const k in BIGS) if (hasBig(k)) out.push([BIGS[k].tag, BIGS[k].color]);
    if (G.ante) out.push(['PARADA ×1,5', '#f97316']);
    if (G.mon.speed) out.push([`MONSTROS VEL +${Math.round(G.mon.speed * 100)}%`, '#f43f5e']);
    if (G.mon.hp) out.push([`MONSTROS VIDA +${Math.round(G.mon.hp * 100)}%`, '#f43f5e']);
    if (G.mon.dmg) out.push([`MONSTROS DANO ×${1 + G.mon.dmg}`, '#f43f5e']);
    return out;
  }

  function downHintLines() {
    return ['DISPARA PARA BAIXO COM M OU ↓', touchOn ? 'TELEMÓVEL: PUXA O JOYSTICK DA DIREITA PARA BAIXO' : 'COMANDO XBOX: A OU ↓ NO D-PAD'];
  }
  function drawHint(l1, l2, a) {
    ctx.globalAlpha = a * (0.75 + 0.25 * Math.sin(G.tick * 0.15));
    text(l1, W / 2, 130, 4, '#fde047', 'center', '#1e1240');
    text(l2, W / 2, 168, 2, '#e2e8f0', 'center');
    ctx.globalAlpha = 1;
  }
  /** Cena: barras de cinema, o gopher ruge e aparece a instrução de disparar para baixo. */
  function drawCut() {
    const t = G.cut.t;
    const bar = Math.round(clamp(t / 30, 0, 1) * 64);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    if (t >= 150 && t < 230) {
      const k = clamp((t - 150) / 10, 0, 1);
      ctx.globalAlpha = k;
      titleText('GRRRAAAWR!', W / 2 + Math.round(rnd(-1, 1)) * 6, 120, 10, '#fde047', '#f97316');
      ctx.globalAlpha = 1;
    }
    if (t >= 230) {
      const k = clamp((t - 230) / 20, 0, 1);
      ctx.globalAlpha = k;
      text('NOVO MONSTRO: GOPHER ESCAVADOR', W / 2, 236, 3, '#f59e0b', 'center');
      text('ESCAVA POR BAIXO DO CHÃO E SAI COM AS GARRAS', W / 2, 268, 2, '#e2e8f0', 'center');
      ctx.globalAlpha = 1;
      drawHint(...downHintLines(), k);
    }
    text(touchOn ? 'TOCA PARA SALTAR' : 'ENTER / A PARA SALTAR', W - 24, H - 40, 2, '#64748b', 'right', null);
  }

  function drawPick() {
    const pk = G.pick;
    ctx.fillStyle = `rgba(4,4,11,${0.985 * clamp(pk.t / 12, 0, 1)})`; // quase opaco: o jogo atrás não distrai
    ctx.fillRect(0, 0, W, H);
    if (G.story) G.story.motifs.draw();
    text(pk.big ? '★ ESCOLHE UM GRANDE ★' : 'ESCOLHE UM', W / 2, 110, 5, pk.big ? '#fde047' : '#f8fafc', 'center', null);
    const n = pk.cards.length;
    pk.cards.forEach((c, i) => {
      const b = pickCard(i, n);
      const info = c.big ? BIGS[c.k] : MODS[c.k];
      const sel = pk.row === 0 && i === pk.sel;
      const mid = b.x + b.w / 2;
      pbox(b, sel ? '#14213d' : '#0b0d1c', sel ? info.color : '#1b2036');
      text(info.name, mid, b.y + 44, 3, info.color, 'center', null);
      info.desc.forEach((l, j) => text(l, mid, b.y + 112 + j * 28, 2, sel ? '#e2e8f0' : '#94a3b8', 'center', null));
      if (c.k === 'dual') text(WEAPONS[c.weapon].name, mid, b.y + 220, 2, HEROES.find((h) => h.weapon === c.weapon).color, 'center', null);
      if (c.big) return;
      // quantos já temos, o que esta carta junta (a piscar na escolhida) e os que ainda cabem
      const have = modN(c.k);
      const x0 = snap(mid) - Math.floor((info.max * 5 - 2) / 2);
      for (let q = 0; q < info.max; q++) {
        const next = q === have && (!sel || (G.tick >> 4) & 1);
        ctx.fillStyle = q < have || next ? info.color : '#262c47';
        ctx.globalAlpha = q === have && !sel ? 0.45 : 1;
        ctx.fillRect((x0 + q * 5) * PX, b.y + b.h - 44, 3 * PX, 3 * PX);
      }
      ctx.globalAlpha = 1;
    });
    const btns = pickButtons(pk);
    btns.forEach((b, i) => {
      const on = pk.row === 1 && i === pk.bsel;
      const ante = b.k === 'ante';
      pbox(b, on ? (ante ? '#7c2d12' : '#4c0519') : '#0b0d1c', on ? (ante ? '#fde047' : '#fda4af') : '#1b2036');
      text(ante ? 'AUMENTAR A PARADA!' : 'REROLL', b.x + b.w / 2, b.y + 18, 3, ante ? (on ? '#fde047' : '#fb923c') : on ? '#fecdd3' : '#fb7185', 'center', null);
    });
    // uma só linha por baixo: o que o reroll acabou de fazer, o que faz o botão escolhido ou as teclas
    const cur = pk.row === 1 ? btns[pk.bsel].k : null;
    if (pk.buff && pk.buff.t > 0) {
      ctx.globalAlpha = clamp(pk.buff.t / 30, 0, 1);
      text(pk.buff.text, W / 2, 640, 3, '#f43f5e', 'center', null);
      ctx.globalAlpha = 1;
    } else if (cur === 'ante') text(mode.anteText, W / 2, 644, 2, '#fdba74', 'center', null);
    else if (cur) text(`CARTAS NOVAS, MAS OS MONSTROS FICAM MAIS FORTES${G.rerolls ? ' · CADA VEZ PIOR' : ''}`, W / 2, 644, 2, '#fda4af', 'center', null);
    else text(touchOn ? 'TOCA NUMA CARTA OU NO REROLL' : usingPad ? '◀ ▶ ESCOLHE · A CONFIRMA · ↓ REROLL' : '←/→ ESCOLHE · ENTER CONFIRMA · ↓ REROLL', W / 2, 644, 2, '#475569', 'center', null);
  }

  function drawPause() {
    const help = !mode.cave ? mode.help(touchOn) : touchOn
      ? ['ARRASTA O DEDO À ESQUERDA PARA ANDAR · À DIREITA PARA APONTAR E DISPARAR']
      : ['TECLADO: A/D ANDA · SETAS DISPARAM (↑ ← →) · OU W/ESPAÇO, J, L',
        'COMANDO XBOX: ANALÓGICO ANDA · Y OU A PARA CIMA · X OU LB À ESQUERDA · B OU RB À DIREITA'];
    ctx.fillStyle = 'rgba(3,3,8,.75)';
    ctx.fillRect(0, 0, W, H);
    titleText('PAUSA', W / 2, 220, 10, '#fde047', '#f59e0b');
    text(`V${VERSION}`, W - 16, 64, 2, '#64748b', 'right');
    button(BTN_RESUME, 'CONTINUAR', true);
    button(BTN_QUIT, 'SAIR PARA O INÍCIO', false);
    text('ESC / P / MENU (☰) PARA CONTINUAR', W / 2, 500, 2, '#94a3b8', 'center');
    help.forEach((l, i) => text(l, W / 2, 636 + i * 24, 2, '#94a3b8', 'center'));
    const tags = modTags();
    if (tags.length) {
      text('MODIFICADORES', W / 2, 550, 2, '#64748b', 'center');
      const line = tags.map((t) => t[0]).join(' · ');
      text(line, W / 2, 576, 2, '#e2e8f0', 'center');
    }
  }

  function drawDev() {
    const d = G.dev;
    ctx.fillStyle = 'rgba(3,3,8,.88)';
    ctx.fillRect(0, 0, W, H);
    titleText('MODO DEV', W / 2, 90, 8, '#a3e635', '#16a34a');
    const story = devMode(d).levels ? devMode(d) : null;
    text(story && story.id === 'flush' ? 'O 1 COMEÇA PELA CENA DO ROUBO · OS OUTROS VÃO DIRETOS AO ANDAR' : story ? 'COMEÇA LOGO A SEGUIR AO NÍVEL ANTERIOR (COR, ARMA E MODIFICADORES AO CALHAS)' : 'OS MODIFICADORES SÃO ESCOLHIDOS AO CALHAS (UM POR NÍVEL ANTERIOR)', W / 2, 176, 2, '#94a3b8', 'center');
    const vals = {
      mode: ['MODO', MODES[DEV_MODES[d.mode].id].name.toUpperCase()],
      level: story ? [story.id === 'flush' ? 'ANDAR' : 'NÍVEL DA HISTÓRIA', story.levelName(d.level)] : ['NÍVEL INICIAL', String(d.level)],
      ante: ['PARADA AUMENTADA', story ? '-' : d.ante ? 'SIM' : 'NÃO'],
      boss: ['CHEFE', story ? '-' : !devMode(d).cave ? 'SÓ NA GRUTA' : DEV_BOSSES[d.boss]],
      play: ['JOGAR', ''],
    };
    DEV_ROWS.forEach((r, i) => {
      const b = devRowBox(i);
      const sel = i === d.row;
      pbox(b, sel ? '#14321a' : '#0f1228', sel ? '#a3e635' : '#334155');
      const [label, val] = vals[r];
      if (r === 'play') { text(label, b.x + b.w / 2, b.y + 20, 3, sel ? '#ecfccb' : '#a3e635', 'center'); return; }
      text(label, b.x + 24, b.y + 20, 3, '#e2e8f0');
      text(`◀ ${val} ▶`, b.x + b.w - 24, b.y + 20, 3, sel ? '#fde047' : '#cbd5e1', 'right');
    });
    button(BTN_DEV_EXIT, 'SAIR', false);
    text(touchOn ? 'TOCA NO LADO ESQUERDO OU DIREITO DE UMA LINHA PARA MUDAR' : '↑/↓ ESCOLHE · ←/→ MUDA · ENTER CONFIRMA · ESC SAI', W / 2, 632, 2, '#64748b', 'center');
    text('O RECORDE NÃO É GUARDADO EM MODO DEV', W / 2, 660, 2, '#64748b', 'center');
  }

  /** Menu inicial: a Gruta HD por trás, os botões e a versão. Mais nada. */
  function drawTitle() {
    drawWorld();
    const t = G.tick;
    text(`V${VERSION}`, W - 16, 16, 2, '#e2e8f0', 'right');
    painted = true; // os heróis da Gruta HD
    HEROES.forEach((h, i) => {
      const b = heroCard(i);
      const sel = i === G.hero;
      pbox(b, sel ? '#0b3b4a' : '#0f1228', sel ? h.color : '#334155');
      const aim = sel ? ['up', 'right', null][((t / 50) | 0) % 3] : null;
      drawHero(b.x + b.w / 2 - 4, b.y + 120, h, { facing: 1, walk: t * 0.1, moving: sel && !aim, aim });
      text(h.name, b.x + b.w / 2, b.y + b.h - 26, 2, sel ? h.color : '#cbd5e1', 'center');
    });
    painted = false;
    MODE_BTNS.forEach((b, i) => button(b, locked(b.id) ? '???' : b.label, i === G.modeSel));
  }

  function drawOver() {
    drawPlay();
    const a = clamp(G.overT / 40, 0, 1);
    ctx.fillStyle = `rgba(3,3,8,${0.75 * a})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = a;
    titleText('FIM DE JOGO', W / 2, 200, 10, '#a5f3fc', '#8b5cf6');
    text(`${G.score} PONTOS`, W / 2, 316, 6, '#fde047', 'center');
    text(G.newBest ? '♥ NOVO RECORDE! ♥' : `RECORDE: ${G.best}`, W / 2, 384, 3, G.newBest ? '#4ade80' : '#94a3b8', 'center');
    text(`CHEGASTE AO NÍVEL ${G.level}`, W / 2, 428, 2, '#cbd5e1', 'center');
    if (G.overT >= 50) {
      button(BTN_AGAIN, 'JOGAR OUTRA VEZ', true);
      button(BTN_MENU, 'MUDAR DE HERÓI', false);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    if (G.scene === 'title') { drawTitle(); if (G.dev) drawDev(); }
    else if (G.scene === 'play') drawPlay();
    else drawOver();
  }

  // ==================================================================== ciclo (60 passos lógicos/s)
  const kit = {
    G, W, H, PX, HEROES, WEAPONS, scaleHp, BOOM_SPEED, RICO_RANGE, ricochet, MONSTERS, FLYER_COLS, FLYER_R, BEAM_HALF, ctx,
    clamp, rnd, pick, shuffle: window.GRUTA_CORE.shuffle, snap, held, pressed, isTouch: () => touchOn, isPad: () => usingPad,
    sfx, rumble, burst, flashAt, popText, addScore, gainLife, countKill, killPlayer, respawn, startClear, openPick, tickRun, tickScreen, weaponFx,
    dot, glow, text, drawPips, drawFlyer, drawGopher, drawHero, drawShield, drawBolt, drawShot, drawBeam, drawRing, drawFlashCore,
    drawParts, drawTexts, bloomShots, shakeScreen, drawWorld, titleText, textCanvas, toTitle, endFlush, MODES, enterMode, nextLevel, randomCard, later, button, hit, clicks,
    vec, mouse, music, modTags, padAim: () => padVec.fire, touchAim: () => touch.vec.fire,
    steer: () => ({ stick: stickY, touchY: touch.y }),
  };
  for (const make of Object.values(window.GRUTA_MODES)) { const m = make(kit); MODES[m.id] = m; }
  G.modeSel = Math.max(0, MODE_BTNS.findIndex((b) => b.id === store.get('mode', 'cave')));

  initTouch();
  let last = performance.now();
  let acc = 0;
  const STEP = 1000 / 60;
  function frame(now) {
    acc += Math.min(200, now - last);
    last = now;
    let n = 0;
    while (acc >= STEP) {
      step();
      acc -= STEP;
      if (++n >= 4) { acc = 0; break; }
    }
    syncTouch();
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__GRUTA = { G, MODES, enterMode };
})();
