// Modo história, capítulo 3: a serpente. A barra fugiu e tem de crescer: é só comer, sem armas.
//
// Cada coisa engolida deixa-a duas casas mais comprida. Só morre se bater numa parede ou se se morder; o que sai por
// um lado entra pelo outro. Chega-se cá pela cena evade() e sai-se pela grow() (birth.js).

window.GRUTA_MODES.snake = (kit) => {
  'use strict';

  const { G, PX, ctx, rnd, pick, pressed, sfx, burst, flashAt, glow, rumble } = kit;

  const CELL = 40;
  const COLS = 30;
  const ROWS = 15;
  const X0 = 40;
  const Y0 = 80;
  const START = { c: 6, r: 13 };
  const DIRS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  const MOVES = [['mu', 'up'], ['md', 'down'], ['left', 'left'], ['right', 'right'], ['gu', 'up'], ['gd', 'down'], ['gl', 'left'], ['gr', 'right']];
  const PREY = 3; // comida no campo ao mesmo tempo
  const GROW = 2; // casas por cada coisa comida

  /** eat = quantos comer; every = passos por casa; size = comprimento inicial; hop = passos por casa da comida (0 = quieta); shy = foge. */
  const LEVELS = [
    { eat: 12, every: 9, size: 3, hop: 0, walls: [] },
    { eat: 16, every: 8, size: 5, hop: 48, walls: [[7, 4, 5, 1], [18, 4, 5, 1], [7, 10, 5, 1], [18, 10, 5, 1]] },
    { eat: 20, every: 7, size: 8, hop: 40, shy: true, walls: [[4, 3, 1, 7], [25, 3, 1, 7], [9, 3, 4, 1], [17, 3, 4, 1], [9, 9, 4, 1], [17, 9, 4, 1], [14, 5, 2, 3]] },
  ];
  const LINES = [
    'Something is eating the files.', 'It was a line a minute ago.', 'It got past the light.', 'Where does it put it all?', 'It is getting longer.',
    'Do not let it reach you.', 'It ate the backup.', 'It ate the backup of the backup.', 'We told them it got away.', 'Stay still. Maybe it only sees us move.',
    'Is it learning, or just hungry?', 'Every time it eats, it turns faster.', 'Call the others. Find it before it is bigger.', 'It is using us to grow.', 'I can hear the last one in there.',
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
    S = { i, walls, eaten: 0, body: [START], prev: [], k: 0, grow: 0, dir: 'right', turns: [], prey: [], bulges: [] };
    for (let n = 0; n < PREY; n++) spawnPrey();
  }
  /** Volta ao princípio com 3 casas; o que falta para o tamanho inicial, e metade do que já tinha crescido, sai aos poucos. */
  function place() {
    S.grow = Math.max(def().size, Math.floor(S.body.length / 2)) - 3;
    S.body = [0, 1, 2].map((n) => ({ c: START.c - n, r: START.r }));
    S.prev = S.body.map((b) => ({ ...b }));
    Object.assign(S, { k: 0, dir: 'right', turns: [], bulges: [] });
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
  function spawnPrey() { S.prey.push({ kind: 'small', ...freeCell(), k: 0, dc: 0, dr: 0, wait: rnd(20, 60), color: '#fde047' }); }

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
      S.prev = S.body.map((b) => ({ ...b })); // acabada de nascer (invencível): fica parada à espera que vires
      kit.killPlayer();
      return;
    }
    S.prev = S.body.map((b) => ({ ...b }));
    S.body.unshift(next);
    S.bulges = S.bulges.map((n) => n + 1).filter((n) => n < S.body.length);
    if (S.grow > 0) { S.grow--; S.prev.push({ ...S.prev[S.prev.length - 1] }); } else S.body.pop();
  }
  function step() {
    for (const [a, d] of MOVES) {
      if (!pressed(a)) continue;
      const last = S.turns[S.turns.length - 1] || S.dir;
      if (DIRS[d][0] === -DIRS[last][0] && DIRS[d][1] === -DIRS[last][1]) continue; // não dá para voltar para trás
      if (d !== last && S.turns.length < 2) S.turns.push(d);
    }
    S.k += 1 / def().every;
    if (S.k >= 1) { S.k -= 1; tick(); }
    if (G.player.dead) return;

    const me = body();
    for (const m of S.prey) {
      const q = at(m);
      if (Math.hypot(q.x - me.x, q.y - me.y) > 32) continue;
      m.dead = true;
      S.eaten++;
      S.grow += GROW;
      S.bulges.push(0);
      kit.addScore(100, q.x, q.y - 24);
      burst(q.x, q.y, [m.color, '#ffffff'], 14, 4);
      flashAt(q.x, q.y, m.color, 120, 9);
      sfx('squish');
      sfx('pop');
      rumble(0.2, 50);
    }
    S.prey = S.prey.filter((m) => !m.dead);
    while (S.prey.length < PREY) spawnPrey();
  }

  // ==================================================================== a comida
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
    if (m.k >= 1) { m.c += m.dc; m.r += m.dr; m.dc = m.dr = m.k = 0; m.wait = rnd(10, 50); }
  }
  function idle() {
    for (const m of S.prey) {
      if (def().hop) wander(m, def().hop, def().shy);
      Object.assign(m, at(m));
    }
  }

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
      if (i === 0) { box(L.ink, m.x - 8, m.y - 8, 16, 16); continue; }
      kit.drawFlyer({ kind: 'small', x: m.x, y: m.y });
    }
    const p = G.player;
    if (p.dead || (p.inv > 0 && (G.tick >> 2) % 2)) return;
    const me = L.ink || G.run.look().color;
    for (let n = S.body.length - 1; n > 0; n--) {
      const q = seg(n);
      const s = 28 - Math.min(12, Math.max(0, n - (S.body.length - 5)) * 3) + (S.bulges.includes(n) ? 12 : 0); // afina na ponta; o que engoliu vai a descer
      if (i) { box('#0b0915', q.x - s / 2 - PX, q.y - s / 2 - PX, s + 2 * PX, s + 2 * PX); }
      box(me, q.x - s / 2, q.y - s / 2, s, s);
      if (!i || s < 24) continue;
      ctx.globalAlpha = 0.55; // é feita do que comeu: zeros e uns
      const d = kit.textCanvas((n * 7) % 5 < 2 ? '1' : '0', '#0b0915');
      ctx.drawImage(d, Math.round(q.x - d.textW), Math.round(q.y - 7), d.width * 2, d.height * 2);
      ctx.globalAlpha = 1;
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
  }

  return window.GRUTA_CHAPTER(kit, {
    id: 'snake',
    name: 'Serpente',
    grid: 'square',
    noGun: true,
    noBody: true,
    weapon: () => 'blaster',
    lines: ['EAT. GROW.', 'NOTHING IS WASTED', 'STILL HUNGRY'],
    hints: ['WASD OR ARROWS TO TURN · DO NOT BITE YOURSELF', 'DRAG TO TURN · DO NOT BITE YOURSELF'],
    looks: [
      { bg: '#7c9a0a', floor: '#8bac0f', edge: '#0f380f', ink: '#0f380f', msg: '#0f380f' },
      { bg: '#0f1028', floor: '#1b1d42', floor2: '#1e2149', edge: '#5a62b8', wall: '#343a78', msg: '#fde68a' },
      { bg: '#07060f', floor: '#0d0a1c', floor2: '#110d24', edge: '#f472b6', wall: '#2b1236', msg: '#a5f3fc' },
    ],
    intro() {}, // a onda dos gráficos começa em cima da cena que a trouxe
    setup,
    place,
    step,
    idle,
    paint,
    bloom,
    body,
    foes: () => S.prey.filter((m) => m.x !== undefined),
    voiceLines: LINES,
    wipeFoes() { for (const m of S.prey) m.dead = true; S.prey = []; },
    goal: () => ({ n: S.eaten, of: def().eat }),
    leave: () => G.story.grow({ ...body(), cells: S.body.map((_, n) => seg(n)) }),
    debug: () => ({ S }),
  });
};
