// Modo história: órbita. Já não cabes no mundo deles, por isso desfazes o que sobra à volta dele.
//
// Flutuas com inércia num campo que dá a volta; os destroços partem-se em dois até desaparecerem. A partir
// do 2.º nível há naves, e no 3.º está o núcleo. Aqui usas a arma do teu Adamastor, não a pistola.
// Para tirar este capítulo da história apaga a linha dele em CHAPTERS (story.js) e o <script> em index.html.

window.GRUTA_MODES.space = (kit) => {
  'use strict';

  const { G, W, H, PX, HEROES, ctx, rnd, pick, held, sfx, burst, flashAt, glow, rumble, scaleHp } = kit;

  const TOP = 48;
  const ACCEL = 0.3;
  const DRAG = 0.982;
  const MAX_V = 7;
  const ME_R = 15;
  const SIZES = { 3: { rad: 56, points: 50 }, 2: { rad: 34, points: 80 }, 1: { rad: 18, points: 120 } };
  const mass = (n) => 2 ** n - 1; // quantos tiros leva uma pedra inteira

  /** rocks = pedras grandes; tough = vida a mais por tamanho; ships = naves ao mesmo tempo; core = vida do núcleo (0 = não há). */
  const LEVELS = [
    { rocks: 6, tough: 1, speed: 1.1, ships: 0, core: 0 },
    { rocks: 7, tough: 2, speed: 1.4, ships: 2, core: 0 },
    { rocks: 3, tough: 2, speed: 1.5, ships: 3, core: 240 },
  ];

  let S = {};
  const def = () => LEVELS[S.i];
  const wrap = (o, m = 0) => {
    if (o.x < -m) o.x += W + 2 * m; else if (o.x > W + m) o.x -= W + 2 * m;
    if (o.y < TOP - m) o.y += H - TOP + 2 * m; else if (o.y > H + m) o.y -= H - TOP + 2 * m;
  };

  function addRock(size, x, y) {
    const a = rnd(0, Math.PI * 2);
    const v = def().speed * rnd(0.7, 1.3) * (1 + (3 - size) * 0.35);
    const hp = size === 1 ? scaleHp(1) : G.run.rollHp() + scaleHp((size - 1) * def().tough);
    S.rocks.push({ kind: 'rock', size, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rad: SIZES[size].rad, hp, maxHp: hp, hitT: 0, rot: rnd(0, 16), vr: rnd(-0.08, 0.08), shape: (Math.random() * 3) | 0, color: '#a78bfa' });
  }
  function setup(i) {
    S = { i, rocks: [], ships: [], bolts: [], core: null, broken: 0, shipT: 260, me: null };
    for (let n = 0; n < LEVELS[i].rocks; n++) { const a = (n / LEVELS[i].rocks) * Math.PI * 2 + 0.7; addRock(3, W / 2 + Math.cos(a) * 480, H / 2 + Math.sin(a) * 260); }
    S.total = LEVELS[i].rocks * mass(3);
    if (LEVELS[i].core) S.core = { kind: 'core', x: W / 2, y: 210, vx: 0.8, vy: 0.35, rad: 72, hp: LEVELS[i].core, max: LEVELS[i].core, hitT: 0, t: 0, color: '#ff3b5c' };
  }
  function place() {
    S.me = { x: W / 2, y: S.core ? 600 : H / 2 + 24, vx: 0, vy: 0, a: -Math.PI / 2, side: 1, aimT: 0, push: false };
    S.bolts = [];
  }
  const body = () => ({ x: S.me.x, y: S.me.y });

  // ==================================================================== jogador
  function step() {
    const m = S.me;
    const aim = kit.vec('fire');
    const move = kit.vec('move');
    if (move && !aim) m.a = Math.atan2(move[1], move[0]);
    const fire = aim ? Math.atan2(aim[1], aim[0]) : held('gf') ? m.a : null;
    if (fire !== null) { m.a = fire; m.aimT = 16; arms.fire(fire); } else if (m.aimT > 0) m.aimT--;
    m.push = !!move && (fire === null || G.run.has('rambo')); // a disparar só se flutua (menos com o Rambo!)
    if (m.push) {
      m.vx += move[0] * ACCEL;
      m.vy += move[1] * ACCEL;
      if (G.tick % 2 === 0) G.parts.push({ x: m.x, y: m.y + 16, vx: -move[0] * 3 + rnd(-0.6, 0.6), vy: -move[1] * 3 + rnd(-0.6, 0.6), life: 20, color: pick([G.run.look().color, '#ffffff']), size: 1 });
    }
    const v = Math.hypot(m.vx, m.vy);
    const k = v > MAX_V ? MAX_V / v : DRAG;
    m.vx *= k;
    m.vy *= k;
    m.x += m.vx;
    m.y += m.vy;
    wrap(m);
    if (Math.abs(Math.cos(m.a)) > 0.2) m.side = Math.sign(Math.cos(m.a));
    const p = G.player;
    const touch = (o, pad = 0) => !o.dead && Math.hypot(o.x - m.x, o.y - m.y) < o.rad * 0.85 + ME_R + pad;
    if (p.star > 0) for (const o of [...S.rocks, ...S.ships]) if (touch(o)) { o.dead = true; kit.countKill(); kill(o); }
    if (p.inv > 0) return;
    if (S.rocks.some((o) => touch(o)) || S.ships.some((o) => touch(o)) || (S.core && touch(S.core)) || S.bolts.some((b) => !b.dead && Math.hypot(b.x - m.x, b.y - m.y) < ME_R + 5)) kit.killPlayer();
  }

  // ==================================================================== destroços, naves e núcleo
  function bolt(x, y, a, v, color) { S.bolts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, color }); }
  const toMe = (o) => Math.atan2(S.me.y - o.y, S.me.x - o.x);
  function idle() {
    const mul = G.run.monsterMul();
    for (const o of S.rocks) {
      if (o.hitT > 0) o.hitT--;
      o.x += o.vx * mul;
      o.y += o.vy * mul;
      o.rot += o.vr;
      wrap(o, o.rad);
    }
    if (S.core && !S.rocks.length) for (const x of [-60, W + 60]) addRock(3, x, rnd(120, H - 120)); // enquanto houver núcleo há destroços
    if (def().ships && S.ships.length < def().ships && --S.shipT <= 0) {
      S.shipT = rnd(240, 420);
      const dir = pick([-1, 1]);
      const hp = G.run.rollHp();
      S.ships.push({ kind: pick(['big', 'medusa']), x: dir > 0 ? -40 : W + 40, y: rnd(110, H - 90), y0: 0, dir, t: 0, rad: 26, hp, maxHp: hp, hitT: 0, shootT: 90, color: '#34d399' });
    }
    for (const s of S.ships) {
      s.t++;
      if (s.hitT > 0) s.hitT--;
      s.x += 1.9 * s.dir * mul;
      s.y += Math.sin(s.t * 0.03) * 1.2;
      if (s.x < -60 || s.x > W + 60) s.dead = true;
      if ((s.shootT -= mul) <= 0) { s.shootT = 150; bolt(s.x, s.y, toMe(s) + rnd(-0.15, 0.15), 4.4, '#6ee7b7'); sfx('zap'); }
    }
    const c = S.core;
    if (c) {
      c.t += mul;
      if (c.hitT > 0) c.hitT--;
      c.x += c.vx * mul;
      c.y += c.vy * mul;
      if (c.x < 160 || c.x > W - 160) c.vx = Math.abs(c.vx) * (c.x < 160 ? 1 : -1);
      if (c.y < 160 || c.y > H - 200) c.vy = Math.abs(c.vy) * (c.y < 160 ? 1 : -1);
      const beat = c.hp < c.max / 2 ? 110 : 150;
      const n = Math.floor(c.t / beat);
      if (n !== c.n) {
        c.n = n;
        if (n % 2) { for (let i = 0; i < 10; i++) bolt(c.x, c.y, (i / 10) * Math.PI * 2 + n, 3.2, '#fb7185'); sfx('zap2'); } else if (n) { for (const o of [-0.22, 0, 0.22]) bolt(c.x, c.y, toMe(c) + o, 4.6, '#fde047'); sfx('zap'); }
      }
    }
    for (const b of S.bolts) {
      b.t++;
      b.x += b.vx;
      b.y += b.vy;
      if (b.x < -20 || b.x > W + 20 || b.y < TOP - 20 || b.y > H + 20) b.dead = true;
    }
    for (const k of ['rocks', 'ships', 'bolts']) S[k] = S[k].filter((o) => !o.dead);
  }
  function kill(o) {
    const cols = [o.color, '#ffffff', '#64748b'];
    burst(o.x, o.y, cols, 10 + o.rad / 2, 5);
    flashAt(o.x, o.y, o.color, o.rad * 4, 10);
    sfx(o.size === 1 || o.size === 2 ? 'pop' : 'popBig');
    rumble(0.2, 60);
    if (o.kind === 'rock') {
      S.broken++;
      kit.addScore(SIZES[o.size].points, o.x, o.y - 20);
      if (o.size > 1) for (let i = 0; i < 2; i++) addRock(o.size - 1, o.x + rnd(-10, 10), o.y + rnd(-10, 10));
    } else if (o.kind === 'core') {
      G.shake = 30;
      G.flash = 14;
      sfx('roar');
      for (let i = 0; i < 6; i++) flashAt(o.x + rnd(-80, 80), o.y + rnd(-80, 80), pick(['#ff3b5c', '#fde047']), 300, 20 + i * 4);
      kit.addScore(5000, o.x, o.y - 40);
      S.core = null;
    } else kit.addScore(300, o.x, o.y - 20);
  }

  const arms = window.GRUTA_ARMS(kit, {
    box: [0, TOP, W, H],
    wrap: true,
    main: () => HEROES[G.hero].weapon,
    body,
    targets: () => [...S.rocks, ...S.ships, ...(S.core ? [S.core] : [])],
    bolts: () => S.bolts,
    kill,
    spot: () => ({ x: rnd(200, W - 200), y: rnd(160, H - 120) }),
  });

  // ==================================================================== desenho
  const box = (col, x, y, w, h) => kit.MODES.story.tools.box(col, x, y, w, h);
  const stars = Array.from({ length: 110 }, (_, i) => ({ x: rnd(0, W), y: rnd(TOP, H), z: i % 4 }));

  const cache = new Map();
  /** Pedra irregular em pixels, já rodada (16 posições), guardada por tamanho, forma e gráficos. */
  function rockSpr(rad, shape, frame, i, white) {
    const k = [rad, shape, frame, i, white].join();
    let c = cache.get(k);
    if (c) return c;
    const n = Math.ceil(rad / PX) + 2;
    c = document.createElement('canvas');
    c.width = c.height = n * 2 + 1;
    const g = c.getContext('2d');
    const turn = (frame / 16) * Math.PI * 2;
    const edge = (x, y) => {
      const a = Math.atan2(y, x) - turn;
      return Math.hypot(x, y) - (rad / PX) * (0.86 + 0.1 * Math.sin(a * 3 + shape * 2) + 0.07 * Math.sin(a * 5 + shape) + 0.05 * Math.sin(a * 8 + shape * 4));
    };
    const C = [['#ffffff', null, null], ['#8f98e8', '#343a78', '#4b52a0'], ['#c4b5fd', '#1b1233', '#2e2057']][i];
    for (let y = -n; y <= n; y++) {
      for (let x = -n; x <= n; x++) {
        const e = edge(x, y);
        if (e > 0) continue;
        const rim = e > -1;
        const col = white ? '#ffffff' : rim ? C[0] : x + y < -rad / PX / 2.5 ? C[2] : C[1];
        if (col) { g.fillStyle = col; g.fillRect(x + n, y + n, 1, 1); }
      }
    }
    cache.set(k, c);
    return c;
  }
  function paint(L, i) {
    for (const s of stars) {
      if (i === 0 && s.z) continue;
      box(i === 0 ? '#ffffff' : s.z === 3 ? L.star : L.dust, s.x, s.y, PX, PX);
    }
    if (i) { // o mundo de onde saíste, cada vez mais apagado
      ctx.fillStyle = L.planet;
      const r = i === 1 ? 300 : 220;
      for (let y = -r; y < 0; y += 8) { const w = Math.round(Math.sqrt(r * r - y * y) / 8) * 8; ctx.fillRect(W / 2 - w * 1.6, H + 170 + y, w * 3.2, 8); }
    }
    for (const o of S.rocks) {
      const c = rockSpr(o.rad, o.shape, ((Math.floor(o.rot) % 16) + 16) % 16, i, o.hitT > 4);
      ctx.drawImage(c, Math.round((o.x - (c.width * PX) / 2) / PX) * PX, Math.round((o.y - (c.width * PX) / 2) / PX) * PX, c.width * PX, c.width * PX);
      kit.drawPips(o.x, o.y - 6, o);
    }
    for (const s of S.ships) { kit.drawFlyer({ ...s, shootT: s.shootT < 30 ? s.shootT : 999 }); kit.drawPips(s.x, s.y - 32, s); }
    if (S.core) drawCore(S.core);
    S.bolts.forEach(kit.drawBolt);
    if (S.core) {
      box('#2a0a14', W / 2 - 200, 24, 400, 8);
      box('#ff3b5c', W / 2 - 200, 24, 400 * (S.core.hp / S.core.max), 8);
    }
    const p = G.player;
    if (p.dead || (p.inv > 0 && p.star <= 0 && (G.tick >> 2) % 2)) return;
    const m = S.me;
    const z = 0.75 + i * 0.125; // cresce de nível para nível
    const up = Math.abs(Math.sin(m.a)) > 0.8;
    ctx.save();
    ctx.translate(m.x, m.y + 46 * z + Math.sin(G.tick * 0.06) * 3);
    ctx.scale(z, z);
    kit.drawHero(0, 0, { ...G.run.look(), weapon: heroWeapon() }, { facing: m.side, walk: 0, moving: m.push, aim: m.aimT > 0 ? (up ? (Math.sin(m.a) < 0 ? 'up' : 'down') : 'side') : null, off: G.run.offWeapon });
    ctx.restore();
  }
  const heroWeapon = () => HEROES[G.hero].weapon;
  function drawCore(c) {
    const spr = rockSpr(c.rad, 1, Math.floor(c.t / 12) % 16, 2, c.hitT > 4);
    ctx.drawImage(spr, Math.round((c.x - (spr.width * PX) / 2) / PX) * PX, Math.round((c.y - (spr.width * PX) / 2) / PX) * PX, spr.width * PX, spr.width * PX);
    const s = 36 + Math.round((Math.sin(c.t * 0.12) + 1) * 2) * PX; // o olho pulsa e segue-te
    const a = toMe(c);
    box('#ff3b5c', c.x - s / 2, c.y - s / 2, s, s);
    box('#ffffff', c.x - s / 4 + Math.cos(a) * 8, c.y - s / 4 + Math.sin(a) * 8, s / 2, s / 2);
    box('#0b0915', c.x - 6 + Math.cos(a) * 14, c.y - 6 + Math.sin(a) * 14, 12, 12);
  }
  function bloom() {
    if (!G.player.dead) glow(S.me.x, S.me.y, G.run.look().color, 220, 0.5);
    for (const o of S.rocks) glow(o.x, o.y, o.color, o.rad * 3, 0.22);
    for (const s of S.ships) glow(s.x, s.y, s.color, 120, 0.35);
    if (S.core) glow(S.core.x, S.core.y, '#ff3b5c', 340, 0.4 + 0.15 * Math.sin(S.core.t * 0.12));
  }

  return window.GRUTA_CHAPTER(kit, {
    id: 'space',
    name: 'Órbita',
    free: true,
    weapon: heroWeapon,
    lines: ['THEIR WORLD IS TOO SMALL FOR YOU', 'THEY ARE RUNNING OUT OF SKY', 'DESTROY THE CORE'],
    hints: ['WASD FLOATS · ARROWS SHOOT', 'LEFT THUMB FLOATS · RIGHT THUMB SHOOTS'],
    looks: [
      { bg: '#000000', msg: '#ffffff' },
      { bg: '#0f1028', star: '#8f98e8', dust: '#343a78', planet: '#1e2149', msg: '#fde68a' },
      { bg: '#05040b', star: '#a5f3fc', dust: '#2a2147', planet: '#140b26', msg: '#a5f3fc' },
    ],
    arms,
    setup,
    place,
    step,
    idle,
    paint,
    bloom,
    body,
    foes: () => [...S.rocks, ...S.ships, ...(S.core ? [S.core] : [])],
    wipeFoes() { for (const o of [...S.rocks, ...S.ships]) o.dead = true; S.rocks = []; S.ships = []; S.bolts = []; },
    // com núcleo só conta destruí-lo: o resto cai com ele
    goal: () => (def().core ? { n: def().core - Math.ceil(S.core ? S.core.hp : 0), of: def().core } : { n: S.broken, of: S.total }),
    debug: () => ({ S }),
  });
};
