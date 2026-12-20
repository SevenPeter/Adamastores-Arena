// Gruta dos Adamastores: atirador de caverna para 1 jogador, em pixel art.
//
// Anda-se só para a esquerda e para a direita e dispara-se para cima ou para os lados.
// Do teto descem criaturas voadoras que largam raios (a Medusa Elétrica dispara na diagonal);
// das grutas laterais saem rastejantes que correm até nós. Um tiro mata qualquer monstro.
// Teclado, comando Xbox e ecrã tátil.
//
// Pixel art: o jogo pensa em 1280x720, mas tudo é desenhado numa grelha de 320x180
// (cada "pixel" da arte = 4x4 pixels do ecrã). Só o brilho (bloom) dos tiros é suave.

(() => {
  'use strict';

  // ==================================================================== constantes
  const W = 1280;
  const H = 720;
  const PX = 4; // tamanho de um pixel da arte
  const GROUND = 640;
  const MIN_X = 120;
  const MAX_X = W - 120;
  const LIVES = 3;
  const EXTRA_LIFE = 20000;
  const LEVEL_STEP = 10000;
  const FLYER_FLOOR = 430; // os voadores nunca descem abaixo disto (nunca nos tocam)
  const SPEED_EVERY = 20 * 60; // a cada 20 s de jogo os monstros ficam 1% mais rápidos
  const DARK = '#0d0f1a';

  const MONSTERS = {
    big: { name: 'Trovejante Grande', points: 115 },
    small: { name: 'Faísca Pequena', points: 165 },
    medusa: { name: 'Medusa Elétrica', points: 250 },
    runner: { name: 'Rastejante', points: 200 },
  };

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
  const WEAPONS = {
    blaster: { name: 'Pistola de Raios', desc: 'Normal: um tiro rápido de cada vez', cool: 13, len: 5 },
    shotgun: { name: 'Caçadeira', desc: '5 balas em arco, mas dispara mais devagar', cool: 36, len: 7 },
    boomerang: { name: 'Bumerangue', desc: 'Voa muito rápido até ao fim da gruta, atravessa monstros e volta à mão', cool: 30, len: 2, max: 2 },
    laser: { name: 'Laser da Justiça', desc: 'Raios a direito e na diagonal que atravessam tudo até ao fim da gruta', cool: 34, len: 5 },
    missile: { name: 'Mísseis Teleguiados', desc: 'Lentos, mas vão atrás do monstro mais perto', cool: 24, len: 6 },
  };
  const weaponOf = (hero) => WEAPONS[hero.weapon];
  const BOOM_SPEED = 28; // bumerangue: px por passo (antes 21, a travar)
  const BEAM_HALF = 7.5; // laser: meia largura extra de acerto (antes 6, +25%)

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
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
  };
  function sfx(name) {
    if (!ac || ac.state !== 'running') return;
    const [f0, f1, dur, type, vol] = SOUNDS[name];
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // ==================================================================== entrada
  // Ações: left, right, up (disparar para cima), fl (disparar à esquerda), fr (disparar à direita),
  // ok (confirmar), back, pause.
  const KEYMAP = {
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    up: ['KeyW', 'ArrowUp', 'Space', 'KeyI', 'KeyK'],
    fl: ['KeyJ', 'KeyQ'],
    fr: ['KeyL', 'KeyE'],
    ok: ['Enter', 'NumpadEnter', 'Space'],
    back: ['Escape', 'Backspace'],
    pause: ['Escape', 'KeyP'],
  };
  const ACTIONS = Object.keys(KEYMAP);
  const keys = {};
  let tapped = new Set();
  addEventListener('keydown', (e) => {
    if (!e.repeat) tapped.add(e.code);
    keys[e.code] = true;
    ensureAudio();
    if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Backspace') e.preventDefault();
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  /** Estado do ecrã tátil (preenchido pelos botões HTML). */
  const touch = { held: new Set(), tapped: new Set() };

  let cur = {};
  let prev = {};
  let lastPads = [];
  let usingPad = false;

  function poll() {
    const s = {};
    const tapNow = tapped;
    tapped = new Set();
    for (const a of ACTIONS) s[a] = KEYMAP[a].some((k) => keys[k] || tapNow.has(k));
    // Comandos (mapeamento "standard" do Xbox: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu)
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    lastPads = pads.filter((p) => p && p.connected);
    for (const gp of lastPads) {
      const btn = (i) => { const b = gp.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };
      const ax = gp.axes[0] || 0;
      if (ax < -0.4 || btn(14)) s.left = true;
      if (ax > 0.4 || btn(15)) s.right = true;
      if (btn(3) || btn(0) || btn(12)) s.up = true;
      if (btn(2) || btn(4) || btn(6)) s.fl = true;
      if (btn(1) || btn(5) || btn(7)) s.fr = true;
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

  function rumble(strength, ms) {
    for (const gp of lastPads) {
      try { gp.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength }); } catch (e) { /* sem vibração */ }
    }
    if (touchOn) navigator.vibrate?.(Math.min(ms, 120));
  }

  // ==================================================================== canvas
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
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
  function initTouch() {
    touchRoot = el('div', 'touch-ui', document.body);
    const move = el('div', 'tgroup tmove', touchRoot);
    touchButton(move, 'left', '◀', 'ANDAR');
    touchButton(move, 'right', '▶', 'ANDAR');
    const fire = el('div', 'tgroup tfire', touchRoot);
    touchButton(fire, 'up', '▲', 'FOGO', 'f-up');
    touchButton(fire, 'fl', '◀', 'FOGO', 'f-left');
    touchButton(fire, 'fr', '▶', 'FOGO', 'f-right');
    touchButton(touchRoot, 'pause', 'II', '', 'tpause');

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
    document.addEventListener('visibilitychange', () => { releaseTouch(); if (document.hidden && G.scene === 'play') G.paused = true; });
    setTouch(touchOn, false);
  }
  function syncTouch() {
    const show = touchOn && G.scene === 'play' && !G.paused;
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
    best: +store.get('best', 0) || 0,
    paused: false,
  };

  function newGame() {
    Object.assign(G, {
      scene: 'play',
      paused: false,
      score: 0,
      lives: LIVES,
      nextLife: EXTRA_LIFE,
      level: 1,
      playT: 0,
      speedMul: 1,
      speedBlink: 0,
      player: { x: W / 2, facing: 1, walk: 0, vx: 0, cool: 0, aim: null, aimT: 0, inv: 120, dead: false },
      shots: [],
      beams: [],
      bolts: [],
      flyers: [],
      runners: [],
      parts: [],
      texts: [],
      flashes: [],
      deathT: 0,
      flyerT: 60,
      runnerT: 240,
      banner: { text: 'NÍVEL 1', t: 120 },
      shake: 0,
      flash: 0,
      overT: 0,
      newBest: false,
    });
  }

  // Dificuldade: sobe a cada 10 000 pontos (mais monstros, mais tiros).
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
    G.score += n;
    popText(x, y, `+${n}`);
    while (G.score >= G.nextLife) {
      G.nextLife += EXTRA_LIFE;
      G.lives++;
      sfx('life');
      popText(G.player.x, GROUND - 130, 'VIDA EXTRA!', '#4ade80');
    }
    const lvl = 1 + Math.floor(G.score / LEVEL_STEP);
    if (lvl > G.level) {
      G.level = lvl;
      G.banner = { text: `NÍVEL ${lvl}`, t: 120 };
      sfx('level');
    }
  }

  // ==================================================================== monstros
  const FLYER_R = { big: 34, small: 20, medusa: 24 };

  function spawnFlyer() {
    const d = diff();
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
    });
  }

  function flyerShoot(f, d) {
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

  function updateFlyer(f) {
    const d = diff();
    const m = G.speedMul;
    const sp = f.speed * m;
    f.t++;
    f.ph += sp;
    if (f.phase === 'enter') {
      f.y += 2.5 * sp;
      f.x = f.baseX + Math.sin(f.t * 0.04) * 30;
      if (f.y >= f.cruise) { f.phase = 'fly'; f.baseY = f.cruise; f.baseX = f.x; }
      return;
    }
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

    // Disparo para baixo
    if (--f.shootT <= 0 && !G.player.dead) {
      f.shootT = rnd(0.6, 1.4) * d.shootEvery * (f.kind === 'small' ? 0.85 : f.kind === 'medusa' ? 1.3 : 1);
      flyerShoot(f, d);
    }
  }

  function spawnRunner() {
    const side = Math.random() < 0.5 ? -1 : 1; // -1 = gruta da esquerda
    G.runners.push({ x: side < 0 ? 20 : W - 20, dir: -side, speed: 2.5 * rnd(0.85, 1.15), walk: 0, emerge: 30, turnT: 0 });
  }

  function updateRunner(r) {
    const sp = r.speed * G.speedMul;
    r.walk += 0.06 + sp * 0.02;
    if (r.emerge > 0) { r.emerge--; r.x += r.dir * 0.8; return; }
    const want = Math.sign(G.player.x - r.x) || r.dir;
    if (want !== r.dir) { // demora um pouco a virar
      if (++r.turnT > 14) { r.dir = want; r.turnT = 0; }
    } else r.turnT = 0;
    r.x += r.dir * sp * (r.turnT ? 0.3 : 1);
  }

  // ==================================================================== jogador
  /** Ponta da arma (onde nascem os tiros) para a direção dada. */
  function muzzle(dir) {
    const p = G.player;
    const len = weaponOf(HEROES[G.hero]).len;
    if (dir === 'up') return { x: p.x + p.facing * 4 * PX + PX / 2, y: GROUND - (22 + len) * PX, a: -Math.PI / 2 };
    const s = dir === 'left' ? -1 : 1;
    return { x: p.x + s * (7 + len) * PX, y: GROUND - 15 * PX + PX / 2, a: s < 0 ? Math.PI : 0 };
  }

  const boomsOut = () => G.shots.filter((s) => s.type === 'boom').length;

  function fire(dir) {
    const p = G.player;
    const hero = HEROES[G.hero];
    const wpn = weaponOf(hero);
    if (hero.weapon === 'boomerang' && boomsOut() >= wpn.max) return;
    p.cool = wpn.cool;
    p.aim = dir;
    p.aimT = Math.max(14, Math.min(wpn.cool, 24));
    if (dir !== 'up') p.facing = dir === 'left' ? -1 : 1;
    const m = muzzle(dir);
    const ux = Math.cos(m.a);
    const uy = Math.sin(m.a);
    let flash = 120;
    switch (hero.weapon) {
      case 'blaster': // normal: um tiro rápido
        G.shots.push({ type: 'bolt', x: m.x + ux * 8, y: m.y + uy * 8, vx: ux * 16, vy: uy * 16 });
        sfx('shoot');
        break;
      case 'shotgun': // 5 balas em arco (de -24° a +24°)
        for (let k = -2; k <= 2; k++) {
          const a = m.a + k * 0.21;
          const v = rnd(12.5, 14);
          G.shots.push({ type: 'pellet', x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 46 });
        }
        flash = 170;
        sfx('shotgun');
        rumble(0.25, 60);
        break;
      case 'boomerang': // voa muito rápido até ao fim da gruta e volta à mão; atravessa monstros
        G.shots.push({ type: 'boom', x: m.x, y: m.y, vx: ux * BOOM_SPEED, vy: uy * BOOM_SPEED, back: false, spin: 0, hit: new Set(), t: 0 });
        flash = 80;
        sfx('boom');
        break;
      case 'laser': { // raios instantâneos de uma ponta à outra: a direito e na diagonal
        const angles = dir === 'up' ? [m.a, -Math.PI * 0.75, -Math.PI * 0.25] : [m.a, ux > 0 ? -Math.PI * 0.25 : -Math.PI * 0.75];
        for (const a of angles) G.beams.push({ a, x: m.x, y: m.y, t: 12, max: 12 });
        flash = 160;
        sfx('laser');
        rumble(0.2, 80);
        break;
      }
      case 'missile': // míssil teleguiado
        G.shots.push({ type: 'missile', x: m.x, y: m.y, a: m.a, v: 5, life: 130, front: [ux, uy] });
        sfx('missile');
        break;
    }
    flashAt(m.x, m.y, hero.color, flash, 9);
  }

  function killPlayer() {
    const p = G.player;
    if (p.dead || p.inv > 0) return;
    p.dead = true;
    G.deathT = 110;
    G.shake = 22;
    G.flash = 10;
    sfx('die');
    rumble(1, 400);
    const c = HEROES[G.hero].color;
    burst(p.x, GROUND - 50, [c, '#f8fafc', '#fde047'], 40, 8);
    flashAt(p.x, GROUND - 50, c, 260, 14);
    // pedaços do stickman a voar
    for (let i = 0; i < 6; i++) {
      G.parts.push({ x: p.x + rnd(-10, 10), y: GROUND - rnd(20, 80), vx: rnd(-6, 6), vy: rnd(-10, -4), life: 80, color: c, limb: 4, rot: rnd(0, 6), vr: rnd(-0.3, 0.3), g: 0.4 });
    }
  }

  function respawn() {
    const p = G.player;
    G.lives--;
    if (G.lives <= 0) {
      G.scene = 'over';
      G.overT = 0;
      if (G.score > G.best) { G.best = G.score; G.newBest = true; store.set('best', G.best); }
      return;
    }
    // limpa os perigos imediatos e recomeça no meio
    G.bolts = [];
    G.runners = [];
    G.runnerT = 200;
    Object.assign(p, { x: W / 2, dead: false, inv: 120, cool: 0, aim: null, vx: 0 });
  }

  // ==================================================================== tiros do jogador
  function killFlyer(f) {
    f.dead = true;
    addScore(MONSTERS[f.kind].points, f.x, f.y - 30);
    const cols = f.kind === 'small' ? ['#fde047', '#f0abfc', '#fff'] : f.kind === 'medusa' ? ['#34d399', '#a7f3d0', '#fff'] : ['#67e8f9', '#a78bfa', '#fff'];
    burst(f.x, f.y, cols, f.kind === 'small' ? 18 : 28);
    flashAt(f.x, f.y, cols[0], f.kind === 'small' ? 120 : 170, 10);
    sfx(f.kind === 'small' ? 'pop' : 'popBig');
    rumble(0.3, 80);
  }
  function killRunner(r) {
    r.dead = true;
    addScore(MONSTERS.runner.points, r.x, GROUND - 80);
    burst(r.x, GROUND - 25, ['#f97316', '#dc2626', '#fde68a'], 22);
    flashAt(r.x, GROUND - 25, '#f97316', 150, 10);
    sfx('runner');
    rumble(0.35, 90);
  }
  function cancelBolt(b) {
    b.dead = true;
    burst(b.x, b.y, [b.color, '#fff'], 6, 3);
    flashAt(b.x, b.y, b.color, 70, 6);
    sfx('clink');
  }
  const hitsFlyer = (x, y, f) => Math.abs(x - f.x) <= f.r && Math.abs(y - f.y) <= f.r * 0.8;
  const hitsRunner = (x, y, r) => Math.abs(x - r.x) <= 30 && y > GROUND - 64;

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
    for (const f of G.flyers) if (!f.dead && f.phase !== 'enter') consider(f.x, f.y, { x: f.x, y: f.y });
    for (const r of G.runners) if (!r.dead) consider(r.x, GROUND - 30, { x: r.x, y: GROUND - 30 });
    return best;
  }

  function moveShot(sh, p) {
    if (sh.type === 'boom') {
      sh.t++;
      sh.spin += 0.45;
      if (!sh.back) { // vai a direito até ao teto ou à parede e depois volta
        if (sh.y <= 64 || sh.x <= 28 || sh.x >= W - 28) { sh.back = true; sh.vx *= 0.25; sh.vy *= 0.25; }
      } else {
        if (p.dead) { sh.dead = true; return; }
        const hx = p.x + p.facing * 6 * PX;
        const hy = GROUND - 13 * PX;
        const dx = hx - sh.x;
        const dy = hy - sh.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(BOOM_SPEED + 2, Math.hypot(sh.vx, sh.vy) + 2.2);
        sh.vx = (dx / d) * sp;
        sh.vy = (dy / d) * sp;
        if (d < 26) { sh.dead = true; sfx('catch'); return; } // apanhado!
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
      sh.v = Math.min(11, sh.v + 0.25);
      sh.vx = Math.cos(sh.a) * sh.v;
      sh.vy = Math.sin(sh.a) * sh.v;
      if (G.tick % 2 === 0) G.parts.push({ x: sh.x - sh.vx * 1.5, y: sh.y - sh.vy * 1.5, vx: rnd(-0.4, 0.4), vy: rnd(-0.6, 0), life: 22, color: pick(['#94a3b8', '#64748b', '#f97316']), size: 1, g: -0.02 });
    }
    sh.x += sh.vx;
    sh.y += sh.vy;
    if (sh.life !== undefined && --sh.life <= 0) sh.dead = true;
    if (sh.y > GROUND - 2) { // bala no chão
      sh.dead = true;
      burst(sh.x, GROUND - 4, ['#fde68a', '#94a3b8'], 4, 2);
    }
    if (sh.y < -20 || sh.x < -20 || sh.x > W + 20) sh.dead = true;
  }

  function shotHits(sh) {
    const pierce = sh.type === 'boom';
    for (const f of G.flyers) {
      if (f.dead || (pierce && sh.hit.has(f)) || !hitsFlyer(sh.x, sh.y, f)) continue;
      killFlyer(f);
      if (!pierce) { sh.dead = true; if (sh.type === 'missile') flashAt(sh.x, sh.y, '#f97316', 140, 9); return; }
      sh.hit.add(f);
    }
    for (const r of G.runners) {
      if (r.dead || (pierce && sh.hit.has(r)) || !hitsRunner(sh.x, sh.y, r)) continue;
      killRunner(r);
      if (!pierce) { sh.dead = true; if (sh.type === 'missile') flashAt(sh.x, sh.y, '#f97316', 140, 9); return; }
      sh.hit.add(r);
    }
    // um tiro também desfaz um raio dos monstros (o bumerangue continua)
    for (const b of G.bolts) {
      if (b.dead || Math.abs(sh.x - b.x) >= 14 || Math.abs(sh.y - b.y) >= 22) continue;
      cancelBolt(b);
      if (!pierce) { sh.dead = true; return; }
    }
  }

  /** Laser: mata tudo ao longo do raio (a direito ou na diagonal). */
  function beamHits(bm) {
    const ux = Math.cos(bm.a);
    const uy = Math.sin(bm.a);
    // t = distância ao longo do raio; perp = distância ao raio
    const inBeam = (x, y, back, half) => {
      const dx = x - bm.x;
      const dy = y - bm.y;
      return dx * ux + dy * uy >= -back && Math.abs(dy * ux - dx * uy) <= half;
    };
    for (const f of G.flyers) if (!f.dead && inBeam(f.x, f.y, f.r, f.r * 0.7 + BEAM_HALF)) killFlyer(f);
    if (Math.abs(uy) < 0.9) for (const r of G.runners) if (!r.dead && inBeam(r.x, GROUND - 40, 30, 30)) killRunner(r);
    for (const b of G.bolts) if (!b.dead && inBeam(b.x, b.y, 12, BEAM_HALF * 2)) cancelBolt(b);
  }

  // ==================================================================== passo de jogo
  function updatePlay() {
    if (pressed('pause')) { G.paused = !G.paused; sfx('select'); return; }
    if (G.paused) {
      if (pressed('back') && !pressed('pause')) G.paused = false;
      if (clicks.length) {
        const c = clicks[clicks.length - 1];
        if (hit(c, BTN_RESUME)) G.paused = false;
        else if (hit(c, BTN_QUIT)) G.scene = 'title';
      }
      return;
    }

    const p = G.player;
    const d = diff();

    // --- velocidade dos monstros: +1% a cada 20 s
    G.playT++;
    const mul = 1 + 0.01 * Math.floor(G.playT / SPEED_EVERY);
    if (mul !== G.speedMul) { G.speedMul = mul; G.speedBlink = 90; }
    if (G.speedBlink > 0) G.speedBlink--;

    // --- jogador
    if (!p.dead) {
      const mv = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
      p.vx = mv * 5.4;
      p.x = clamp(p.x + p.vx, MIN_X, MAX_X);
      if (mv) { p.walk += 0.11; if (p.aimT <= 0) p.facing = mv; }
      if (p.cool > 0) p.cool--;
      if (p.aimT > 0) p.aimT--;
      if (p.inv > 0) p.inv--;
      if (p.cool <= 0) {
        // tocar dispara logo; manter carregado dispara em rajada
        if (held('up')) fire('up');
        else if (held('fl')) fire('left');
        else if (held('fr')) fire('right');
      }
    } else if (--G.deathT <= 0) {
      respawn();
      if (G.scene !== 'play') return;
    }

    // --- monstros
    if (--G.flyerT <= 0) {
      G.flyerT = d.flyerEvery * rnd(0.7, 1.3);
      if (G.flyers.length < d.maxFlyers) spawnFlyer();
    }
    if (--G.runnerT <= 0) {
      G.runnerT = d.runnerEvery * rnd(0.7, 1.4);
      if (!p.dead && G.runners.length < 2 + (G.level >> 1)) spawnRunner();
    }
    G.flyers.forEach(updateFlyer);
    G.runners.forEach(updateRunner);

    // --- tiros do jogador
    for (const sh of G.shots) moveShot(sh, p);
    for (const sh of G.shots) if (!sh.dead) shotHits(sh);
    for (const bm of G.beams) { bm.t--; if (bm.t > bm.max - 4) beamHits(bm); }
    G.beams = G.beams.filter((bm) => bm.t > 0);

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
      if (!p.dead && p.inv <= 0 && Math.abs(b.x - p.x) < 14 && b.y > GROUND - 92 && b.y < GROUND) {
        b.dead = true;
        killPlayer();
      }
    }

    // --- rastejantes tocam no jogador
    if (!p.dead && p.inv <= 0) {
      for (const r of G.runners) if (!r.dead && r.emerge <= 0 && Math.abs(r.x - p.x) < 30) { killPlayer(); break; }
    }

    updateFx();
    if (G.banner) G.banner.t--;
    if (G.shake > 0) G.shake--;
    if (G.flash > 0) G.flash--;

    const alive = (o) => !o.dead;
    G.shots = G.shots.filter(alive);
    G.bolts = G.bolts.filter(alive);
    G.flyers = G.flyers.filter(alive);
    G.runners = G.runners.filter(alive);
  }

  function updateFx() {
    for (const q of G.parts) {
      q.x += q.vx; q.y += q.vy; q.vy += q.g || 0; q.vx *= 0.98;
      if (q.limb) { q.rot += q.vr; if (q.y > GROUND - 3) { q.y = GROUND - 3; q.vy *= -0.35; q.vx *= 0.7; q.vr *= 0.7; } }
      q.life--;
    }
    for (const t of G.texts) { t.t--; t.y -= 0.7; }
    for (const f of G.flashes) f.t--;
    G.parts = G.parts.filter((q) => q.life > 0);
    G.texts = G.texts.filter((t) => t.t > 0);
    G.flashes = G.flashes.filter((f) => f.t > 0);
  }

  // ==================================================================== menus
  const BTN_PLAY = { x: 512, y: 596, w: 256, h: 60 };
  const BTN_RESUME = { x: 496, y: 340, w: 288, h: 56 };
  const BTN_QUIT = { x: 496, y: 412, w: 288, h: 56 };
  const BTN_AGAIN = { x: 340, y: 520, w: 288, h: 60 };
  const BTN_MENU = { x: 652, y: 520, w: 288, h: 60 };
  const heroCard = (i) => ({ x: 308 + i * 132, y: 336, w: 120, h: 148 });
  const hit = (c, b) => c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h;

  function updateTitle() {
    if (pressed('left') || pressed('fl')) { G.hero = (G.hero + HEROES.length - 1) % HEROES.length; sfx('select'); }
    if (pressed('right') || pressed('fr')) { G.hero = (G.hero + 1) % HEROES.length; sfx('select'); }
    let start = pressed('ok') || (pressed('up') && !keys.ArrowUp && !keys.KeyW);
    for (const c of clicks) {
      HEROES.forEach((h, i) => { if (hit(c, heroCard(i))) { G.hero = i; sfx('select'); } });
      if (hit(c, BTN_PLAY)) start = true;
    }
    if (start) { store.set('hero', G.hero); ensureAudio(); sfx('level'); newGame(); }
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
    '←': '00000 00100 01000 11111 01000 00100 00000', '→': '00000 00100 00010 11111 00010 00100 00000',
    '↑': '00100 01110 10101 00100 00100 00100 00000', '↓': '00000 00100 00100 00100 10101 01110 00100',
    '▲': '00000 00100 00100 01110 01110 11111 00000', '◀': '00010 00110 01110 11110 01110 00110 00010',
    '▶': '01000 01100 01110 01111 01110 01100 01000', '☰': '00000 11111 00000 11111 00000 11111 00000',
    '♥': '00000 01010 11111 11111 01110 00100 00000',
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
  const BAT_PAL = { p: '#5b21b6', c: '#67e8f9', v: '#a78bfa', k: DARK, y: '#fde047' };
  const BAT = [
    sprite([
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
    sprite([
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
    sprite([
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
    sprite([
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
    sprite([...MEDUSA_TOP, '.t.t.t.', '.t..t.t', 't...t..', '.t.....'], MEDUSA_PAL, true),
    sprite([...MEDUSA_TOP, '.t.t.t.', '..t.t..', '.t...t.', '..t....'], MEDUSA_PAL, true),
  ];
  const MEDUSA_CHARGE = sprite(MEDUSA_TOP.map((r) => r.replace(/k/g, 'g').replace(/w/g, 'w')), { ...MEDUSA_PAL, g: '#ecfeff', l: '#ffffff' }, true);

  function drawFlyer(f, frameT = G.tick) {
    if (f.kind === 'big') drawSpr(BAT[(frameT >> 3) & 1], f.x, f.y);
    else if (f.kind === 'small') drawSpr(SPARK[(frameT >> 2) & 1], f.x, f.y);
    else {
      drawSpr(MEDUSA[(frameT >> 4) & 1], f.x, f.y);
      if (f.shootT !== undefined && f.shootT < 24 && (f.shootT >> 2) % 2 === 0) { // a carregar o disparo
        ctx.globalAlpha = 0.7;
        drawSpr(MEDUSA_CHARGE, f.x, f.y - 2 * PX);
        ctx.globalAlpha = 1;
      }
    }
  }

  /** Rastejante: bicho de quatro patas em stickman (linhas de pixels). gx, gy = pés, na grelha. */
  function drawRunnerPx(gx, gy, dir, walk) {
    const fr = Math.floor(walk) & 3;
    const P = (x, y) => dot(gx + x * dir, gy + y);
    const L = (x0, y0, x1, y1) => pline(gx + x0 * dir, gy + y0, gx + x1 * dir, gy + y1);
    ctx.fillStyle = '#f97316';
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
    ctx.fillStyle = '#f97316';
    for (let x = 6; x <= 8; x++) { P(x, -13); P(x, -9); }
    for (let y = -12; y <= -10; y++) { P(5, y); P(9, y); }
    ctx.fillStyle = '#fde047';
    P(8, -12);
    ctx.fillStyle = '#dc2626'; // boca aberta
    P(9, -10); P(10, -10 - (fr & 1)); P(10, -9);
    ctx.fillStyle = '#7c2d12'; // espinhos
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

  /** Desenha um herói com os pés em (x, y) do ecrã. o: { facing, walk, moving, aim } */
  function drawHero(x, y, hero, o) {
    const gx = snap(x);
    const gy = snap(y);
    const s = o.facing;
    const P = (px, py) => dot(gx + px * s, gy + py);
    const L = (a, b) => pline(gx + a[0] * s, gy + a[1], gx + b[0] * s, gy + b[1]);
    const c = hero.color;
    const fr = o.moving ? 1 + (Math.floor(o.walk) & 3) : 0;
    const arms = o.aim === 'up' ? ARMS.up : o.aim ? ARMS.side : o.moving ? (fr <= 2 ? ARMS.walkA : ARMS.walkB) : ARMS.idle;
    const sh = [0, -15];

    ctx.fillStyle = c;
    L(sh, arms.back[0]); L(arms.back[0], arms.back[1]);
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
    drawGun(hero.weapon, o.aim === 'up', !!o.aim, o.ready !== false, (a, b) => P(hx + (o.aim === 'up' ? b : a), hy + (o.aim === 'up' ? -a : b)));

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
    const c = HEROES[G.hero].color;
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
    for (const [size, col] of [[outer, HEROES[G.hero].color], [inner, '#ffffff']]) {
      ctx.fillStyle = col;
      const o = size >> 1;
      for (let i = 0; i < 400; i++) {
        const cx = gx + Math.round(i * sx);
        const cy = gy + Math.round(i * sy);
        if (cx < -4 || cx > GW + 4 || cy < -4 || cy > GG) break;
        ctx.fillRect((cx - o) * PX, (cy - o) * PX, size * PX, size * PX);
      }
    }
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

  /** Brilho somado por cima da arte: tiros, raios e clarões. */
  function drawBloom() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawCrystals(true);
    const c = HEROES[G.hero].color;
    for (const s of G.shots) {
      if (s.type === 'boom') glow(s.x, s.y, '#f59e0b', 60, 0.35);
      else if (s.type === 'missile') glow(s.x - s.vx * 2, s.y - s.vy * 2, '#f97316', 70, 0.5);
      else if (s.type === 'pellet') glow(s.x, s.y, c, 44, 0.5);
      else { glow(s.x - s.vx * 0.4, s.y - s.vy * 0.4, c, 70, 0.55); glow(s.x, s.y, '#ffffff', 26, 0.35); }
    }
    for (const bm of G.beams) { // o laser brilha ao longo de todo o raio
      const k = bm.t / bm.max;
      ctx.save();
      ctx.globalAlpha = 0.65 * k;
      ctx.translate(bm.x, bm.y);
      ctx.rotate(bm.a);
      ctx.drawImage(lineGlowTex(c), -10, -62 * k, 1800, 124 * k);
      ctx.drawImage(lineGlowTex('#ffffff'), -10, -20 * k, 1800, 40 * k);
      ctx.restore();
    }
    for (const b of G.bolts) glow(b.x - b.vx * 1.5, b.y - b.vy * 1.5, b.color, 64, 0.45);
    for (const f of G.flashes) {
      const k = f.t / f.max;
      glow(f.x, f.y, f.color, f.size * (0.6 + 0.4 * k), 0.75 * k);
      glow(f.x, f.y, '#ffffff', f.size * 0.3 * k, 0.6 * k);
    }
    for (const fl of G.flyers) { // a Medusa brilha enquanto carrega
      if (fl.kind === 'medusa' && fl.shootT < 24) glow(fl.x, fl.y, '#34d399', 120, 0.25 + 0.2 * Math.sin(G.tick * 0.6));
    }
    ctx.restore();
  }

  function drawWorld() {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bg, 0, 0, W, H);
    drawCrystals(false);
  }

  function drawPlay() {
    ctx.save();
    if (G.shake > 0) ctx.translate(Math.round(rnd(-1, 1) * G.shake * 0.15) * PX, Math.round(rnd(-1, 1) * G.shake * 0.15) * PX);
    drawWorld();

    for (const r of G.runners) {
      if (r.emerge > 0) ctx.globalAlpha = 1 - r.emerge / 30;
      drawRunnerPx(snap(r.x), GG, r.dir, r.walk);
      ctx.globalAlpha = 1;
    }
    for (const f of G.flyers) drawFlyer(f);
    G.bolts.forEach(drawBolt);
    G.shots.forEach(drawShot);
    G.beams.forEach(drawBeam);

    const p = G.player;
    if (!p.dead && !(p.inv > 0 && (G.tick >> 2) % 2)) {
      const hero = HEROES[G.hero];
      const ready = hero.weapon !== 'boomerang' || boomsOut() < weaponOf(hero).max;
      drawHero(p.x, GROUND, hero, { facing: p.facing, walk: p.walk, moving: p.vx !== 0, aim: p.aimT > 0 ? p.aim : null, ready });
    }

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
    G.flashes.forEach(drawFlashCore);
    drawBloom();
    ctx.globalAlpha = 1;

    for (const t of G.texts) {
      ctx.globalAlpha = clamp(t.t / 20, 0, 1);
      text(t.text, t.x, t.y, 3, t.color, 'center');
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (G.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${G.flash / 25})`; ctx.fillRect(0, 0, W, H); }
    drawHud();
    if (G.banner && G.banner.t > 0) {
      ctx.globalAlpha = clamp(G.banner.t / 30, 0, 1);
      text(G.banner.text, W / 2, 220, 8, '#67e8f9', 'center', '#1e1240');
      ctx.globalAlpha = 1;
    }
    if (G.paused) drawPause();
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
    const c = HEROES[G.hero].color;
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
  }

  function drawPause() {
    ctx.fillStyle = 'rgba(3,3,8,.75)';
    ctx.fillRect(0, 0, W, H);
    titleText('PAUSA', W / 2, 220, 10, '#fde047', '#f59e0b');
    button(BTN_RESUME, 'CONTINUAR', true);
    button(BTN_QUIT, 'SAIR PARA O INÍCIO', false);
    text('ESC / P / MENU (☰) PARA CONTINUAR', W / 2, 500, 2, '#94a3b8', 'center');
  }

  function drawTitle() {
    drawWorld();
    ctx.fillStyle = 'rgba(3,3,8,.55)';
    ctx.fillRect(0, 0, W, H);
    const t = G.tick;
    // monstros a passear dos lados
    drawFlyer({ kind: 'big', x: 150 + Math.sin(t * 0.01) * 40, y: 330 + Math.sin(t * 0.03) * 30 });
    drawFlyer({ kind: 'small', x: 1130 + Math.sin(t * 0.02) * 40, y: 360 + Math.cos(t * 0.05) * 40 });

    titleText('GRUTA DOS ADAMASTORES', W / 2, 44, 7, '#a5f3fc', '#8b5cf6');
    text('ANDA PARA OS LADOS, DISPARA PARA CIMA E PARA OS LADOS. UM TIRO MATA.', W / 2, 120, 2, '#cbd5e1', 'center');

    // tabela de pontos
    const rows = ['big', 'small', 'medusa', 'runner'];
    rows.forEach((k, i) => {
      const x = 104 + i * 300;
      const y = 190;
      if (k === 'runner') drawRunnerPx(snap(x), snap(y + 24), 1, t * 0.12);
      else drawFlyer({ kind: k, x, y, shootT: k === 'medusa' ? (t % 120) : undefined });
      text(MONSTERS[k].name, x + 52, y - 16, 2, '#e2e8f0');
      text(`${MONSTERS[k].points} PTS`, x + 52, y + 4, 3, '#fde047');
    });
    text('A MEDUSA ELÉTRICA DISPARA NA DIAGONAL · OS MONSTROS FICAM 1% MAIS RÁPIDOS A CADA 20 S', W / 2, 242, 2, '#6ee7b7', 'center');
    text('3 VIDAS · VIDA EXTRA A CADA 20 000 PONTOS · MAIS DIFÍCIL A CADA 10 000', W / 2, 268, 2, '#94a3b8', 'center');

    // escolha do herói
    text('ESCOLHE O TEU ADAMASTOR', W / 2, 312, 3, '#e2e8f0', 'center');
    HEROES.forEach((h, i) => {
      const b = heroCard(i);
      const sel = i === G.hero;
      pbox(b, sel ? '#0b3b4a' : '#0f1228', sel ? h.color : '#334155');
      const aim = sel ? ['up', 'right', null][((t / 50) | 0) % 3] : null;
      drawHero(b.x + b.w / 2 - 4, b.y + 116, h, { facing: 1, walk: t * 0.1, moving: sel && !aim, aim });
      text(h.name, b.x + b.w / 2, b.y + b.h - 26, 2, sel ? h.color : '#cbd5e1', 'center');
    });
    const hero = HEROES[G.hero];
    const wpn = weaponOf(hero);
    text(`ARMA: ${wpn.name}`, W / 2, 496, 3, hero.color, 'center');
    text(wpn.desc, W / 2, 528, 2, '#e2e8f0', 'center');

    // controlos
    const lines = touchOn
      ? ['TELEMÓVEL: ◀ ▶ À ESQUERDA PARA ANDAR · ▲ ◀ ▶ À DIREITA PARA DISPARAR']
      : ['TECLADO: A/D OU ←/→ ANDA · W, ↑ OU ESPAÇO DISPARA PARA CIMA · J À ESQUERDA · L À DIREITA · ESC PAUSA',
        'COMANDO XBOX: ANALÓGICO ANDA · Y OU A PARA CIMA · X OU LB À ESQUERDA · B OU RB À DIREITA · ☰ PAUSA'];
    lines.forEach((l, i) => text(l, W / 2, 554 + i * 20, 2, '#94a3b8', 'center'));
    if (usingPad) text(`${lastPads.length} COMANDO(S) LIGADO(S)`, 24, 696, 2, '#4ade80');
    button(BTN_PLAY, 'JOGAR', (t >> 4) % 2 === 0);
    text(touchOn ? 'TOCA NUM ADAMASTOR PARA O ESCOLHER' : '←/→ ESCOLHE · ENTER, ESPAÇO OU A PARA JOGAR', W / 2, 672, 2, '#64748b', 'center');
    if (G.best) text(`RECORDE: ${G.best}`, W / 2, 696, 2, '#fde047', 'center');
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
    if (G.scene === 'title') drawTitle();
    else if (G.scene === 'play') drawPlay();
    else drawOver();
  }

  // ==================================================================== ciclo (60 passos lógicos/s)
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

  window.__GRUTA = { G };
})();
