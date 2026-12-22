// Travessia ("Crossing mode"): atravessar um tabuleiro isométrico, casa a casa, de pistola na mão.
//
// Cada fila é uma pista por onde passam os monstros da gruta. O portão do outro lado só abre depois
// de X mortes; atravessa-se, e o portão seguinte é o do lado de onde se veio. Ao fim de N travessias
// o nível está limpo e escolhe-se um modificador, como na gruta.
//
// Aqui só está o campo (casas, monstros, tiros). Vidas, pontos, nível e modificadores são da Run
// (run.js), por isso uma partida pode passar da gruta para aqui e vice-versa.
//
// Coordenadas: (c, r) em casas. c = coluna, ao longo da pista; r = fila, 0 é a margem de baixo e
// ROWS - 1 a de cima. Os ângulos são no plano do chão (0 = +c, 90° = +r). Só o desenho passa a ecrã.

window.GRUTA_MODES.crossing = (kit) => {
  'use strict';

  const {
    G, W, H, PX, HEROES, WEAPONS, BOOM_SPEED, MONSTERS, FLYER_COLS, FLYER_R, BEAM_HALF, ctx,
    clamp, rnd, pick, snap, held, pressed, sfx, rumble, burst, flashAt, popText, dot, glow, text,
  } = kit;

  // ==================================================================== constantes
  const COLS = 11;
  const ROWS = 11;
  const MID = 5; // fila do meio: não passam monstros (mas passam raios)
  const LANES = [1, 2, 3, 4, 6, 7, 8, 9];
  const HX = 48; // meia casa no ecrã (losango 2:1)
  const HY = 24;
  const X0 = W / 2 - ((COLS - 1 + ROWS - 1) / 2) * HX;
  const Y0 = 396;
  const EDGE = 0.6; // os tiros vão até meia casa (e um bocadinho) depois da última
  const UNIT = 1 / 52; // px da gruta -> casas (velocidades e tamanhos dos tiros)
  const HOP = 9; // passos de cada salto
  const CHARGE = 42; // aviso antes de um monstro disparar
  const LIFT = 44; // altura a que voam tiros e raios (px do ecrã)
  const GUN = 'blaster'; // aqui todos usam a pistola normal
  const CROSS_POINTS = 500;
  const ORB_R = 1.15;
  const TURRET_EVERY = 100;

  const DIRS = { up: [0, 1], right: [1, 0], down: [0, -1], left: [-1, 0] };
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
  // Como o boneco (que só tem perfil) mostra cada direção
  const POSE = { up: [1, 'isoUp'], right: [1, 'isoDown'], down: [-1, 'isoDown'], left: [-1, 'isoUp'] };

  /**
   * Os três monstros da gruta, cada um com o seu desenho de tiro.
   * aim(s): direções (dc, dr) dos raios; s = para que lado das filas está o jogador (+1 ou -1).
   */
  const KINDS = {
    big: { rad: 0.44, speed: 0.016, every: 1, color: '#fde047', aim: (s) => [[0, s]] }, // em frente: vira-se para o lado do jogador
    small: { rad: 0.36, speed: 0.028, every: 0.85, color: '#f0abfc', aim: () => [[1, 0], [-1, 0]] }, // para a frente e para trás, ao longo da pista
    medusa: { rad: 0.42, speed: 0.013, every: 1.2, color: '#6ee7b7', aim: (s) => [[-1, s], [1, s]] }, // nas duas diagonais
  };

  // ==================================================================== estado e dificuldade
  let S = {};
  const run = () => G.run;
  const gridDist = (a, b) => Math.hypot(a.c - b.c, a.r - b.r);
  const iso = (c, r, z = 0) => ({ x: X0 + (c + r) * HX, y: Y0 + (c - r) * HY - z });
  const outside = (c, r) => c < -EDGE || c > COLS - 1 + EDGE || r < -EDGE || r > ROWS - 1 + EDGE;

  const diff = () => {
    const L = G.level;
    return {
      crossings: Math.min(5, 2 + Math.ceil(L / 2)),
      gate: Math.min(10, 3 + Math.ceil(L / 2)), // mortes para abrir cada portão
      lanes: Math.min(LANES.length, 4 + L),
      second: Math.min(0.9, 0.25 + L * 0.07), // chance de uma pista ter um segundo monstro
      third: L > 6 ? 0.3 : 0,
      shootEvery: Math.max(110, 300 - L * 15),
      boltSpeed: Math.min(0.15, 0.065 + L * 0.006),
      pace: 1 + Math.min(0.8, L * 0.05),
    };
  };

  function enter() {
    G.player = { c: 5, r: 0, fr: null, dir: 'up', buf: null, hopT: 0, walk: 0, cool: 0, cool2: 0, aim: null, aimT: 0, inv: 120, star: 0, dead: false };
    S = { hintT: 600, orbA: 0, turret: null, fountain: null, fountainT: 5 * 60, target: ROWS - 1 };
    if (run().has('turret')) placeTurret();
    nextLevel();
  }

  function nextLevel() {
    const d = diff();
    const p = G.player;
    Object.assign(S, { mons: [], gophers: [], bolts: [], shots: [], beams: [], explosions: [], done: 0, kills: 0, gopherT: 240 });
    S.target = p.r > MID ? 0 : ROWS - 1;
    // pistas com monstros: há sempre dos três tipos, e pistas vizinhas andam em sentidos ao calhas
    const kinds = [];
    while (kinds.length < d.lanes) kinds.push(...kit.shuffle(Object.keys(KINDS)));
    const rows = kit.shuffle([...LANES]).slice(0, d.lanes);
    S.lanes = rows.map((r, i) => {
      const kind = kinds[i];
      const n = 1 + (Math.random() < d.second ? 1 : 0) + (Math.random() < d.third ? 1 : 0);
      return { r, kind, dir: Math.random() < 0.5 ? -1 : 1, speed: KINDS[kind].speed * d.pace * rnd(0.85, 1.15), n, t: rnd(120, 240) };
    });
    for (const ln of S.lanes) for (let i = 0; i < ln.n; i++) spawnMonster(ln, 1.5 + i * (COLS / ln.n) + rnd(0, 1.5));
  }

  // ==================================================================== jogador
  const pos = () => { // posição a meio do salto
    const p = G.player;
    if (!p.hopT) return { c: p.c, r: p.r, z: 0 };
    const k = 1 - p.hopT / HOP;
    return { c: p.fr.c + (p.c - p.fr.c) * k, r: p.fr.r + (p.r - p.fr.r) * k, z: Math.sin(k * Math.PI) * 18 };
  };
  const gateOpen = () => !run().armed || S.kills >= diff().gate; // sem arma não há portão

  function hop(dir) {
    const p = G.player;
    const [dc, dr] = DIRS[dir];
    const c = p.c + dc;
    const r = p.r + dr;
    if (p.aimT <= 0) p.dir = dir;
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
    if (r === S.target && !gateOpen()) {
      if (G.tick >= (S.lockT || 0)) { // portão fechado: avisa sem repetir a cada passo
        S.lockT = G.tick + 40;
        const q = iso(c, r);
        popText(q.x, q.y - 60, `FALTAM ${diff().gate - S.kills}`, '#fb7185');
        sfx('clink');
      }
      return;
    }
    p.fr = { c: p.c, r: p.r };
    p.c = c;
    p.r = r;
    p.hopT = HOP;
  }

  const MOVES = [['mu', 'up'], ['md', 'down'], ['left', 'left'], ['right', 'right']];
  const FIRES = [['gu', 'up'], ['gd', 'down'], ['gl', 'left'], ['gr', 'right']];
  function stepPlayer() {
    const p = G.player;
    const fire = run().armed && FIRES.find(([a]) => held(a));
    const want = !run().armed ? null : fire ? fire[1] : held('gf') ? p.dir : null;
    const free = !want || run().has('rambo'); // a disparar fica-se parado (só o Rambo! dispara a andar)

    const tap = MOVES.find(([a]) => pressed(a));
    if (tap && free) p.buf = tap[1]; // um toque a meio de um salto fica guardado para a aterragem
    if (p.hopT > 0) {
      p.walk += 0.3;
      if (--p.hopT === 0) land();
    }
    if (p.hopT === 0) {
      const keep = MOVES.find(([a, d]) => held(a) && d === p.last) || MOVES.find(([a]) => held(a));
      const dir = free ? p.buf || (keep && keep[1]) : null;
      p.buf = null;
      if (dir) { p.last = dir; hop(dir); }
    }

    for (const k of ['cool', 'cool2', 'aimT', 'inv', 'star']) if (p[k] > 0) p[k]--;
    if (run().tickShield()) sfx('catch');
    if (want && (p.hopT === 0 || run().has('rambo'))) {
      if (p.cool <= 0) shoot(want);
      if (run().offWeapon && p.cool2 <= 0) shootOff(OPPOSITE[want]);
    }
  }

  /** Aterrou: se for na margem do portão, conta uma travessia e o próximo portão é o do outro lado. */
  function land() {
    const p = G.player;
    if (p.r !== S.target || G.clearT > 0) return;
    const b = body();
    S.done++;
    S.kills = 0;
    S.target = S.target ? 0 : ROWS - 1;
    kit.addScore(CROSS_POINTS, b.x, b.y - 60);
    burst(b.x, b.y, ['#4ade80', '#bbf7d0', '#ffffff'], 30, 6);
    flashAt(b.x, b.y, '#4ade80', 240, 14);
    p.inv = Math.max(p.inv, 40);
    if (S.done >= diff().crossings) kit.startClear();
    else sfx('life');
  }

  function body() {
    const q = pos();
    const s = iso(q.c, q.r, q.z);
    return { x: s.x, y: s.y - 50, floor: s.y };
  }

  function respawn() {
    const p = G.player;
    S.bolts = [];
    S.gophers = [];
    S.gopherT = 240;
    Object.assign(p, { c: 5, r: S.target ? 0 : ROWS - 1, dir: S.target ? 'up' : 'down', dead: false, inv: 120, star: 0, cool: 0, cool2: 0, aim: null, aimT: 0, hopT: 0, buf: null });
  }

  // ==================================================================== tiros do jogador
  /** Dispara wk a partir de (c, r) no ângulo a. Devolve o tamanho do clarão. */
  function emit(wk, c, r, a, owner, color) {
    const offs = run().weaponOffsets(wk);
    let angles = offs.map((o) => a + o);
    if (run().has('chaos')) { // o dobro dos projéteis ao calhas, e um sempre a direito
      angles = [a];
      while (angles.length < offs.length * 2) angles.push(rnd(-Math.PI, Math.PI));
    }
    const vol = run().volley(wk, angles, owner, color);
    if (vol) for (const sh of vol) S.shots.push({ ...sh, c, r, vc: Math.cos(sh.a) * sh.v * UNIT, vr: Math.sin(sh.a) * sh.v * UNIT });
    else for (const b of angles) S.beams.push(makeBeam(c, r, b, color));
    return kit.weaponFx(wk);
  }
  function shootFrom(wk, dir, owner, color, k = 1) {
    const q = pos();
    const [dc, dr] = DIRS[dir];
    const c = q.c + dc * 0.4;
    const r = q.r + dr * 0.4;
    const s = iso(c, r, LIFT + q.z);
    flashAt(s.x, s.y, color, emit(wk, c, r, Math.atan2(dr, dc), owner, color) * k, 9);
  }
  const boomsOut = (owner) => S.shots.filter((s) => s.type === 'boom' && s.owner === owner).length;
  function shoot(dir) {
    const p = G.player;
    p.cool = run().cooldown(GUN);
    p.dir = p.aim = dir;
    p.aimT = Math.max(14, WEAPONS[GUN].cool);
    shootFrom(GUN, dir, 'main', run().look().color);
  }
  /** Dupla Arma: há sempre 4 direções, por isso dispara sempre para o lado oposto. */
  function shootOff(dir) {
    const wk = run().offWeapon;
    if (wk === 'boomerang' && boomsOut('off') >= run().boomMax()) return;
    G.player.cool2 = run().cooldown(wk);
    shootFrom(wk, dir, 'off', HEROES.find((h) => h.weapon === wk).color, 0.8);
  }

  /** Laser: do cano até à beira do tabuleiro. Leva já as medidas do ecrã para o desenho. */
  function makeBeam(c, r, a, color) {
    const uc = Math.cos(a);
    const ur = Math.sin(a);
    const reach = Math.min(
      uc > 1e-6 ? (COLS - 1 + EDGE - c) / uc : uc < -1e-6 ? (-EDGE - c) / uc : Infinity,
      ur > 1e-6 ? (ROWS - 1 + EDGE - r) / ur : ur < -1e-6 ? (-EDGE - r) / ur : Infinity,
    );
    const p0 = iso(c, r, LIFT);
    const p1 = iso(c + uc * reach, r + ur * reach, LIFT);
    return { c, r, uc, ur, reach, color, t: 12, max: 12, hit: new Set(), x: p0.x, y: p0.y, a: Math.atan2(p1.y - p0.y, p1.x - p0.x), len: Math.max(PX, Math.hypot(p1.x - p0.x, p1.y - p0.y)) };
  }
  function beamHits(bm) {
    const pad = (BEAM_HALF + run().shotPad()) * UNIT;
    const inBeam = (o, half) => {
      const dc = o.c - bm.c;
      const dr = o.r - bm.r;
      const t = dc * bm.uc + dr * bm.ur;
      return t >= -half && t <= bm.reach + half && Math.abs(dr * bm.uc - dc * bm.ur) <= half;
    };
    for (const m of targets()) if (!bm.hit.has(m) && inBeam(m, m.rad * 0.8 + pad)) { bm.hit.add(m); damage(m); }
    for (const b of S.bolts) if (!b.dead && inBeam(b, 0.15 + pad)) cancelBolt(b);
  }

  const targets = () => [...S.mons, ...S.gophers.filter((g) => g.phase === 'out')].filter((m) => !m.dead);
  function nearest(from, ok = () => true) {
    let best = null;
    let bd = Infinity;
    for (const m of targets()) {
      const d = gridDist(m, from);
      if (d < bd && !outside(m.c, m.r) && ok(m)) { bd = d; best = m; }
    }
    return best;
  }

  function moveShot(sh) {
    if (sh.type === 'boom') {
      sh.t++;
      sh.spin += 0.45;
      if (!sh.back) {
        if (outside(sh.c + sh.vc, sh.r + sh.vr)) { sh.back = true; sh.vc *= 0.25; sh.vr *= 0.25; }
      } else {
        if (G.player.dead) { sh.dead = true; return; }
        const h = pos();
        const d = gridDist(h, sh) || 1e-6;
        const sp = Math.min((sh.sp + 2) * UNIT, Math.hypot(sh.vc, sh.vr) + 2.2 * UNIT);
        sh.vc = ((h.c - sh.c) / d) * sp;
        sh.vr = ((h.r - sh.r) / d) * sp;
        if (d < (26 + sh.sp - BOOM_SPEED) * UNIT) { sh.dead = true; sfx('catch'); }
      }
      return;
    }
    if (sh.type === 'missile') {
      const tg = nearest(sh, (m) => (m.c - sh.c) * sh.front[0] + (m.r - sh.r) * sh.front[1] > 0);
      if (tg) {
        let da = Math.atan2(tg.r - sh.r, tg.c - sh.c) - sh.a;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        sh.a += clamp(da, -0.09, 0.09);
      }
      sh.v = Math.min(sh.vmax, sh.v + 0.25);
      sh.vc = Math.cos(sh.a) * sh.v * UNIT;
      sh.vr = Math.sin(sh.a) * sh.v * UNIT;
      if (G.tick % 2 === 0) {
        const s = iso(sh.c - sh.vc, sh.r - sh.vr, LIFT);
        G.parts.push({ x: s.x, y: s.y, vx: rnd(-0.4, 0.4), vy: rnd(-0.6, 0), life: 22, color: pick(['#94a3b8', '#64748b', '#f97316']), size: 1, g: -0.02 });
      }
    }
    if (outside(sh.c + sh.vc, sh.r + sh.vr)) {
      if (sh.bounce > 0) { // Ricochete: aqui as paredes são as quatro beiras do tabuleiro
        sh.bounce--;
        if (outside(sh.c + sh.vc, clamp(sh.r, 0, ROWS - 1))) sh.vc = -sh.vc;
        if (outside(clamp(sh.c, 0, COLS - 1), sh.r + sh.vr)) sh.vr = -sh.vr;
        sh.hit = null;
        if (sh.life !== undefined) sh.life = Math.max(sh.life, 30);
        if (sh.type === 'missile') { sh.a = Math.atan2(sh.vr, sh.vc); sh.front = [Math.cos(sh.a), Math.sin(sh.a)]; }
        const s = iso(sh.c, sh.r, LIFT);
        burst(s.x, s.y, [sh.color, '#ffffff'], 4, 2);
        sfx('clink');
      } else sh.dead = true;
    }
    if (sh.life !== undefined && --sh.life <= 0) sh.dead = true;
  }

  /** O tiro acertou: o bumerangue segue sempre; os outros seguem se ainda puderem perfurar. */
  function spendShot(sh) {
    if (sh.type === 'boom') return;
    if (sh.pierce > 0) { sh.pierce--; return; }
    sh.dead = true;
    if (sh.type === 'missile') { const s = iso(sh.c, sh.r, LIFT); flashAt(s.x, s.y, '#f97316', 140, 9); }
  }
  function shotHits(sh) {
    const pad = sh.pad * UNIT;
    for (const m of targets()) {
      if (sh.dead) return;
      if ((sh.hit && sh.hit.has(m)) || gridDist(sh, m) > m.rad + pad) continue;
      (sh.hit ||= new Set()).add(m);
      damage(m);
      spendShot(sh);
    }
    for (const b of S.bolts) {
      if (sh.dead) return;
      if (b.dead || gridDist(sh, b) > 0.34 + pad) continue;
      cancelBolt(b);
      spendShot(sh);
    }
  }
  /** Anda e acerta em bocados de 1/4 de casa, para um tiro rápido não saltar por cima de um monstro. */
  function flyShot(sh) {
    moveShot(sh);
    if (sh.dead) return;
    const n = Math.ceil(Math.hypot(sh.vc, sh.vr) / 0.25) || 1;
    for (let i = 0; i < n && !sh.dead; i++) {
      sh.c += sh.vc / n;
      sh.r += sh.vr / n;
      shotHits(sh);
    }
  }

  function cancelBolt(b) {
    b.dead = true;
    const s = iso(b.c, b.r, LIFT);
    burst(s.x, s.y, [b.color, '#fff'], 6, 3);
    flashAt(s.x, s.y, b.color, 70, 6);
    sfx('clink');
  }

  // ==================================================================== monstros
  function spawnMonster(ln, c) {
    const k = KINDS[ln.kind];
    const hp = run().rollHp();
    S.mons.push({
      kind: ln.kind, lane: ln, dir: ln.dir, r: ln.r, c: c === undefined ? (ln.dir > 0 ? -1 : COLS) : c,
      rad: k.rad, hp, maxHp: hp, hitT: 0, t: rnd(0, 100), shootT: rnd(0.4, 1.2) * diff().shootEvery * k.every, charge: 0, aims: null,
    });
  }

  function stepMonster(m) {
    const k = KINDS[m.kind];
    const mul = run().monsterMul();
    const p = G.player;
    m.t++;
    if (m.hitT > 0) m.hitT--;
    if (m.charge > 0) { // parado a carregar; as casas por onde o raio passa ficam acesas
      m.charge -= mul;
      if (m.charge <= 0) release(m);
      return;
    }
    if (m.shootT > 0) m.shootT -= mul;
    let sp = m.lane.speed * mul * m.dir;
    if (m.kind === 'medusa') sp *= 1 + 0.7 * Math.sin(m.t * 0.08); // nada aos impulsos
    // fica em fila se o da frente parou para disparar
    if (S.mons.some((o) => o !== m && o.lane === m.lane && (o.c - m.c) * m.dir > 0 && (o.c - m.c) * m.dir < 1.2)) return;
    const c0 = m.c;
    m.c += sp;
    const cell = m.dir > 0 ? Math.floor(m.c) : Math.ceil(m.c);
    // só dispara certo com uma casa, para se perceber por onde passa o raio
    if (m.shootT <= 0 && !p.dead && (c0 - cell) * (m.c - cell) <= 0 && c0 !== m.c && cell >= 0 && cell < COLS) {
      m.c = cell;
      m.charge = CHARGE;
      m.aims = k.aim(p.r === m.r ? (S.target ? -1 : 1) : Math.sign(p.r - m.r));
      return;
    }
    if (m.c * m.dir > (m.dir > 0 ? COLS : 1)) m.dead = m.gone = true; // saiu pelo outro lado
  }

  function release(m) {
    const k = KINDS[m.kind];
    const d = diff();
    m.charge = 0;
    m.shootT = rnd(0.6, 1.4) * d.shootEvery * k.every;
    for (const [dc, dr] of m.aims) S.bolts.push({ c: m.c + dc * 0.4, r: m.r + dr * 0.4, vc: dc * d.boltSpeed, vr: dr * d.boltSpeed, t: 0, color: k.color });
    const s = iso(m.c, m.r, LIFT);
    flashAt(s.x, s.y, k.color, 80, 7);
    sfx(m.kind === 'medusa' ? 'zap2' : 'zap');
  }

  function stepLanes() {
    for (const ln of S.lanes) {
      if (S.mons.filter((m) => m.lane === ln).length >= ln.n || --ln.t > 0) continue;
      ln.t = rnd(90, 200);
      spawnMonster(ln);
    }
  }

  // Gopher (depois de aumentar a parada): escava por baixo da casa onde estás e sai com as garras.
  function stepGophers() {
    if (G.ante && --S.gopherT <= 0) {
      S.gopherT = Math.max(150, 420 - G.level * 15) * rnd(0.7, 1.3);
      const p = G.player;
      if (!p.dead && S.gophers.length < 1 + Math.floor(G.level / 4)) {
        const hp = run().rollHp();
        S.gophers.push({ kind: 'gopher', c: p.c, r: p.r, rad: 0.45, phase: 'dig', t: 0, hp, maxHp: hp, hitT: 0 });
      }
    }
    for (const g of S.gophers) {
      g.t += run().monsterMul();
      if (g.hitT > 0) g.hitT--;
      const s = iso(g.c, g.r);
      if (g.phase === 'dig') {
        if (G.tick % 6 === 0) {
          sfx('dig');
          for (let i = 0; i < 3; i++) G.parts.push({ x: s.x + rnd(-26, 26), y: s.y, vx: rnd(-1.5, 1.5), vy: rnd(-4, -1.5), life: 26, color: pick(['#6b4f2a', '#a16207', '#4a3b7a']), size: 1, g: 0.25 });
        }
        if (g.t >= 60) { g.phase = 'out'; g.t = 0; G.shake = Math.max(G.shake, 8); burst(s.x, s.y, ['#6b4f2a', '#a16207', '#fde68a'], 16, 5); sfx('runner'); }
      } else if (g.t >= 80) g.dead = true;
    }
  }

  function damage(m, src = 'shot') {
    if (m.dead) return;
    m.hp = Math.round((m.hp - run().dmgMul()) * 1000) / 1000;
    const s = iso(m.c, m.r, LIFT);
    if (m.hp > 0) {
      m.hitT = 8;
      burst(s.x, s.y, ['#ffffff', '#e2e8f0'], 8, 3);
      flashAt(s.x, s.y, '#ffffff', 80, 6);
      sfx('clink');
      return;
    }
    popMonster(m);
    kit.addScore(MONSTERS[m.kind].points * m.maxHp, s.x, s.y - 30);
    sfx(m.kind === 'small' ? 'pop' : 'popBig');
    rumble(0.3, 80);
    kit.countKill();
    if (G.clearT <= 0 && ++S.kills === diff().gate) {
      const g = iso(5, S.target);
      popText(g.x, g.y - 70, 'PORTÃO ABERTO!', '#4ade80');
      sfx('level');
    }
    if (src === 'shot' && run().has('explode')) S.explosions.push({ c: m.c, r: m.r, rad: (FLYER_R[m.kind] || 28) * 2 * UNIT });
  }
  function popMonster(m) {
    m.dead = true;
    const s = iso(m.c, m.r, LIFT);
    const cols = FLYER_COLS[m.kind] || ['#f59e0b', '#a16207', '#fde68a'];
    burst(s.x, s.y, cols, m.kind === 'small' ? 18 : 28);
    flashAt(s.x, s.y, cols[0], m.kind === 'small' ? 120 : 170, 10);
  }

  /** Munição Explosiva: rebenta com o tamanho do monstro (sem reação em cadeia). */
  function explode(ex) {
    const s = iso(ex.c, ex.r, LIFT);
    burst(s.x, s.y, ['#f97316', '#fde047', '#ffffff', '#dc2626'], 26, 7);
    flashAt(s.x, s.y, '#f97316', 180 * ex.rad, 12);
    G.rings.push({ x: s.x, y: s.y, r: ex.rad * HX, t: 14, max: 14, color: '#fb923c' });
    G.shake = Math.max(G.shake, 6);
    sfx('popBig');
    for (const m of targets()) if (gridDist(m, ex) <= ex.rad + m.rad * 0.7) damage(m, 'boom');
    for (const b of S.bolts) if (!b.dead && gridDist(b, ex) <= ex.rad) cancelBolt(b);
  }

  // ==================================================================== ajudas grandes
  function placeTurret() {
    S.turret = { c: G.player.c < 5 ? 8 : 2, r: MID, a: Math.PI / 2, cool: 60, recoil: 0 };
  }
  function stepTurret() {
    const t = S.turret;
    if (!t) return;
    if (t.recoil > 0) t.recoil--;
    if (--t.cool > 0) return;
    const tg = nearest(t);
    if (!tg) { t.cool = 10; return; }
    t.cool = TURRET_EVERY;
    t.recoil = 8;
    t.a = Math.atan2(tg.r - t.r, tg.c - t.c);
    const uc = Math.cos(t.a);
    const ur = Math.sin(t.a);
    const v = 18 * UNIT;
    S.shots.push({ type: 'bolt', owner: 'turret', color: '#a3e635', pad: run().shotPad(), pierce: 0, bounce: 0, hit: null, c: t.c + uc * 0.4, r: t.r + ur * 0.4, vc: uc * v, vr: ur * v });
    const s = iso(t.c + uc * 0.4, t.r + ur * 0.4, LIFT);
    flashAt(s.x, s.y, '#a3e635', 110, 8);
    sfx('shoot');
  }

  function stepFountain() {
    if (!run().has('fountain')) return;
    const p = G.player;
    const fo = S.fountain;
    if (!fo) {
      if (--S.fountainT > 0) return;
      S.fountain = { c: (Math.random() * COLS) | 0, r: 1 + ((Math.random() * (ROWS - 2)) | 0), t: 600 };
      const s = iso(S.fountain.c, S.fountain.r);
      flashAt(s.x, s.y, '#38bdf8', 220, 14);
      sfx('level');
      return;
    }
    const s = iso(fo.c, fo.r);
    if (G.tick % 3 === 0) G.parts.push({ x: s.x + rnd(-6, 6), y: s.y - 40, vx: rnd(-1.4, 1.4), vy: rnd(-4.5, -2.5), life: 34, color: pick(['#38bdf8', '#7dd3fc', '#e0f2fe']), size: 1, g: 0.2 });
    const drink = !p.dead && gridDist(pos(), fo) < 0.5;
    if (drink) {
      kit.gainLife('+1 VIDA · INVENCÍVEL');
      p.inv = Math.max(p.inv, 300);
      p.star = 300;
      burst(s.x, s.y - 40, ['#38bdf8', '#e0f2fe', '#fde047'], 30, 6);
      flashAt(s.x, s.y - 40, '#38bdf8', 260, 14);
    }
    if (drink || --fo.t <= 0) { S.fountain = null; S.fountainT = rnd(20, 35) * 60; }
  }

  const orbAt = (i) => {
    const a = S.orbA + (i * Math.PI * 2) / 3;
    const q = pos();
    return { c: q.c + Math.cos(a) * ORB_R, r: q.r + Math.sin(a) * ORB_R };
  };
  function stepOrbs() {
    if (!run().has('orbit') || G.player.dead) return;
    S.orbA += 0.07;
    for (let i = 0; i < 3; i++) {
      const o = orbAt(i);
      for (const b of S.bolts) if (!b.dead && gridDist(b, o) < 0.36) cancelBolt(b);
      for (const m of targets()) if ((m.orbT || 0) <= G.tick && gridDist(m, o) < m.rad + 0.18) { m.orbT = G.tick + 30; damage(m, 'orb'); }
    }
  }

  // ==================================================================== passo de jogo
  function step() {
    const p = G.player;
    if (S.hintT > 0) S.hintT--;
    kit.tickRun();
    if (!p.dead) stepPlayer();
    else if (--G.deathT <= 0) {
      kit.respawn();
      if (G.scene !== 'play') return;
    }

    if (G.clearT > 0) {
      if (--G.clearT <= 0) kit.openPick();
    } else {
      stepLanes();
      stepGophers();
    }
    S.mons.forEach(stepMonster);
    stepTurret();
    stepFountain();
    stepOrbs();

    S.shots.forEach(flyShot);
    for (const bm of S.beams) { bm.t--; if (bm.t > bm.max - 4) beamHits(bm); }
    const exs = S.explosions;
    S.explosions = [];
    exs.forEach(explode);

    const me = pos();
    for (const b of S.bolts) {
      b.t++;
      b.c += b.vc;
      b.r += b.vr;
      if (outside(b.c, b.r)) b.dead = true;
      if (!b.dead && !p.dead && p.inv <= 0 && gridDist(b, me) < 0.36) { b.dead = true; kit.killPlayer(); }
    }
    if (!p.dead && p.inv <= 0) {
      const touch = (m) => !m.dead && gridDist(m, me) < 0.58;
      if (S.mons.some(touch) || S.gophers.some((g) => g.phase === 'out' && g.t > 4 && g.t < 40 && touch(g))) kit.killPlayer();
    }

    kit.tickScreen();
    const alive = (o) => !o.dead;
    for (const k of ['shots', 'bolts', 'mons', 'gophers']) S[k] = S[k].filter(alive);
    S.beams = S.beams.filter((bm) => bm.t > 0);
  }

  function clearField() {
    S.mons.forEach(popMonster);
    S.gophers.forEach(popMonster);
    S.bolts.forEach(cancelBolt);
    S.mons = [];
    S.gophers = [];
    S.bolts = [];
  }

  function startAnte() {
    G.ante = true;
    S.gopherT = 240;
    if (G.pick) { G.pick.ante = false; G.pick.row = 0; }
    G.shake = 30;
    G.flash = 8;
    sfx('roar');
    sfx('roar2');
    rumble(1, 600);
  }

  // ==================================================================== desenho: tabuleiro
  const bg = document.createElement('canvas');
  bg.width = W / PX;
  bg.height = H / PX;
  (function paintBoard() {
    const g = bg.getContext('2d');
    let seed = 23;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    const put = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
    const cell = (gx, gy) => { // pixel da arte -> casa
      const u = (gx * PX + PX / 2 - X0) / HX;
      const v = (gy * PX + PX / 2 - Y0) / HY;
      return [(u + v) / 2, (u - v) / 2];
    };
    const inside = (c, q) => c >= -0.5 && c < COLS - 0.5 && q >= -0.5 && q < ROWS - 0.5;
    // vazio da gruta
    for (let y = 0; y < bg.height; y++) {
      for (let x = 0; x < bg.width; x++) {
        const d = Math.hypot((x - 160) / 190, (y - 95) / 110);
        put(x, y, (1 - d) * 22 > BAYER[y & 3][x & 3] + 2 ? '#15112b' : '#07060f');
      }
    }
    for (let i = 0; i < 90; i++) put((r() * bg.width) | 0, (r() * bg.height) | 0, pick(['#1f1836', '#2a2147', '#0e7490']));
    // casas: [clara, escura] por tipo de fila
    const TONES = { bank: ['#24506a', '#1d4258'], mid: ['#2c4a4f', '#253f45'], lane: ['#322752', '#292045'] };
    for (let x = 0; x < bg.width; x++) {
      let top = -1;
      let bottom = -1;
      for (let y = 0; y < bg.height; y++) {
        const [c, q] = cell(x, y);
        if (!inside(c, q)) continue;
        if (top < 0) top = y;
        bottom = y;
        const row = Math.round(q);
        const col = Math.round(c);
        const tone = TONES[row === 0 || row === ROWS - 1 ? 'bank' : row === MID ? 'mid' : 'lane'];
        const edge = Math.max(c - col, col - c, q - row, row - q);
        let color = tone[(row + col) & 1];
        if (edge > 0.455) color = '#17112a';
        else if (row - q < -0.36 || col - c > 0.36) color = '#4a3b7a'; // aresta iluminada
        else if (r() < 0.035) color = '#1d1636';
        put(x, y, color);
      }
      if (top < 0) continue;
      // parede ao fundo: à esquerda as bocas das grutas de onde saem as pistas, à direita a parede da margem
      const left = x * PX < W / 2;
      const [c0, q0] = cell(x, top);
      const along = left ? q0 : c0;
      const off = Math.abs(along - Math.round(along));
      for (let h = 1; h <= 14; h++) {
        const mouth = left && LANES.includes(Math.round(along)) && off < 0.34 && h < 10 - off * 12;
        let color = h > 12 ? '#3b2f63' : (h + (x >> 2)) % 5 === 0 ? '#1a1430' : left ? '#231b3f' : '#2b2148';
        if (mouth) color = h < 8.5 - off * 12 ? '#040309' : '#5b4a94';
        put(x, top - h, color);
      }
      // espessura da laje
      const lit = x * PX >= W / 2;
      for (let h = 1; h <= 8; h++) put(x, bottom + h, h === 1 ? '#4a3b7a' : h * 2 > BAYER[h & 3][x & 3] + 4 ? '#0d0a18' : lit ? '#1b1533' : '#15102a');
    }
  })();

  /** Pinta o losango de uma casa (pixels da arte). */
  function fillTile(c, r, color, alpha) {
    const s = iso(c, r);
    const gx = snap(s.x);
    const gy = snap(s.y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (let y = -5; y <= 5; y++) {
      const hw = 11 - 2 * Math.abs(y);
      ctx.fillRect((gx - hw) * PX, (gy + y) * PX, (2 * hw + 1) * PX, PX);
    }
    ctx.globalAlpha = 1;
  }
  function shadow(c, r, w = 5) {
    const s = iso(c, r);
    const gx = snap(s.x);
    const gy = snap(s.y);
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#05040b';
    for (let y = -1; y <= 1; y++) { const hw = w - 2 * Math.abs(y); if (hw >= 0) ctx.fillRect((gx - hw) * PX, (gy + y) * PX, (2 * hw + 1) * PX, PX); }
    ctx.globalAlpha = 1;
  }

  /** Casas por onde vão passar os raios de quem está a carregar. */
  function drawWarnings() {
    for (const m of S.mons) {
      if (m.charge <= 0) continue;
      const k = 1 - m.charge / CHARGE;
      const on = (G.tick >> (k > 0.6 ? 1 : 2)) & 1;
      for (const [dc, dr] of m.aims) {
        for (let c = m.c + dc, r = m.r + dr; !outside(c, r); c += dc, r += dr) fillTile(c, r, KINDS[m.kind].color, 0.2 + 0.22 * k + (on ? 0.12 : 0));
      }
    }
    for (const g of S.gophers) if (g.phase === 'dig') fillTile(g.c, g.r, '#f59e0b', 0.25 + 0.25 * ((G.tick >> 2) & 1));
  }

  /** Portão: fechado é uma vedação elétrica à frente da margem; aberto, a margem acende. */
  function drawGate() {
    if (G.clearT > 0 || G.pick) return;
    if (gateOpen()) {
      const k = 0.3 + 0.15 * Math.sin(G.tick * 0.12);
      for (let c = 0; c < COLS; c++) fillTile(c, S.target, '#4ade80', k);
      return;
    }
    const a = iso(-0.5, S.target ? S.target - 0.5 : 0.5);
    const gx = snap(a.x);
    const gy = snap(a.y);
    const n = (COLS * HX) / PX;
    for (let i = 0; i <= n; i++) {
      const y = gy + (i >> 1);
      if (i % (HX / PX) === 0) {
        ctx.fillStyle = '#94a3b8';
        for (let h = 0; h <= 7; h++) dot(gx + i, y - h);
        ctx.fillStyle = '#fb7185';
        dot(gx + i, y - 8);
        continue;
      }
      ctx.fillStyle = (i * 7 + (G.tick >> 2) * 5) % 11 < 3 ? '#fecdd3' : '#e11d48';
      const jit = (i * 3 + (G.tick >> 2)) % 7 === 0 ? 1 : 0;
      dot(gx + i, y - 3 - jit);
      dot(gx + i, y - 6 + jit);
    }
  }

  /** Que tecla leva a que casa, à volta do jogador, nos primeiros segundos. */
  function drawHints() {
    const p = G.player;
    if (S.hintT <= 0 || p.dead) return;
    const labels = kit.isTouch() || kit.isPad() ? { up: '↑', left: '←', down: '↓', right: '→' } : { up: 'W', left: 'A', down: 'S', right: 'D' };
    for (const d in DIRS) {
      const c = p.c + DIRS[d][0];
      const r = p.r + DIRS[d][1];
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) continue;
      fillTile(c, r, '#67e8f9', 0.3 * clamp(S.hintT / 40, 0, 1));
      const s = iso(c, r);
      ctx.globalAlpha = clamp(S.hintT / 40, 0, 1);
      text(labels[d], s.x, s.y - 10, 3, '#f8fafc', 'center');
      ctx.globalAlpha = 1;
    }
  }

  // ==================================================================== desenho: cena
  /** Um tiro ou raio do tabuleiro com as coordenadas do ecrã, para usar o desenho da gruta. */
  const onScreen = (o) => ({ ...o, ...iso(o.c, o.r, LIFT), vx: (o.vc + o.vr) * HX, vy: (o.vc - o.vr) * HY });

  function drawTurret(t) {
    const s = iso(t.c, t.r);
    const gx = snap(s.x);
    const gy = snap(s.y);
    const box = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect((gx + x) * PX, (gy + y) * PX, w * PX, h * PX); };
    box(-5, 0, 11, 2, '#3f3f46');
    box(-2, -6, 5, 6, '#52525b');
    box(-3, -9, 7, 3, '#71717a');
    box(0, -4, 1, 1, '#a3e635');
    const tip = iso(t.c + Math.cos(t.a), t.r + Math.sin(t.a));
    const d = Math.hypot(tip.x - s.x, tip.y - s.y) || 1;
    const len = t.recoil > 4 ? 5 : 7;
    for (let i = 1; i <= len + 1; i++) {
      ctx.fillStyle = i > len ? '#a3e635' : '#d4d4d8';
      dot(gx + Math.round(((tip.x - s.x) / d) * i), gy - 8 + Math.round(((tip.y - s.y) / d) * i));
    }
  }
  function drawFountain(fo) {
    if (fo.t < 120 && (fo.t >> 3) % 2) return;
    const s = iso(fo.c, fo.r);
    const gx = snap(s.x);
    const gy = snap(s.y);
    const bar = (hw, y, col) => { ctx.fillStyle = col; ctx.fillRect((gx - hw) * PX, (gy + y) * PX, (2 * hw + 1) * PX, PX); };
    bar(3, 1, '#64748b');
    for (let y = -4; y <= 0; y++) bar(1, y, '#64748b');
    bar(5, -5, '#94a3b8');
    bar(6, -6, '#94a3b8');
    bar(5, -7, (G.tick >> 3) & 1 ? '#7dd3fc' : '#38bdf8');
    bar(0, -9, '#e0f2fe');
  }

  function drawMonster(m) {
    const bob = Math.sin(m.t * 0.1) * 5;
    const s = iso(m.c, m.r, LIFT + bob);
    // a entrar e a sair do tabuleiro aparece e desaparece aos poucos
    ctx.globalAlpha = clamp(1 - Math.max(-0.5 - m.c, m.c - (COLS - 0.5)) * 2, 0, 1);
    kit.drawFlyer({ ...m, x: s.x, y: s.y, shootT: m.charge > 0 ? m.charge / 2 : 999 });
    kit.drawPips(s.x, s.y - 34, m);
    ctx.globalAlpha = 1;
  }
  function drawPlayer() {
    const p = G.player;
    if (p.inv > 0 && p.star <= 0 && (G.tick >> 2) % 2) return;
    const q = pos();
    const s = iso(q.c, q.r, q.z);
    const [facing, aim] = POSE[p.dir];
    kit.drawHero(s.x, s.y + PX, { ...run().look(), weapon: run().armed ? GUN : null }, { facing, walk: p.walk, moving: p.hopT > 0, aim: p.aimT > 0 ? aim : null, off: run().offWeapon });
    if (G.shield) kit.drawShield(s.x, s.y - 46);
  }

  function draw() {
    const p = G.player;
    ctx.save();
    kit.shakeScreen();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bg, 0, 0, W, H);
    drawWarnings();
    if (S.target) drawGate(); // o portão de cima fica atrás de tudo; o de baixo, à frente
    const me = pos();
    if (!p.dead) fillTile(p.c, p.r, run().look().color, 0.28);
    drawHints();

    // de trás para a frente
    const ents = S.mons.map((m) => [m, () => drawMonster(m)]);
    for (const g of S.gophers) {
      if (g.phase !== 'out') continue;
      const s = iso(g.c, g.r, 26);
      ents.push([g, () => { kit.drawGopher({ ...g, x: s.x, y: s.y }); kit.drawPips(s.x, s.y - 34, g); }]);
    }
    if (S.turret) ents.push([S.turret, () => drawTurret(S.turret)]);
    if (S.fountain) ents.push([S.fountain, () => drawFountain(S.fountain)]);
    if (!p.dead) ents.push([me, drawPlayer]);
    for (const [o] of ents) shadow(o.c, o.r);
    for (const o of [...S.bolts, ...S.shots]) shadow(o.c, o.r, 1);
    ents.sort((a, b) => (a[0].c - a[0].r) - (b[0].c - b[0].r)).forEach(([, f]) => f());
    if (!S.target) drawGate();

    const shots = S.shots.map(onScreen);
    const bolts = S.bolts.map(onScreen);
    bolts.forEach(kit.drawBolt);
    shots.forEach(kit.drawShot);
    S.beams.forEach(kit.drawBeam);
    const orbs = run().has('orbit') && !p.dead ? [0, 1, 2].map((i) => { const o = orbAt(i); return iso(o.c, o.r, LIFT); }) : [];
    for (const o of orbs) {
      const gx = snap(o.x);
      const gy = snap(o.y);
      ctx.fillStyle = '#2dd4bf';
      dot(gx - 1, gy); dot(gx + 1, gy); dot(gx, gy - 1); dot(gx, gy + 1);
      ctx.fillStyle = '#ffffff';
      dot(gx, gy);
    }
    G.rings.forEach(kit.drawRing);
    kit.drawParts();
    G.flashes.forEach(kit.drawFlashCore);

    // brilhos
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    kit.bloomShots(shots, S.beams, bolts);
    for (const o of orbs) glow(o.x, o.y, '#2dd4bf', 64, 0.55);
    for (const m of S.mons) if (m.charge > 0) { const s = iso(m.c, m.r, LIFT); glow(s.x, s.y, KINDS[m.kind].color, 130, 0.2 + 0.4 * (1 - m.charge / CHARGE)); }
    if (S.fountain) { const s = iso(S.fountain.c, S.fountain.r, 20); glow(s.x, s.y, '#38bdf8', 150, 0.35 + 0.1 * Math.sin(G.tick * 0.2)); }
    if (!p.dead) {
      const b = body();
      if (p.star > 0) glow(b.x, b.y, '#fde047', 170, 0.3 + 0.15 * Math.sin(G.tick * 0.4));
      if (G.shield) glow(b.x, b.y, '#93c5fd', 140, 0.18);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    kit.drawTexts();
    ctx.restore();
  }

  // ==================================================================== o modo
  return {
    id: 'crossing',
    name: 'Crossing',
    grid: true,
    weapon: () => GUN,
    enter,
    exit() {},
    step,
    draw,
    /** Só o tabuleiro vazio, para a história o fazer aparecer aos poucos. */
    drawBoard(alpha) { ctx.globalAlpha = alpha; ctx.drawImage(bg, 0, 0, W, H); ctx.globalAlpha = 1; },
    body,
    clearField,
    nextLevel,
    respawn,
    onCard(c) {
      if (c.k === 'turret') placeTurret();
      if (c.k === 'fountain') S.fountainT = 5 * 60;
    },
    startAnte,
    anteText: 'NOVO MONSTRO QUE ESCAVA POR BAIXO DE TI · PONTOS ×1,5',
    progress() {
      const d = diff();
      const n = Math.min(S.done + 1, d.crossings);
      return {
        k: (S.done + Math.min(1, S.kills / d.gate) * 0.9) / d.crossings,
        label: G.clearT > 0 || G.pick ? '' : `TRAVESSIA ${n}/${d.crossings} · ${!run().armed ? 'SEM ARMA: FOGE E ATRAVESSA!' : gateOpen() ? 'PORTÃO ABERTO: ATRAVESSA!' : `PORTÃO ${S.kills}/${d.gate} MORTES`}`,
      };
    },
    help: (touch) => (touch
      ? ['CROSSING: MATA PARA ABRIR O PORTÃO E ATRAVESSA. TODOS USAM A PISTOLA DE RAIOS.', 'TELEMÓVEL: ARRASTA À ESQUERDA PARA ANDAR · À DIREITA PARA DISPARAR']
      : ['CROSSING: MATA PARA ABRIR O PORTÃO E ATRAVESSA. TODOS USAM A PISTOLA DE RAIOS.', 'WASD ANDA, SETAS OU ESPAÇO DISPARAM · COMANDO: ANALÓGICO ANDA, Y/A/X/B OU ANALÓGICO DIREITO DISPARA']),
    voices: () => S.mons.map((m) => ({ at: () => iso(m.c, m.r, LIFT), ok: () => !m.dead && S.mons.includes(m) && m.c > -0.5 && m.c < COLS - 0.5 })),
    debug: () => S,
  };
};
