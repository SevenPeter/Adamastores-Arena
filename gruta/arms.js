// Armas e modificadores num campo visto de cima, em px do ecrã. Os capítulos novos da história usam isto,
// para que um modificador da Run faça o mesmo em todos.
//
// O campo f dá:
//   box                [x0, y0, x1, y1]; wrap = true se o que sai de um lado entra pelo outro
//   main()             arma principal; body() = { x, y } do jogador
//   muzzles()          de onde saem os tiros, se não for só do body(): [{ x, y }, ...] (opcional)
//   targets()          inimigos { x, y, rad, hp, dead }, ou retângulos com hw e hh (meia largura e altura); bolts() = raios deles { x, y, dead, color }
//   kill(m)            m acabou de morrer (o campo trata de pontos e efeitos)
//   solid(x, y)        há parede? (opcional); spot() = sítio livre para a Fonte e a Torreta

window.GRUTA_ARMS = (kit, f) => {
  'use strict';

  const { G, PX, HEROES, WEAPONS, BOOM_SPEED, RICO_RANGE, ricochet, BEAM_HALF, ctx, clamp, rnd, pick, snap, sfx, rumble, burst, flashAt, glow } = kit;
  const run = () => G.run;
  const [X0, Y0, X1, Y1] = f.box;
  const ORB_R = 64;
  const TURRET_EVERY = 100;
  const WRAP_LIFE = 62; // num campo sem paredes os tiros morrem ao fim deste tempo

  let A = {};
  function reset() {
    A = { shots: [], beams: [], booms: [], cool: 0, cool2: 0, orbA: A.orbA || 0, turret: null, fountain: null, fountainT: 6 * 60 };
    if (run().has('turret')) placeTurret();
  }
  function placeTurret() { A.turret = { ...f.spot(), a: 0, cool: 60, recoil: 0 }; }
  function onCard(c) { if (c.k === 'fountain') A.fountainT = 5 * 60; } // a Torreta entra no reset do nível seguinte

  const out = (x, y) => x < X0 || x > X1 || y < Y0 || y > Y1;
  const solid = (x, y) => (!f.wrap && out(x, y)) || (f.solid ? f.solid(x, y) : false);

  // ==================================================================== disparar
  const boomsOut = (owner) => A.shots.filter((s) => s.type === 'boom' && s.owner === owner).length;
  function shoot(wk, a, owner, color) {
    if (wk === 'boomerang' && boomsOut(owner) >= run().boomMax()) return false;
    for (const b of f.muzzles ? f.muzzles() : [f.body()]) shootFrom(b, wk, a, owner, color);
    return true;
  }
  function shootFrom(b, wk, a, owner, color) {
    const offs = run().weaponOffsets(wk);
    let angles = offs.map((o) => a + o);
    if (run().has('chaos')) {
      angles = [a];
      while (angles.length < offs.length * 2) angles.push(rnd(-Math.PI, Math.PI));
    }
    const x = b.x + Math.cos(a) * 18;
    const y = b.y + Math.sin(a) * 18;
    const vol = run().volley(wk, angles, owner, color);
    if (vol) {
      for (const s of vol) {
        if (f.wrap && s.type === 'bolt') s.life = WRAP_LIFE;
        A.shots.push({ ...s, x, y, vx: Math.cos(s.a) * s.v, vy: Math.sin(s.a) * s.v });
      }
    } else for (const q of angles) A.beams.push(makeBeam(x, y, q, color));
    flashAt(x, y, color, kit.weaponFx(wk) * 0.8, 8);
  }
  /** Dispara no ângulo a, se a arma já arrefeceu. A Dupla Arma dispara para o lado oposto. */
  function fire(a) {
    const main = f.main();
    if (A.cool <= 0 && shoot(main, a, 'main', run().look().color)) A.cool = run().cooldown(main);
    const off = run().offWeapon;
    if (off && A.cool2 <= 0 && shoot(off, a + Math.PI, 'off', HEROES.find((h) => h.weapon === off).color)) A.cool2 = run().cooldown(off);
  }
  function makeBeam(x, y, a, color) {
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    let len = 0;
    while (len < 1500 && !out(x + ux * len, y + uy * len) && !solid(x + ux * len, y + uy * len)) len += 8;
    return { x, y, a, ux, uy, len: Math.max(PX, len), color, t: 12, max: 12, hit: new Set() };
  }

  // ==================================================================== acertar
  const alive = () => f.targets().filter((m) => !m.dead);
  /** Distância de (x, y) à beira do inimigo m (0 ou menos = lá dentro). */
  const gap = (m, x, y) => (m.hw ? Math.hypot(Math.max(0, Math.abs(m.x - x) - m.hw), Math.max(0, Math.abs(m.y - y) - m.hh)) : Math.hypot(m.x - x, m.y - y) - m.rad);
  /** mul = quantas vezes o dano de um tiro normal. */
  function hurt(m, src = 'shot', mul = 1) {
    if (m.dead) return;
    m.hp = Math.round((m.hp - run().dmgMul() * mul) * 1000) / 1000;
    if (m.hp > 0) {
      m.hitT = 8;
      burst(m.x, m.y, ['#ffffff', '#e2e8f0'], 6, 3);
      sfx('clink');
      return;
    }
    m.dead = true;
    kit.countKill();
    f.kill(m);
    if (src === 'shot' && run().has('explode')) A.booms.push({ x: m.x, y: m.y, r: Math.min(130, m.rad * 2.4) });
  }
  function cancel(b) {
    b.dead = true;
    burst(b.x, b.y, [b.color, '#ffffff'], 6, 3);
    sfx('clink');
  }
  function spend(s) {
    if (s.type === 'boom') return;
    if (s.pierce > 0) s.pierce--;
    else s.dead = true;
  }
  function nearest(from, ok = () => true) {
    let best = null;
    let bd = Infinity;
    for (const m of alive()) {
      const d = Math.hypot(m.x - from.x, m.y - from.y);
      if (d < bd && ok(m)) { bd = d; best = m; }
    }
    return best;
  }

  function steerShot(s) {
    if (s.type === 'boom') {
      s.spin += 0.45;
      if (!s.back) {
        if (++s.t > 34 || out(s.x + s.vx, s.y + s.vy)) { s.back = true; s.vx *= 0.25; s.vy *= 0.25; }
        return;
      }
      if (G.player.dead) { s.dead = true; return; }
      const b = f.body(); // na volta passa por cima das paredes
      const d = Math.hypot(b.x - s.x, b.y - s.y) || 1;
      const sp = Math.min(s.sp + 2, Math.hypot(s.vx, s.vy) + 2.2);
      s.vx = ((b.x - s.x) / d) * sp;
      s.vy = ((b.y - s.y) / d) * sp;
      if (d < 26 + Math.max(0, s.sp - BOOM_SPEED)) { s.dead = true; sfx('catch'); }
      return;
    }
    if (s.type === 'missile') {
      const tg = nearest(s, (m) => (m.x - s.x) * s.front[0] + (m.y - s.y) * s.front[1] > 0);
      if (tg) {
        let da = Math.atan2(tg.y - s.y, tg.x - s.x) - s.a;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        s.a += clamp(da, -0.09, 0.09);
      }
      s.v = Math.min(s.vmax, s.v + 0.25);
      s.vx = Math.cos(s.a) * s.v;
      s.vy = Math.sin(s.a) * s.v;
    }
    if (s.life !== undefined && --s.life <= 0) s.dead = true;
  }
  /** Ricochete: salta para o monstro mais perto em que este tiro ainda não bateu. */
  function hop(s) {
    if (!(s.bounce > 0) || s.back) return false;
    const tg = nearest(s, (m) => !s.hit.has(m));
    if (!tg || Math.hypot(tg.x - s.x, tg.y - s.y) > RICO_RANGE) return false;
    const v = Math.hypot(s.vx, s.vy);
    const [ux, uy] = ricochet(s, tg.x - s.x, tg.y - s.y);
    s.vx = ux * v;
    s.vy = uy * v;
    burst(s.x, s.y, [s.color, '#ffffff'], 4, 2);
    sfx('clink');
    return true;
  }
  function flyShot(s) {
    steerShot(s);
    const n = Math.ceil(Math.hypot(s.vx, s.vy) / 10) || 1;
    for (let i = 0; i < n && !s.dead; i++) {
      const nx = s.x + s.vx / n;
      const ny = s.y + s.vy / n;
      if (s.type === 'boom' ? !s.back && solid(nx, ny) : solid(nx, ny)) {
        if (s.type === 'boom') { s.back = true; s.vx *= 0.25; s.vy *= 0.25; return; }
        s.dead = true;
        burst(s.x, s.y, [s.color, '#ffffff'], 3, 2);
        return;
      }
      s.x = nx;
      s.y = ny;
      if (f.wrap && s.type !== 'boom' && out(s.x, s.y)) {
        s.x = X0 + ((s.x - X0 + (X1 - X0)) % (X1 - X0));
        s.y = Y0 + ((s.y - Y0 + (Y1 - Y0)) % (Y1 - Y0));
      }
      const pad = (s.pad || 0) + 5;
      for (const m of alive()) {
        if (s.dead) return;
        if ((s.hit && s.hit.has(m)) || gap(m, s.x, s.y) > pad) continue;
        (s.hit ||= new Set()).add(m);
        hurt(m);
        if (hop(s)) return;
        spend(s);
      }
      for (const b of f.bolts()) {
        if (s.dead) return;
        if (b.dead || Math.hypot(b.x - s.x, b.y - s.y) > 12 + pad) continue;
        cancel(b);
        spend(s);
      }
    }
  }
  function beamHits(bm) {
    const half = BEAM_HALF + run().shotPad();
    const inBeam = (o, rad) => {
      const dx = o.x - bm.x;
      const dy = o.y - bm.y;
      const t = dx * bm.ux + dy * bm.uy;
      return t >= -rad && t <= bm.len + rad && Math.abs(dy * bm.ux - dx * bm.uy) <= rad + half;
    };
    for (const m of alive()) if (!bm.hit.has(m) && inBeam(m, m.rad * 0.8)) { bm.hit.add(m); hurt(m); }
    for (const b of f.bolts()) if (!b.dead && inBeam(b, 8)) cancel(b);
  }

  // ==================================================================== ajudas grandes
  function stepTurret() {
    const t = A.turret;
    if (!t) return;
    if (t.recoil > 0) t.recoil--;
    if (--t.cool > 0) return;
    const tg = nearest(t);
    if (!tg) { t.cool = 10; return; }
    t.cool = TURRET_EVERY;
    t.recoil = 8;
    t.a = Math.atan2(tg.y - t.y, tg.x - t.x);
    A.shots.push({ type: 'bolt', owner: 'turret', color: '#a3e635', pad: run().shotPad(), pierce: 0, bounce: 0, hit: null, life: 70, x: t.x, y: t.y - 16, vx: Math.cos(t.a) * 14, vy: Math.sin(t.a) * 14, a: t.a });
    sfx('shoot');
  }
  function stepFountain() {
    if (!run().has('fountain')) return;
    const fo = A.fountain;
    if (!fo) {
      if (--A.fountainT <= 0) { A.fountain = { ...f.spot(), t: 600 }; flashAt(A.fountain.x, A.fountain.y, '#38bdf8', 200, 14); sfx('level'); }
      return;
    }
    const p = G.player;
    const b = f.body();
    const drink = !p.dead && Math.hypot(b.x - fo.x, b.y - fo.y) < 36;
    if (drink) {
      kit.gainLife('+1 VIDA · INVENCÍVEL');
      p.inv = Math.max(p.inv, 300);
      p.star = 300;
      burst(fo.x, fo.y, ['#38bdf8', '#e0f2fe', '#fde047'], 30, 6);
    }
    if (drink || --fo.t <= 0) { A.fountain = null; A.fountainT = rnd(20, 35) * 60; }
  }
  const orbs = () => {
    if (!run().has('orbit') || G.player.dead) return [];
    const b = f.body();
    return [0, 1, 2].map((i) => { const a = A.orbA + (i * Math.PI * 2) / 3; return { x: b.x + Math.cos(a) * ORB_R, y: b.y + Math.sin(a) * ORB_R }; });
  };
  function stepOrbs() {
    A.orbA += 0.07;
    for (const o of orbs()) {
      for (const b of f.bolts()) if (!b.dead && Math.hypot(b.x - o.x, b.y - o.y) < 20) cancel(b);
      for (const m of alive()) if ((m.orbT || 0) <= G.tick && gap(m, o.x, o.y) < 10) { m.orbT = G.tick + 30; hurt(m, 'orb'); }
    }
  }
  function explode(e) {
    burst(e.x, e.y, ['#f97316', '#fde047', '#ffffff', '#dc2626'], 22, 7);
    flashAt(e.x, e.y, '#f97316', e.r * 2.4, 12);
    G.rings.push({ x: e.x, y: e.y, r: e.r, t: 14, max: 14, color: '#fb923c' });
    G.shake = Math.max(G.shake, 6);
    sfx('popBig');
    rumble(0.3, 80);
    for (const m of alive()) if (Math.hypot(m.x - e.x, m.y - e.y) <= e.r + m.rad * 0.7) hurt(m, 'boom');
    for (const b of f.bolts()) if (!b.dead && Math.hypot(b.x - e.x, b.y - e.y) <= e.r) cancel(b);
  }

  function step() {
    if (A.cool > 0) A.cool--;
    if (A.cool2 > 0) A.cool2--;
    stepTurret();
    stepFountain();
    stepOrbs();
    A.shots.forEach(flyShot);
    A.shots = A.shots.filter((s) => !s.dead);
    for (const bm of A.beams) { bm.t--; if (bm.t > bm.max - 4) beamHits(bm); }
    A.beams = A.beams.filter((bm) => bm.t > 0);
    const booms = A.booms;
    A.booms = [];
    booms.forEach(explode);
  }

  // ==================================================================== desenho
  const block = (col, x, y, w, h) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x / PX) * PX, Math.round(y / PX) * PX, w * PX, h * PX); };
  /** ink = uma só cor para tudo (gráficos de uma cor); sem ela usa o desenho da gruta. */
  function draw(ink) {
    if (A.fountain && !(A.fountain.t < 120 && (A.fountain.t >> 3) % 2)) {
      const { x, y } = A.fountain;
      block(ink || '#64748b', x - 6, y - 8, 3, 6);
      block(ink || '#94a3b8', x - 20, y - 16, 10, 2);
      block(ink || ((G.tick >> 3) & 1 ? '#7dd3fc' : '#38bdf8'), x - 16, y - 22, 8, 1);
    }
    if (A.turret) {
      const t = A.turret;
      block(ink || '#52525b', t.x - 12, t.y - 8, 6, 4);
      block(ink || '#71717a', t.x - 8, t.y - 20, 4, 3);
      for (let i = 1; i <= 5; i++) block(ink || (i === 5 ? '#a3e635' : '#d4d4d8'), t.x + Math.cos(t.a) * i * PX, t.y - 16 + Math.sin(t.a) * i * PX, 1, 1);
    }
    if (ink) {
      for (const s of A.shots) block(ink, s.x - 4, s.y - 4, 2, 2);
      for (const bm of A.beams) for (let i = 0; i < bm.len; i += 8) block(ink, bm.x + bm.ux * i - 4, bm.y + bm.uy * i - 4, 2, 2);
    } else {
      A.shots.forEach(kit.drawShot);
      A.beams.forEach(kit.drawBeam);
    }
    for (const o of orbs()) { block(ink || '#2dd4bf', o.x - 6, o.y - 6, 3, 3); if (!ink) block('#ffffff', o.x - 2, o.y - 2, 1, 1); }
  }
  function bloom() {
    kit.bloomShots(A.shots, A.beams, f.bolts());
    for (const o of orbs()) glow(o.x, o.y, '#2dd4bf', 64, 0.55);
    if (A.fountain) glow(A.fountain.x, A.fountain.y - 10, '#38bdf8', 140, 0.35);
  }

  return { reset, onCard, fire, step, draw, bloom, hurt, gap, debug: () => A };
};
