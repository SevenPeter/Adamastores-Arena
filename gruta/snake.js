// Modo história: a serpente. Cada inimigo engolido deixa-te mais comprido.
//
// A cabeça é a única parte frágil: a cauda para os raios. Os guardas matam ao toque, mas a tiro ficam em
// núcleos que se comem e valem por dois. O que sai por um lado entra pelo outro.
// Para tirar este capítulo da história apaga a linha dele em CHAPTERS (story.js) e o <script> em index.html.

window.GRUTA_MODES.snake = (kit) => {
  'use strict';

  const { G, PX, ctx, rnd, pick, held, pressed, sfx, burst, flashAt, glow, rumble } = kit;

  const CELL = 40;
  const COLS = 30;
  const ROWS = 15;
  const X0 = 40;
  const Y0 = 80;
  const START = { c: 6, r: 13 };
  const DIRS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  const ANGLE = { up: -Math.PI / 2, right: 0, down: Math.PI / 2, left: Math.PI };
  const MOVES = [['mu', 'up'], ['md', 'down'], ['left', 'left'], ['right', 'right']];
  const FIRES = [['gu', 'up'], ['gd', 'down'], ['gl', 'left'], ['gr', 'right']];

  /** eat = quantos comer; every = passos por casa; guards = guardas; hop = passos por casa deles; shoot = passos entre tiros (0 = não disparam). */
  const LEVELS = [
    { eat: 15, every: 9, guards: 2, hop: 34, shoot: 0, walls: [] },
    { eat: 22, every: 8, guards: 3, hop: 30, shoot: 260, walls: [[7, 4, 5, 1], [18, 4, 5, 1], [7, 10, 5, 1], [18, 10, 5, 1]] },
    { eat: 30, every: 7, guards: 4, hop: 26, shoot: 190, walls: [[4, 3, 1, 7], [25, 3, 1, 7], [9, 3, 4, 1], [17, 3, 4, 1], [9, 9, 4, 1], [17, 9, 4, 1], [14, 5, 2, 3]] },
  ];

  let S = {};
  const px = (c, r) => ({ x: X0 + c * CELL + CELL / 2, y: Y0 + r * CELL + CELL / 2 });
  const key = (c, r) => `${c},${r}`;
  const def = () => LEVELS[S.i];
  const wrapC = (c) => (c + COLS) % COLS;
  const wrapR = (r) => (r + ROWS) % ROWS;

  function setup(i) {
    const walls = new Set();
    for (const [c, r, w, h] of LEVELS[i].walls) for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) walls.add(key(c + x, r + y));
    S = { i, walls, eaten: 0, body: [], prev: [], k: 0, grow: 0, dir: 'right', turns: [], prey: [], guards: [], bolts: [], back: [] };
    S.body = [START];
    for (let n = 0; n < 4; n++) spawnPrey();
    for (let n = 0; n < LEVELS[i].guards; n++) spawnGuard();
  }
  /** Volta ao princípio com 4 casas; metade do que já tinha crescido volta a sair aos poucos. */
  function place() {
    S.grow = Math.floor(Math.max(0, S.body.length - 4) / 2);
    S.body = [0, 1, 2, 3].map((n) => ({ c: START.c - n, r: START.r }));
    S.prev = S.body.map((b) => ({ ...b }));
    Object.assign(S, { k: 0, dir: 'right', turns: [], bolts: [] });
    for (const g of S.guards) if (Math.hypot(g.c - START.c, g.r - START.r) < 7) Object.assign(g, freeCell(9), { k: 0, dc: 0, dr: 0 });
  }
  const onBody = (c, r) => S.body.some((b) => b.c === c && b.r === r);
  function freeCell(far = 5) {
    const h = S.body[0];
    for (let n = 0; n < 200; n++) {
      const c = (Math.random() * COLS) | 0;
      const r = (Math.random() * ROWS) | 0;
      if (S.walls.has(key(c, r)) || onBody(c, r) || Math.hypot(c - h.c, r - h.r) < far) continue;
      return { c, r };
    }
    return { c: COLS - 2, r: 1 };
  }
  function spawnPrey() { S.prey.push({ kind: 'small', ...freeCell(), k: 0, dc: 0, dr: 0, wait: rnd(20, 60), color: '#fde047', worth: 1 }); }
  function spawnGuard() {
    const hp = G.run.rollHp();
    S.guards.push({ kind: pick(['big', 'medusa']), ...freeCell(9), k: 0, dc: 0, dr: 0, rad: 20, hp, maxHp: hp, hitT: 0, shootT: rnd(0.5, 1.2) * def().shoot, charge: 0, color: '#a78bfa' });
  }

  // ==================================================================== a serpente
  const lerp = (a, b, k) => (Math.abs(a.c - b.c) > 1 || Math.abs(a.r - b.r) > 1 ? (k < 0.5 ? a : b) : { c: a.c + (b.c - a.c) * k, r: a.r + (b.r - a.r) * k });
  const seg = (i) => { const q = lerp(S.prev[i] || S.body[i], S.body[i], S.k); return px(q.c, q.r); };
  const body = () => seg(0);

  function tick() {
    if (S.turns.length) S.dir = S.turns.shift();
    const [dc, dr] = DIRS[S.dir];
    const h = S.body[0];
    const next = { c: wrapC(h.c + dc), r: wrapR(h.r + dr) };
    const tail = S.body.slice(0, S.grow > 0 ? undefined : -1); // a ponta da cauda sai do caminho a tempo
    if (S.walls.has(key(next.c, next.r)) || tail.some((b) => b.c === next.c && b.r === next.r)) {
      S.prev = S.body.map((b) => ({ ...b })); // invencível (ou com escudo): fica parada à espera que vires
      kit.killPlayer();
      return;
    }
    S.prev = S.body.map((b) => ({ ...b }));
    S.body.unshift(next);
    if (S.grow > 0) { S.grow--; S.prev.push({ ...S.prev[S.prev.length - 1] }); } else S.body.pop();
  }
  function step() {
    for (const [a, d] of MOVES) {
      if (!pressed(a)) continue;
      const last = S.turns[S.turns.length - 1] || S.dir;
      if (DIRS[d][0] === -DIRS[last][0] && DIRS[d][1] === -DIRS[last][1]) continue; // não dá para voltar para trás
      if (d !== last && S.turns.length < 2) S.turns.push(d);
    }
    const fire = FIRES.find(([a]) => held(a));
    const want = fire ? fire[1] : held('gf') ? S.dir : null;
    if (want) arms.fire(ANGLE[want]);
    S.k += (want && !G.run.has('rambo') ? 0.55 : 1) / def().every; // disparar atrasa (menos com o Rambo!)
    if (S.k >= 1) { S.k -= 1; tick(); }
    if (G.player.dead) return;

    const me = body();
    for (const m of S.prey) {
      const q = at(m);
      if (Math.hypot(q.x - me.x, q.y - me.y) > 32) continue;
      m.dead = true;
      S.eaten += m.worth;
      S.grow += 2 * m.worth;
      kit.addScore(100 * m.worth, q.x, q.y - 24);
      burst(q.x, q.y, [m.color, '#ffffff'], 14, 4);
      flashAt(q.x, q.y, m.color, 120, 9);
      sfx('catch');
      sfx(m.worth > 1 ? 'life' : 'pop');
      rumble(0.2, 50);
    }
    S.prey = S.prey.filter((m) => !m.dead);
    while (S.prey.length < 4) spawnPrey();
    if (G.player.star > 0) for (const g of S.guards) if (Math.hypot(g.x - me.x, g.y - me.y) < 38) { g.dead = true; kit.countKill(); kill(g); }
    if (G.player.inv > 0) return;
    if (S.guards.some((g) => !g.dead && Math.hypot(g.x - me.x, g.y - me.y) < 32) || S.bolts.some((b) => !b.dead && Math.hypot(b.x - me.x, b.y - me.y) < 18)) kit.killPlayer();
  }

  // ==================================================================== presas, guardas e raios
  const at = (m) => px(m.c + m.dc * m.k, m.r + m.dr * m.k);
  /** Anda de casa em casa, a direito quando pode. shy = foge da cabeça. */
  function wander(m, every, shy) {
    if (!m.dc && !m.dr) {
      if (m.wait > 0) { m.wait--; return; }
      const open = Object.values(DIRS).filter(([dc, dr]) => {
        const c = m.c + dc;
        const r = m.r + dr;
        return c >= 0 && c < COLS && r >= 0 && r < ROWS && !S.walls.has(key(c, r)) && !onBody(c, r);
      });
      if (!open.length) { m.wait = 10; return; }
      const h = S.body[0];
      const keep = m.last && open.find((d) => d[0] === m.last[0] && d[1] === m.last[1]);
      const d = shy ? open.sort((a, b) => Math.hypot(m.c + b[0] - h.c, m.r + b[1] - h.r) - Math.hypot(m.c + a[0] - h.c, m.r + a[1] - h.r))[0]
        : keep && Math.random() < 0.8 ? keep : pick(open);
      [m.dc, m.dr] = d;
      m.last = d;
    }
    m.k += 1 / every;
    if (m.k >= 1) { m.c += m.dc; m.r += m.dr; m.dc = m.dr = m.k = 0; if (m.kind === 'small') m.wait = rnd(10, 50); }
  }
  function idle() {
    const mul = G.run.monsterMul();
    for (const m of S.prey) { if (m.worth === 1) wander(m, 40, S.i === 2); Object.assign(m, at(m)); }
    for (const g of S.guards) {
      if (g.hitT > 0) g.hitT--;
      if (g.charge > 0) { if (--g.charge === 0) shootAt(g); } else {
        wander(g, def().hop / mul);
        if (def().shoot && (g.shootT -= mul) <= 0) { g.charge = 45; g.shootT = rnd(0.7, 1.3) * def().shoot; }
      }
      Object.assign(g, at(g));
    }
    S.guards = S.guards.filter((g) => !g.dead);
    S.back = S.back.filter((t) => { if (t > G.tick) return true; spawnGuard(); return false; });
    for (const b of S.bolts) {
      b.t++;
      b.x += b.vx;
      b.y += b.vy;
      const c = Math.floor((b.x - X0) / CELL);
      const r = Math.floor((b.y - Y0) / CELL);
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS || S.walls.has(key(c, r))) b.dead = true;
      else if (S.body.some((q, i) => i > 0 && q.c === c && q.r === r)) { b.dead = true; burst(b.x, b.y, [b.color, '#ffffff'], 5, 2); sfx('clink'); } // a cauda é um escudo
    }
    S.bolts = S.bolts.filter((b) => !b.dead);
  }
  function shootAt(g) {
    const me = body();
    const a = Math.atan2(me.y - g.y, me.x - g.x);
    S.bolts.push({ x: g.x, y: g.y, vx: Math.cos(a) * 4.2, vy: Math.sin(a) * 4.2, t: 0, color: '#fb7185' });
    sfx('zap');
  }
  /** Um guarda morto a tiro vira núcleo: come-se e vale por dois. */
  function kill(g) {
    burst(g.x, g.y, [g.color, '#ffffff'], 22, 6);
    flashAt(g.x, g.y, g.color, 150, 10);
    sfx('popBig');
    kit.addScore(115, g.x, g.y - 24);
    S.prey.push({ kind: 'core', c: g.k > 0.5 ? g.c + g.dc : g.c, r: g.k > 0.5 ? g.r + g.dr : g.r, k: 0, dc: 0, dr: 0, color: '#f472b6', worth: 2, x: g.x, y: g.y });
    S.back.push(G.tick + 420);
  }

  const arms = window.GRUTA_ARMS(kit, {
    box: [X0, Y0, X0 + COLS * CELL, Y0 + ROWS * CELL],
    main: () => 'blaster',
    body,
    targets: () => S.guards,
    bolts: () => S.bolts,
    kill,
    solid: (x, y) => S.walls.has(key(Math.floor((x - X0) / CELL), Math.floor((y - Y0) / CELL))),
    spot: () => { const q = freeCell(3); return px(q.c, q.r); },
  });

  // ==================================================================== desenho
  const box = (col, x, y, w, h) => kit.MODES.story.tools.box(col, x, y, w, h);
  function paint(L, i) {
    const w = COLS * CELL;
    const h = ROWS * CELL;
    box(L.edge, X0 - PX, Y0 - PX, w + 2 * PX, h + 2 * PX);
    box(L.floor, X0, Y0, w, h);
    if (i) for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if ((c + r) & 1) box(L.floor2, X0 + c * CELL, Y0 + r * CELL, CELL, CELL);
    for (const k of S.walls) {
      const [c, r] = k.split(',').map(Number);
      const x = X0 + c * CELL;
      const y = Y0 + r * CELL;
      box(L.edge, x, y, CELL, CELL);
      if (i) { box(L.wall, x + PX, y + PX, CELL - 2 * PX, CELL - 2 * PX); box(L.edge, x + PX, y + PX, CELL - 2 * PX, PX); } else box(L.floor, x + PX * 2, y + PX * 2, CELL - 4 * PX, CELL - 4 * PX);
    }
    for (const m of S.prey) {
      if (m.kind === 'core') { const s = 16 + ((G.tick >> 4) & 1) * 4; box(L.ink || m.color, m.x - s / 2, m.y - s / 2, s, s); if (i) box('#ffffff', m.x - 4, m.y - 4, 8, 8); continue; }
      if (i === 0) { box(L.ink, m.x - 8, m.y - 8, 16, 16); continue; }
      kit.drawFlyer({ kind: 'small', x: m.x, y: m.y });
    }
    for (const g of S.guards) {
      const blink = g.charge > 0 && (G.tick >> 2) & 1;
      if (i === 0) { box(L.ink, g.x - 18, g.y - 18, 36, 36); box(L.floor, g.x - 10, g.y - 8, 8, 8); box(L.floor, g.x + 4, g.y - 8, 8, 8); continue; }
      kit.drawFlyer({ ...g, hitT: blink ? 2 : g.hitT, shootT: 999 });
      kit.drawPips(g.x, g.y - 30, g);
    }
    if (L.ink) for (const b of S.bolts) box(L.ink, b.x - 4, b.y - 4, 8, 8);
    else S.bolts.forEach(kit.drawBolt);

    const p = G.player;
    if (p.dead || (p.inv > 0 && p.star <= 0 && (G.tick >> 2) % 2)) return;
    const me = L.ink || G.run.look().color;
    for (let n = S.body.length - 1; n > 0; n--) {
      const q = seg(n);
      const s = 28 - Math.min(12, Math.max(0, n - (S.body.length - 5)) * 3); // afina na ponta
      if (i) { box('#0b0915', q.x - s / 2 - PX, q.y - s / 2 - PX, s + 2 * PX, s + 2 * PX); }
      box(me, q.x - s / 2, q.y - s / 2, s, s);
      if (i && n % 2) { ctx.globalAlpha = 0.35; box('#0b0915', q.x - s / 2, q.y - s / 2, s, s); ctx.globalAlpha = 1; }
    }
    const q = seg(0);
    const [dx, dy] = DIRS[S.dir];
    if (i) box('#0b0915', q.x - 22, q.y - 22, 44, 44);
    box(me, q.x - 18, q.y - 18, 36, 36);
    for (const side of [-1, 1]) {
      const ex = q.x + dx * 8 - dy * side * 10;
      const ey = q.y + dy * 8 + dx * side * 10;
      box(L.ink ? L.floor : '#ffffff', ex - 4, ey - 4, 8, 8);
      if (i) box('#0b0915', ex - 2 + dx * 2, ey - 2 + dy * 2, PX, PX);
    }
  }
  function bloom() {
    const c = G.run.look().color;
    if (!G.player.dead) for (let n = 0; n < S.body.length; n += 2) { const q = seg(n); glow(q.x, q.y, c, n ? 90 : 150, n ? 0.25 : 0.5); }
    for (const m of S.prey) glow(m.x, m.y, m.color, 90, 0.4);
    for (const g of S.guards) glow(g.x, g.y, g.color, 110, 0.3);
  }

  return window.GRUTA_CHAPTER(kit, {
    id: 'snake',
    name: 'Serpente',
    grid: 'square',
    weapon: () => 'blaster',
    lines: ['EAT THEM. GET LONGER.', 'NOTHING IS WASTED', 'YOU ARE STILL HUNGRY'],
    hints: ['WASD MOVES · ARROWS SHOOT', 'LEFT THUMB MOVES · RIGHT THUMB SHOOTS'],
    looks: [
      { bg: '#7c9a0a', floor: '#8bac0f', edge: '#0f380f', ink: '#0f380f', msg: '#0f380f' },
      { bg: '#0f1028', floor: '#1b1d42', floor2: '#1e2149', edge: '#5a62b8', wall: '#343a78', msg: '#fde68a' },
      { bg: '#07060f', floor: '#0d0a1c', floor2: '#110d24', edge: '#f472b6', wall: '#2b1236', msg: '#a5f3fc' },
    ],
    arms: arms,
    setup,
    place,
    step,
    idle,
    paint,
    bloom,
    body,
    foes: () => [...S.guards, ...S.prey.filter((m) => m.kind !== 'core')].filter((m) => m.x !== undefined),
    wipeFoes() { for (const m of [...S.guards, ...S.prey]) m.dead = true; S.guards = []; S.prey = []; S.bolts = []; },
    goal: () => ({ n: S.eaten, of: def().eat }),
    debug: () => ({ S }),
  });
};
