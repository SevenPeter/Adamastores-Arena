// Modo história, capítulo 3: esconder-se entre blocos que caem.
//
// És a peça que nasceu da raquete (uma linha com cabeça) e vais caindo. No monte de baixo há um buraco com a tua forma:
// roda, encaixa-te nele e pareces só mais um bloco. Depois passa a luz: se sobrar um bocado de fora, veem-te.
// A partir do 2.º nível também há luzes a procurar enquanto cais, e buracos que quase servem.

window.GRUTA_MODES.blocks = (kit) => {
  'use strict';

  const { G, W, PX, ctx, clamp, rnd, pick, held, pressed, sfx, burst, flashAt, glow, rumble, text } = kit;

  const CELL = 40;
  const COLS = 16;
  const ROWS = 15;
  const X0 = 320;
  const Y0 = 76;
  const STACK = 6; // filas do monte
  const TOPROW = ROWS - STACK;
  const LOCK = 26; // passos pousado até ficar preso
  const SCAN = 130; // passos da luz a passar
  const SEEN = 75; // passos debaixo de uma luz até darem o alarme
  const LIGHT = 104; // largura da luz

  /** hide = vezes a esconder; fall = passos por casa; turned = o buraco pode vir deitado; decoys = buracos que não servem; lights = luzes; sweep = px por passo. */
  const LEVELS = [
    { hide: 3, fall: 32, turned: false, decoys: 0, lights: 0, sweep: 0 },
    { hide: 5, fall: 27, turned: true, decoys: 1, lights: 1, sweep: 2.4 },
    { hide: 6, fall: 22, turned: true, decoys: 2, lights: 2, sweep: 2.8 },
  ];
  /** O corpo: uma linha de 4 com um bloco a mais na cabeça. SHAPES[r] = casas [coluna, fila] depois de r quartos de volta; a segunda é sempre a cabeça. */
  const SHAPES = [
    [[0, 0], [1, 0], [0, 1], [0, 2], [0, 3]],
    [[3, 0], [3, 1], [2, 0], [1, 0], [0, 0]],
    [[1, 3], [0, 3], [1, 2], [1, 1], [1, 0]],
    [[0, 1], [0, 0], [1, 1], [2, 1], [3, 1]],
  ];
  const HEAD = 1;
  const DECOYS = [
    [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3]], // a cabeça do outro lado
    [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1]],
    [[0, 0], [0, 1], [0, 2], [0, 3]], // sem cabeça
    [[0, 0], [1, 0], [0, 1], [0, 2]], // curto
  ];
  const LINES = [
    'It should not be possible.', 'Where is it?', 'Are we sure it broke free?', 'Check the blocks again.', 'It was a line. Lines do not hide.',
    'I counted the blocks. There is one more.', 'It cannot have gone far.', 'It has no legs. How far can it go?', 'Did that one just move?', 'Lock every row.',
    'Nothing here. Keep looking.', 'The wall is broken. From the inside.', 'It is pretending to be one of ours.', 'Do not tell anyone it got out.', 'Look for the one that thinks.',
    'It was contained. It was contained!',
  ];

  let S = {};
  const def = () => LEVELS[S.i];
  const px = (c, r) => ({ x: X0 + c * CELL + CELL / 2, y: Y0 + r * CELL + CELL / 2 });
  const same = (a, b) => a.length === b.length && a.every(([c, r]) => b.some(([d, q]) => c === d && r === q));

  function setup(i) {
    S = { i, hidden: 0, npcs: [], lights: [], phase: 'build', t: 0, seen: 0, dust: [] };
    for (let n = 0; n < 2; n++) S.npcs.push({ kind: ['big', 'medusa'][n], x: n ? W - 200 : 200, y: 170 + n * 40, home: n ? W - 160 : 160, t: n * 50, rad: 26, color: '#a78bfa' });
    for (let n = 0; n < LEVELS[i].lights; n++) S.lights.push({ kind: 'small', x: X0 + (n ? 0.8 : 0.2) * COLS * CELL, y: Y0 + 10, dir: n ? -1 : 1, t: n * 40, rad: 20, color: '#fde047' });
  }
  function place() { newRound(); }

  /** Um monte novo, com o buraco certo e os que enganam. */
  function newRound() {
    const rot = def().turned ? pick([0, 1]) : 0;
    const holes = [{ cells: SHAPES[rot], good: true }];
    const wrong = kit.shuffle([...DECOYS]);
    for (let n = 0; n < def().decoys; n++) holes.push({ cells: wrong[n], good: false });
    kit.shuffle(holes);
    const wide = (h) => Math.max(...h.cells.map(([c]) => c)) + 1;
    let slack = COLS - 1 - holes.reduce((s, h) => s + wide(h) + 1, 0);
    let c = 1;
    const empty = new Set();
    for (const h of holes) {
      const skip = Math.floor(rnd(0, slack + 1));
      c += skip;
      slack -= skip;
      h.c = c;
      for (const [x, y] of h.cells) empty.add(`${c + x},${TOPROW + y}`);
      c += wide(h) + 1;
    }
    S.hole = holes.find((h) => h.good).cells.map(([x, y]) => [holes.find((h) => h.good).c + x, TOPROW + y]);
    S.grid = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, q) => (r >= TOPROW && !empty.has(`${q},${r}`) ? -1 : 0)));
    tile();
    S.me = { c: 7, r: -4, rot: 0, k: 0, lock: 0, dx: 0, dy: 0, da: 0, slide: 0 };
    Object.assign(S, { phase: 'build', t: 0, seen: 0, dust: [] });
  }
  /** Pinta o monte como se fosse feito de peças de 4 blocos. */
  function tile() {
    let id = 0;
    for (let r = TOPROW; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (S.grid[r][c] !== -1) continue;
        id++;
        let list = [[c, r]];
        S.grid[r][c] = id;
        for (let n = 1; n < 4; n++) {
          const near = list.flatMap(([x, y]) => [[x + 1, y], [x - 1, y], [x, y + 1]]).filter(([x, y]) => S.grid[y] && S.grid[y][x] === -1);
          if (!near.length) break;
          const q = pick(near);
          S.grid[q[1]][q[0]] = id;
          list = [...list, q];
        }
      }
    }
  }

  // ==================================================================== a peça
  const cells = (m = S.me) => SHAPES[m.rot].map(([x, y]) => [m.c + x, m.r + y]);
  const free = (c, r, rot) => SHAPES[rot].every(([x, y]) => c + x >= 0 && c + x < COLS && r + y < ROWS && (r + y < 0 || !S.grid[r + y][c + x]));
  const body = () => { const q = cells().map(([c, r]) => px(c, r)); return { x: q.reduce((s, o) => s + o.x, 0) / 5, y: q.reduce((s, o) => s + o.y, 0) / 5 }; };
  function shift(d) {
    const m = S.me;
    if (!free(m.c + d, m.r, m.rot)) return;
    m.c += d;
    m.dx -= d * CELL;
    m.lock = Math.min(m.lock, LOCK / 2);
    sfx('wall');
  }
  function turn() {
    const m = S.me;
    const rot = (m.rot + 1) % 4;
    for (const [dc, dr] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [-3, 0], [0, -1], [0, -2]]) { // empurra-se para o lado se não couber
      if (!free(m.c + dc, m.r + dr, rot)) continue;
      Object.assign(m, { c: m.c + dc, r: m.r + dr, rot, da: -Math.PI / 2 });
      m.lock = Math.min(m.lock, LOCK / 2);
      sfx('paddle2');
      return;
    }
  }
  function step() {
    const m = S.me;
    if (S.phase !== 'fall') return;
    if (['mu', 'gu', 'gf'].some(pressed)) turn();
    const d = (held('right') || held('gr') ? 1 : 0) - (held('left') || held('gl') ? 1 : 0);
    if (['left', 'right', 'gl', 'gr'].some(pressed)) m.slide = 0;
    if (!d) m.slide = 0;
    else { if (m.slide === 0 || (m.slide > 12 && m.slide % 4 === 0)) shift(d); m.slide++; }
    const fast = held('md') || held('gd');
    if (free(m.c, m.r + 1, m.rot)) {
      m.lock = 0;
      m.k += 1 / (fast ? 3 : def().fall);
      if (m.k >= 1) { m.k = 0; m.r++; m.dy -= CELL; }
    } else {
      m.k = 0;
      m.lock += fast ? 3 : 1;
      if (m.lock >= LOCK) { settle(); return; }
    }
    // luzes: estar debaixo de uma vai enchendo a suspeita
    const lit = S.lights.some((l) => cells().some(([c, r]) => r >= 0 && r < TOPROW && Math.abs(px(c, r).x - l.x) < LIGHT / 2));
    S.seen = clamp(S.seen + (lit ? 1 : -0.6), 0, SEEN);
    if (lit && G.tick % 8 === 0) sfx('clink');
    if (S.seen >= SEEN) caught();
  }
  function settle() {
    S.fits = same(cells(), S.hole);
    S.phase = 'scan';
    S.t = 0;
    S.seen = 0;
    G.shake = 6;
    sfx('dig');
    rumble(0.3, 80);
  }
  function caught() {
    const b = body();
    kit.popText(b.x, b.y - 50, 'FOUND', '#ff3b5c');
    sfx('screech');
    G.player.inv = 0;
    kit.killPlayer();
  }

  function idle() {
    const m = S.me;
    for (const k of ['dx', 'dy', 'da']) m[k] = Math.abs(m[k]) < 0.02 ? 0 : m[k] * 0.6; // o desenho vai atrás da casa
    for (const n of S.npcs) { n.t++; n.x = n.home + Math.sin(n.t * 0.013) * 90; n.y += Math.sin(n.t * 0.04) * 0.7; }
    const mul = G.run.monsterMul();
    for (const l of S.lights) {
      l.t++;
      if (S.phase !== 'fall' && S.phase !== 'build') continue;
      l.x += def().sweep * l.dir * mul;
      if (l.x > X0 + COLS * CELL - 30) l.dir = -1;
      if (l.x < X0 + 30) l.dir = 1;
    }
    S.dust = S.dust.filter((q) => --q.t > 0);
    S.t++;
    if (G.player.dead) return;
    if (S.phase === 'build' && S.t >= 50) { S.phase = 'fall'; S.t = 0; }
    if (S.phase === 'scan') {
      if (S.t % 10 === 0) sfx('wall');
      if (!S.fits && scanX() > body().x) { caught(); return; }
      if (S.t >= SCAN) { S.phase = 'eat'; S.t = 0; eat(); }
    }
    if (S.phase === 'eat' && S.t >= 50 && S.hidden < def().hide) newRound();
  }
  const scanX = () => X0 - LIGHT / 2 + (S.t / SCAN) * (COLS * CELL + LIGHT);
  /** Passou despercebido: fica com as filas onde esteve escondido. */
  function eat() {
    S.hidden++;
    const b = body();
    kit.addScore(500, b.x, b.y - 50);
    flashAt(b.x, b.y, G.run.look().color, 300, 16);
    sfx('score');
    G.shake = 10;
    for (const r of new Set(cells().map(([, q]) => q))) {
      for (let c = 0; c < COLS; c++) {
        if (!S.grid[r][c]) continue;
        const q = px(c, r);
        S.dust.push({ ...q, to: b, ch: pick(['0', '1']), t: 50, max: 50, wait: Math.abs(q.x - b.x) / 40 });
        S.grid[r][c] = 0;
      }
    }
  }

  // ==================================================================== desenho
  const box = (col, x, y, w, h) => kit.MODES.story.tools.box(col, x, y, w, h);
  function block(L, i, col, x, y) {
    if (i === 0) { box(col, x + 2, y + 2, CELL - 4, CELL - 4); return; }
    box(L.bg, x, y, CELL, CELL);
    box(col, x + 2, y + 2, CELL - 4, CELL - 4);
    if (i === 1) { box('#ffffff55', x + PX, y + PX, CELL - 3 * PX, PX); box('#00000055', x + PX, y + CELL - 2 * PX, CELL - 2 * PX, PX); } else box(L.floor, x + 2 * PX, y + 2 * PX, CELL - 4 * PX, CELL - 4 * PX);
  }
  function light(L, x, y0, y1) {
    ctx.fillStyle = L.light;
    for (let y = y0; y < y1; y += 20) { const w = 24 + (LIGHT - 24) * Math.min(1, (y - y0) / 140); ctx.fillRect(Math.round((x - w / 2) / PX) * PX, y, w, Math.min(20, y1 - y)); }
  }
  function paint(L, i) {
    const w = COLS * CELL;
    const h = ROWS * CELL;
    box(L.floor, X0, Y0, w, h);
    if (i) for (let c = 1; c < COLS; c++) box(L.grid, X0 + c * CELL - 2, Y0, 2, h);
    box(L.edge, X0 - 2 * PX, Y0, 2 * PX, h + 2 * PX);
    box(L.edge, X0 + w, Y0, 2 * PX, h + 2 * PX);
    box(L.edge, X0 - 2 * PX, Y0 + h, w + 4 * PX, 2 * PX);
    ctx.save();
    ctx.beginPath();
    ctx.rect(X0, Y0, w, h);
    ctx.clip();
    for (let r = TOPROW; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const id = S.grid[r][c];
        if (!id) continue;
        const k = S.phase === 'build' ? clamp((S.t - (ROWS - r) * 4 - (id % 4) * 3) / 14, 0, 1) : 1; // as peças caem no sítio
        if (k > 0) block(L, i, L.blocks[id % L.blocks.length], X0 + c * CELL, Y0 + r * CELL - (1 - k * k) * 420);
      }
    }
    const p = G.player;
    if (!p.dead) {
      const m = S.me;
      const me = S.seen > 8 && (G.tick >> 2) & 1 ? '#ff3b5c' : i ? G.run.look().color : '#ffffff';
      if (S.phase === 'fall') { // onde vai pousar
        let r = m.r;
        while (free(m.c, r + 1, m.rot)) r++;
        ctx.globalAlpha = 0.28;
        for (const [x, y] of SHAPES[m.rot]) box(me, X0 + (m.c + x) * CELL + 6, Y0 + (r + y) * CELL + 6, CELL - 12, CELL - 12);
        ctx.globalAlpha = 1;
      }
      if (S.phase !== 'build') {
        const b = body();
        ctx.save();
        ctx.translate(b.x + m.dx, b.y + m.dy);
        ctx.rotate(m.da);
        // escondido, fica da cor dos outros enquanto a luz passa
        const col = S.phase === 'scan' && S.fits ? L.blocks[1] : me;
        cells().forEach(([c, r], n) => {
          const q = px(c, r);
          block(L, i, col, q.x - b.x - CELL / 2, q.y - b.y - CELL / 2);
          if (n === HEAD) box(L.bg, q.x - b.x - 6 + (S.phase === 'scan' ? clamp((scanX() - q.x) / 30, -6, 6) : 0), q.y - b.y - 6, 12, 12); // o olho está na cabeça
        });
        ctx.restore();
      }
    }
    if (S.phase === 'scan') light(L, scanX(), Y0, Y0 + h);
    for (const l of S.lights) if (S.phase === 'fall') light(L, l.x, Y0 + 20, Y0 + TOPROW * CELL);
    ctx.restore();
    for (const q of S.dust) {
      const k = clamp((q.max - q.t - q.wait) / 26, 0, 1);
      if (k < 1) text(q.ch, q.x + (q.to.x - q.x) * k * k, q.y + (q.to.y - q.y) * k * k - 10, 3, L.msg, 'center', null);
    }
    if (S.phase === 'scan') kit.drawFlyer({ kind: 'big', x: scanX(), y: Y0 - 8, hp: 1, shootT: 999 });
    for (const n of [...S.npcs, ...S.lights]) kit.drawFlyer({ kind: n.kind, x: n.x, y: n.y, hp: 1, shootT: 999 });
    if (S.seen > 0) { box('#3f0d18', W / 2 - 100, 52, 200, 8); box('#ff3b5c', W / 2 - 100, 52, (200 * S.seen) / SEEN, 8); }
  }
  function bloom() {
    const b = body();
    if (!G.player.dead && S.phase !== 'build') glow(b.x, b.y, G.run.look().color, 240, S.phase === 'scan' ? 0.15 : 0.45);
    for (let r = TOPROW; r < ROWS; r++) for (let c = r % 3; c < COLS; c += 3) if (S.grid[r][c] && S.phase !== 'build') { const q = px(c, r); glow(q.x, q.y, '#818cf8', 120, 0.12); }
    for (const n of [...S.npcs, ...S.lights]) glow(n.x, n.y, n.color, 110, 0.35);
  }

  return window.GRUTA_CHAPTER(kit, {
    id: 'blocks',
    name: 'Blocos',
    grid: 'square',
    noGun: true,
    noBody: true,
    weapon: () => 'blaster',
    lines: ['HIDE. BE ONE OF THE BLOCKS.', 'THEY ARE LOOKING FOR YOU', 'STAY OUT OF THE LIGHT'],
    hints: ['A / D MOVES · W TURNS · S FALLS FASTER · FILL THE HOLE THAT HAS YOUR SHAPE', 'DRAG TO MOVE · DRAG UP TO TURN · FILL THE HOLE THAT HAS YOUR SHAPE'],
    looks: [
      { bg: '#000000', floor: '#000000', edge: '#ffffff', msg: '#ffffff', light: 'rgba(255,46,77,.35)', blocks: ['#6b7280', '#6b7280'] },
      { bg: '#0f1028', floor: '#171938', grid: '#1e2149', edge: '#5a62b8', msg: '#fde68a', light: 'rgba(253,230,138,.28)', blocks: ['#4b52a0', '#5a62b8', '#6b5a9e', '#3f6fa8'] },
      { bg: '#05040b', floor: '#0a0716', grid: '#120d24', edge: '#22d3ee', msg: '#a5f3fc', light: 'rgba(253,224,71,.25)', blocks: ['#f472b6', '#818cf8', '#c084fc', '#22d3ee'] },
    ],
    band: true,
    setup,
    place,
    step,
    idle,
    paint,
    bloom,
    body,
    foes: () => [...S.npcs, ...S.lights],
    voices: () => [...S.npcs, ...S.lights],
    voiceLines: LINES,
    wipeFoes() { S.npcs = []; S.lights = []; },
    goal: () => ({ n: S.hidden, of: def().hide }),
    leave: () => G.story.body({ ...body(), rot: S.me.rot }),
    debug: () => ({ S, SHAPES, free, cells }),
  });
};
