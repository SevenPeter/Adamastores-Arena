// Gruta dos Adamastores: atirador de caverna para 1 jogador.
//
// Anda-se só para a esquerda e para a direita e dispara-se para cima ou para os lados.
// Do teto descem criaturas voadoras que largam raios; das grutas laterais saem rastejantes
// que correm até nós. Um tiro mata qualquer monstro. Teclado, comando Xbox e ecrã tátil.

(() => {
  'use strict';

  // ==================================================================== constantes
  const W = 1280;
  const H = 720;
  const GROUND = 640;
  const MIN_X = 120;
  const MAX_X = W - 120;
  const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
  const IMPACT = 'Impact, "Arial Black", sans-serif';
  const LIVES = 3;
  const EXTRA_LIFE = 20000;
  const LEVEL_STEP = 10000;
  const FLYER_FLOOR = 430; // os voadores nunca descem abaixo disto (nunca nos tocam)

  const MONSTERS = {
    big: { name: 'Trovejante Grande', points: 115 },
    small: { name: 'Faísca Pequena', points: 165 },
    runner: { name: 'Rastejante', points: 200 },
  };

  // Os 5 Adamastores da arena (cores iguais às dos lutadores)
  const HEROES = [
    { id: 'pedro', name: 'Pedro', color: '#3da5ff' },
    { id: 'filipe', name: 'Filipe', color: '#ff8a00' },
    { id: 'fabian', name: 'Fabian', color: '#22d3ee' },
    { id: 'pires', name: 'Pires', color: '#c084fc' },
    { id: 'tiago', name: 'Tiago', color: '#4ade80' },
  ];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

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
    pop: [520, 90, 0.16, 'square', 0.09],
    popBig: [300, 50, 0.25, 'sawtooth', 0.11],
    runner: [180, 60, 0.2, 'square', 0.1],
    die: [500, 30, 0.9, 'sawtooth', 0.14],
    life: [600, 1500, 0.35, 'triangle', 0.1],
    level: [300, 1200, 0.5, 'square', 0.06],
    select: [520, 760, 0.06, 'square', 0.05],
    clink: [2200, 1800, 0.05, 'sine', 0.06],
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
    touchButton(move, 'left', '◀', 'Andar');
    touchButton(move, 'right', '▶', 'Andar');
    const fire = el('div', 'tgroup tfire', touchRoot);
    touchButton(fire, 'up', '▲', 'Disparar', 'f-up');
    touchButton(fire, 'fl', '◀', 'Disparar', 'f-left');
    touchButton(fire, 'fr', '▶', 'Disparar', 'f-right');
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
      player: { x: W / 2, facing: 1, walk: 0, vx: 0, cool: 0, aim: null, aimT: 0, inv: 120, dead: false },
      shots: [],
      bolts: [],
      flyers: [],
      runners: [],
      parts: [],
      texts: [],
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

  // Dificuldade: sobe a cada 10 000 pontos
  const diff = () => {
    const L = G.level;
    return {
      maxFlyers: Math.min(2 + L, 9),
      flyerEvery: Math.max(30, 120 - L * 10),
      speed: 1 + (L - 1) * 0.13,
      shootEvery: Math.max(45, 170 - L * 13),
      boltSpeed: Math.min(9, 4.2 + L * 0.45),
      runnerEvery: Math.max(55, 250 - L * 22),
      runnerSpeed: Math.min(6.5, 2.1 + L * 0.35),
      smallChance: Math.min(0.6, 0.28 + L * 0.04),
    };
  };

  // ==================================================================== efeitos
  function burst(x, y, colors, n = 18, speed = 5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rnd(1, speed);
      G.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(20, 40), max: 40, color: pick(colors), size: rnd(2, 5), g: 0.12 });
    }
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
      popText(G.player.x, GROUND - 120, 'VIDA EXTRA!', '#4ade80');
    }
    const lvl = 1 + Math.floor(G.score / LEVEL_STEP);
    if (lvl > G.level) {
      G.level = lvl;
      G.banner = { text: `NÍVEL ${lvl}`, t: 120 };
      sfx('level');
    }
  }

  // ==================================================================== monstros
  function spawnFlyer() {
    const d = diff();
    const kind = Math.random() < d.smallChance ? 'small' : 'big';
    const pattern = pick(kind === 'small' ? ['zigzag', 'weave', 'swoop', 'dart'] : ['weave', 'drift', 'swoop', 'zigzag']);
    const x = rnd(160, W - 160);
    const f = {
      kind, pattern, x, y: -40, baseX: x,
      cruise: rnd(90, kind === 'small' ? 360 : 300),
      vx: (Math.random() < 0.5 ? -1 : 1) * (kind === 'small' ? 3 : 1.6) * d.speed,
      speed: (kind === 'small' ? 2.2 : 1.1) * d.speed,
      t: rnd(0, 100),
      phase: 'enter',
      shootT: rnd(40, d.shootEvery),
      r: kind === 'small' ? 20 : 34,
      flap: rnd(0, 6),
    };
    G.flyers.push(f);
  }

  function updateFlyer(f) {
    const d = diff();
    f.t++;
    f.flap += f.kind === 'small' ? 0.45 : 0.2;
    if (f.phase === 'enter') {
      f.y += 2.5 * f.speed;
      f.x = f.baseX + Math.sin(f.t * 0.04) * 30;
      if (f.y >= f.cruise) { f.phase = 'fly'; f.baseY = f.cruise; f.baseX = f.x; }
      return;
    }
    const sp = f.speed;
    switch (f.pattern) {
      case 'weave': // onda larga
        f.x += f.vx * 0.8;
        f.y = f.baseY + Math.sin(f.t * 0.05 * sp) * 40;
        break;
      case 'drift': // lento, a pairar e a seguir o jogador
        f.x += clamp((G.player.x - f.x) * 0.01, -sp, sp);
        f.y = f.baseY + Math.sin(f.t * 0.03) * 25;
        break;
      case 'zigzag': // diagonais em dente de serra
        f.x += f.vx;
        f.y = f.baseY + ((f.t * sp * 2) % 120 < 60 ? (f.t * sp * 2) % 60 : 60 - ((f.t * sp * 2) % 60)) - 30;
        break;
      case 'swoop': { // mergulha (sem nunca nos tocar) e volta a subir
        f.x += f.vx * 0.7;
        const cyc = (f.t * sp) % 360;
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
    }
    if (f.x < 70) { f.x = 70; f.vx = Math.abs(f.vx); }
    if (f.x > W - 70) { f.x = W - 70; f.vx = -Math.abs(f.vx); }
    f.y = Math.min(f.y, FLYER_FLOOR);

    // Disparo para baixo
    if (--f.shootT <= 0 && !G.player.dead) {
      f.shootT = rnd(0.6, 1.4) * d.shootEvery * (f.kind === 'small' ? 0.85 : 1);
      const aim = clamp((G.player.x - f.x) / 260, -1, 1) * (f.kind === 'small' ? 1.4 : 0.6);
      G.bolts.push({ x: f.x, y: f.y + f.r * 0.6, vx: aim, vy: d.boltSpeed * (f.kind === 'small' ? 1.15 : 1), t: 0 });
      sfx('zap');
    }
  }

  function spawnRunner() {
    const d = diff();
    const side = Math.random() < 0.5 ? -1 : 1; // -1 = gruta da esquerda
    G.runners.push({ x: side < 0 ? 20 : W - 20, dir: -side, speed: d.runnerSpeed * rnd(0.85, 1.15), walk: 0, emerge: 30, turnT: 0 });
  }

  function updateRunner(r) {
    r.walk += 0.3 + r.speed * 0.05;
    if (r.emerge > 0) { r.emerge--; r.x += r.dir * 0.8; return; }
    const want = Math.sign(G.player.x - r.x) || r.dir;
    if (want !== r.dir) { // demora um pouco a virar
      if (++r.turnT > 14) { r.dir = want; r.turnT = 0; }
    } else r.turnT = 0;
    r.x += r.dir * r.speed * (r.turnT ? 0.3 : 1);
  }

  // ==================================================================== jogador
  function fire(dir) {
    const p = G.player;
    p.cool = 13;
    p.aim = dir;
    p.aimT = 14;
    if (dir === 'up') {
      G.shots.push({ x: p.x + p.facing * 6, y: GROUND - 118, vx: 0, vy: -15 });
    } else {
      const s = dir === 'left' ? -1 : 1;
      p.facing = s;
      G.shots.push({ x: p.x + s * 40, y: GROUND - 64, vx: s * 16, vy: 0 });
    }
    sfx('shoot');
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
    // pedaços do stickman a voar
    for (let i = 0; i < 6; i++) {
      G.parts.push({ x: p.x + rnd(-10, 10), y: GROUND - rnd(20, 80), vx: rnd(-6, 6), vy: rnd(-10, -4), life: 80, max: 80, color: c, size: 0, limb: rnd(14, 20), rot: rnd(0, 6), vr: rnd(-0.3, 0.3), g: 0.4 });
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

    // --- jogador
    if (!p.dead) {
      const mv = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
      p.vx = mv * 5.4;
      p.x = clamp(p.x + p.vx, MIN_X, MAX_X);
      if (mv) { p.walk += 0.28; if (p.aimT <= 0) p.facing = mv; }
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
    for (const s of G.shots) {
      s.x += s.vx;
      s.y += s.vy;
      if (s.vy) {
        for (const f of G.flyers) {
          if (f.dead || Math.abs(s.x - f.x) > f.r || Math.abs(s.y - f.y) > f.r * 0.8) continue;
          f.dead = s.dead = true;
          addScore(MONSTERS[f.kind].points, f.x, f.y - 30);
          burst(f.x, f.y, f.kind === 'small' ? ['#fde047', '#f0abfc', '#fff'] : ['#67e8f9', '#a78bfa', '#fff'], f.kind === 'small' ? 18 : 28);
          sfx(f.kind === 'small' ? 'pop' : 'popBig');
          rumble(0.3, 80);
          break;
        }
        if (!s.dead) { // um tiro para cima também desfaz um raio
          for (const b of G.bolts) {
            if (Math.abs(s.x - b.x) < 12 && Math.abs(s.y - b.y) < 20) {
              b.dead = s.dead = true;
              burst(b.x, b.y, ['#fde047', '#fff'], 6, 3);
              sfx('clink');
              break;
            }
          }
        }
      } else {
        for (const r of G.runners) {
          if (r.dead || Math.abs(s.x - r.x) > 30) continue;
          r.dead = s.dead = true;
          addScore(MONSTERS.runner.points, r.x, GROUND - 80);
          burst(r.x, GROUND - 25, ['#f97316', '#dc2626', '#fde68a'], 22);
          sfx('runner');
          rumble(0.35, 90);
          break;
        }
      }
      if (s.y < -20 || s.x < -20 || s.x > W + 20) s.dead = true;
    }

    // --- raios dos voadores
    for (const b of G.bolts) {
      b.t++;
      b.x += b.vx;
      b.y += b.vy;
      if (b.y > GROUND) {
        b.dead = true;
        burst(b.x, GROUND - 2, ['#fde047', '#67e8f9'], 5, 2.5);
      }
      if (!p.dead && p.inv <= 0 && Math.abs(b.x - p.x) < 14 && b.y > GROUND - 92 && b.y < GROUND) {
        b.dead = true;
        killPlayer();
      }
    }

    // --- rastejantes tocam no jogador
    if (!p.dead && p.inv <= 0) {
      for (const r of G.runners) if (!r.dead && r.emerge <= 0 && Math.abs(r.x - p.x) < 30) { killPlayer(); break; }
    }

    // --- partículas e textos
    for (const q of G.parts) {
      q.x += q.vx; q.y += q.vy; q.vy += q.g || 0; q.vx *= 0.98;
      if (q.limb) { q.rot += q.vr; if (q.y > GROUND - 3) { q.y = GROUND - 3; q.vy *= -0.35; q.vx *= 0.7; q.vr *= 0.7; } }
      q.life--;
    }
    for (const t of G.texts) { t.t--; t.y -= 0.7; }
    if (G.banner) G.banner.t--;
    if (G.shake > 0) G.shake--;
    if (G.flash > 0) G.flash--;

    const alive = (o) => !o.dead;
    G.shots = G.shots.filter(alive);
    G.bolts = G.bolts.filter(alive);
    G.flyers = G.flyers.filter(alive);
    G.runners = G.runners.filter(alive);
    G.parts = G.parts.filter((q) => q.life > 0);
    G.texts = G.texts.filter((t) => t.t > 0);
  }

  // ==================================================================== menus
  const BTN_PLAY = { x: W / 2 - 130, y: 600, w: 260, h: 60 };
  const BTN_RESUME = { x: W / 2 - 130, y: 340, w: 260, h: 54 };
  const BTN_QUIT = { x: W / 2 - 130, y: 410, w: 260, h: 54 };
  const BTN_AGAIN = { x: W / 2 - 280, y: 520, w: 260, h: 60 };
  const BTN_MENU = { x: W / 2 + 20, y: 520, w: 260, h: 60 };
  const heroCard = (i) => ({ x: W / 2 - 330 + i * 132, y: 330, w: 120, h: 150 });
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
    for (const q of G.parts) { q.x += q.vx; q.y += q.vy; q.vy += q.g || 0; if (q.limb && q.y > GROUND - 3) { q.y = GROUND - 3; q.vy = 0; q.vx *= 0.8; } q.life--; }
    G.parts = G.parts.filter((q) => q.life > 0);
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

  // ==================================================================== desenho: gruta
  const bg = document.createElement('canvas');
  bg.width = W;
  bg.height = H;
  (function paintCave() {
    const g = bg.getContext('2d');
    // fundo
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#05040b');
    sky.addColorStop(0.6, '#130f24');
    sky.addColorStop(1, '#1d1530');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    // paredes do fundo (camadas de rocha)
    let seed = 7;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let layer = 0; layer < 3; layer++) {
      g.fillStyle = ['#0f0c1c', '#17122a', '#211a38'][layer];
      g.beginPath();
      g.moveTo(0, H);
      let y = 360 + layer * 70;
      for (let x = 0; x <= W; x += 40) { y = clamp(y + (r() - 0.5) * 50, 300 + layer * 60, 470 + layer * 60); g.lineTo(x, y); }
      g.lineTo(W, H);
      g.fill();
    }
    // estalactites
    for (let i = 0; i < 46; i++) {
      const x = r() * W;
      const w = 14 + r() * 40;
      const h = 30 + r() * (i % 5 === 0 ? 150 : 70);
      g.fillStyle = r() < 0.5 ? '#1a1530' : '#251d40';
      g.beginPath();
      g.moveTo(x - w / 2, 0);
      g.lineTo(x + w / 2, 0);
      g.lineTo(x + r() * 6 - 3, h);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#0b0915';
    g.fillRect(0, 0, W, 22);
    // paredes laterais com as entradas das grutas
    for (const side of [0, 1]) {
      const x0 = side ? W - 110 : 0;
      g.fillStyle = '#16112a';
      g.fillRect(x0, 0, 110, GROUND);
      g.fillStyle = '#0d0a18';
      for (let i = 0; i < 12; i++) g.fillRect(x0 + r() * 90, r() * 520, 10 + r() * 20, 6 + r() * 14);
      // boca da gruta
      const cx = side ? W - 40 : 40;
      const grad = g.createRadialGradient(cx, GROUND - 10, 5, cx, GROUND - 40, 110);
      grad.addColorStop(0, '#000');
      grad.addColorStop(0.7, '#050309');
      grad.addColorStop(1, 'rgba(5,3,9,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(cx, GROUND, 95, 120, 0, Math.PI, 0);
      g.fill();
      g.strokeStyle = '#2d2350';
      g.lineWidth = 6;
      g.beginPath();
      g.ellipse(cx, GROUND, 95, 120, 0, Math.PI * (side ? 1.0 : 1.5), Math.PI * (side ? 1.5 : 2.0));
      g.stroke();
    }
    // chão
    const fl = g.createLinearGradient(0, GROUND, 0, H);
    fl.addColorStop(0, '#2b2148');
    fl.addColorStop(1, '#0f0b1c');
    g.fillStyle = fl;
    g.fillRect(0, GROUND, W, H - GROUND);
    g.fillStyle = '#3b2f63';
    g.fillRect(0, GROUND, W, 3);
    for (let i = 0; i < 70; i++) { g.fillStyle = r() < 0.5 ? '#1a1430' : '#3a2e5e'; g.fillRect(r() * W, GROUND + 8 + r() * 70, 3 + r() * 10, 2 + r() * 3); }
  })();

  // cristais que brilham (animados)
  const CRYSTALS = [[150, 640, 1], [330, 640, 0.7], [520, 640, 0.6], [790, 640, 0.8], [1000, 640, 0.65], [1140, 640, 1]];
  function drawCrystals() {
    for (let i = 0; i < CRYSTALS.length; i++) {
      const [x, y, s] = CRYSTALS[i];
      const glow = 0.5 + 0.5 * Math.sin(G.tick * 0.03 + i * 1.7);
      const halo = ctx.createRadialGradient(x, y - 16 * s, 2, x, y - 16 * s, 46);
      halo.addColorStop(0, `rgba(103,232,249,${0.12 + glow * 0.14})`);
      halo.addColorStop(1, 'rgba(103,232,249,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(x - 46, y - 62 * s, 92, 62 * s);
      ctx.fillStyle = i % 2 ? '#22d3ee' : '#a78bfa';
      ctx.globalAlpha = 0.6 + glow * 0.4;
      for (const [dx, h, w] of [[-8, 26, 7], [0, 38, 9], [9, 22, 6]]) {
        ctx.beginPath();
        ctx.moveTo(x + dx - w, y);
        ctx.lineTo(x + dx, y - h * s);
        ctx.lineTo(x + dx + w, y);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // ==================================================================== desenho: stickman (estilo da arena)
  function seg(a, b) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
  function head(h, color, r = 11) {
    ctx.fillStyle = '#0d0f1a';
    ctx.beginPath(); ctx.arc(h[0], h[1], r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  /** Desenha um herói em (x, GROUND). opts: { facing, walk, moving, aim: 'up'|'left'|'right'|null } */
  function drawHero(x, y, hero, o) {
    const s = o.facing;
    const c = hero.color;
    ctx.save();
    ctx.translate(x, y);
    if (o.scale) ctx.scale(o.scale, o.scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = c;
    const lean = o.moving ? s * 3 : 0;
    const hip = [lean * 0.2, -36];
    const neck = [lean, -66];
    const hd = [lean * 1.2 + (o.aim === 'up' ? -s * 2 : 0), -80];

    // pernas
    let a1 = 0.2;
    let a2 = -0.2;
    if (o.moving) { a1 = Math.sin(o.walk) * 0.7; a2 = -a1; }
    for (const a of [a1, a2]) {
      const knee = [hip[0] + Math.sin(a) * s * 18, hip[1] + Math.cos(a) * 18];
      const b = a - 0.15;
      seg(hip, knee);
      seg(knee, [knee[0] + Math.sin(b) * s * 18, knee[1] + Math.cos(b) * 18]);
    }
    seg(hip, neck);

    // braços (ângulo a partir da vertical para baixo; π = para cima)
    let af = 0.35 + Math.sin(G.tick * 0.05) * 0.06;
    let ab = -0.3;
    if (o.moving) { af = 0.3 - Math.sin(o.walk) * 0.6; ab = -0.3 + Math.sin(o.walk) * 0.6; }
    if (o.aim === 'up') { af = Math.PI - 0.12; ab = Math.PI - 0.5; }
    else if (o.aim) { af = 1.57; ab = 1.3; }
    const shoulder = [neck[0], neck[1] + 6];
    const arm = (a, bend) => {
      const elbow = [shoulder[0] + Math.sin(a) * s * 14, shoulder[1] + Math.cos(a) * 14];
      const hand = [elbow[0] + Math.sin(a + bend) * s * 14, elbow[1] + Math.cos(a + bend) * 14];
      seg(shoulder, elbow);
      seg(elbow, hand);
      return hand;
    };
    arm(ab, o.aim ? 0.1 : 0.35);
    const hand = arm(af, o.aim ? 0 : 0.35);
    // pistola de raios
    ctx.save();
    ctx.translate(hand[0], hand[1]);
    ctx.rotate(o.aim === 'up' ? -Math.PI / 2 : o.aim ? 0 : s * 0.9);
    if (s < 0 && o.aim !== 'up') ctx.scale(-1, 1);
    if (o.aim === 'up' && s < 0) ctx.scale(1, -1);
    ctx.fillStyle = '#334155';
    ctx.fillRect(-3, -4, 20, 8);
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(14, -2.5, 6, 5);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-2, 2, 5, 8);
    ctx.restore();

    head(hd, c);
    const [hx, hy] = hd;
    // acessórios (os mesmos da arena)
    if (hero.id === 'pedro') { // óculos e gravata
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#e0f2fe';
      ctx.beginPath(); ctx.arc(hx + s * 4, hy - 1, 3.5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(hx + s * 11, hy - 1, 3, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      seg([neck[0], neck[1] + 2], [neck[0] + s, neck[1] + 14]);
    } else if (hero.id === 'filipe') { // capacete de ciclista
      ctx.fillStyle = '#ff8a00';
      ctx.beginPath(); ctx.arc(hx, hy - 2, 12.5, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
      ctx.fillStyle = '#0d0f1a';
      for (let i = 0; i < 3; i++) ctx.fillRect(hx - 7 + i * 5, hy - 12, 2.5, 6);
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(s > 0 ? hx + 4 : hx - 14, hy - 3, 10, 3);
    } else if (hero.id === 'fabian') { // cabelo de surfista
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const a = -2.3 + i * 0.35;
        const q = [hx + Math.cos(a) * s * 10, hy + Math.sin(a) * 10];
        seg(q, [q[0] - s * 9, q[1] - 5]);
      }
    } else if (hero.id === 'pires') { // peruca de juiz
      ctx.fillStyle = '#f1f5f9';
      for (const yy of [-4, 3, 10]) { ctx.beginPath(); ctx.arc(hx - s * 11, hy + yy, 4, 0, Math.PI * 2); ctx.fill(); }
      ctx.beginPath(); ctx.arc(hx - s * 3, hy - 11, 5, 0, Math.PI * 2); ctx.fill();
    } else if (hero.id === 'tiago') { // boné verde
      ctx.fillStyle = '#166534';
      ctx.beginPath(); ctx.arc(hx, hy - 2, 11.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(s > 0 ? hx : hx - 17, hy - 4, 17, 4);
    }
    ctx.restore();
  }

  // ==================================================================== desenho: monstros (originais)
  /** Trovejante: voador grande, morcego de tempestade com asas de relâmpago. */
  function drawBig(x, y, flap, sc = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    const w = Math.sin(flap) * 14;
    ctx.fillStyle = 'rgba(103,232,249,.12)';
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of [-1, 1]) { // asas em ziguezague
      ctx.fillStyle = '#4c1d95';
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s * 10, -6);
      ctx.lineTo(s * 30, -18 - w);
      ctx.lineTo(s * 26, -4 - w * 0.5);
      ctx.lineTo(s * 46, -10 - w);
      ctx.lineTo(s * 34, 8 - w * 0.3);
      ctx.lineTo(s * 12, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // corpo: cabeça de stickman maior, com cornos
    ctx.lineWidth = 5;
    ctx.fillStyle = '#0d0f1a';
    ctx.strokeStyle = '#a78bfa';
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 4;
    seg([-9, -12], [-15, -26]);
    seg([9, -12], [15, -26]);
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(-6, -2, 3.5, 0, Math.PI * 2); ctx.arc(6, -2, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-7, 8); ctx.lineTo(-3, 5); ctx.lineTo(0, 9); ctx.lineTo(3, 5); ctx.lineTo(7, 8); ctx.stroke();
    // perninhas penduradas
    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 3;
    seg([-5, 16], [-7, 28 + w * 0.2]);
    seg([5, 16], [7, 28 - w * 0.2]);
    ctx.restore();
  }

  /** Faísca: voador pequeno e rápido, uma bola de energia com antenas. */
  function drawSmall(x, y, flap, sc = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    const w = Math.sin(flap) * 9;
    ctx.fillStyle = 'rgba(253,224,71,.16)';
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(240,171,252,.7)';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(s * 15, -6 - w * 0.4, 12, 5 + Math.abs(w) * 0.3, s * (0.5 + w * 0.04), 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ctx.fillStyle = '#0d0f1a';
    ctx.strokeStyle = '#fde047';
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2;
    seg([-4, -10], [-8, -20]);
    seg([4, -10], [8, -20]);
    ctx.fillStyle = '#f0abfc';
    ctx.beginPath(); ctx.arc(-8, -21, 2.5, 0, Math.PI * 2); ctx.arc(8, -21, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0abfc';
    ctx.beginPath(); ctx.arc(0, -1, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0d0f1a';
    ctx.beginPath(); ctx.arc(0, -1, 1.6, 0, Math.PI * 2); ctx.fill();
    // ferrão
    ctx.strokeStyle = '#fde047';
    seg([0, 11], [0, 18]);
    ctx.restore();
  }

  /** Rastejante: bicho de quatro patas, em stickman, que corre das grutas laterais. */
  function drawRunner(x, y, dir, walk, emerge, sc = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc * dir, sc);
    if (emerge > 0) ctx.globalAlpha = 1 - emerge / 30;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#f97316';
    const bob = Math.abs(Math.sin(walk)) * 3;
    const back = [-20, -30 - bob];
    const front = [14, -34 - bob];
    seg(back, front);
    // quatro patas
    const legs = [[back, Math.sin(walk)], [back, -Math.sin(walk)], [front, -Math.sin(walk)], [front, Math.sin(walk)]];
    for (const [p, a] of legs) {
      const knee = [p[0] + Math.sin(a * 0.8) * 12, p[1] + 14];
      seg(p, knee);
      seg(knee, [knee[0] + Math.sin(a * 0.8 - 0.4) * 8, 0]);
    }
    // cauda
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(back[0], back[1]); ctx.quadraticCurveTo(-36, -44 - bob, -40, -30 + Math.sin(walk * 2) * 5); ctx.stroke();
    // cabeça de stickman com mandíbula
    ctx.lineWidth = 5;
    const h = [24, -44 - bob];
    ctx.fillStyle = '#0d0f1a';
    ctx.beginPath(); ctx.arc(h[0], h[1], 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(h[0] + 4, h[1] + 4); ctx.lineTo(h[0] + 18, h[1] + 2 + Math.abs(Math.sin(walk * 2)) * 6); ctx.lineTo(h[0] + 6, h[1] + 10); ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(h[0] + 5, h[1] - 3, 3, 0, Math.PI * 2); ctx.fill();
    // espinhos nas costas
    ctx.fillStyle = '#7c2d12';
    for (let i = 0; i < 3; i++) {
      const bx = -14 + i * 11;
      ctx.beginPath(); ctx.moveTo(bx - 4, -32 - bob); ctx.lineTo(bx, -44 - bob); ctx.lineTo(bx + 4, -32 - bob); ctx.fill();
    }
    ctx.restore();
  }

  // ==================================================================== desenho: jogo
  function drawBolt(b) {
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.shadowColor = '#fde047';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const yy = b.y - 26 + i * 6.5;
      const xx = b.x - b.vx * (4 - i) * 1.5 + ((i + (b.t >> 1)) % 2 ? 5 : -5);
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawShot(s) {
    ctx.save();
    ctx.fillStyle = '#e0f2fe';
    ctx.shadowColor = HEROES[G.hero].color;
    ctx.shadowBlur = 14;
    if (s.vy) ctx.fillRect(s.x - 3, s.y - 14, 6, 28);
    else ctx.fillRect(s.x - 14, s.y - 3, 28, 6);
    ctx.restore();
  }

  function drawWorld() {
    ctx.drawImage(bg, 0, 0);
    drawCrystals();
  }

  function drawPlay() {
    ctx.save();
    if (G.shake > 0) ctx.translate(rnd(-1, 1) * G.shake * 0.5, rnd(-1, 1) * G.shake * 0.5);
    drawWorld();

    for (const r of G.runners) drawRunner(r.x, GROUND, r.dir, r.walk, r.emerge);
    for (const f of G.flyers) (f.kind === 'small' ? drawSmall : drawBig)(f.x, f.y, f.flap);
    G.bolts.forEach(drawBolt);
    G.shots.forEach(drawShot);

    const p = G.player;
    if (!p.dead && !(p.inv > 0 && (G.tick >> 2) % 2)) {
      drawHero(p.x, GROUND, HEROES[G.hero], { facing: p.facing, walk: p.walk, moving: p.vx !== 0, aim: p.aimT > 0 ? p.aim : null });
    }

    for (const q of G.parts) {
      ctx.globalAlpha = clamp(q.life / 25, 0, 1);
      if (q.limb) {
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.rotate(q.rot);
        ctx.strokeStyle = q.color;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        seg([-q.limb / 2, 0], [q.limb / 2, 0]);
        ctx.restore();
      } else {
        ctx.fillStyle = q.color;
        ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
      }
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    for (const t of G.texts) {
      ctx.globalAlpha = clamp(t.t / 20, 0, 1);
      ctx.font = `bold 22px ${IMPACT}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#000';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (G.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${G.flash / 25})`; ctx.fillRect(0, 0, W, H); }
    drawHud();
    if (G.banner && G.banner.t > 0) {
      const a = clamp(G.banner.t / 30, 0, 1);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = `64px ${IMPACT}`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#000';
      ctx.strokeText(G.banner.text, W / 2, 250);
      ctx.fillStyle = '#67e8f9';
      ctx.fillText(G.banner.text, W / 2, 250);
      ctx.globalAlpha = 1;
    }
    if (G.paused) drawPause();
  }

  function drawHud() {
    ctx.fillStyle = 'rgba(5,4,12,.7)';
    ctx.fillRect(0, 0, W, 50);
    ctx.fillStyle = '#2d2350';
    ctx.fillRect(0, 50, W, 2);
    ctx.textBaseline = 'middle';
    ctx.font = `30px ${IMPACT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde047';
    ctx.fillText(String(G.score).padStart(6, '0'), touchOn ? 70 : 24, 26);
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`RECORDE ${Math.max(G.best, G.score)}`, touchOn ? 210 : 164, 27);
    ctx.textAlign = 'center';
    ctx.font = `26px ${IMPACT}`;
    ctx.fillStyle = '#67e8f9';
    ctx.fillText(`NÍVEL ${G.level}`, W / 2, 26);
    // vidas: cabecinhas do herói
    const c = HEROES[G.hero].color;
    ctx.lineWidth = 3;
    const n = Math.min(G.lives, 8);
    for (let i = 0; i < n; i++) {
      const x = W - (touchOn ? 110 : 34) - i * 30;
      ctx.fillStyle = '#0d0f1a';
      ctx.strokeStyle = c;
      ctx.beginPath(); ctx.arc(x, 25, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    if (G.lives > 8) {
      ctx.textAlign = 'right';
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillStyle = c;
      ctx.fillText(`×${G.lives}`, W - (touchOn ? 110 : 34) - 8 * 30, 26);
    }
    ctx.textBaseline = 'alphabetic';
  }

  function button(b, label, hot) {
    ctx.fillStyle = hot ? '#0e7490' : 'rgba(15,18,40,.85)';
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(b.x, b.y, b.w, b.h, 12) : ctx.rect(b.x, b.y, b.w, b.h);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = `26px ${IMPACT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  function drawPause() {
    ctx.fillStyle = 'rgba(3,3,8,.7)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = `72px ${IMPACT}`;
    ctx.fillStyle = '#fde047';
    ctx.fillText('PAUSA', W / 2, 290);
    button(BTN_RESUME, 'Continuar', true);
    button(BTN_QUIT, 'Sair para o início', false);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Esc / P / Menu (☰) para continuar', W / 2, 500);
  }

  function title(text, y, size = 84) {
    ctx.textAlign = 'center';
    ctx.font = `${size}px ${IMPACT}`;
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#000';
    ctx.strokeText(text, W / 2, y);
    const g = ctx.createLinearGradient(0, y - size, 0, y);
    g.addColorStop(0, '#e0f2fe');
    g.addColorStop(0.5, '#67e8f9');
    g.addColorStop(1, '#7c3aed');
    ctx.fillStyle = g;
    ctx.fillText(text, W / 2, y);
  }

  function drawTitle() {
    drawWorld();
    ctx.fillStyle = 'rgba(3,3,8,.55)';
    ctx.fillRect(0, 0, W, H);
    // monstros a passear ao fundo
    const t = G.tick;
    drawBig(150 + Math.sin(t * 0.01) * 40, 330 + Math.sin(t * 0.03) * 30, t * 0.2, 1);
    drawSmall(1130 + Math.sin(t * 0.02) * 40, 360 + Math.cos(t * 0.05) * 40, t * 0.45, 1);

    title('GRUTA DOS ADAMASTORES', 112, 72);
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('Anda para os lados, dispara para cima e para os lados. Um tiro mata. Um raio ou uma dentada também.', W / 2, 160);

    // tabela de pontos
    const rows = [['big', 115], ['small', 165], ['runner', 200]];
    rows.forEach(([k, pts], i) => {
      const x = W / 2 - 330 + i * 250;
      const y = 225;
      if (k === 'big') drawBig(x + 30, y, t * 0.2, 0.7);
      else if (k === 'small') drawSmall(x + 30, y, t * 0.45, 0.9);
      else drawRunner(x + 30, y + 22, 1, t * 0.3, 0, 0.7);
      ctx.textAlign = 'left';
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(MONSTERS[k].name, x + 66, y - 4);
      ctx.font = `22px ${IMPACT}`;
      ctx.fillStyle = '#fde047';
      ctx.fillText(`${pts} pts`, x + 66, y + 20);
    });
    ctx.textAlign = 'center';
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('3 vidas · vida extra a cada 20 000 pontos · a dificuldade sobe a cada 10 000', W / 2, 282);

    // escolha do herói
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Escolhe o teu Adamastor', W / 2, 318);
    HEROES.forEach((h, i) => {
      const b = heroCard(i);
      const sel = i === G.hero;
      ctx.fillStyle = sel ? 'rgba(14,116,144,.45)' : 'rgba(15,18,40,.7)';
      ctx.strokeStyle = sel ? h.color : '#334155';
      ctx.lineWidth = sel ? 3 : 1.5;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(b.x, b.y, b.w, b.h, 12) : ctx.rect(b.x, b.y, b.w, b.h);
      ctx.fill();
      ctx.stroke();
      const aim = sel ? ['up', 'right', null][((t / 50) | 0) % 3] : null;
      drawHero(b.x + b.w / 2, b.y + 122, h, { facing: 1, walk: 0, moving: false, aim, scale: 0.95 });
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillStyle = sel ? h.color : '#cbd5e1';
      ctx.textAlign = 'center';
      ctx.fillText(h.name, b.x + b.w / 2, b.y + b.h - 8);
    });

    // controlos
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = '#cbd5e1';
    const lines = touchOn
      ? ['Telemóvel: ◀ ▶ à esquerda para andar · ▲ ◀ ▶ à direita para disparar']
      : ['Teclado: A/D ou ←/→ andar · W, ↑ ou Espaço disparar para cima · J disparar à esquerda · L disparar à direita · Esc pausa',
        'Comando Xbox: analógico/D-pad andar · Y ou A para cima · X ou LB à esquerda · B ou RB à direita · Menu (☰) pausa'];
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 512 + i * 22));
    if (usingPad) {
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`🎮 ${lastPads.length} comando(s) ligado(s)`, W / 2, 568);
    }
    button(BTN_PLAY, 'JOGAR', (t >> 4) % 2 === 0);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText(touchOn ? 'Toca num Adamastor para o escolher' : '←/→ escolhe · Enter, Espaço ou A para jogar', W / 2, 686);
    if (G.best) {
      ctx.fillStyle = '#fde047';
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(`Recorde: ${G.best}`, W / 2, 706);
    }
  }

  function drawOver() {
    drawPlay();
    const a = clamp(G.overT / 40, 0, 1);
    ctx.fillStyle = `rgba(3,3,8,${0.75 * a})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = a;
    title('FIM DE JOGO', 260, 96);
    ctx.font = `44px ${IMPACT}`;
    ctx.fillStyle = '#fde047';
    ctx.fillText(`${G.score} pontos`, W / 2, 350);
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillStyle = G.newBest ? '#4ade80' : '#94a3b8';
    ctx.fillText(G.newBest ? '🏆 Novo recorde!' : `Recorde: ${G.best}`, W / 2, 400);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `16px ${FONT}`;
    ctx.fillText(`Chegaste ao nível ${G.level}`, W / 2, 440);
    if (G.overT >= 50) {
      button(BTN_AGAIN, 'Jogar outra vez', true);
      button(BTN_MENU, 'Mudar de herói', false);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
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
