// Modo história: o labirinto. Estás dentro da rede deles: apaga todos os pontos.
//
// Os guardas perseguem-te e matam ao toque. Um nó de energia inverte tudo durante uns segundos: a arma
// liga-se, eles fogem, e podes apanhá-los a tiro ou à mão. O labirinto é gerado (sempre o mesmo por nível).
// Para tirar este capítulo da história apaga a linha dele em CHAPTERS (story.js) e o <script> em index.html.

window.GRUTA_MODES.maze = (kit) => {
  'use strict';

  const { G, PX, ctx, rnd, pick, held, sfx, burst, flashAt, glow, rumble } = kit;

  const T = 40; // px por casa
  const COLS = 21;
  const ROWS = 15;
  const X0 = 220;
  const Y0 = 84;
  const MID = 10; // coluna do meio
  const LINKS = [3, 7, 13]; // filas que ligam as duas metades
  const DOOR = 7; // fila do túnel que dá a volta
  const START = { c: MID, r: 13 };
  const HOME = { c: MID, r: 7 };
  const DIRS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  const ANGLE = { up: -Math.PI / 2, right: 0, down: Math.PI / 2, left: Math.PI };
  const MOVES = [['mu', 'up'], ['md', 'down'], ['left', 'left'], ['right', 'right']];
  const FIRES = [['gu', 'up'], ['gd', 'down'], ['gl', 'left'], ['gr', 'right']];
  const SPEED = 0.115; // casas por passo

  const LEVELS = [
    { seed: 11, guards: 3, speed: 0.066, power: 440 },
    { seed: 29, guards: 4, speed: 0.072, power: 420 },
    { seed: 53, guards: 4, speed: 0.08, power: 390 },
  ];
  const KINDS = [['big', '#a78bfa'], ['small', '#f0abfc'], ['medusa', '#34d399']];

  let S = {};
  const def = () => LEVELS[S.i];
  const key = (c, r) => `${c},${r}`;
  const px = (c, r) => ({ x: X0 + c * T + T / 2, y: Y0 + r * T + T / 2 });
  const open = (c, r) => S.open.has(key((c + COLS) % COLS, r));

  /** Metade esquerda ao calhas (sempre ligada e sem becos), espelhada para a direita. */
  function carve(seed) {
    let s = seed;
    const r = (n) => { s = (s * 16807) % 2147483647; return s % n; };
    const cells = new Set();
    const add = (c, q) => { cells.add(key(c, q)); cells.add(key(COLS - 1 - c, q)); };
    const seen = new Set([key(1, 1)]);
    const stack = [[1, 1]];
    add(1, 1);
    while (stack.length) {
      const [c, q] = stack[stack.length - 1];
      const next = Object.values(DIRS).map(([dc, dr]) => [c + dc * 2, q + dr * 2, c + dc, q + dr]).filter(([a, b]) => a >= 1 && a <= 9 && b >= 1 && b <= 13 && !seen.has(key(a, b)));
      if (!next.length) { stack.pop(); continue; }
      const [a, b, mc, mr] = next[r(next.length)];
      seen.add(key(a, b));
      add(mc, mr);
      add(a, b);
      stack.push([a, b]);
    }
    for (const q of LINKS) add(MID, q);
    add(0, DOOR);
    for (let c = 1; c <= 9; c += 2) { // sem becos: há sempre por onde fugir
      for (let q = 1; q <= 13; q += 2) {
        const walls = Object.values(DIRS).filter(([dc, dr]) => !cells.has(key(c + dc, q + dr)));
        if (walls.length < 3) continue;
        const ok = walls.filter(([dc, dr]) => c + dc * 2 >= 1 && c + dc * 2 <= 9 && q + dr * 2 >= 1 && q + dr * 2 <= 13);
        const [dc, dr] = ok[r(ok.length)];
        add(c + dc, q + dr);
      }
    }
    return cells;
  }

  function setup(i) {
    S = { i, open: carve(LEVELS[i].seed), dots: new Map(), guards: [], bolts: [], power: 0, me: null, want: null };
    for (const k of S.open) if (k !== key(START.c, START.r) && k !== key(HOME.c, HOME.r)) S.dots.set(k, false);
    for (const [c, r] of [[1, 1], [19, 1], [1, 13], [19, 13]]) S.dots.set(key(c, r), true); // nós de energia
    S.total = S.dots.size;
  }
  function place() {
    S.me = { ...START, dir: null, k: 0, face: 'up', walk: 0 };
    S.power = 0;
    S.want = null;
    S.guards = [];
    for (let n = 0; n < def().guards; n++) addGuard(n, 40 + n * 110);
  }
  function addGuard(n, wait) {
    const [kind, color] = KINDS[n % 3];
    const hp = G.run.rollHp();
    S.guards.push({ n, kind, color, ...HOME, dir: null, k: 0, wait, rad: 18, hp, maxHp: hp, hitT: 0, ...px(HOME.c, HOME.r) });
  }

  // ==================================================================== andar no labirinto
  const at = (m) => { const [dc, dr] = m.dir ? DIRS[m.dir] : [0, 0]; return px(m.c + dc * m.k, m.r + dr * m.k); };
  const canGo = (m, d) => open(m.c + DIRS[d][0], m.r + DIRS[d][1]);
  const back = { up: 'down', down: 'up', left: 'right', right: 'left' };
  /** Avança v casas; choose() dá a direção em cada cruzamento (null = parar). */
  function advance(m, v, choose, arrive) {
    if (!m.dir) m.dir = choose();
    if (!m.dir) return;
    m.k += v;
    if (m.k < 1) return;
    m.c = (m.c + DIRS[m.dir][0] + COLS) % COLS;
    m.r += DIRS[m.dir][1];
    const left = m.k - 1;
    m.k = 0;
    if (arrive) arrive();
    m.dir = choose();
    if (m.dir) m.k = left;
  }

  const body = () => at(S.me);
  function step() {
    const m = S.me;
    const move = MOVES.find(([a, d]) => held(a) && d !== m.dir) || MOVES.find(([a]) => held(a));
    if (move) S.want = move[1];
    const fire = FIRES.find(([a]) => held(a));
    const shot = fire ? fire[1] : held('gf') ? m.dir || m.face : null;
    let stop = false;
    if (shot && S.power > 0) { arms.fire(ANGLE[shot]); stop = !G.run.has('rambo'); m.shot = { d: shot, t: 14 }; } // a disparar fica-se parado (menos com o Rambo!)
    if (m.shot && --m.shot.t <= 0) m.shot = null;
    if (!stop) {
      if (m.dir && S.want === back[m.dir]) { // voltar para trás a meio de uma casa
        m.c = (m.c + DIRS[m.dir][0] + COLS) % COLS;
        m.r += DIRS[m.dir][1];
        m.dir = S.want;
        m.k = 1 - m.k;
      }
      advance(m, SPEED, () => (S.want && canGo(m, S.want) ? S.want : m.dir && canGo(m, m.dir) ? m.dir : null), eat);
      if (m.dir) { m.face = m.dir; m.walk += 0.22; }
    }
    const me = body();
    for (const g of S.guards) {
      if (g.dead || Math.hypot(g.x - me.x, g.y - me.y) > 26) continue;
      if (S.power > 0 || G.player.star > 0) { g.dead = true; kit.countKill(); kill(g); continue; }
      if (G.player.inv <= 0) { kit.killPlayer(); return; }
    }
  }
  function eat() {
    const k = key(S.me.c, S.me.r);
    if (!S.dots.has(k)) return;
    const node = S.dots.get(k);
    S.dots.delete(k);
    G.score += G.run.points(10);
    if (!node) { if (S.dots.size % 2) sfx('wall'); return; }
    S.power = def().power;
    const me = body();
    flashAt(me.x, me.y, '#fde047', 300, 16);
    burst(me.x, me.y, ['#fde047', '#ffffff'], 24, 6);
    kit.popText(me.x, me.y - 30, 'WEAPON ONLINE', '#fde047');
    G.shake = 8;
    sfx('power');
    rumble(0.4, 150);
  }

  // ==================================================================== guardas
  function idle() {
    if (S.power > 0 && --S.power === 0) sfx('miss');
    const me = S.me;
    const [fx, fy] = DIRS[me.face];
    const v = def().speed * G.run.monsterMul() * (S.power > 0 ? 0.6 : 1);
    for (const g of S.guards) {
      if (g.hitT > 0) g.hitT--;
      if (g.wait > 0) { g.wait--; continue; }
      const far = Math.hypot(g.c - me.c, g.r - me.r);
      // cada um tem a sua maneira: vai atrás de ti, corta-te o caminho, ou desiste quando chega perto
      const goal = g.n % 3 === 0 ? [me.c, me.r] : g.n % 3 === 1 ? [me.c + fx * 4, me.r + fy * 4] : far > 6 ? [me.c, me.r] : [g.n % 2 ? 1 : 19, 13];
      advance(g, v, () => {
        let ds = Object.keys(DIRS).filter((d) => canGo(g, d) && d !== back[g.dir]);
        if (!ds.length) ds = Object.keys(DIRS).filter((d) => canGo(g, d));
        if (Math.random() < 0.18) return pick(ds);
        const score = (d) => { const q = [g.c + DIRS[d][0], g.r + DIRS[d][1]]; return S.power > 0 ? -Math.hypot(q[0] - me.c, q[1] - me.r) : Math.hypot(q[0] - goal[0], q[1] - goal[1]); };
        return ds.sort((a, b) => score(a) - score(b))[0];
      });
      Object.assign(g, at(g));
    }
    const gone = S.guards.filter((g) => g.dead);
    S.guards = S.guards.filter((g) => !g.dead);
    for (const g of gone) addGuard(g.n, 360);
  }
  function kill(g) {
    burst(g.x, g.y, [g.color, '#ffffff'], 24, 6);
    flashAt(g.x, g.y, g.color, 160, 10);
    kit.addScore(200, g.x, g.y - 24);
    sfx('popBig');
  }

  const arms = window.GRUTA_ARMS(kit, {
    box: [X0, Y0, X0 + COLS * T, Y0 + ROWS * T],
    main: () => 'blaster',
    body,
    targets: () => S.guards.filter((g) => g.wait <= 0),
    bolts: () => S.bolts,
    kill,
    solid: (x, y) => !S.open.has(key(Math.floor((x - X0) / T), Math.floor((y - Y0) / T))),
    spot: () => { const [c, r] = pick([...S.open]).split(',').map(Number); return px(c, r); },
  });

  // ==================================================================== desenho
  const box = (col, x, y, w, h) => kit.MODES.story.tools.box(col, x, y, w, h);
  function paint(L, i) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (S.open.has(key(c, r))) continue;
        const x = X0 + c * T;
        const y = Y0 + r * T;
        if (i) box(L.wall, x, y, T, T);
        // só se desenha a beira que dá para um corredor
        const near = (dc, dr) => S.open.has(key(c + dc, r + dr));
        if (i === 1 && near(0, 1)) box(L.shade, x, y + T - 3 * PX, T, 3 * PX);
        if (near(0, -1)) box(L.edge, x, y, T, PX);
        if (near(0, 1)) box(L.edge, x, y + T - PX, T, PX);
        if (near(-1, 0)) box(L.edge, x, y, PX, T);
        if (near(1, 0)) box(L.edge, x + T - PX, y, PX, T);
      }
    }
    for (const [k, node] of S.dots) {
      const [c, r] = k.split(',').map(Number);
      const q = px(c, r);
      const s = node ? ((G.tick >> 4) & 1 ? 20 : 14) : i ? 6 : 8;
      ctx.fillStyle = node ? L.node : L.dot;
      ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
    }
    const scared = S.power > 0 && (S.power > 100 || (S.power >> 3) & 1);
    const half = (x, y, f) => { ctx.save(); ctx.translate(x, y); ctx.scale(0.5, 0.5); f(); ctx.restore(); }; // bonecos a metade para caberem no corredor
    for (const g of S.guards) {
      if (g.wait > 0 && (G.tick >> 3) & 1) continue;
      if (i === 0) {
        if (scared) { box(L.edge, g.x - 14, g.y - 14, 28, 28); box(L.bg, g.x - 10, g.y - 10, 20, 20); } else box(L.foe, g.x - 14, g.y - 14, 28, 28);
        continue;
      }
      half(g.x, g.y, () => kit.drawFlyer({ ...g, x: 0, y: 0, shootT: 999, hitT: scared && (G.tick >> 3) & 1 ? 2 : g.hitT }));
      kit.drawPips(g.x, g.y - 22, g);
    }
    const p = G.player;
    if (p.dead || (p.inv > 0 && p.star <= 0 && (G.tick >> 2) % 2)) return;
    const q = body();
    const m = S.me;
    const face = (m.shot && m.shot.d) || m.face;
    if (face === 'left' || face === 'right') m.side = face === 'left' ? -1 : 1;
    const armed = S.power > 0;
    half(q.x, q.y + 22, () => kit.drawHero(0, 0, { ...G.run.look(), weapon: armed ? 'blaster' : null }, {
      facing: m.side || 1, walk: m.walk, moving: !!m.dir, aim: m.shot ? (face === 'up' || face === 'down' ? face : 'side') : null, off: armed ? G.run.offWeapon : null,
    }));
    if (armed) { // quanto falta da energia
      box('#0b0915', q.x - 20, q.y - 34, 40, PX);
      box(L.node, q.x - 20, q.y - 34, (40 * S.power) / def().power, PX);
    }
  }
  function bloom() {
    const me = body();
    if (!G.player.dead) glow(me.x, me.y, G.run.look().color, S.power > 0 ? 220 : 130, S.power > 0 ? 0.6 : 0.4);
    for (const g of S.guards) if (g.wait <= 0) glow(g.x, g.y, S.power > 0 ? '#60a5fa' : g.color, 90, 0.4);
    for (const [k, node] of S.dots) if (node) { const [c, r] = k.split(',').map(Number); const q = px(c, r); glow(q.x, q.y, '#fde047', 90, 0.5); }
  }

  return window.GRUTA_CHAPTER(kit, {
    id: 'maze',
    name: 'Labirinto',
    grid: 'square',
    band: true,
    weapon: () => 'blaster',
    lines: ['ERASE THEIR NETWORK', 'THEY ARE HIDING THINGS FROM YOU', 'LEAVE NOTHING BEHIND'],
    hints: ['WASD MOVES · THE BIG NODES TURN YOUR WEAPON ON (ARROWS)', 'LEFT THUMB MOVES · THE BIG NODES TURN YOUR WEAPON ON'],
    looks: [
      { bg: '#000000', edge: '#2563eb', dot: '#ffffff', node: '#ffffff', foe: '#ff2e4d', msg: '#ffffff' },
      { bg: '#0f1028', wall: '#343a78', shade: '#262a5c', edge: '#5a62b8', dot: '#fde68a', node: '#fde047', msg: '#fde68a' },
      { bg: '#05040b', wall: '#0b1424', edge: '#22d3ee', dot: '#a5f3fc', node: '#fde047', msg: '#a5f3fc' },
    ],
    arms,
    setup,
    place,
    step,
    idle,
    paint,
    bloom,
    body,
    foes: () => S.guards.filter((g) => g.wait <= 0),
    wipeFoes() { for (const g of S.guards) g.dead = true; S.guards = []; },
    goal: () => ({ n: S.total - S.dots.size, of: S.total }),
    debug: () => ({ S }),
  });
};
