// Modo história: o enxame. Já não és um, és muitos, e desta vez os invasores somos nós.
//
// Mexes o enxame todo; cada raio que acerta leva só um de nós, e quando não sobra ninguém perde-se uma vida.
// Cada defensor destruído passa para o nosso lado (volta um dos que caíram) e o enxame desce mais um pouco.
// No 3.º nível está o último canhão deles.
// Para tirar este capítulo da história apaga a linha dele em CHAPTERS (story.js) e o <script> em index.html.

window.GRUTA_MODES.swarm = (kit) => {
  'use strict';

  const { G, W, HEROES, PX, ctx, clamp, rnd, pick, held, sfx, burst, flashAt, glow, rumble, scaleHp } = kit;

  const GROUND = 676;
  const GX = 58; // distância entre dois de nós
  const GY = 62;
  const SPEED = 5;
  const HIT_R = 20;

  /** cols x rows = tamanho do enxame; kills = defensores a destruir; out = ao mesmo tempo; every = passos entre tiros; boss = vida do último canhão. */
  const LEVELS = [
    { cols: 6, rows: 2, kills: 24, out: 5, hp: 3, every: 150, boss: 0 },
    { cols: 7, rows: 3, kills: 36, out: 6, hp: 6, every: 135, boss: 0 },
    { cols: 9, rows: 3, kills: 0, out: 4, hp: 7, every: 140, boss: 900 },
  ];

  let S = {};
  const def = () => LEVELS[S.i];
  const at = (u) => ({ x: S.me.x + (u.c - (def().cols - 1) / 2) * GX + Math.sin(G.tick * 0.05 + u.c + u.r * 2) * 4, y: S.me.y + (u.r - (def().rows - 1) / 2) * GY + Math.cos(G.tick * 0.06 + u.c * 2) * 4 });
  const alive = () => S.us.filter((u) => u.on);
  const body = () => ({ x: S.me.x, y: S.me.y });

  function setup(i) {
    S = { i, foes: [], bolts: [], shields: [], boss: null, killed: 0, foeT: 0, us: [], me: { x: W / 2, y: 190, a: Math.PI / 2, aimT: 0 }, turn: 0 };
    for (const c of [220, 500, 780, 1060]) {
      for (let x = 0; x < 5; x++) for (let y = 0; y < 2; y++) S.shields.push({ kind: 'shield', x: c - 48 + x * 24, y: 560 + y * 24, hw: 12, hh: 12, rad: 14, hp: 12, max: 12, hitT: 0, color: '#4ade80' });
    }
    if (LEVELS[i].boss) S.boss = { kind: 'boss', x: W / 2, y: GROUND - 34, dir: 1, rad: 56, hp: LEVELS[i].boss, max: LEVELS[i].boss, hitT: 0, t: 0, color: '#ff3b5c' };
    for (let n = 0; n < LEVELS[i].out; n++) addFoe();
  }
  /** O enxame volta inteiro. */
  function place() {
    S.us = [];
    for (let r = 0; r < def().rows; r++) for (let c = 0; c < def().cols; c++) S.us.push({ c, r, on: true, back: 0 });
    Object.assign(S.me, { x: W / 2, aimT: 0 });
    S.bolts = [];
  }
  function addFoe() {
    const hp = scaleHp(def().hp);
    const dir = pick([-1, 1]);
    S.foes.push({ kind: pick(['big', 'small', 'medusa']), x: dir > 0 ? -30 : W + 30, y: GROUND - 24, to: rnd(80, W - 80), wait: 0, rad: 24, hp, maxHp: hp, hitT: 0, shootT: rnd(0.4, 1.2) * def().every, color: '#a78bfa' });
  }

  // ==================================================================== nós
  function step() {
    const m = S.me;
    const aim = kit.vec('fire');
    const move = kit.vec('move');
    const fire = aim ? Math.atan2(Math.max(aim[1], 0), aim[0]) : held('gf') ? Math.PI / 2 : null;
    if (fire !== null) { m.a = fire; m.aimT = 16; arms.fire(fire); } else if (m.aimT > 0) m.aimT--;
    const slow = fire === null || G.run.has('rambo') ? 1 : 0.5; // a disparar anda-se a meio gás (menos com o Rambo!)
    const us = alive();
    const cs = us.map((u) => (u.c - (def().cols - 1) / 2) * GX); // quem falta nas pontas deixa chegar mais longe
    if (move) m.x = clamp(m.x + move[0] * SPEED * slow, 40 - Math.min(...cs), W - 40 - Math.max(...cs));
    const g = goal();
    const low = 170 + 150 * clamp(g.n / g.of, 0, 1);
    m.y += (low + (move ? move[1] * 60 : 0) - m.y) * 0.04;
    for (const b of S.bolts) {
      if (b.dead) continue;
      const u = us.find((q) => q.on && Math.hypot(at(q).x - b.x, at(q).y - b.y) < HIT_R);
      if (!u) continue;
      b.dead = true;
      if (G.player.inv > 0 || G.player.star > 0) continue;
      if (G.run.absorbHit()) { flashAt(b.x, b.y, '#93c5fd', 220, 12); sfx('zap2'); continue; }
      u.on = false;
      const q = at(u);
      burst(q.x, q.y, [G.run.look().color, '#ffffff'], 18, 5);
      sfx('miss');
      rumble(0.3, 80);
      G.shake = Math.max(G.shake, 6);
    }
    if (!alive().length) { G.player.inv = 0; kit.killPlayer(); }
  }
  /** Quem dispara: até três da fila da frente, à vez. */
  function muzzles() {
    const front = new Map();
    for (const u of alive()) if (!front.has(u.c) || front.get(u.c).r < u.r) front.set(u.c, u);
    const list = [...front.values()];
    const n = Math.min(3, list.length);
    S.turn++;
    return Array.from({ length: n }, (_, k) => at(list[(S.turn + Math.floor((k * list.length) / n)) % list.length]));
  }

  // ==================================================================== eles
  function bolt(x, y, a, v, color) { S.bolts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, color }); }
  const toUs = (o) => { const u = pick(alive()); const q = u ? at(u) : S.me; return Math.atan2(q.y - o.y, q.x - o.x); };
  function idle() {
    const mul = G.run.monsterMul();
    for (const o of S.shields) if (o.hitT > 0) o.hitT--;
    if (S.foes.length < def().out && --S.foeT <= 0) { S.foeT = 45; addFoe(); }
    for (const f of S.foes) {
      if (f.hitT > 0) f.hitT--;
      if (f.wait > 0) f.wait--;
      else {
        const d = f.to - f.x;
        f.x += clamp(d, -2.4 * mul, 2.4 * mul);
        if (Math.abs(d) < 3) { f.wait = rnd(20, 90); f.to = rnd(80, W - 80); }
      }
      if ((f.shootT -= mul) <= 0 && f.x > 20 && f.x < W - 20) { f.shootT = rnd(0.8, 1.3) * def().every; bolt(f.x, f.y - 20, Math.random() < 0.5 ? -Math.PI / 2 : toUs(f), 5, '#fde047'); sfx('shoot'); }
    }
    const b = S.boss;
    if (b) {
      if (b.hitT > 0) b.hitT--;
      b.x += 1.3 * b.dir * mul;
      if (b.x > W - 120) b.dir = -1;
      if (b.x < 120) b.dir = 1;
      const n = Math.floor((b.t += mul) / (b.hp < b.max / 2 ? 80 : 110));
      if (n !== b.n) {
        b.n = n;
        if (n) { for (const o of n % 3 ? [0] : [-0.5, -0.25, 0, 0.25, 0.5]) bolt(b.x, b.y - 60, (n % 3 ? toUs(b) : -Math.PI / 2) + o, 5.2, '#fb7185'); sfx('zap2'); }
      }
    }
    for (const q of S.bolts) { q.t++; q.x += q.vx; q.y += q.vy; if (q.y < 48 || q.x < -10 || q.x > W + 10) q.dead = true; }
    for (const k of ['foes', 'bolts', 'shields']) S[k] = S[k].filter((o) => !o.dead);
  }
  function kill(o) {
    burst(o.x, o.y, [o.color, '#ffffff'], o.kind === 'shield' ? 6 : 24, 5);
    if (o.kind === 'shield') { sfx('clink'); return; }
    flashAt(o.x, o.y, o.color, o.rad * 5, 12);
    sfx('popBig');
    if (o.kind === 'boss') {
      S.boss = null;
      G.shake = 30;
      G.flash = 14;
      sfx('roar');
      for (let i = 0; i < 6; i++) flashAt(o.x + rnd(-90, 90), o.y + rnd(-60, 30), pick(['#ff3b5c', '#fde047']), 300, 20 + i * 4);
      kit.addScore(8000, o.x, o.y - 60);
      return;
    }
    S.killed++;
    kit.addScore(200, o.x, o.y - 24);
    const u = S.us.find((q) => !q.on);
    if (u) { u.on = true; u.back = 30; const q = at(u); kit.popText(q.x, q.y - 30, 'JOINED', '#4ade80'); sfx('catch'); } // agora é um de nós
  }

  const arms = window.GRUTA_ARMS(kit, {
    box: [0, 48, W, GROUND],
    main: () => HEROES[G.hero].weapon,
    body,
    muzzles,
    targets: () => [...S.foes, ...S.shields, ...(S.boss ? [S.boss] : [])],
    bolts: () => S.bolts,
    kill,
    spot: () => ({ x: rnd(200, W - 200), y: rnd(330, 420) }),
  });

  // ==================================================================== desenho
  const box = (col, x, y, w, h) => kit.MODES.story.tools.box(col, x, y, w, h);
  const stars = Array.from({ length: 90 }, () => ({ x: rnd(0, W), y: rnd(50, 520) }));
  function paint(L, i) {
    for (const s of stars) box(L.star, s.x, s.y, PX, PX);
    if (i) { // o que resta da cidade
      for (let n = 0; n < 32; n++) { const h = 24 + ((n * 61) % 90); box(L.ruins, n * 40, GROUND - h, 36, h); }
    }
    box(L.ground, 0, GROUND, W, 720 - GROUND);
    box(L.edge, 0, GROUND, W, PX);
    for (const o of S.shields) {
      const c = o.hitT > 4 ? '#ffffff' : L.shield;
      box(c, o.x - 12, o.y - 12, 24, 24);
      if (o.hp < o.max) box(L.bg, o.x - 4, o.y - 12, 8, 12);
      if (o.hp <= o.max / 2) box(L.bg, o.x - 12, o.y + 4, 16, 8);
    }
    for (const f of S.foes) {
      if (i === 0) { const c = f.hitT > 4 ? '#ffffff' : L.shield; box(c, f.x - 24, f.y, 48, 20); box(c, f.x - 4, f.y - 16, 8, 16); } else { box(L.edge, f.x - 22, f.y + 16, 44, 8); kit.drawFlyer({ ...f, shootT: 999 }); }
      kit.drawPips(f.x, f.y - 30, f);
    }
    if (S.boss) drawBoss(S.boss, L);
    S.bolts.forEach(kit.drawBolt);

    const p = G.player;
    if (p.dead || (p.inv > 0 && p.star <= 0 && (G.tick >> 2) % 2)) return;
    const m = S.me;
    const look = { ...G.run.look(), weapon: HEROES[G.hero].weapon };
    const aim = m.aimT > 0 ? (Math.sin(m.a) > 0.8 ? 'down' : 'side') : null;
    for (const u of S.us) {
      if (!u.on) continue;
      if (u.back > 0) { u.back--; if ((G.tick >> 2) & 1) continue; }
      const q = at(u);
      ctx.save();
      ctx.translate(q.x, q.y + 26);
      ctx.scale(0.5, 0.5);
      kit.drawHero(0, 0, look, { facing: Math.cos(m.a) < -0.2 ? -1 : 1, walk: G.tick * 0.12 + u.c, moving: true, aim, off: null });
      ctx.restore();
    }
  }
  function drawBoss(b, L) {
    const c = b.hitT > 4 ? '#ffffff' : b.color;
    box('#3f0d18', b.x - 72, b.y + 4, 144, 32);
    box(c, b.x - 64, b.y - 12, 128, 24);
    box(c, b.x - 40, b.y - 36, 80, 28);
    box('#fff1f2', b.x - 20, b.y - 28, 40, 24); // ainda há alguém lá dentro
    box('#0b0915', b.x - 6 + clamp((S.me.x - b.x) / 40, -10, 10), b.y - 24, 12, 16);
    box(c, b.x - 8, b.y - 72, 16, 40);
    for (let n = 0; n < 6; n++) box(L.bg, b.x - 60 + n * 22, b.y + 16, 10, 8);
    box('#2a0a14', W / 2 - 200, 24, 400, 8);
    box('#ff3b5c', W / 2 - 200, 24, 400 * (b.hp / b.max), 8);
  }
  function bloom() {
    const c = G.run.look().color;
    if (!G.player.dead) for (const u of alive()) if ((u.c + u.r) % 2 === 0) { const q = at(u); glow(q.x, q.y, c, 130, 0.35); }
    for (const f of S.foes) glow(f.x, f.y, f.color, 110, 0.35);
    if (S.boss) glow(S.boss.x, S.boss.y - 20, '#ff3b5c', 320, 0.45);
  }

  const goal = () => (def().boss ? { n: def().boss - Math.ceil(S.boss ? S.boss.hp : 0), of: def().boss } : { n: S.killed, of: def().kills });
  return window.GRUTA_CHAPTER(kit, {
    id: 'swarm',
    name: 'Enxame',
    free: true,
    weapon: () => HEROES[G.hero].weapon,
    lines: ['WE ARE THE INVADERS', 'EVERY ONE OF THEM BECOMES US', 'ONLY ONE OF THEM IS LEFT'],
    hints: ['WASD MOVES ALL OF US · ARROWS SHOOT', 'LEFT THUMB MOVES ALL OF US · RIGHT THUMB SHOOTS'],
    looks: [
      { bg: '#000000', star: '#4b5563', ground: '#000000', edge: '#22c55e', shield: '#22c55e', msg: '#ffffff' },
      { bg: '#0f1028', star: '#4b52a0', ruins: '#1b1d42', ground: '#262a5c', edge: '#5a62b8', shield: '#5fae7b', msg: '#fde68a' },
      { bg: '#05040b', star: '#3b2a63', ruins: '#120d24', ground: '#0d0a1c', edge: '#4ade80', shield: '#4ade80', msg: '#a5f3fc' },
    ],
    msgY: 400,
    arms,
    setup,
    place,
    step,
    idle,
    paint,
    bloom,
    body,
    foes: () => [...S.foes, ...(S.boss ? [S.boss] : []), ...S.shields],
    voices: () => (S.boss ? [S.boss, ...S.foes] : S.foes),
    wipeFoes() { S.foes = []; S.shields = []; S.bolts = []; },
    goal,
    debug: () => ({ S }),
  });
};
