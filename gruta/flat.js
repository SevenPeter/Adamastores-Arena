// Modo história, capítulo 5: atravessar uma grelha quadrada, vista de cima e sem arma.
//
// As casas são as mesmas do Crossing mode (11 × 11, com as mesmas pistas), por isso no fim o tabuleiro
// roda e passa a ser o isométrico de crossing.js sem nada mudar de sítio.
//
// Quem decide o que vem a seguir é o realizador da história (G.story, em story.js).

window.GRUTA_MODES.flat = (kit) => {
  'use strict';

  const { G, W, H, PX, MODES, ctx, clamp, rnd, pick, snap, held, pressed, sfx, burst, flashAt, glow } = kit;

  // ==================================================================== constantes
  const N = 11; // casas por lado
  const MID = 5; // fila do meio: descanso
  const LANES = [1, 2, 3, 4, 6, 7, 8, 9];
  const CELL = 56;
  const CX = W / 2;
  const CY = 384;
  const HOP = 9; // passos de cada salto
  const TURN = 130; // passos que o tabuleiro demora a rodar
  const SETTLE = 40; // e a ganhar o desenho do Crossing mode
  const LIVES = 3;

  /** Um por nível. cross = travessias; target = fila da primeira (o último nível acaba em baixo, onde o Crossing começa); speed = casas por passo; gap = casas entre monstros da mesma pista. */
  const LEVELS = [
    { cross: 2, target: N - 1, speed: [0.017, 0.028], gap: [5, 6.5] },
    { cross: 3, target: N - 1, speed: [0.021, 0.036], gap: [4.8, 6.2] },
    { cross: 3, target: 0, speed: [0.025, 0.044], gap: [4.5, 5.8] },
  ];
  const INTRO = 'REACH THE OTHER SIDE';
  const AFTER = ['GOOD. THEY CANNOT STOP YOU', 'THEIR WORLD IS BECOMING YOURS', 'NOW YOU SEE DEEPER'];

  // Fases dos gráficos, como no capítulo 1: cores chapadas, pixel art simples, néon.
  const LOOKS = [
    { bg: '#000000', line: '#2a2a2a', lane: ['#000000', '#000000'], mid: ['#1c1c1c', '#1c1c1c'], bank: ['#3a3a3a', '#3a3a3a'], goal: '#ffffff' },
    { bg: '#0f1028', line: '#343a78', lane: ['#1b1d42', '#20234e'], mid: ['#2c4a78', '#274069'], bank: ['#343a78', '#3d448a'], goal: '#fde68a' },
    { bg: '#07060f', line: '#4a3b7a', lane: ['#322752', '#292045'], mid: ['#2c4a4f', '#253f45'], bank: ['#24506a', '#1d4258'], goal: '#4ade80' },
  ];
  const FOE_COLORS = { big: '#a78bfa', small: '#f0abfc', medusa: '#34d399' };
  const DIRS = { up: [0, 1], right: [1, 0], down: [0, -1], left: [-1, 0] };
  const MOVES = [['mu', 'up'], ['md', 'down'], ['left', 'left'], ['right', 'right'], ['gu', 'up'], ['gd', 'down'], ['gl', 'left'], ['gr', 'right']];

  let S = null;
  const tools = () => MODES.story.tools;
  const def = () => LEVELS[S.stage];

  /** Casa -> ecrã. k = 0 vista de cima, 1 isométrica (as contas do meio são uma rotação de 45° a achatar). */
  function proj(c, r, k = 0) {
    const th = (k * Math.PI) / 4;
    const s = CELL + (48 * Math.SQRT2 - CELL) * k;
    const u = c - MID;
    const v = r - MID;
    return {
      x: CX + s * (Math.cos(th) * u + Math.sin(th) * v),
      y: CY + 12 * k + s * (1 - 0.5 * k) * (Math.sin(th) * u - Math.cos(th) * v),
    };
  }

  // ==================================================================== montar o campo
  function enter() {
    G.player = { c: MID, r: 0, fr: null, last: null, buf: null, hopT: 0, walk: 0, facing: 1, inv: 60, star: 0, dead: false };
    S = { stage: 0, first: true, motes: [], msg: null, wipe: null, turn: 0 };
    nextLevel();
  }
  function nextLevel() {
    S.stage = clamp(G.level - 1, 0, LEVELS.length - 1);
    if (S.stage) S.first = false;
    G.lives = Math.max(G.lives, LIVES);
    S.done = 0;
    S.target = def().target;
    S.phase = 'play';
    S.wait = 110; // lê-se o texto antes de se poder andar
    const d = def();
    const kinds = [];
    while (kinds.length < LANES.length) kinds.push(...kit.shuffle(['big', 'small', 'medusa']));
    S.mons = [];
    LANES.forEach((r, i) => {
      const gap = rnd(...d.gap);
      const n = Math.ceil((N + 3) / gap);
      const v = rnd(...d.speed) * (i % 2 ? 1 : -1); // pistas vizinhas andam ao contrário
      const at = rnd(0, gap);
      for (let j = 0; j < n; j++) S.mons.push({ kind: kinds[i], r, v, span: n * gap, c: at + j * gap - 2, t: rnd(0, 100) });
    });
    say(S.stage ? AFTER[S.stage - 1] : INTRO);
  }
  function say(str, hold = 110) { S.msg = { str, t: 0, hold }; }

  // ==================================================================== jogador
  function pos() {
    const p = G.player;
    if (!p.hopT) return { c: p.c, r: p.r, z: 0 };
    const k = 1 - p.hopT / HOP;
    return { c: p.fr.c + (p.c - p.fr.c) * k, r: p.fr.r + (p.r - p.fr.r) * k, z: Math.sin(k * Math.PI) * 14 };
  }
  function body() {
    const q = pos();
    const s = proj(q.c, q.r, S.turn);
    return { x: s.x, y: s.y - 30, floor: s.y + 16 };
  }
  function stepPlayer() {
    const p = G.player;
    if (p.inv > 0) p.inv--;
    const tap = MOVES.find(([a]) => pressed(a));
    if (tap) p.buf = tap[1]; // um toque a meio de um salto fica guardado para a aterragem
    if (p.hopT > 0) {
      p.walk += 0.3;
      if (--p.hopT === 0) land();
      if (p.hopT || S.phase !== 'play') return;
    }
    const keep = MOVES.find(([a, d]) => held(a) && d === p.last) || MOVES.find(([a]) => held(a));
    const dir = p.buf || (keep && keep[1]);
    p.buf = null;
    if (!dir) return;
    p.last = dir;
    const [dc, dr] = DIRS[dir];
    if (dc) p.facing = dc;
    const c = p.c + dc;
    const r = p.r + dr;
    if (c < 0 || c >= N || r < 0 || r >= N) return;
    p.fr = { c: p.c, r: p.r };
    p.c = c;
    p.r = r;
    p.hopT = HOP;
    sfx('wall');
  }
  function land() {
    const p = G.player;
    if (p.r !== S.target) return;
    S.done++;
    S.target = S.target ? 0 : N - 1;
    const b = body();
    if (S.stage) burst(b.x, b.y, [LOOKS[S.stage].goal, '#ffffff'], 16 + S.stage * 8, 5);
    if (S.stage > 1) flashAt(b.x, b.y, LOOKS[2].goal, 220, 14);
    if (S.done < def().cross) { sfx('score'); return; }
    // nível limpo: os monstros desfazem-se e o poder deles vem para nós
    sfx('popBig');
    for (const m of S.mons) {
      if (m.c < -0.5 || m.c > N - 0.5) continue;
      const s = proj(m.c, m.r);
      for (let i = 0; i < 6; i++) S.motes.push({ x: s.x + rnd(-16, 16), y: s.y + rnd(-16, 16), vx: rnd(-4, 4), vy: rnd(-4, 4), t: 0, wait: rnd(14, 50), size: 8, color: foeColor(m) });
    }
    S.mons = [];
    S.phase = 'clear';
    S.t = 0;
  }
  const foeColor = (m) => (S.stage ? FOE_COLORS[m.kind] : '#ff2e4d');

  function respawn() {
    Object.assign(G.player, { c: MID, r: S.target ? 0 : N - 1, hopT: 0, buf: null, inv: 90, dead: false });
  }

  // ==================================================================== passo
  function step() {
    kit.tickScreen();
    if (S.wipe && ++S.wipe.t >= tools().WIPE) S.wipe = null;
    if (S.msg && ++S.msg.t >= S.msg.hold + tools().FADE) S.msg = null;
    for (const m of S.mons) {
      m.t++;
      m.c += m.v * G.run.monsterMul();
      if (m.v > 0 && m.c > N + 1) m.c -= m.span;
      if (m.v < 0 && m.c < -2) m.c += m.span;
    }
    if (S.wait > 0) { if (--S.wait === 0) S.first = false; return; }
    const me = body();
    S.motes = tools().stepMotes(S.motes, me.x, me.y);
    const p = G.player;
    if (S.phase === 'turn') { stepTurn(); return; }
    if (S.phase === 'clear') { stepClear(); return; }
    if (p.dead) { if (--G.deathT <= 0) kit.respawn(); return; }
    if (G.run.tickShield()) sfx('catch');
    stepPlayer();
    const q = pos();
    if (S.phase === 'play' && p.inv <= 0 && S.mons.some((m) => Math.abs(m.r - q.r) < 0.5 && Math.abs(m.c - q.c) < 0.66)) kit.killPlayer();
  }
  function stepClear() {
    if (++S.t < 60 || S.motes.length) return;
    const b = body();
    sfx('power');
    if (S.stage === LEVELS.length - 1) {
      S.phase = 'turn';
      S.t = 0;
      say(AFTER[S.stage], TURN);
      return;
    }
    S.wipe = { t: 0, from: S.stage, x: b.x, y: b.y };
    G.level++;
    nextLevel();
  }
  /** O tabuleiro roda até ficar isométrico; depois pergunta-se pela arma. */
  function stepTurn() {
    const p = G.player;
    S.t++;
    const k = clamp((S.t - 20) / TURN, 0, 1);
    S.turn = k * k * (3 - 2 * k);
    if (S.t > 20) p.c += clamp(MID - p.c, -0.08, 0.08); // fica já na casa onde o Crossing mode começa
    if (S.t === 20 + TURN) { G.shake = 14; sfx('level'); }
    if (S.t === 20 + TURN + SETTLE + 20) kit.later(G.story.askWeapon);
  }

  // ==================================================================== desenho: tabuleiro
  const low = document.createElement('canvas');
  low.width = W / PX;
  low.height = H / PX;
  const lg = low.getContext('2d');
  /** Tabuleiro em pixels da arte (um pixel = 4 do ecrã), com o look st e a rotação k. */
  function drawBoard(st, k) {
    const L = LOOKS[st];
    lg.fillStyle = L.bg;
    lg.fillRect(0, 0, low.width, low.height);
    const quad = (c0, r0, c1, r1, col) => {
      lg.fillStyle = col;
      lg.beginPath();
      [[c0, r0], [c1, r0], [c1, r1], [c0, r1]].forEach(([c, r], i) => {
        const q = proj(c, r, k);
        const x = k ? q.x / PX : Math.round(q.x / PX);
        const y = k ? q.y / PX : Math.round(q.y / PX);
        if (i) lg.lineTo(x, y); else lg.moveTo(x, y);
      });
      lg.fill();
    };
    quad(-0.55, -0.55, N - 0.45, N - 0.45, L.line);
    for (let r = 0; r < N; r++) {
      const tone = r === 0 || r === N - 1 ? L.bank : r === MID ? L.mid : L.lane;
      for (let c = 0; c < N; c++) quad(c - 0.464, r - 0.464, c + 0.464, r + 0.464, tone[(r + c) & 1]);
    }
    ctx.drawImage(low, 0, 0, W, H);
  }
  const box = (color, x, y, w, h) => tools().box(color, x, y, w, h);
  function tile(c, r, color, alpha) {
    const s = proj(c, r);
    ctx.globalAlpha = alpha;
    box(color, s.x - CELL / 2 + PX, s.y - CELL / 2 + PX, CELL - 2 * PX, CELL - 2 * PX);
    ctx.globalAlpha = 1;
  }

  function drawMonster(st, m) {
    const s = proj(m.c, m.r);
    // entram e saem pelas beiras do tabuleiro
    const out = Math.max(-0.5 - m.c, m.c - (N - 0.5));
    if (out > 0.5) return;
    if (st === 2) {
      ctx.globalAlpha = clamp(1 - out * 2, 0, 1);
      kit.drawFlyer({ kind: m.kind, x: s.x, y: s.y + Math.sin(m.t * 0.1) * 3, shootT: 999 });
      ctx.globalAlpha = 1;
      return;
    }
    if (out > 0) return;
    if (st === 0) { box('#ff2e4d', s.x - 20, s.y - 20, 40, 40); return; }
    box('#0f1028', s.x - 24, s.y - 24, 48, 48);
    box(FOE_COLORS[m.kind], s.x - 20, s.y - 20, 40, 40);
    box('#ffffff', s.x - 20, s.y - 20, 40, PX);
    const look = m.v > 0 ? PX : -PX;
    for (const e of [-12, 4]) { box('#ffffff', s.x + e, s.y - 8, 8, 12); box('#0f1028', s.x + e + (look > 0 ? PX : 0), s.y - 4, PX, 8); }
  }

  function drawPlayer(k) {
    const p = G.player;
    if (p.dead || (p.inv > 0 && (G.tick >> 2) % 2)) return;
    const q = pos();
    const s = proj(q.c, q.r, k);
    // mais pequeno do que no Crossing mode, para não tapar a casa de cima; cresce com a rotação
    const z = 0.75 + 0.25 * k;
    ctx.save();
    ctx.translate(s.x, s.y + 20 - 16 * k - q.z);
    ctx.scale(z, z);
    kit.drawHero(0, 0, { ...G.run.look(), weapon: null }, { facing: p.facing, walk: p.walk, moving: p.hopT > 0, aim: null });
    ctx.restore();
    if (G.shield) kit.drawShield(s.x, s.y - 30);
  }

  // ==================================================================== desenho: cena
  function drawStage(st) {
    if (S.first) { box('#000000', 0, 0, W, H); return; } // abertura: só o texto
    ctx.save();
    if (st) kit.shakeScreen();
    drawBoard(st, S.turn);
    if (S.phase === 'turn') {
      const a = clamp((S.t - 20 - TURN) / SETTLE, 0, 1); // o desenho definitivo aparece por cima
      if (a) MODES.crossing.drawBoard(a);
    } else {
      if (S.phase === 'play') { // a margem para onde se vai
        const on = 0.25 + 0.2 * Math.sin(G.tick * 0.12);
        for (let c = 0; c < N; c++) tile(c, S.target, LOOKS[st].goal, st ? on : (G.tick >> 4) & 1 ? 1 : 0);
      }
      if (!G.player.dead) tile(G.player.c, G.player.r, G.run.look().color, 0.35);
      drawPips(st);
    }
    // de trás para a frente; na onda, os monstros novos só aparecem no lado novo
    const mons = S.wipe && st === S.wipe.from ? [] : S.mons;
    const row = Math.round(pos().r);
    for (let r = N - 1; r >= 0; r--) {
      for (const m of mons) if (m.r === r) drawMonster(st, m);
      if (r === row) drawPlayer(S.turn);
    }
    for (const m of S.motes) box(m.color, m.x - m.size / 2, m.y - m.size / 2, m.size, m.size);
    if (st) kit.drawParts();
    else for (const q of G.parts) box(q.color, q.x, q.y, PX * 2, PX * 2);
    if (st > 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const b = body();
      if (!G.player.dead) glow(b.x, b.y, G.run.look().color, 200, 0.35);
      for (const m of mons) if (m.c > -0.5 && m.c < N - 0.5) { const s = proj(m.c, m.r); glow(s.x, s.y, FOE_COLORS[m.kind], 110, 0.3); }
      for (const m of S.motes) glow(m.x, m.y, m.color, 60, 0.5);
      for (const f of G.flashes) glow(f.x, f.y, f.color, f.size * 1.6, f.t / f.max);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    kit.drawTexts();
    ctx.restore();
  }
  /** Vidas à esquerda, travessias que faltam à direita. */
  function drawPips(st) {
    const left = kit.isTouch() ? 72 : 32;
    const right = W - (kit.isTouch() ? 112 : 32) - 20;
    for (let i = 0; i < G.lives; i++) box(G.run.look().color, left + i * 28, 16, 20, 20);
    for (let i = 0; i < def().cross; i++) {
      box(LOOKS[st].goal, right - i * 28, 16, 20, 20);
      if (i >= def().cross - S.done) continue;
      box(LOOKS[st].bg, right - i * 28 + PX, 16 + PX, 12, 12);
    }
  }

  function draw() {
    if (S.wipe) tools().drawWipe(S.wipe, S.stage, drawStage);
    else drawStage(S.stage);
    if (S.msg) tools().drawMsg(S.msg, S.stage, 300);
  }

  return {
    id: 'flat',
    name: 'Grelha',
    grid: 'square',
    noGun: true,
    ownHud: true,
    weapon: () => 'blaster',
    enter,
    exit() {},
    step,
    draw,
    body,
    clearField() {},
    nextLevel,
    say,
    respawn,
    onCard() {},
    startAnte() {},
    anteText: '',
    progress: () => ({ k: S.done / def().cross, label: '' }),
    voices: () => (S.phase === 'play' ? S.mons.map((m) => ({ at: () => proj(m.c, m.r), ok: () => S.phase === 'play' && m.c > -0.5 && m.c < N - 0.5 })) : []),
    debug: () => S,
  };
};
