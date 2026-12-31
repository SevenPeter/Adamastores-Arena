// Modo história: a cidade. Aqui és um gigante, e o que está à tua frente são casas.
//
// Tudo o que tocas desfaz-se: prédios e tanques. Só os raios te magoam. Um bloco sem nada por baixo cai.
// W ou para cima salta; ao cair, o chão treme e os blocos por perto levam com isso.
// Para tirar este capítulo da história apaga a linha dele em CHAPTERS (story.js) e o <script> em index.html.

window.GRUTA_MODES.city = (kit) => {
  'use strict';

  const { G, W, HEROES, PX, ctx, clamp, rnd, pick, held, sfx, burst, flashAt, glow, rumble, scaleHp } = kit;

  const GROUND = 640;
  const B = 40; // lado de um bloco
  const SPEED = 5;
  const JUMP = 15;
  const GRAV = 0.6;
  const CRUSH = 9; // passos entre dentadas
  const NEED = 0.9;

  /** towers = [coluna, largura, altura] em blocos; hp = vida de um bloco; tanks, flyers = ao mesmo tempo; every = passos entre tiros. */
  const LEVELS = [
    { towers: [[2, 3, 5], [8, 2, 7], [19, 3, 6], [25, 3, 4]], hp: 8, tanks: 1, flyers: 0, every: 170, z: 1.5 },
    { towers: [[1, 3, 7], [6, 3, 5], [10, 2, 9], [19, 3, 8], [24, 2, 6], [28, 3, 9]], hp: 11, tanks: 2, flyers: 1, every: 150, z: 1.8 },
    { towers: [[1, 2, 10], [4, 4, 7], [9, 3, 11], [18, 3, 9], [22, 3, 12], [27, 4, 8]], hp: 13, tanks: 2, flyers: 2, every: 130, z: 2.1 },
  ];

  let S = {};
  const def = () => LEVELS[S.i];
  const tall = () => 92 * def().z;
  const body = () => ({ x: S.me.x, y: S.me.y - tall() * 0.55 });

  function setup(i) {
    S = { i, blocks: [], tanks: [], foes: [], bolts: [], broken: 0, tankT: 120, foeT: 200 };
    const hp = scaleHp(LEVELS[i].hp);
    LEVELS[i].towers.forEach(([c, w, h], n) => {
      for (let x = 0; x < w; x++) for (let r = 0; r < h; r++) S.blocks.push({ kind: 'block', n, col: c + x, r, x: (c + x) * B + B / 2, y: GROUND - r * B - B / 2, vy: 0, hw: B / 2, hh: B / 2, rad: 22, hp, max: hp, hitT: 0, lit: Math.random() < 0.6, color: LOOKS[i].towers[n % LOOKS[i].towers.length] });
    });
    S.total = Math.ceil(S.blocks.length * NEED);
  }
  function place() {
    S.me = { x: W / 2 - 20, y: GROUND, vy: 0, side: 1, walk: 0, moving: false, a: 0, aimT: 0, bite: 0 };
    S.bolts = [];
  }

  // ==================================================================== o gigante
  function step() {
    const m = S.me;
    const aim = kit.vec('fire');
    const move = kit.vec('move');
    const fire = aim ? Math.atan2(aim[1], aim[0]) : held('gf') ? (m.side > 0 ? 0 : Math.PI) : null;
    if (fire !== null) { m.a = fire; m.aimT = 16; if (Math.abs(Math.cos(fire)) > 0.2) m.side = Math.sign(Math.cos(fire)); arms.fire(fire); } else if (m.aimT > 0) m.aimT--;
    const free = fire === null || G.run.has('rambo') || m.y < GROUND; // a disparar fica-se parado (menos com o Rambo!)
    const near = S.blocks.some((o) => arms.gap(o, m.x, clamp(o.y, m.y - tall(), m.y)) < 24 * def().z);
    const v = move && Math.abs(move[0]) > 0.25 && free ? move[0] * SPEED * (near ? 0.6 : 1) : 0; // a atravessar um prédio anda-se mais devagar
    m.moving = !!v;
    if (v) { m.x = clamp(m.x + v, 40, W - 40); m.walk += 0.16; if (fire === null) m.side = Math.sign(v); }
    if (move && move[1] < -0.5 && m.y >= GROUND && free) { m.vy = -JUMP; sfx('runner'); }
    m.vy += GRAV;
    m.y += m.vy;
    if (m.y >= GROUND) {
      if (m.vy > 6) stomp();
      m.y = GROUND;
      m.vy = 0;
    }
    const w = 24 * def().z;
    const inBody = (o, pad = 0) => Math.abs(o.x - m.x) < w + pad && o.y > m.y - tall() - pad && o.y < m.y + pad;
    if (m.bite > 0) m.bite--;
    else {
      const eat = S.blocks.filter((o) => !o.dead && inBody(o, 16));
      for (const o of eat) arms.hurt(o, 'body', 2);
      if (eat.length) { m.bite = CRUSH; G.shake = Math.max(G.shake, 4); rumble(0.2, 50); }
    }
    for (const o of [...S.tanks, ...S.foes]) if (!o.dead && inBody(o, 10)) arms.hurt(o, 'body', 99);
    if (G.player.star <= 0 && G.player.inv <= 0 && S.bolts.some((b) => !b.dead && Math.abs(b.x - m.x) < 13 * def().z && b.y > m.y - tall() * 0.95 && b.y < m.y)) kit.killPlayer();
  }
  function stomp() {
    const m = S.me;
    G.shake = 12;
    sfx('popBig');
    rumble(0.5, 120);
    burst(m.x, GROUND, ['#94a3b8', '#475569', '#ffffff'], 24, 6);
    G.rings.push({ x: m.x, y: GROUND, r: 150, t: 14, max: 14, color: '#94a3b8' });
    for (const o of [...S.blocks, ...S.tanks]) if (!o.dead && Math.abs(o.x - m.x) < 170 && o.y > GROUND - 90) arms.hurt(o, 'body', 2);
  }

  // ==================================================================== a cidade defende-se
  function bolt(o, a, v, color) { S.bolts.push({ x: o.x, y: o.y - 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, color }); }
  const toMe = (o) => { const b = body(); return Math.atan2(b.y - o.y, b.x - o.x); };
  function idle() {
    const mul = G.run.monsterMul();
    // blocos: cada um cai até ao chão ou ao de baixo
    const cols = new Map();
    for (const o of S.blocks) { if (o.hitT > 0) o.hitT--; (cols.get(o.col) || cols.set(o.col, []).get(o.col)).push(o); }
    for (const list of cols.values()) {
      list.sort((a, b) => b.y - a.y);
      list.forEach((o, n) => {
        const rest = n ? list[n - 1].y - B : GROUND - B / 2;
        if (o.y >= rest) { if (o.vy > 5) { burst(o.x, o.y + B / 2, ['#94a3b8', '#64748b'], 4, 2); G.shake = Math.max(G.shake, 3); } o.y = rest; o.vy = 0; } else { o.vy += 0.5; o.y = Math.min(rest, o.y + o.vy); }
      });
    }
    if (S.tanks.length < def().tanks && --S.tankT <= 0) {
      S.tankT = rnd(160, 260);
      const dir = pick([-1, 1]);
      const hp = scaleHp(3);
      S.tanks.push({ kind: 'tank', x: dir > 0 ? -40 : W + 40, y: GROUND - 16, dir, rad: 24, hp, maxHp: hp, hitT: 0, shootT: 100, color: '#84cc16' });
    }
    for (const o of S.tanks) {
      if (o.hitT > 0) o.hitT--;
      const d = S.me.x - o.x;
      o.dir = Math.sign(d) || 1;
      if (Math.abs(d) > 380) o.x += o.dir * 1.6 * mul; else if (Math.abs(d) < 260) o.x = clamp(o.x - o.dir * 1.1 * mul, 30, W - 30);
      if ((o.shootT -= mul) <= 0 && o.x > 0 && o.x < W) { o.shootT = def().every * rnd(0.9, 1.4); bolt(o, toMe(o), 4.6, '#fde047'); sfx('shoot'); }
    }
    if (S.foes.length < def().flyers && --S.foeT <= 0) {
      S.foeT = rnd(200, 320);
      const dir = pick([-1, 1]);
      const hp = scaleHp(2);
      S.foes.push({ kind: pick(['big', 'medusa', 'small']), x: dir > 0 ? -40 : W + 40, y: rnd(110, 220), dir, t: rnd(0, 99), rad: 28, hp, maxHp: hp, hitT: 0, shootT: rnd(80, 140), color: '#a78bfa' });
    }
    for (const f of S.foes) {
      f.t++;
      if (f.hitT > 0) f.hitT--;
      f.x += 2.2 * f.dir * mul;
      f.y += Math.sin(f.t * 0.04) * 1.2;
      if (f.x > W - 50) f.dir = -1;
      if (f.x < 50) f.dir = 1;
      if ((f.shootT -= mul) <= 0) { f.shootT = def().every * rnd(0.9, 1.4); bolt(f, toMe(f), 4.4, '#c4b5fd'); sfx('zap'); }
    }
    for (const b of S.bolts) { b.t++; b.x += b.vx; b.y += b.vy; if (b.x < -20 || b.x > W + 20 || b.y > GROUND || b.y < 40) b.dead = true; }
    for (const k of ['blocks', 'tanks', 'foes', 'bolts']) S[k] = S[k].filter((o) => !o.dead);
  }
  function kill(o) {
    burst(o.x, o.y, [o.color, '#ffffff', '#64748b'], o.kind === 'block' ? 9 : 22, 5);
    if (o.kind === 'block') { S.broken++; G.score += G.run.points(40); sfx('pop'); return; }
    flashAt(o.x, o.y, '#f97316', 170, 12);
    sfx('popBig');
    kit.addScore(o.kind === 'tank' ? 150 : 200, o.x, o.y - 24);
  }

  const arms = window.GRUTA_ARMS(kit, {
    box: [0, 48, W, GROUND],
    main: () => HEROES[G.hero].weapon,
    body,
    targets: () => [...S.tanks, ...S.foes, ...S.blocks],
    bolts: () => S.bolts,
    kill,
    spot: () => ({ x: rnd(120, W - 120), y: GROUND }),
  });

  // ==================================================================== desenho
  const box = (col, x, y, w, h) => kit.MODES.story.tools.box(col, x, y, w, h);
  function paint(L, i) {
    if (i) { // cidade ao longe
      for (let n = 0; n < 32; n++) { const h = 90 + ((n * 97) % 170); box(L.far, n * 40, GROUND - h, 40, h); if (n % 3 === 0) box(L.farLit, n * 40 + 12, GROUND - h + 20, PX, PX); }
      const r = 72; // a lua
      for (let y = -r; y < r; y += 8) { const w = Math.round(Math.sqrt(r * r - y * y) / 8) * 8; box(L.moon, 1010 - w, 150 + y, w * 2, 8); }
    }
    box(L.ground, 0, GROUND, W, 80);
    if (i) box(L.edge, 0, GROUND, W, PX);
    for (const o of S.blocks) {
      const x = o.x - B / 2;
      const y = o.y - B / 2;
      const c = o.hitT > 4 ? '#ffffff' : L.ink || o.color;
      box(c, x, y, B, B);
      if (i === 2) box('#0b0915', x + PX, y + PX, B - 2 * PX, B - 2 * PX);
      const win = L.ink ? L.bg : o.lit && o.hp > o.max / 2 ? L.lit : L.dark; // as luzes apagam-se quando o bloco está meio desfeito
      box(win, x + 8, y + 12, 8, 12);
      box(win, x + 24, y + 12, 8, 12);
      if (o.hp <= o.max / 2) { box(L.bg, x + 4, y + 28, 12, PX); box(L.bg, x + 16, y + 32, 16, PX); }
    }
    for (const t of S.tanks) {
      const c = L.ink || (t.hitT > 4 ? '#ffffff' : t.color);
      box(c, t.x - 24, t.y - 2, 48, 16);
      box(c, t.x - 12, t.y - 14, 24, 12);
      for (let n = 1; n < 6; n++) { const a = toMe(t); box(c, t.x + Math.cos(a) * n * 6 - 2, t.y - 10 + Math.sin(a) * n * 6, PX, PX); }
      box(L.bg, t.x - 20, t.y + 6, 40, PX);
    }
    for (const f of S.foes) { kit.drawFlyer({ ...f, shootT: 999 }); kit.drawPips(f.x, f.y - 30, f); }
    if (L.ink) for (const b of S.bolts) box(L.ink, b.x - 6, b.y - 6, 12, 12);
    else S.bolts.forEach(kit.drawBolt);

    const p = G.player;
    if (p.dead || (p.inv > 0 && p.star <= 0 && (G.tick >> 2) % 2)) return;
    const m = S.me;
    const s = Math.sin(m.a);
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.scale(def().z, def().z);
    kit.drawHero(0, 0, { ...G.run.look(), weapon: HEROES[G.hero].weapon }, { facing: m.side, walk: m.walk, moving: m.moving, aim: m.aimT > 0 ? (s < -0.8 ? 'up' : s > 0.8 ? 'down' : 'side') : null, off: G.run.offWeapon });
    ctx.restore();
  }
  function bloom() {
    const b = body();
    if (!G.player.dead) glow(b.x, b.y, G.run.look().color, 420, 0.45);
    for (const o of S.blocks) if (o.lit && o.hp > o.max / 2 && (o.col + o.r) % 2) glow(o.x, o.y, '#fde047', 90, 0.22);
    for (const o of [...S.tanks, ...S.foes]) glow(o.x, o.y, o.color, 120, 0.35);
  }

  const LOOKS = [
    { bg: '#7f1d1d', ink: '#0a0303', ground: '#0a0303', msg: '#ffffff', towers: ['#0a0303'] },
    { bg: '#1b1d42', ground: '#0f1028', edge: '#5a62b8', far: '#20234f', farLit: '#fde68a', moon: '#c7cbf5', lit: '#fde68a', dark: '#0f1028', msg: '#fde68a', towers: ['#4b52a0', '#5a62b8', '#6b5a9e'] },
    { bg: '#07060f', ground: '#0d0a1c', edge: '#f472b6', far: '#0f0c20', farLit: '#f472b6', moon: '#2a1840', lit: '#fde047', dark: '#1a1230', msg: '#a5f3fc', towers: ['#22d3ee', '#c084fc', '#f472b6'] },
  ];
  return window.GRUTA_CHAPTER(kit, {
    id: 'city',
    name: 'Cidade',
    free: true,
    weapon: () => HEROES[G.hero].weapon,
    lines: ['THEY LIVED HERE', 'THE GROUND SHAKES WHEN WE WALK', 'LEAVE NO LIGHT ON'],
    hints: ['A / D WALKS THROUGH THEM · W JUMPS · ARROWS SHOOT', 'LEFT THUMB WALKS AND JUMPS · RIGHT THUMB SHOOTS'],
    looks: LOOKS,
    msgY: 110,
    arms,
    setup,
    place,
    step,
    idle,
    paint,
    bloom,
    body,
    foes: () => [...S.tanks, ...S.foes, ...S.blocks],
    voices: () => [...S.tanks, ...S.foes, ...S.blocks.filter((o) => o.lit && o.y > 200)],
    wipeFoes() { S.tanks = []; S.foes = []; S.blocks = []; S.bolts = []; },
    goal: () => ({ n: S.broken, of: S.total }),
    debug: () => ({ S }),
  });
};
