// Modo história: a muralha. No fim do céu há uma parede; do outro lado há luz.
//
// Andas em baixo com um escudo que devolve a bola, e também disparas. A bola tira 3 de vida, um tiro tira 1.
// Deixar cair a bola ou levar com um raio custa uma vida. No 3.º nível só conta fechar o olho que guarda a passagem.
// Para tirar este capítulo da história apaga a linha dele em CHAPTERS (story.js) e o <script> em index.html.

window.GRUTA_MODES.wall = (kit) => {
  'use strict';

  const { G, W, HEROES, PX, clamp, rnd, pick, held, sfx, burst, flashAt, glow, rumble } = kit;

  const X0 = 40;
  const X1 = W - 40;
  const TOP = 60;
  const FLOOR = 700;
  const FEET = 684;
  const PAD_Y = FEET - 78; // altura do escudo, por cima da cabeça
  const PAD_W = 150;
  const CW = 80;
  const CH = 28;
  const COLS = 15;
  const ROW0 = 92;
  const BALL_HIT = 3;
  const SPEED = 9;

  /** rows = filas; hp = vida por fila (de cima para baixo); ball = velocidade da bola; foes = voadores; eye = vida do olho. */
  const LEVELS = [
    { hp: [4, 4, 3, 3, 2, 2], ball: [7, 11], foes: 0, eye: 0 },
    { hp: [6, 6, 5, 5, 3, 3, 3], ball: [7.5, 12], foes: 2, eye: 0 },
    { hp: [7, 7, 6, 6, 5, 5, 4, 4], ball: [7.5, 12], foes: 3, eye: 120 },
  ];
  const NEED = 0.85; // parte da muralha que chega para passar

  let S = {};
  const def = () => LEVELS[S.i];
  const ballR = () => 9 + G.run.shotPad() / 2;

  function setup(i) {
    S = { i, bricks: [], foes: [], bolts: [], balls: [], eye: null, broken: 0, foeT: 200 };
    LEVELS[i].hp.forEach((hp, r) => {
      for (let c = 0; c < COLS; c++) {
        if (i === 1 && c % 5 === 2 && r > 1) continue; // fendas
        if (i === 2 && c > 4 && c < 10 && r > 1 && r < 7) continue; // o lugar do olho
        S.bricks.push({ kind: 'brick', r, c, x: X0 + c * CW + CW / 2, y: ROW0 + r * CH + CH / 2, hw: CW / 2, hh: CH / 2, rad: 24, hp, max: hp, hitT: 0, color: LOOKS[i].bricks[r % LOOKS[i].bricks.length] });
      }
    });
    S.total = Math.ceil(S.bricks.length * NEED);
    if (LEVELS[i].eye) S.eye = { kind: 'eye', x: W / 2, y: ROW0 + 4.5 * CH, rad: 58, hp: LEVELS[i].eye, max: LEVELS[i].eye, hitT: 0, t: 0, color: '#ff3b5c' };
  }
  function place() {
    S.me = { x: W / 2, side: 1, walk: 0, moving: false, a: -Math.PI / 2, aimT: 0 };
    S.bolts = [];
    S.balls = [];
    S.serve = 50;
  }
  const body = () => ({ x: S.me.x, y: FEET - 40 });

  // ==================================================================== jogador
  function step() {
    const m = S.me;
    const aim = kit.vec('fire');
    const move = kit.vec('move');
    const fire = aim ? Math.atan2(Math.min(aim[1], 0), aim[0]) : held('gf') ? -Math.PI / 2 : null;
    if (fire !== null) { m.a = fire; m.aimT = 16; arms.fire(fire); } else if (m.aimT > 0) m.aimT--;
    // aqui a bola não espera: a disparar anda-se, mas mais devagar (menos com o Rambo!)
    const v = move && Math.abs(move[0]) > 0.2 ? move[0] * SPEED * (fire === null || G.run.has('rambo') ? 1 : 0.6) : 0;
    m.moving = !!v;
    if (v) { m.x = clamp(m.x + v, X0 + 50, X1 - 50); m.walk += 0.3; m.side = Math.sign(v); }
    if (aim && Math.abs(aim[0]) > 0.3) m.side = Math.sign(aim[0]);
    if (S.serve > 0 && --S.serve === 0) launch();
    if (!S.serve && !S.balls.length) {
      if (G.player.inv > 0) S.serve = 30; else kit.killPlayer();
      if (!G.player.dead) S.serve = 30; // o escudo aguentou
      return;
    }
    if (G.player.inv <= 0 && S.bolts.some((b) => !b.dead && Math.abs(b.x - m.x) < 16 && b.y > FEET - 70 && b.y < FEET)) kit.killPlayer();
  }
  function launch() {
    const a = rnd(-0.5, 0.5) - Math.PI / 2;
    S.balls.push({ x: S.me.x, y: PAD_Y - 20, vx: Math.cos(a), vy: Math.sin(a), v: def().ball[0], trail: [] });
    sfx('paddle');
  }

  // ==================================================================== bola
  function stepBall(b) {
    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > 10) b.trail.shift();
    const r = ballR();
    const n = 3;
    for (let i = 0; i < n; i++) {
      const ox = b.x;
      const oy = b.y;
      b.x += (b.vx * b.v) / n;
      b.y += (b.vy * b.v) / n;
      if ((b.x < X0 + r && b.vx < 0) || (b.x > X1 - r && b.vx > 0)) { b.vx = -b.vx; b.x = clamp(b.x, X0 + r, X1 - r); sfx('wall'); }
      if (b.y < TOP + r && b.vy < 0) { b.vy = -b.vy; b.y = TOP + r; sfx('wall'); }
      const off = (b.x - S.me.x) / (PAD_W / 2 + r);
      if (!G.player.dead && b.vy > 0 && oy <= PAD_Y + 4 && b.y >= PAD_Y - r && Math.abs(off) <= 1) {
        const a = off * 1.05 - Math.PI / 2 + rnd(-0.05, 0.05);
        b.vx = Math.cos(a);
        b.vy = Math.sin(a);
        b.y = PAD_Y - r;
        b.v = Math.min(def().ball[1], b.v * 1.04);
        sfx('paddle');
        rumble(0.15, 40);
        burst(b.x, PAD_Y, [G.run.look().color, '#ffffff'], 6, 3);
      }
      const hit = targets().find((m) => !m.dead && arms.gap(m, b.x, b.y) < r);
      if (hit) {
        arms.hurt(hit, 'ball', BALL_HIT);
        if (hit.hw) { if (Math.abs(ox - hit.x) > hit.hw) b.vx = Math.sign(ox - hit.x) * Math.abs(b.vx); else b.vy = Math.sign(oy - hit.y || 1) * Math.abs(b.vy); } else {
          const d = Math.hypot(ox - hit.x, oy - hit.y) || 1; // redondo: sai na direção de onde bateu
          const nx = (ox - hit.x) / d;
          const ny = (oy - hit.y) / d;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; }
        }
        b.x = ox;
        b.y = oy;
        if (Math.abs(b.vy) < 0.2) { b.vy = 0.25 * (Math.sign(b.vy) || 1); const l = Math.hypot(b.vx, b.vy); b.vx /= l; b.vy /= l; } // nunca fica a andar só de lado
        return;
      }
    }
    if (b.y > FLOOR + 20) { b.dead = true; sfx('miss'); }
  }

  // ==================================================================== quem guarda a muralha
  function bolt(x, y, a, v, color) { S.bolts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, color }); }
  const toMe = (o) => Math.atan2(FEET - 40 - o.y, S.me.x - o.x);
  function idle() {
    const mul = G.run.monsterMul();
    for (const o of S.bricks) if (o.hitT > 0) o.hitT--;
    S.balls.forEach(stepBall);
    if (S.foes.length < def().foes && --S.foeT <= 0) {
      S.foeT = rnd(200, 340);
      const dir = pick([-1, 1]);
      const hp = 1 + S.i;
      S.foes.push({ kind: pick(['big', 'small', 'medusa']), x: dir > 0 ? X0 - 40 : X1 + 40, y: rnd(370, 440), dir, t: rnd(0, 99), rad: 26, hp, maxHp: hp, hitT: 0, shootT: rnd(80, 150), color: '#a78bfa' });
    }
    for (const f of S.foes) {
      f.t++;
      if (f.hitT > 0) f.hitT--;
      f.x += 2 * f.dir * mul;
      f.y += Math.sin(f.t * 0.05);
      if (f.x > X1 - 30) f.dir = -1;
      if (f.x < X0 + 30) f.dir = 1;
      if ((f.shootT -= mul) <= 0) { f.shootT = rnd(130, 210); bolt(f.x, f.y + 16, Math.PI / 2, 4.6, '#fde047'); sfx('zap'); }
    }
    const e = S.eye;
    if (e) {
      if (e.hitT > 0) e.hitT--;
      const n = Math.floor((e.t += mul) / 130);
      if (n !== e.n) {
        e.n = n;
        if (n) { for (const o of n % 3 ? [0] : [-0.3, 0, 0.3]) bolt(e.x, e.y + 40, toMe(e) + o, 4.8, '#fb7185'); sfx('zap2'); }
      }
    }
    for (const b of S.bolts) { b.t++; b.x += b.vx; b.y += b.vy; if (b.y > FLOOR || b.x < X0 || b.x > X1) b.dead = true; }
    for (const k of ['bricks', 'foes', 'bolts', 'balls']) S[k] = S[k].filter((o) => !o.dead);
  }
  function kill(o) {
    burst(o.x, o.y, [o.color, '#ffffff'], o.kind === 'brick' ? 8 : 24, 5);
    if (o.kind === 'brick') { S.broken++; G.score += G.run.points(50); sfx('pop'); return; }
    flashAt(o.x, o.y, o.color, o.rad * 5, 12);
    sfx('popBig');
    if (o.kind !== 'eye') { kit.addScore(200, o.x, o.y - 20); return; }
    S.eye = null;
    G.shake = 30;
    G.flash = 14;
    sfx('roar');
    kit.addScore(6000, o.x, o.y);
  }

  const targets = () => [...S.bricks, ...S.foes, ...(S.eye ? [S.eye] : [])];
  const arms = window.GRUTA_ARMS(kit, {
    box: [X0, TOP, X1, FLOOR],
    main: () => HEROES[G.hero].weapon,
    body,
    targets,
    bolts: () => S.bolts,
    kill,
    spot: () => ({ x: rnd(X0 + 100, X1 - 100), y: FEET }),
  });

  // ==================================================================== desenho
  const box = (col, x, y, w, h) => kit.MODES.story.tools.box(col, x, y, w, h);
  function paint(L, i) {
    // o outro lado: vê-se luz pelos buracos
    const rows = LEVELS[i].hp.length;
    box(L.edge, X0 - 2 * PX, TOP - 2 * PX, X1 - X0 + 4 * PX, 2 * PX);
    box(L.edge, X0 - 2 * PX, TOP, 2 * PX, FLOOR - TOP);
    box(L.edge, X1, TOP, 2 * PX, FLOOR - TOP);
    if (i) {
      for (let k = 0; k < rows + 5; k++) { kit.ctx.globalAlpha = (0.55 - k * 0.04) * (i === 2 ? 0.7 : 0.6); if (kit.ctx.globalAlpha > 0) box(L.beyond, X0, TOP + k * CH, X1 - X0, CH); }
      kit.ctx.globalAlpha = 1;
      box(L.edge, X0, FEET, X1 - X0, PX);
    }
    for (const o of S.bricks) {
      const x = o.x - o.hw;
      const y = o.y - o.hh;
      const c = o.hitT > 4 ? '#ffffff' : o.color;
      if (i === 0) { box(c, x + PX, y + PX, CW - 2 * PX, CH - 2 * PX); } else {
        box(L.bg, x, y, CW, CH);
        box(c, x + PX / 2, y + PX / 2, CW - PX, CH - PX);
        box(i === 2 ? '#120a20' : L.bg, x + 2 * PX, y + 2 * PX, CW - 4 * PX, CH - 4 * PX);
        if (i === 1) box(c, x + 3 * PX, y + 3 * PX, CW - 6 * PX, PX);
      }
      if (o.hp <= o.max / 2) { box(L.bg, x + 28, y + 4, PX, 12); box(L.bg, x + 32, y + 12, 12, PX); box(L.bg, x + 44, y + 12, PX, 12); } // rachado
    }
    if (S.eye) drawEye(S.eye);
    for (const f of S.foes) { kit.drawFlyer({ ...f, shootT: 999 }); kit.drawPips(f.x, f.y - 30, f); }
    S.bolts.forEach(kit.drawBolt);

    const me = G.run.look();
    const r = ballR();
    for (const b of S.balls) {
      b.trail.forEach((q, n) => { if (i) { kit.ctx.globalAlpha = n / 25; box(me.color, q.x - r * 0.7, q.y - r * 0.7, r * 1.4, r * 1.4); } });
      kit.ctx.globalAlpha = 1;
      box('#ffffff', b.x - r, b.y - r, r * 2, r * 2);
    }
    const p = G.player;
    if (p.dead || (p.inv > 0 && p.star <= 0 && (G.tick >> 2) % 2)) return;
    const m = S.me;
    if (S.serve > 0) box('#ffffff', m.x - r, PAD_Y - 24 - r, r * 2, r * 2);
    kit.ctx.save();
    kit.ctx.translate(m.x, FEET);
    kit.ctx.scale(0.75, 0.75);
    kit.drawHero(0, 0, { ...me, weapon: HEROES[G.hero].weapon }, { facing: m.side, walk: m.walk, moving: m.moving, aim: m.aimT > 0 ? (Math.sin(m.a) < -0.8 ? 'up' : 'side') : null, off: G.run.offWeapon });
    kit.ctx.restore();
    box(me.color, m.x - PAD_W / 2, PAD_Y, PAD_W, 3 * PX);
    if (i) box('#ffffff', m.x - PAD_W / 2 + PX, PAD_Y + PX, PAD_W - 2 * PX, PX);
  }
  function drawEye(e) {
    const c = e.hitT > 4 ? '#ffffff' : e.color;
    for (let y = -56; y < 56; y += 8) { const w = Math.round(Math.sqrt(1 - (y / 56) ** 2) * 14) * 8; box(c, e.x - w, e.y + y, w * 2, 8); }
    for (let y = -40; y < 40; y += 8) { const w = Math.round(Math.sqrt(1 - (y / 40) ** 2) * 11) * 8; box('#fff1f2', e.x - w, e.y + y, w * 2, 8); }
    const a = toMe(e);
    const px = e.x + Math.cos(a) * 34;
    const py = e.y + Math.sin(a) * 14;
    box('#7f1d1d', px - 24, py - 24, 48, 48);
    box('#0b0915', px - 12, py - 16, 24, 32);
    box('#ffffff', px - 16, py - 16, 8, 8);
    box('#2a0a14', W / 2 - 200, 24, 400, 8);
    box('#ff3b5c', W / 2 - 200, 24, 400 * (e.hp / e.max), 8);
  }
  function bloom() {
    const c = G.run.look().color;
    if (!G.player.dead) for (const o of [-50, 0, 50]) glow(S.me.x + o, PAD_Y, c, 120, 0.4);
    for (const b of S.balls) glow(b.x, b.y, '#ffffff', 130, 0.6);
    for (const o of S.bricks) if ((o.r + o.c) % 2) glow(o.x, o.y, o.color, 130, 0.16);
    for (const f of S.foes) glow(f.x, f.y, f.color, 110, 0.3);
    if (S.eye) glow(S.eye.x, S.eye.y, '#ff3b5c', 360, 0.45);
  }

  const LOOKS = [
    { bg: '#000000', edge: '#9ca3af', msg: '#ffffff', bricks: ['#ef4444', '#f97316', '#22c55e', '#eab308', '#3b82f6', '#a855f7'] },
    { bg: '#0f1028', edge: '#5a62b8', beyond: '#fde68a', msg: '#ffffff', bricks: ['#8f98e8', '#7c86dd', '#6871c9', '#5a62b8'] },
    { bg: '#05040b', edge: '#c084fc', beyond: '#f0abfc', msg: '#a5f3fc', bricks: ['#f472b6', '#c084fc', '#818cf8', '#22d3ee'] },
  ];
  return window.GRUTA_CHAPTER(kit, {
    id: 'wall',
    name: 'Muralha',
    free: true,
    weapon: () => HEROES[G.hero].weapon,
    lines: ['THERE IS A WALL AROUND THE SKY', 'LIGHT IS COMING THROUGH', 'IT SEES US. CLOSE IT.'],
    hints: ['A / D MOVES · ARROWS SHOOT · DO NOT DROP THE BALL', 'LEFT THUMB MOVES · RIGHT THUMB SHOOTS · DO NOT DROP THE BALL'],
    looks: LOOKS,
    msgY: 430,
    arms,
    setup,
    place,
    step,
    idle,
    paint,
    bloom,
    body,
    foes: () => [...S.foes, ...(S.eye ? [S.eye] : []), ...S.bricks],
    voices: () => [...S.foes, ...(S.eye ? [S.eye] : S.bricks.filter((o) => o.y > 170))],
    wipeFoes() { S.foes = []; S.bricks = []; S.bolts = []; S.balls = []; },
    goal: () => (def().eye ? { n: def().eye - Math.ceil(S.eye ? S.eye.hp : 0), of: def().eye } : { n: S.broken, of: S.total }),
    debug: () => ({ S }),
  });
};
