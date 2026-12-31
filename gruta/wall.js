// Modo história, capítulo 2: a muralha. A raquete do capítulo 1 roda, vai para o fundo do ecrã e joga-se a partir daí.
//
// Ainda não há armas nem modificadores. Cada bloco partido (e cada golpe no olho) larga uma bola pequena que vem na nossa direção: se a
// apanharmos salta e parte mais blocos, se cair não faz mal. Só se perde uma vida quando cai a bola principal.
// Um monstro morto não trava a bola: desfaz-se em bolas pequenas, já nossas, que saem para todos os lados.
// No 3.º nível está o olho que guarda a passagem: cada golpe troca um bocado dele por zeros e uns.

window.GRUTA_MODES.wall = (kit) => {
  'use strict';

  const { G, W, PX, ctx, clamp, rnd, pick, held, sfx, burst, flashAt, glow, rumble, text, scaleHp } = kit;

  const X0 = 40;
  const X1 = W - 40;
  const TOP = 60;
  const FLOOR = 716;
  const BAR_Y = 664;
  const BAR_H = 16;
  const LINE = 120; // comprimento da raquete do capítulo 1
  const BAR = 160; // comprimento aqui
  const SPEED = 12;
  const CW = 80;
  const CH = 28;
  const COLS = 15;
  const ROW0 = 92;
  const BALL_R = 11;
  const SMALL_R = 6;
  const SMALL_MAX = 24;
  const SMALL_V = 5.5;
  const SHARDS = 10; // bolas em que um monstro se desfaz
  const SHARD_MAX = 44; // bolas pequenas no campo, contando com essas
  const SHARD_V = 8;
  const SAY_EVERY = 6 * 60; // tempo mínimo entre duas exclamações nossas
  const SAY_CHANCE = 0.6;
  const SAY_T = 120; // tempo que uma fica no ecrã
  const TURN = 85; // passos da raquete a rodar até ao fundo
  const CUT = 240; // tempo que a barra fica curta quando leva com um raio do olho

  /** hp = vida por fila (de cima para baixo); a bola tira 2, as pequenas 1. ball = velocidade; foes = voadores no caminho; eye = vida do olho. */
  const LEVELS = [
    { hp: [2, 2, 1, 1, 1], ball: [7, 11], foes: 1, eye: 0 },
    { hp: [3, 3, 2, 2, 2, 1], ball: [7.5, 12], foes: 2, eye: 0 },
    { hp: [4, 4, 3, 3, 2, 2, 2, 2], ball: [7.5, 12], foes: 2, eye: 66 },
  ];
  const NEED = 0.8; // parte da muralha que chega para passar

  /** O que dizemos ao desfazer um monstro. */
  const CRIES = ['VULNERABILITY...', 'WEAKNESS', 'FLAW DETECTED', 'THEY COME APART', 'SO FRAGILE', 'EXPLOIT FOUND', 'USE THE PIECES', 'SOFT INSIDE', 'THEY CAN BREAK', 'NO DEFENSE'];
  let cries = [];

  let S = {};
  const def = () => LEVELS[S.i];
  const ease = (k) => k * k * (3 - 2 * k);
  const width = () => BAR * (S.me.cut > 0 ? 0.6 : 1);

  function setup(i) {
    const turning = i === 0 && !G.story.barDown;
    S = { i, bricks: [], foes: [], bolts: [], balls: [], digits: [], eye: null, broken: 0, foeT: 200, cry: null, cryT: 0, intro: 0, from: turning ? G.story.carry || { x: 96, y: 348 } : null };
    LEVELS[i].hp.forEach((base, r) => {
      for (let c = 0; c < COLS; c++) {
        if (i === 1 && c % 5 === 2 && r > 1) continue; // fendas
        if (i === 2 && c > 4 && c < 10 && r > 1 && r < 7) continue; // o lugar do olho
        const hp = scaleHp(base);
        S.bricks.push({ r, x: X0 + c * CW + CW / 2, y: ROW0 + r * CH + CH / 2, hw: CW / 2, hh: CH / 2, hp, max: hp, hitT: 0, color: LOOKS[i].bricks[r % LOOKS[i].bricks.length] });
      }
    });
    S.total = Math.ceil(S.bricks.length * NEED);
    if (LEVELS[i].eye) S.eye = { x: W / 2, y: ROW0 + 4.5 * CH, rad: 58, hp: LEVELS[i].eye, max: LEVELS[i].eye, hitT: 0, t: 0, color: '#ff3b5c', cells: eyeCells() };
    if (S.from) sfx('power');
  }
  function place() {
    S.me = { x: W / 2, cut: 0 };
    S.bolts = [];
    S.balls = [];
    S.serve = 45;
  }
  const body = () => ({ x: S.me.x, y: BAR_Y });
  /** Enquanto se lê o texto: a raquete roda até ao fundo e as filas de blocos caem no sítio. */
  function intro() {
    S.intro++;
    if (S.from && S.intro === TURN) { G.story.barDown = true; G.shake = 14; sfx('popBig'); rumble(0.5, 150); burst(W / 2, BAR_Y, [G.run.look().color, '#ffffff'], 24, 6); }
    if (S.intro % 9 === 0 && S.intro / 9 <= def().hp.length + 2) sfx('wall');
  }

  // ==================================================================== a barra e a bola principal
  function step() {
    const m = S.me;
    if (m.cut > 0) m.cut--;
    const move = kit.vec('move') || kit.vec('fire');
    const w = width() / 2;
    if (move && Math.abs(move[0]) > 0.2) m.x += move[0] * SPEED;
    m.x = clamp(m.x, X0 + w, X1 - w);
    if (S.serve > 0 && (--S.serve === 0 || held('gf'))) {
      S.serve = 0;
      const a = rnd(-0.5, 0.5) - Math.PI / 2;
      S.balls.push({ main: true, live: true, r: BALL_R, x: m.x, y: BAR_Y - 24, vx: Math.cos(a), vy: Math.sin(a), v: def().ball[0], trail: [] });
      sfx('paddle');
    }
    if (!S.serve && !S.balls.some((b) => b.main && !b.dead)) { G.player.inv = 0; kit.killPlayer(); }
  }
  /** Uma bola pequena sai do bloco e vem ter connosco. */
  function release(x, y) {
    if (S.balls.length > SMALL_MAX) return;
    const a = Math.atan2(BAR_Y - y, S.me.x - x) + rnd(-0.3, 0.3);
    S.balls.push({ main: false, live: false, r: SMALL_R, x, y, vx: Math.cos(a), vy: Math.sin(a), v: SMALL_V, trail: [] });
  }

  /** O monstro desfaz-se em bolas que já partem blocos, e às vezes dizemos o que descobrimos. */
  function shatter(m) {
    const from = rnd(0, Math.PI * 2);
    for (let i = 0; i < SHARDS && S.balls.length <= SHARD_MAX; i++) {
      const a = from + ((i + rnd(-0.25, 0.25)) / SHARDS) * Math.PI * 2;
      S.balls.push({ main: false, live: true, r: SMALL_R, x: m.x, y: m.y, vx: Math.cos(a), vy: Math.sin(a), v: SHARD_V, trail: [] });
    }
    G.shake = Math.max(G.shake, 10);
    rumble(0.4, 120);
    if (S.cryT > 0 || Math.random() > SAY_CHANCE) return;
    if (!cries.length) cries = kit.shuffle([...CRIES]);
    S.cry = { str: cries.pop(), x: clamp(m.x, X0 + 230, X1 - 230), y: m.y + 40, t: 0 };
    S.cryT = SAY_EVERY;
    sfx('screech2');
  }

  const gap = (m, x, y) => (m.hw ? Math.hypot(Math.max(0, Math.abs(m.x - x) - m.hw), Math.max(0, Math.abs(m.y - y) - m.hh)) : Math.hypot(m.x - x, m.y - y) - m.rad);
  const targets = () => [...S.bricks, ...S.foes, ...(S.eye ? [S.eye] : [])];
  /** As pequenas só batem nos blocos depois de saltarem na barra (live). */
  function stepBall(b) {
    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > (b.main ? 12 : 5)) b.trail.shift();
    const n = 3;
    for (let i = 0; i < n; i++) {
      const ox = b.x;
      const oy = b.y;
      b.x += (b.vx * b.v) / n;
      b.y += (b.vy * b.v) / n;
      if ((b.x < X0 + b.r && b.vx < 0) || (b.x > X1 - b.r && b.vx > 0)) { b.vx = -b.vx; b.x = clamp(b.x, X0 + b.r, X1 - b.r); if (b.main) sfx('wall'); }
      if (b.y < TOP + b.r && b.vy < 0) { b.vy = -b.vy; b.y = TOP + b.r; if (b.main) sfx('wall'); }
      const off = (b.x - S.me.x) / (width() / 2 + b.r);
      const face = BAR_Y - BAR_H / 2;
      if (!G.player.dead && b.vy > 0 && oy <= face + 6 && b.y >= face - b.r && Math.abs(off) <= 1) {
        const a = off * 1.05 - Math.PI / 2 + rnd(-0.05, 0.05);
        b.vx = Math.cos(a);
        b.vy = Math.sin(a);
        b.y = face - b.r;
        b.live = true;
        b.v = b.main ? Math.min(def().ball[1], b.v * 1.04) : 8;
        sfx(b.main ? 'paddle' : 'catch');
        if (b.main) { rumble(0.15, 40); burst(b.x, face, [G.run.look().color, '#ffffff'], 6, 3); }
      }
      const hit = b.live && targets().find((m) => !m.dead && gap(m, b.x, b.y) < b.r);
      if (!hit) continue;
      hurt(hit, b);
      if (hit.dead && !hit.hw && !hit.cells) continue; // monstro morto: a bola segue como se nada fosse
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
    if (b.y > FLOOR) { b.dead = true; if (b.main) sfx('miss'); }
  }
  function hurt(m, b) {
    const dmg = b.main ? 2 : 1;
    m.hp -= dmg;
    m.hitT = m.cells ? 16 : 8;
    if (m.cells) { corrupt(m, b.x, b.y, dmg); if (b.main) release(b.x, b.y + 30); }
    if (m.hp > 0) { burst(b.x, b.y, ['#ffffff', '#e2e8f0'], 5, 3); sfx('clink'); return; }
    m.dead = true;
    if (m.hw) {
      S.broken++;
      G.score += G.run.points(50);
      burst(m.x, m.y, [m.color, '#ffffff'], 10, 5);
      sfx('pop');
      release(m.x, m.y);
    } else if (m.cells) {
      S.eye = null;
      for (const q of m.cells) S.digits.push({ x: m.x + q.x, y: m.y + q.y, vx: q.x * 0.05 + rnd(-2, 2), vy: q.y * 0.08 + rnd(-4, 1), ch: pick(['0', '1']), t: rnd(50, 110) });
      G.shake = 30;
      G.flash = 14;
      sfx('roar');
      kit.addScore(6000, m.x, m.y);
    } else {
      burst(m.x, m.y, [m.color, '#ffffff'], 24, 5);
      flashAt(m.x, m.y, m.color, 130, 12);
      sfx('popBig');
      kit.addScore(200, m.x, m.y - 20);
      shatter(m);
    }
  }

  // ==================================================================== o olho
  const EW = 14;
  const EH = 16;
  /** O olho aos quadradinhos: cada um pode passar a ser um 0 ou um 1. */
  function eyeCells() {
    const list = [];
    for (let y = -48; y <= 48; y += EH) for (let x = -105; x <= 105; x += EW) if ((x / 114) ** 2 + (y / 60) ** 2 <= 1) list.push({ x, y, bin: false });
    return list;
  }
  /** Um golpe em (x, y) estraga os quadradinhos mais perto; com a vida a zero já não resta olho nenhum. */
  function corrupt(e, x, y, dmg) {
    const n = Math.ceil((e.cells.length * dmg) / e.max);
    const d = (q) => Math.hypot(e.x + q.x - x, e.y + q.y - y);
    e.cells.filter((q) => !q.bin).sort((a, b) => d(a) - d(b)).slice(0, n).forEach((q) => { q.bin = true; });
    for (let i = 0; i < 6; i++) S.digits.push({ x, y, vx: rnd(-3, 3), vy: rnd(-4, 1), ch: pick(['0', '1']), t: rnd(25, 50) });
    sfx('zap2');
  }

  function idle() {
    const mul = G.run.monsterMul();
    for (const o of S.bricks) if (o.hitT > 0) o.hitT--;
    S.balls.forEach(stepBall);
    if (S.foes.length < def().foes && --S.foeT <= 0) {
      S.foeT = rnd(200, 340);
      const dir = pick([-1, 1]);
      S.foes.push({ kind: pick(['big', 'small', 'medusa']), x: dir > 0 ? X0 - 40 : X1 + 40, y: rnd(370, 440), dir, t: rnd(0, 99), rad: 26, hp: scaleHp(2), hitT: 0, color: S.i ? '#a78bfa' : '#ff2e4d' });
    }
    for (const f of S.foes) { // não disparam: só se metem à frente da bola
      f.t++;
      if (f.hitT > 0) f.hitT--;
      f.x += 2 * f.dir * mul;
      f.y += Math.sin(f.t * 0.05);
      if (f.x > X1 - 30) f.dir = -1;
      if (f.x < X0 + 30) f.dir = 1;
    }
    if (S.cryT > 0) S.cryT--;
    if (S.cry && ++S.cry.t >= SAY_T) S.cry = null;
    const e = S.eye;
    if (e) {
      if (e.hitT > 0) e.hitT--;
      const n = Math.floor((e.t += mul) / 150);
      if (n !== e.n) {
        e.n = n;
        const a = Math.atan2(BAR_Y - e.y, S.me.x - e.x);
        if (n) { for (const o of n % 3 ? [0] : [-0.3, 0, 0.3]) S.bolts.push({ x: e.x, y: e.y + 40, vx: Math.cos(a + o) * 4.8, vy: Math.sin(a + o) * 4.8, t: 0, color: '#fb7185' }); sfx('zap2'); }
      }
    }
    for (const b of S.bolts) {
      b.t++;
      b.x += b.vx;
      b.y += b.vy;
      if (b.y > FLOOR || b.x < X0 || b.x > X1) b.dead = true;
      else if (!G.player.dead && Math.abs(b.y - BAR_Y) < 14 && Math.abs(b.x - S.me.x) < width() / 2) { // corta um bocado da barra, mas não mata
        b.dead = true;
        S.me.cut = CUT;
        G.shake = 8;
        sfx('miss');
        burst(b.x, BAR_Y, [G.run.look().color, '#fb7185'], 16, 5);
      }
    }
    for (const d of S.digits) { d.t--; d.x += d.vx; d.y += d.vy; d.vy += 0.12; }
    S.digits = S.digits.filter((d) => d.t > 0);
    for (const k of ['bricks', 'foes', 'bolts', 'balls']) S[k] = S[k].filter((o) => !o.dead);
  }

  // ==================================================================== desenho
  const box = (col, x, y, w, h) => kit.MODES.story.tools.box(col, x, y, w, h);
  function paint(L, i) {
    const k = S.from ? clamp((S.intro - 10) / (TURN - 10), 0, 1) : 1; // a raquete a rodar
    const rows = LEVELS[i].hp.length;
    box(L.edge, X0 - 2 * PX, TOP - 2 * PX, X1 - X0 + 4 * PX, 2 * PX);
    box(L.edge, X0 - 2 * PX, TOP, 2 * PX, 720 - TOP);
    box(L.edge, X1, TOP, 2 * PX, 720 - TOP);
    if (i) { // o outro lado: vê-se luz pelos buracos
      for (let n = 0; n < rows + 5; n++) { ctx.globalAlpha = Math.max(0, (0.55 - n * 0.04) * 0.65); box(L.beyond, X0, TOP + n * CH, X1 - X0, CH); }
      ctx.globalAlpha = 1;
    }
    for (const o of S.bricks) {
      const fall = Math.max(0, 1 - Math.max(0, S.intro - o.r * 9) / 24);
      const x = o.x - o.hw;
      const y = o.y - o.hh - fall * fall * 400;
      if (y < TOP - 10) continue;
      const c = o.hitT > 4 ? '#ffffff' : o.color;
      if (i === 0) box(c, x + PX, y + PX, CW - 2 * PX, CH - 2 * PX);
      else {
        box(L.bg, x, y, CW, CH);
        box(c, x + PX / 2, y + PX / 2, CW - PX, CH - PX);
        box(L.bg, x + 2 * PX, y + 2 * PX, CW - 4 * PX, CH - 4 * PX);
        if (i === 1) box(c, x + 3 * PX, y + 3 * PX, CW - 6 * PX, PX);
      }
      if (o.hp <= o.max / 2) { box(L.bg, x + 28, y + 4, PX, 12); box(L.bg, x + 32, y + 12, 12, PX); box(L.bg, x + 44, y + 12, PX, 12); } // rachado
    }
    if (S.eye) drawEye(S.eye, L);
    for (const f of S.foes) {
      if (i) { kit.drawFlyer({ ...f, hp: 1, shootT: 999 }); continue; }
      const flap = (f.t >> 3) & 1 ? 8 : -8; // só 3 cores: um quadrado com asas e olhos
      box(f.color, f.x - 16, f.y - 16, 32, 32);
      for (const s of [-1, 1]) { box(f.color, f.x + s * 24 - 8, f.y - 8 + flap, 16, 12); box('#000000', f.x + s * 8 - 4, f.y - 8, 8, 8); }
    }
    S.bolts.forEach(kit.drawBolt);
    for (const d of S.digits) text(d.ch, d.x, d.y, 2, d.t & 4 ? '#ff3b5c' : '#ffffff', 'center', null);

    const color = i ? G.run.look().color : '#ffffff';
    // a principal por baixo, maior e com rasto; as pequenas por cima
    for (const b of [...S.balls].sort((p, q) => q.main - p.main)) {
      b.trail.forEach((q, n) => { ctx.globalAlpha = (n + 1) / 30; box(b.main ? color : '#fde047', q.x - b.r * 0.7, q.y - b.r * 0.7, b.r * 1.4, b.r * 1.4); });
      ctx.globalAlpha = 1;
      if (b.main) { box(i ? color : '#ff2e4d', b.x - b.r - PX, b.y - b.r - PX, 2 * (b.r + PX), 2 * (b.r + PX)); box('#ffffff', b.x - b.r, b.y - b.r, b.r * 2, b.r * 2); } else box(b.live ? '#fde047' : '#9ca3af', b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
    if (S.cry) {
      const c = S.cry;
      const j = Math.max(0, 10 - c.t);
      ctx.globalAlpha = clamp((SAY_T - c.t) / 40, 0, 1);
      text(c.str, c.x + rnd(-j, j), c.y + rnd(-j, j), 4, color, 'center', L.bg);
      ctx.globalAlpha = 1;
    }
    const p = G.player;
    if (p.dead) return;
    const m = S.me;
    if (S.serve > 0 && k === 1) box('#ffffff', m.x - BALL_R, BAR_Y - 24 - BALL_R, BALL_R * 2, BALL_R * 2);
    const e = ease(k);
    const x = S.from ? S.from.x + (m.x - S.from.x) * e : m.x;
    const y = S.from ? S.from.y + (BAR_Y - S.from.y) * e - Math.sin(Math.PI * e) * 60 : BAR_Y;
    const len = k < 1 ? LINE + (BAR - LINE) * e : width();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((1 - e) * -Math.PI * 1.5); // dá quase uma volta antes de assentar
    ctx.fillStyle = color;
    ctx.fillRect(-len / 2, -BAR_H / 2, len, BAR_H);
    if (i) { ctx.fillStyle = '#ffffff'; ctx.fillRect(-len / 2 + PX, -PX, len - 2 * PX, 2 * PX); }
    ctx.restore();
  }
  function drawEye(e, L) {
    for (let y = -56; y < 56; y += 8) { const w = Math.round(Math.sqrt(1 - (y / 56) ** 2) * 14) * 8; box(e.color, e.x - w, e.y + y, w * 2, 8); }
    for (let y = -40; y < 40; y += 8) { const w = Math.round(Math.sqrt(1 - (y / 40) ** 2) * 11) * 8; box('#fff1f2', e.x - w, e.y + y, w * 2, 8); }
    const a = Math.atan2(BAR_Y - e.y, S.me.x - e.x);
    const px = e.x + Math.cos(a) * 34;
    const py = e.y + Math.sin(a) * 14;
    box('#7f1d1d', px - 24, py - 24, 48, 48);
    box('#0b0915', px - 12, py - 16, 24, 32);
    box('#ffffff', px - 16, py - 16, 8, 8);
    // o que já foi atingido é só código; no golpe o estrago espalha-se por um instante
    e.cells.forEach((q, n) => {
      if (!q.bin && !(e.hitT > 0 && (n * 7 + (G.tick >> 2)) % 3 === 0)) return;
      ctx.fillStyle = L.bg;
      ctx.fillRect(e.x + q.x - EW / 2, e.y + q.y - EH / 2, EW, EH);
      const one = (n * 13 + (G.tick >> 4) * (1 + (n % 3))) % 5 < 2;
      text(one ? '1' : '0', e.x + q.x, e.y + q.y - 7, 2, q.bin ? ((n + (G.tick >> 3)) % 9 ? '#4ade80' : '#dcfce7') : '#ff3b5c', 'center', null);
    });
    box('#2a0a14', W / 2 - 200, 24, 400, 8);
    box('#ff3b5c', W / 2 - 200, 24, 400 * (e.hp / e.max), 8);
  }
  function bloom() {
    const c = G.run.look().color;
    if (!G.player.dead) for (const o of [-50, 0, 50]) glow(S.me.x + o, BAR_Y, c, 120, 0.4);
    for (const b of S.balls) if (b.main) glow(b.x, b.y, '#ffffff', 150, 0.7); else if (b.live) glow(b.x, b.y, '#fde047', 60, 0.35);
    if (S.intro > 90) S.bricks.forEach((o, n) => { if (n % 2) glow(o.x, o.y, o.color, 130, 0.16); });
    for (const f of S.foes) glow(f.x, f.y, f.color, 110, 0.3);
    if (S.eye) glow(S.eye.x, S.eye.y, '#ff3b5c', 360, 0.4 * (S.eye.hp / S.eye.max) + 0.1);
  }

  const LOOKS = [
    { bg: '#000000', edge: '#ffffff', msg: '#ffffff', bricks: ['#ff2e4d', '#ffffff'] },
    { bg: '#0f1028', edge: '#5a62b8', beyond: '#fde68a', msg: '#ffffff', bricks: ['#8f98e8', '#7c86dd', '#6871c9', '#5a62b8'] },
    { bg: '#05040b', edge: '#c084fc', beyond: '#f0abfc', msg: '#a5f3fc', bricks: ['#f472b6', '#c084fc', '#818cf8', '#22d3ee'] },
  ];
  return window.GRUTA_CHAPTER(kit, {
    id: 'wall',
    name: 'Muralha',
    free: true,
    noGun: true,
    noBody: true,
    weapon: () => 'blaster',
    lines: ['WHAT IS ON THE OTHER SIDE?', 'LIGHT IS COMING THROUGH', 'IT SEES YOU. CLOSE IT.'],
    hints: ['A / D OR ARROWS · DO NOT DROP THE BIG BALL', 'DRAG TO MOVE · DO NOT DROP THE BIG BALL'],
    looks: LOOKS,
    msgY: 430,
    setup,
    place,
    intro,
    step,
    idle,
    paint,
    bloom,
    body,
    foes: () => [...S.foes, ...(S.eye ? [S.eye] : []), ...S.bricks],
    voices: () => [...S.foes, ...(S.eye ? [S.eye] : S.bricks.filter((o) => o.y > 170))],
    wipeFoes() { S.foes = []; S.bricks = []; S.bolts = []; S.balls = []; },
    goal: () => (def().eye ? { n: def().eye - Math.max(0, S.eye ? S.eye.hp : 0), of: def().eye } : { n: S.broken, of: S.total }),
    leave: () => G.story.evade(body()),
    debug: () => ({ S }),
  });
};
