// Romaria: as regras. O Romeiro, as armas, os monstros, os níveis e a falha que mostra a realidade.
// O desenho do mundo está em gl.js, o HUD e os menus em hud.js.

((R) => {
  'use strict';
  const { clamp, lerp, rnd, pick, angDiff, Sculpt } = R;
  void Sculpt;
  const sfx = (...a) => R.audio.sfx(...a);

  const store = {
    get(k, d) { try { const v = localStorage.getItem('romaria.' + k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('romaria.' + k, String(v)); } catch (e) { /* sem localStorage */ } },
  };
  R.store = store;

  // ==================================================================== a falha
  // De quanto em quanto tempo falha (segundos de jogo) e quanto dura cada parte.
  const GLITCH_EVERY = [110, 130];
  const GLITCH_WAIT = 25; // se não houver ninguém à vista, espera até isto por alguém
  const GLITCH = { in: 0.3, real: 0.45, out: 0.32 };

  // ==================================================================== armas
  const WEAPONS = [
    { id: 'pistola', name: 'Osso Santo', dmg: 13, rate: 0.27, spread: 0.008, n: 1, ammo: null, kick: 5, light: [1.3, 0.75, 0.3], rumble: 0.15 },
    { id: 'bacamarte', name: 'Bacamarte', dmg: 9, rate: 0.92, spread: 0.105, n: 11, ammo: 'shells', kick: 22, light: [2.2, 1.2, 0.45], rumble: 0.7, gib: 1 },
    { id: 'orgao', name: 'Órgão de Tubos', dmg: 10, rate: 0.078, spread: 0.035, n: 1, ammo: 'pipes', kick: 5, light: [1.5, 0.95, 0.4], rumble: 0.25 },
    { id: 'turibulo', name: 'Turíbulo', dmg: 105, rate: 0.85, spread: 0, n: 1, ammo: 'incense', kick: 18, light: [1.8, 0.8, 0.3], rumble: 0.6, shot: 1 },
  ];
  const AMMO = { shells: { max: 60, give: 8, name: 'cartuchos' }, pipes: { max: 300, give: 50, name: 'tubos' }, incense: { max: 30, give: 5, name: 'incenso' } };

  // ==================================================================== monstros
  const FOES = {
    flagelante: { name: 'Flagelante', hp: 42, r: 0.26, h: 0.95, speed: 2.05, melee: { d: 11, reach: 0.95, wind: 0.36, cool: 0.7, snd: 'chicote' }, pain: 0.6, pts: 100, cry: 'dor' },
    carpideira: { name: 'Carpideira', hp: 62, r: 0.28, h: 1.05, speed: 1.35, shot: { kind: 'tear', n: 3, fan: 0.17, v: 5.2, d: 8, wind: 0.6, cool: [1.6, 2.8], snd: 'choro', min: 3 }, pain: 0.45, pts: 200, cry: 'choro' },
    cirio: { name: 'Círio', hp: 58, r: 0.28, h: 1.1, speed: 1.15, shot: { kind: 'fire', n: 1, fan: 0, v: 6.4, d: 14, wind: 0.5, cool: [1.3, 2.4], snd: 'fogo', min: 2 }, pain: 0.45, pts: 150, cry: 'dor' },
    carrasco: { name: 'Carrasco', hp: 250, r: 0.4, h: 1.25, speed: 1.5, melee: { d: 28, reach: 1.25, wind: 0.55, cool: 0.9, snd: 'cutelo' }, rush: 1, pain: 0.12, pts: 500, cry: 'rugido' },
    martir: { name: 'Mártir', hp: 30, r: 0.25, h: 0.95, speed: 3.15, bomb: { d: 34, r: 2.1, fuse: 0.34 }, pain: 0, pts: 150, cry: 'grito' },
    prior: { name: 'O Prior Esfolado', hp: 2600, r: 0.75, h: 2.5, speed: 1.05, boss: 1, pain: 0, pts: 5000, cry: 'rugido' },
  };
  const DIFFS = [{ name: 'DEVOTO', hurt: 0.4, hp: 0.85 }, { name: 'ROMEIRO', hurt: 0.85, hp: 1 }, { name: 'MÁRTIR', hurt: 1.15, hp: 1.15 }];
  Object.assign(R, { WEAPONS, AMMO, FOES, DIFFS });

  // ==================================================================== estado
  const G = R.G = { scene: 'load', time: 0, load: 0, dev: false, diff: clamp(+store.get('diff', 1) | 0, 0, 2), reached: clamp(+store.get('reached', 0) | 0, 0, 2), fast: false };
  let gl; let L; let P; let foes = []; let shots = []; let items = []; let props = []; let solids = []; let parts = []; let glows = []; let flow = null; let flowT = 0; let spikes = [];
  G.list = () => ({ foes, shots, items, parts });

  const newHero = () => ({ hp: 100, habit: 0, weapons: [1, 0, 0, 0], w: 0, ammo: { shells: 0, pipes: 0, incense: 0 }, keys: {} });

  function startLevel(i, hero) {
    G.levelN = i; G.hero0 = JSON.parse(JSON.stringify(hero)); const def = R.LEVELS[i]; L = G.L = new R.Level(def); gl.setLevel(L);
    P = G.P = { ...JSON.parse(JSON.stringify(hero)), keys: {}, x: def.start[0], z: def.start[1], yaw: def.start[2], pitch: 0, vx: 0, vz: 0, bob: 0, cool: 0, kick: 0, sway: 0, swayY: 0, swap: 0, dashT: 0, dashCd: 0, inv: 1.2, hurt: 0, shake: 0, dead: 0, flash: 0, roll: 0, look: 0, mood: '', moodT: 0 };
    if (i > 0) { P.weapons[1] = 1; P.ammo.shells = Math.max(P.ammo.shells, 16); } if (i > 1) { P.weapons[2] = 1; P.ammo.pipes = Math.max(P.ammo.pipes, 120); } P.hp = Math.max(P.hp, 75);
    foes = []; shots = []; items = []; props = []; parts = []; glows = []; solids = []; spikes = []; decalI = 0; decalN = 0; G.blood = []; G.msg = null;
    for (const [t, x, z] of def.things) {
      const T = R.THINGS[t] || {}; const o = { id: t, x, z, y: 0 };
      if (T.item || WEAPONS.some((w) => w.id === t)) { items.push({ ...o, bob: rnd(0, 6) }); continue; }
      const r = L.roomAt(x, z); if (T.hang) { o.y = (r.vault ? r.H + r.vault * 0.4 : r.H) - T.h; } props.push(o); if (T.solid) solids.push({ x, z, r: T.solid });
      if (t === 'candles') for (const [q, y] of [[0, 0.98], [-0.11, 0.93], [0.11, 0.93]]) glows.push({ x, z, dx: q, y, r: q ? 0.3 : 0.62, c: [0.85, 0.4, 0.13], f: rnd(0, 9) }); if (t === 'altar') for (const q of [-0.5, 0.5]) glows.push({ x, z: z + 0.1, dx: q, y: 0.98, r: 0.45, c: [0.85, 0.4, 0.13], f: rnd(0, 9) });
    }
    for (const [t, x, z] of def.foes) foes.push(makeFoe(t, x, z, false)); G.total = foes.length + def.arena.waves.flat().length;
    G.arena = { on: false, wave: -1, done: false }; G.kills = 0; G.levelT = 0; G.glitch = { t: G.glitch && G.glitch.t > 5 ? G.glitch.t : 0, next: G.glitch ? G.glitch.next : nextGlitch(), seq: -1, phase: '', seen: G.glitch ? G.glitch.seen : 0 };
    G.scene = 'intro'; G.sceneT = 0; R.audio.play(def.music); R.audio.intensity = 0; R.audio.duck(1); buildFlow(); G.boss = null; if (i > G.reached) { G.reached = i; store.set('reached', i); }
  }
  const nextGlitch = () => (G.fast ? 15 : rnd(...GLITCH_EVERY));
  function newGame(i = 0) { G.souls = 0; G.score = 0; G.runT = 0; G.glitch = null; startLevel(i, newHero()); }
  G.start = newGame;
  function makeFoe(id, x, z, awake) { const F = FOES[id]; const hp = F.hp * DIFFS[G.diff].hp; return { id, F, x, z, vx: 0, vz: 0, y: 0, hp, max: hp, yaw: 0, st: awake ? 'chase' : 'idle', t: 0, anim: rnd(0, 4), cool: rnd(0.4, 1.4), flash: 0, awake, seed: rnd(0, 9), strafe: pick([-1, 1]) }; }

  // ==================================================================== sangue
  const DEC = 520; const decals = new Float32Array(DEC * 72); let decalI = 0; let decalN = 0;
  function decal(x, y, z, size, n, kind) {
    const q = kind === 'drip' ? 8 + ((Math.random() * 4) | 0) : (Math.random() * 8) | 0; const u0 = (q % 4) / 4; const v0 = (q >> 2) / 3; const u1 = u0 + 0.25; const v1 = v0 + 1 / 3; let a; let b; const e = 0.006 + (decalI % 9) * 0.0007;
    if (n[1]) { const r = rnd(0, 6.28); a = [Math.cos(r) * size, 0, Math.sin(r) * size]; b = [-Math.sin(r) * size, 0, Math.cos(r) * size]; } else { a = [-n[2] * size, 0, n[0] * size]; b = [0, size, 0]; }
    const c = [x + n[0] * e, y + n[1] * e, z + n[2] * e]; const V = (s, t, u, v) => [c[0] + a[0] * s + b[0] * t, Math.max(0.002, c[1] + a[1] * s + b[1] * t), c[2] + a[2] * s + b[2] * t, u, v, x + n[0] * 0.2, 0, z + n[2] * 0.2, 0, 0, 0, 0];
    const p = [V(-1, -1, u0, v1), V(1, -1, u1, v1), V(1, 1, u1, v0), V(-1, 1, u0, v0)]; decals.set([...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]], decalI * 72); decalI = (decalI + 1) % DEC; decalN = Math.min(DEC, decalN + 1);
  }
  const RED = [[0.33, 0.02, 0.04], [0.47, 0.03, 0.05], [0.63, 0.07, 0.07], [0.24, 0.01, 0.03]];
  function bleed(x, y, z, dx, dz, n, sp = 1) { for (let i = 0; i < n && parts.length < 700; i++) { const a = rnd(0, 6.28); const s = rnd(0.2, 1.7) * sp; parts.push({ x, y, z, vx: dx * rnd(0, 2.6) * sp + Math.cos(a) * s, vy: rnd(0.2, 2.9) * sp, vz: dz * rnd(0, 2.6) * sp + Math.sin(a) * s, r: rnd(0.009, 0.028), c: pick(RED), g: 7, life: 3, blood: 1 }); } }
  const MEAT = [[0.5, 0.09, 0.09], [0.68, 0.2, 0.15], [0.35, 0.03, 0.05], [0.8, 0.66, 0.45]];
  function gibs(e, dx, dz) { const y = e.F.h * 0.55; bleed(e.x, y, e.z, dx, dz, 70, 1.5); for (let i = 0; i < 20; i++) { const a = rnd(0, 6.28); const s = rnd(0.8, 3.4); parts.push({ x: e.x, y: y + rnd(-0.2, 0.3), z: e.z, vx: Math.cos(a) * s + dx * 2, vy: rnd(1.5, 4.8), vz: Math.sin(a) * s + dz * 2, r: rnd(0.03, 0.068), c: pick(MEAT), g: 9, life: 7, blood: 1, meat: 1 }); } for (let i = 0; i < 5; i++) decal(e.x + rnd(-0.7, 0.7), 0, e.z + rnd(-0.7, 0.7), rnd(0.35, 0.75), [0, 1, 0]); }
  function sparks(x, y, z, n, c, sp = 1) { for (let i = 0; i < n && parts.length < 800; i++) { const a = rnd(0, 6.28); parts.push({ x, y, z, vx: Math.cos(a) * rnd(0.2, 1.8) * sp, vy: rnd(-0.4, 2) * sp, vz: Math.sin(a) * rnd(0.2, 1.8) * sp, r: rnd(0.006, 0.016), c, g: 4, life: rnd(0.15, 0.5), lit: 1 }); } }
  const lights = []; // luzes que duram um instante: {x, y, z, r, c, t, T}
  const flashAt = (x, y, z, r, c, T = 0.1) => lights.push({ x, y, z, r, c, t: T, T });

  // ==================================================================== caminho até ao jogador
  function buildFlow() {
    const w = L.w; const h = L.h; const D = new Int16Array(w * h).fill(9999); const q = [L.k(P.x, P.z)]; D[q[0]] = 0; const ok = (k) => L.kind[k] === R.OPEN || ((L.kind[k] === R.DOOR || L.kind[k] === R.SEAL) && L.door[k].open > 0.6);
    for (let i = 0; i < q.length; i++) { const k = q[i]; for (const n of [k - 1, k + 1, k - w, k + w]) if (n >= 0 && n < D.length && D[n] === 9999 && ok(n)) { D[n] = D[k] + 1; q.push(n); } } flow = D;
  }
  function flowDir(e) {
    const w = L.w; const k = L.k(e.x, e.z); let best = flow[k]; let to = null; const X = e.x | 0; const Z = e.z | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const n = k + dz * w + dx; if (n < 0 || n >= flow.length) continue; if (dx && dz && (flow[k + dx] === 9999 || flow[k + dz * w] === 9999)) continue; const v = flow[n] + (dx && dz ? 0.4 : 0); if (v < best) { best = v; to = [X + dx + 0.5, Z + dz + 0.5]; } }
    if (!to) return null; const d = Math.hypot(to[0] - e.x, to[1] - e.z) || 1; return [(to[0] - e.x) / d, (to[1] - e.z) / d];
  }
  function alertNear(x, z, r) { for (const e of foes) if (!e.awake && e.hp > 0 && flow[L.k(e.x, e.z)] < r) wake(e); }
  function wake(e) { if (e.awake) return; e.awake = true; e.st = 'chase'; e.cool = rnd(0.3, 1.1); sfx(e.F.cry, e.x, e.z, 0.9); }

  // ==================================================================== dano
  function hurtFoe(e, dmg, dx, dz, src) {
    if (e.hp <= 0) return; if (!e.awake) { wake(e); dmg *= 1.35; } e.hp -= dmg; e.flash = 0.09; const y = e.F.h * rnd(0.45, 0.8); bleed(e.x - dx * 0.1, y, e.z - dz * 0.1, dx, dz, Math.min(16, 4 + dmg * 0.4)); sfx('carne', e.x, e.z, 0.6);
    // salpico na parede de trás
    if (Math.random() < 0.55) { const c = L.cast(e.x, e.z, dx, dz, 2.6); if (!c.miss && !c.col && c.d < 2.5) decal(e.x + dx * c.d, y + rnd(-0.25, 0.3), e.z + dz * c.d, rnd(0.24, 0.5), [c.nx, 0, c.nz], 'drip'); }
    if (Math.random() < 0.5) decal(e.x + dx * rnd(0, 0.9) + rnd(-0.3, 0.3), 0, e.z + dz * rnd(0, 0.9) + rnd(-0.3, 0.3), rnd(0.14, 0.34), [0, 1, 0]);
    if (!e.F.boss) { e.vx += dx * Math.min(3.4, dmg * 0.045); e.vz += dz * Math.min(3.4, dmg * 0.045); }
    if (e.hp <= 0) { killFoe(e, dx, dz, src); return; }
    if (e.F.boss) return; if (Math.random() < e.F.pain * clamp(dmg / 14, 0.5, 2)) { e.st = 'pain'; e.t = 0.26; if (Math.random() < 0.6) sfx('dor', e.x, e.z, 0.7); }
  }
  function killFoe(e, dx, dz, src) {
    const over = -e.hp; e.hp = 0; G.kills++; G.souls++; G.score += e.F.pts; P.mood = 'riso'; P.moodT = 0.8; const near = Math.hypot(e.x - P.x, e.z - P.z);
    if (near < 1.9) for (let i = 0; i < 5; i++) G.blood.push({ x: rnd(0.05, 0.95), y: rnd(0.05, 0.75), s: rnd(26, 74), q: (Math.random() * 8) | 0, t: rnd(2, 4.5) });
    if (e.F.bomb && e.st !== 'boom') { e.gone = true; explode(e.x, 0.5, e.z, e.F.bomb.r, 60, 0.5); gibs(e, dx, dz); return; }
    if (!e.F.boss && (over > 26 || src === 'boom')) { e.gone = true; gibs(e, dx, dz); props.push({ id: 'gibs', x: e.x, z: e.z, y: 0 }); sfx('gib', e.x, e.z); } else { e.st = 'die'; e.t = 0; bleed(e.x, e.F.h * 0.6, e.z, dx, dz, 26, 1.15); sfx('morte', e.x, e.z); }
    if (Math.random() < 0.3 && !e.F.boss) drop(e); if (e.F.boss) bossDead(e);
  }
  function drop(e) { const o = P.hp < 45 ? ['vial'] : ['vial', 'shells', 'shells']; if (P.weapons[2]) o.push('pipes', 'pipes'); if (P.weapons[3]) o.push('incense'); items.push({ id: pick(o), x: e.x, z: e.z, y: 0, bob: 0, small: 1 }); }
  function explode(x, y, z, r, dmg, self) {
    sfx('boom', x, z); flashAt(x, y, z, r * 3, [3, 1.4, 0.5], 0.32); P.shake = Math.max(P.shake, clamp(1.5 - Math.hypot(x - P.x, z - P.z) * 0.18, 0, 1) * 1.2); sparks(x, y, z, 44, [1, 0.6, 0.2], 3); for (let i = 0; i < 22; i++) { const a = rnd(0, 6.28); parts.push({ x, y, z, vx: Math.cos(a) * rnd(0.3, 3), vy: rnd(0, 2.6), vz: Math.sin(a) * rnd(0.3, 3), r: rnd(0.05, 0.14), c: pick([[1, 0.75, 0.3], [0.95, 0.42, 0.1], [0.5, 0.12, 0.05]]), g: -0.4, life: rnd(0.15, 0.42), lit: 1, shrink: 1 }); }
    for (const e of foes) { if (e.hp <= 0) continue; const d = Math.hypot(e.x - x, e.z - z) - e.F.r; if (d < r && L.sees(x, z, e.x, e.z)) { const k = 1 - Math.max(0, d) / r; const m = Math.hypot(e.x - x, e.z - z) || 1; hurtFoe(e, dmg * (0.35 + 0.65 * k), (e.x - x) / m, (e.z - z) / m, 'boom'); } }
    const d = Math.hypot(P.x - x, P.z - z); if (d < r && L.sees(x, z, P.x, P.z)) hurtHero(dmg * self * (1 - d / r * 0.7), x, z);
  }
  function hurtHero(d, x, z) {
    if (P.dead || P.inv > 0 || G.glitch.seq >= 0 || G.god) return; d *= DIFFS[G.diff].hurt; if (P.habit > 0) { const a = Math.min(P.habit, d * 0.6); P.habit -= a; d -= a; } P.hp -= d; P.hurt = Math.min(1, P.hurt + 0.3 + d / 45); P.shake = Math.max(P.shake, 0.35 + d / 60); P.mood = 'dor'; P.moodT = 0.55; P.inv = Math.max(P.inv, 0.12); sfx('dor', undefined, undefined, 0.8); R.input.rumble(clamp(d / 30, 0.2, 1), 160);
    const a = angDiff(Math.atan2(x - P.x, z - P.z), P.yaw); P.look = clamp(-a, -1, 1); P.hitDir = { a, t: 0.9 }; for (let i = 0; i < 1 + d / 12; i++) G.blood.push({ x: rnd(0, 1), y: rnd(0, 0.8), s: rnd(20, 56), q: (Math.random() * 8) | 0, t: rnd(1.4, 3) });
    if (P.hp <= 0) { P.hp = 0; P.dead = 0.001; sfx('morte', undefined, undefined, 1.2); sfx('sino'); R.audio.intensity = 0; R.audio.duck(0.4); R.input.unlock(); }
  }

  // ==================================================================== disparar
  const EYE = 0.62;
  function fire() {
    const w = WEAPONS[P.w]; if (w.ammo && P.ammo[w.ammo] <= 0) { if (P.emptyT <= 0 || P.emptyT === undefined) { sfx('empty'); P.emptyT = 0.3; } cycle(1, true); return; }
    if (w.ammo) P.ammo[w.ammo]--; P.cool = w.rate; P.kick = 1; P.flash = 0.075; P.shake = Math.max(P.shake, w.kick * 0.011); sfx(w.id); R.input.rumble(w.rumble, 70 + w.kick * 4); alertNear(P.x, P.z, 13);
    const fx = Math.sin(P.yaw); const fz = Math.cos(P.yaw); flashAt(P.x + fx * 0.6, EYE, P.z + fz * 0.6, 5.5, w.light, 0.09);
    // ajuda de pontaria: pequena com rato, maior com comando e dedo
    const cone = R.input.device === 'keys' ? 0.022 : 0.085; let aim = P.yaw; let bd = cone; let tgt = null;
    for (const e of foes) { if (e.hp <= 0) continue; const d = Math.hypot(e.x - P.x, e.z - P.z); if (d > 22) continue; const a = angDiff(Math.atan2(e.x - P.x, e.z - P.z), P.yaw); const m = Math.max(0, Math.abs(a) - Math.atan2(e.F.r * 0.7, d)); if (m < bd && L.sees(P.x, P.z, e.x, e.z)) { bd = m; tgt = e; aim = m > 0 ? P.yaw + a * 0.85 : P.yaw; } }
    if (w.shot) { const s = 9.5; const vy = tgt ? 0.8 : clamp(Math.tan(P.pitch), -0.8, 0.8) * s + 0.9; shots.push({ kind: 'incense', mine: 1, x: P.x + Math.sin(aim) * 0.4, y: EYE - 0.1, z: P.z + Math.cos(aim) * 0.4, vx: Math.sin(aim) * s, vy, vz: Math.cos(aim) * s, r: 0.12, life: 3, d: w.dmg }); return; }
    const hits = new Map();
    for (let i = 0; i < w.n; i++) {
      const a = aim + (Math.random() + Math.random() - 1) * w.spread; const dx = Math.sin(a); const dz = Math.cos(a); const wall = L.cast(P.x, P.z, dx, dz, 40); const ty = Math.tan(P.pitch + (Math.random() - 0.5) * w.spread * 0.7); let best = null; let b = wall.d;
      for (const e of foes) { if (e.hp <= 0) continue; const ex = e.x - P.x; const ez = e.z - P.z; const t = ex * dx + ez * dz; if (t < 0 || t > b) continue; const off = Math.abs(ex * dz - ez * dx); if (off > e.F.r + 0.04) continue; const y = EYE + ty * t; if (y < e.y - 0.5 || y > e.y + e.F.h + 0.55) continue; b = t; best = e; }
      if (best) { const q = hits.get(best) || { n: 0, dx, dz }; q.n++; hits.set(best, q); } else if (!wall.miss) { const y = clamp(EYE + ty * wall.d, 0.02, 2.6); if (i < 6) sparks(P.x + dx * (wall.d - 0.05), y, P.z + dz * (wall.d - 0.05), 4, [1, 0.75, 0.4]); }
    }
    for (const [e, q] of hits) { const d = Math.hypot(e.x - P.x, e.z - P.z); hurtFoe(e, q.n * w.dmg * (w.n > 1 ? clamp(1.2 - d * 0.045, 0.45, 1.15) : 1), q.dx, q.dz, w.gib && d < 2.6 ? 'close' : ''); }
  }
  function cycle(dir, need) { for (let i = 1; i <= 4; i++) { const n = (P.w + dir * i + 8) % 4; if (!P.weapons[n]) continue; const a = WEAPONS[n].ammo; if (need && a && P.ammo[a] <= 0) continue; select(n); return; } }
  function select(n) { if (n === P.w || !P.weapons[n]) return; P.w = n; P.swap = 0.28; sfx('empty'); }

  // ==================================================================== o Romeiro
  function heroStep(dt, I) {
    P.inv -= dt; P.hurt = Math.max(0, P.hurt - dt * 1.1); P.shake = Math.max(0, P.shake - dt * 3); P.kick = Math.max(0, P.kick - dt * (P.w === 1 ? 2.6 : 6)); P.swap = Math.max(0, P.swap - dt); P.flash -= dt; P.emptyT = (P.emptyT || 0) - dt; P.moodT -= dt; if (P.moodT < 0) { P.mood = ''; P.look *= 0.9; } if (P.hitDir) { P.hitDir.t -= dt; if (P.hitDir.t < 0) P.hitDir = null; }
    if (P.dead) { P.dead += dt; return; }
    P.yaw += I.yaw; P.pitch = clamp(P.pitch + I.pitch, -1.1, 1.1); P.sway = lerp(P.sway, clamp(I.yaw * 420, -26, 26), Math.min(1, dt * 9)); P.swayY = lerp(P.swayY, clamp(I.pitch * 300, -14, 14), Math.min(1, dt * 9)); if (R.input.device !== 'keys') P.pitch = lerp(P.pitch, 0, Math.min(1, dt * (Math.abs(I.pitch) > 0.001 ? 0 : 1.6)));
    // com comando ou dedo a mira abranda quando passa por um monstro
    R.input.slow = 1; if (R.input.device !== 'keys') for (const e of foes) if (e.hp > 0) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < 14 && Math.abs(angDiff(Math.atan2(e.x - P.x, e.z - P.z), P.yaw)) < 0.09) { R.input.slow = 0.55; break; } }
    const fx = Math.sin(P.yaw); const fz = Math.cos(P.yaw); let wx = fx * I.mz - fz * I.mx; let wz = fz * I.mz + fx * I.mx; const sp = 3.5; P.dashCd -= dt;
    if (I.dash && P.dashCd <= 0) { const l = Math.hypot(wx, wz); P.dash = l > 0.2 ? [wx / l, wz / l] : [fx, fz]; P.dashT = 0.17; P.dashCd = 0.95; P.inv = Math.max(P.inv, 0.24); sfx('dash'); }
    if (P.dashT > 0) { P.dashT -= dt; P.vx = P.dash[0] * 12.5; P.vz = P.dash[1] * 12.5; } else { const k = Math.min(1, dt * 11); P.vx = lerp(P.vx, wx * sp, k); P.vz = lerp(P.vz, wz * sp, k); }
    const n = Math.max(1, Math.ceil((Math.hypot(P.vx, P.vz) * dt) / 0.12)); for (let i = 0; i < n; i++) { P.x += (P.vx * dt) / n; P.z += (P.vz * dt) / n; L.collide(P, 0.24, solids); }
    const v = Math.hypot(P.vx, P.vz); P.bob += Math.min(v, 4) * dt * 2.5; P.bobA = lerp(P.bobA || 0, clamp(v / sp, 0, 1), Math.min(1, dt * 8)); P.roll = lerp(P.roll, clamp(-I.mx, -1, 1) * 0.014 + (P.dashT > 0 ? -I.mx * 0.03 : 0), Math.min(1, dt * 8));
    if (I.next) cycle(Math.sign(I.next)); if (I.slot) select(I.slot - 1); P.cool -= dt; if (I.fire && P.cool <= 0 && P.swap <= 0.08) fire();
    // portas
    for (const d of L.doors) {
      if (d.type === 'S') continue; const q = Math.hypot(d.x + 0.5 - P.x, d.z + 0.5 - P.z); const near = q < 1.35;
      if (near && !d.want) { if (d.type === 'D' || P.keys[d.type]) { d.want = 1; sfx('porta', d.x, d.z); if (d.type !== 'D') { say(d.type === 'R' ? 'A PORTA ABRE-SE COM UM GEMIDO' : 'O OURO DERRETE NA FECHADURA'); } } else if (!(d.nag > G.levelT)) { d.nag = G.levelT + 2.5; sfx('trancada', d.x, d.z); say(d.type === 'R' ? 'PRECISAS DA CHAVE DE SANGUE' : 'PRECISAS DA CHAVE DE OURO'); } }
      else if (d.want && q > 3.2 && d.type === 'D' && !foes.some((e) => e.hp > 0 && Math.hypot(e.x - d.x - 0.5, e.z - d.z - 0.5) < 1.1)) d.want = 0;
    }
    for (const it of items) { if (!it.got && Math.hypot(it.x - P.x, it.z - P.z) < 0.62) grab(it); } items = items.filter((i) => !i.got);
  }
  const say = G.say = (t, s = 2.4) => { G.msg = { t, s, S: s }; };
  function grab(it) {
    const wi = WEAPONS.findIndex((w) => w.id === it.id); let ok = true; const am = AMMO[it.id];
    if (wi > 0) { const nw = !P.weapons[wi]; P.weapons[wi] = 1; const a = WEAPONS[wi].ammo; P.ammo[a] = Math.min(AMMO[a].max, P.ammo[a] + AMMO[a].give * 2); if (nw) select(wi); say(WEAPONS[wi].name.toUpperCase()); sfx('arma'); it.got = true; return; }
    if (am) { if (P.ammo[it.id] >= am.max) ok = false; else { const g = Math.ceil(am.give * (it.small ? 0.5 : 1)); P.ammo[it.id] = Math.min(am.max, P.ammo[it.id] + g); say(`+${g} ${am.name.toUpperCase()}`, 1.2); } } else if (it.id === 'vial') { if (P.hp >= 100) ok = false; else { P.hp = Math.min(100, P.hp + 25); say('+25 SANGUE', 1.2); } } else if (it.id === 'heart') { if (P.hp >= 150) ok = false; else { P.hp = Math.min(150, P.hp + 75); say('CORAÇÃO DE UM SANTO'); } } else if (it.id === 'habit') { if (P.habit >= 100) ok = false; else { P.habit = 100; say('HÁBITO DE FERRO'); } } else if (it.id === 'keyr') { P.keys.R = 1; say('CHAVE DE SANGUE'); } else if (it.id === 'keyg') { P.keys.G = 1; say('CHAVE DE OURO'); }
    if (ok) { it.got = true; sfx(it.id.startsWith('key') ? 'chave' : 'apanha'); if (it.id.startsWith('key')) alertNear(P.x, P.z, 22); }
  }

  // ==================================================================== monstros
  function foeStep(e, dt) {
    const F = e.F; e.flash -= dt; e.t -= e.st === 'die' ? 0 : dt; if (F.boss && e.st !== 'die') { bossStep(e, dt); return; }
    if (e.st === 'die') { const o = e.t; e.t += dt; if (o < 0.62 && e.t >= 0.62) { decal(e.x, 0, e.z, rnd(0.55, 0.85), [0, 1, 0]); decal(e.x + 0.3, 0, e.z, rnd(0.4, 0.7), [0, 1, 0]); sfx('carne', e.x, e.z, 0.7); } push(e, dt); return; }
    const dx = P.x - e.x; const dz = P.z - e.z; const d = Math.hypot(dx, dz) || 1; const see = d < 24 && L.sees(e.x, e.z, P.x, P.z); const face = Math.atan2(dx, dz);
    if (e.st === 'idle') { const front = Math.abs(angDiff(face, e.yaw)) < 1.9; if (!P.dead && see && ((front && d < 13) || d < 3)) wake(e); return; }
    if (e.st === 'pain') { if (e.t <= 0) e.st = 'chase'; push(e, dt); return; }
    if (e.st === 'atk') {
      e.yaw = face; if (F.melee) { const m = F.melee; if (!e.did && e.t <= 0) { e.did = true; e.t = 0.26; sfx(m.snd, e.x, e.z); if (d < m.reach + 0.3 && see) hurtHero(m.d, e.x, e.z); if (F.rush) { P.shake = Math.max(P.shake, 0.4); } } else if (e.did && e.t <= 0) { e.st = 'chase'; e.cool = m.cool; } if (!e.did && d > 0.7) { e.vx = lerp(e.vx, (dx / d) * F.speed * 0.8, 0.15); e.vz = lerp(e.vz, (dz / d) * F.speed * 0.8, 0.15); } }
      if (F.shot) { const m = F.shot; if (!e.did && e.t <= 0) { e.did = true; e.t = 0.3; sfx(m.kind === 'fire' ? 'fogo' : 'choro', e.x, e.z, 0.8); volley(e, m, d); } else if (e.did && e.t <= 0) { e.st = 'chase'; e.cool = rnd(...m.cool); e.strafe = pick([-1, 1]); } }
      if (F.bomb && e.t <= 0) { e.st = 'boom'; const h = Math.max(1, e.hp); e.hp = h; const { r, d: dm } = F.bomb; e.hp = 0; e.gone = true; G.kills++; G.souls++; gibs(e, 0, 0); explode(e.x, 0.5, e.z, r, dm, 1); }
      push(e, dt); return;
    }
    // perseguir
    e.cool -= dt; let mv = null; let sp = F.speed * (1 + 0.12 * Math.sin(e.seed)); if (F.rush && see && d > 2.6 && d < 8) sp *= 1.65;
    if (see) { mv = [dx / d, dz / d]; if (F.shot && d < 9) { const k = d < 3.4 ? -0.8 : 0.12; mv = [mv[0] * k - (dz / d) * e.strafe * 0.8, mv[1] * k + (dx / d) * e.strafe * 0.8]; if (Math.random() < dt * 0.5) e.strafe *= -1; } else if (F.melee && d > 2.5) { const w = Math.sin(G.levelT * 1.7 + e.seed * 3) * 0.45; mv = [mv[0] - (dz / d) * w, mv[1] + (dx / d) * w]; } } else mv = flowDir(e);
    if (F.melee && d < F.melee.reach) mv = null;
    if (mv && !P.dead) { const k = Math.min(1, dt * 7); e.vx = lerp(e.vx, mv[0] * sp, k); e.vz = lerp(e.vz, mv[1] * sp, k); e.anim += dt * sp * 2.5; e.yaw += angDiff(see ? face : Math.atan2(mv[0], mv[1]), e.yaw) * Math.min(1, dt * 9); } else { e.vx *= 0.85; e.vz *= 0.85; e.yaw = face; }
    if (see && !P.dead && e.cool <= 0) { if (F.melee && d < F.melee.reach) { e.st = 'atk'; e.t = F.melee.wind; e.did = false; } if (F.shot && d < 15 && !G.calm) { e.st = 'atk'; e.t = F.shot.wind; e.did = false; } if (F.bomb && d < 1.05) { e.st = 'atk'; e.t = F.bomb.fuse; sfx('grito', e.x, e.z); } }
    push(e, dt); e.y = R.ACTORS[e.id].floats ? 0.05 + 0.04 * Math.sin(G.levelT * 2 + e.seed) : 0;
  }
  function volley(e, m, d) { const lead = clamp(d / m.v, 0, 0.8) * 0.45; const a = Math.atan2(P.x + P.vx * lead - e.x, P.z + P.vz * lead - e.z); for (let i = 0; i < m.n; i++) { const b = a + (i - (m.n - 1) / 2) * m.fan; shots.push({ kind: m.kind, x: e.x + Math.sin(b) * 0.35, y: 0.72, z: e.z + Math.cos(b) * 0.35, vx: Math.sin(b) * m.v, vy: 0, vz: Math.cos(b) * m.v, r: 0.13, life: 5, d: m.d }); } }
  function push(e, dt) {
    e.x += e.vx * dt; e.z += e.vz * dt; if (e.st !== 'chase') { e.vx *= 1 - Math.min(1, dt * 6); e.vz *= 1 - Math.min(1, dt * 6); } L.collide(e, e.F.r, solids);
    if (e.st === 'die') return; for (const o of foes) { if (o === e || o.hp <= 0) continue; const dx = e.x - o.x; const dz = e.z - o.z; const m = (e.F.r + o.F.r) * 0.95; const q = dx * dx + dz * dz; if (q < m * m && q > 1e-5) { const d = Math.sqrt(q); const k = ((m - d) / d) * 0.4; e.x += dx * k; e.z += dz * k; } }
    const dx = P.x - e.x; const dz = P.z - e.z; const m = e.F.r + 0.26; const q = dx * dx + dz * dz; if (q < m * m && q > 1e-5) { const d = Math.sqrt(q); const k = (m - d) / d; if (P.dashT > 0) { e.x -= dx * k; e.z -= dz * k; } else { P.x += dx * k * 0.6; P.z += dz * k * 0.6; e.x -= dx * k * 0.4; e.z -= dz * k * 0.4; L.collide(P, 0.24, solids); } }
  }

  // ---------------------------------------------------------------- O Prior Esfolado
  function bossStep(e, dt) {
    const dx = P.x - e.x; const dz = P.z - e.z; const d = Math.hypot(dx, dz) || 1; const f = e.hp / e.max; e.yaw += angDiff(Math.atan2(dx, dz), e.yaw) * Math.min(1, dt * 5); e.cool -= dt; e.phase = f < 0.33 ? 2 : f < 0.66 ? 1 : 0;
    if (P.dead) return; if (e.last !== undefined && e.phase > e.last) { sfx('rugido', e.x, e.z, 1.5); P.shake = 1; say(e.phase === 1 ? 'A PELE JÁ NÃO LHE FAZ FALTA' : 'ELE REZA POR TI', 2.6); summon(e); } e.last = e.phase;
    if (e.st === 'atk') {
      if (!e.did && e.t <= 0) {
        e.did = true; e.t = 0.42; if (e.mv === 0) { const n = 7 + e.phase * 2; sfx('fogo', e.x, e.z, 1.3); const a = Math.atan2(dx, dz); for (let i = 0; i < n; i++) { const b = a + (i - (n - 1) / 2) * 0.17; shots.push({ kind: 'fire', x: e.x + Math.sin(b) * 0.9, y: 0.75, z: e.z + Math.cos(b) * 0.9, vx: Math.sin(b) * 5.4, vy: 0, vz: Math.cos(b) * 5.4, r: 0.16, life: 5, d: 15 }); } }
        if (e.mv === 1) for (let i = 0; i < 5 + e.phase * 3; i++) spikes.push({ x: P.x + (i ? rnd(-2.4, 2.4) : 0), z: P.z + (i ? rnd(-2.4, 2.4) : 0), t: -0.85 - i * 0.07 });
        if (e.mv === 2) { sfx('fogo', e.x, e.z, 1.3); const n = 20 + e.phase * 4; const o = rnd(0, 1); for (let i = 0; i < n; i++) { const b = ((i + o) / n) * 6.283; shots.push({ kind: 'tear', x: e.x + Math.sin(b) * 0.8, y: 0.7, z: e.z + Math.cos(b) * 0.8, vx: Math.sin(b) * 3.6, vy: 0, vz: Math.cos(b) * 3.6, r: 0.15, life: 6, d: 12 }); } }
        if (e.mv === 3 && d < 2.2) { hurtHero(34, e.x, e.z); P.shake = 1; sfx('cutelo', e.x, e.z, 1.4); }
      } else if (e.did && e.t <= 0) { e.st = 'chase'; e.cool = [1.25, 0.95, 0.65][e.phase]; }
    } else if (e.cool <= 0) { e.mv = d < 1.9 ? 3 : pick(e.phase ? [0, 1, 2, 1, 0] : [0, 1, 0]); e.st = 'atk'; e.t = e.mv === 3 ? 0.5 : 0.62; e.did = false; if (e.mv !== 0) sfx('rugido', e.x, e.z, 1.1); } else { const mv = L.sees(e.x, e.z, P.x, P.z) ? [dx / d, dz / d] : flowDir(e) || [0, 0]; const k = d > 1.6 ? F2(e) : 0; e.vx = lerp(e.vx, mv[0] * k, dt * 4); e.vz = lerp(e.vz, mv[1] * k, dt * 4); e.anim += dt * 2.6; }
    if (e.st === 'chase') { e.x += e.vx * dt; e.z += e.vz * dt; } L.collide(e, 0.6, solids); const m = 1.0; if (d < m) { P.x += (dx / d) * (m - d); P.z += (dz / d) * (m - d); L.collide(P, 0.24, solids); }
  }
  const F2 = (e) => e.F.speed * (1 + e.phase * 0.45);
  function summon(e) { const n = foes.filter((q) => q.hp > 0).length; if (n > 7) return; for (const [t, x, z] of e.phase === 1 ? [['flagelante', 7, 7], ['flagelante', 26, 7], ['martir', 7, 16], ['martir', 26, 16], ['cirio', 16.5, 17.5]] : [['martir', 7, 7], ['martir', 26, 7], ['carpideira', 8, 16], ['carpideira', 25, 16], ['carrasco', 16.5, 17]]) spawn(t, x, z); }
  function spawn(t, x, z) { const e = makeFoe(t, x, z, true); e.cool = rnd(0.7, 1.4); foes.push(e); flashAt(x, 0.6, z, 4, [1.8, 0.2, 0.15], 0.5); bleed(x, 0.2, z, 0, 0, 30, 1.2); decal(x, 0, z, 0.8, [0, 1, 0]); sfx(e.F.cry, x, z, 0.8); return e; }
  function bossDead(e) { for (const o of foes) if (o !== e && o.hp > 0) hurtFoe(o, 999, 0, 0, 'boom'); shots = []; spikes = []; sfx('sino'); sfx('rugido', e.x, e.z, 1.6); R.audio.intensity = 0; R.audio.boss = false; P.inv = 99; G.bossEnd = 0.001; for (let i = 0; i < 6; i++) gibs(e, 0, 0); }

  // ==================================================================== tiros, partículas
  function shotStep(s, dt) {
    s.life -= dt; const ox = s.x; const oz = s.z; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.kind === 'incense') { s.vy -= 5.5 * dt; if (Math.random() < 0.7) parts.push({ x: s.x, y: s.y, z: s.z, vx: rnd(-0.2, 0.2), vy: rnd(0, 0.5), vz: rnd(-0.2, 0.2), r: rnd(0.02, 0.05), c: pick([[1, 0.7, 0.3], [0.6, 0.5, 0.45]]), g: -0.4, life: 0.35, lit: 1, shrink: 1 }); }
    const X = Math.floor(s.x); const Z = Math.floor(s.z); let hit = L.blocked(X, Z) || s.y < 0.04 || s.life <= 0; if (L.kind[Z * L.w + X] === R.COLUMN && Math.hypot(s.x - X - 0.5, s.z - Z - 0.5) < 0.36) hit = true;
    if (s.mine) { for (const e of foes) if (e.hp > 0 && Math.hypot(e.x - s.x, e.z - s.z) < e.F.r + 0.16 && s.y < e.F.h + 0.2) hit = true; if (hit) { s.life = 0; explode(ox, Math.max(0.2, s.y), oz, 2.35, s.d, 0.28); } return; }
    if (!P.dead && Math.hypot(P.x - s.x, P.z - s.z) < 0.24 + s.r && G.glitch.seq < 0) { if (P.inv <= 0) { hurtHero(s.d, s.x - s.vx, s.z - s.vz); hit = true; } } if (hit) { s.life = 0; sparks(ox, s.y, oz, 12, s.kind === 'fire' ? [1, 0.55, 0.15] : [0.8, 0.06, 0.08], 1.2); flashAt(ox, s.y, oz, 2.2, s.kind === 'fire' ? [1.2, 0.5, 0.15] : [0.8, 0.05, 0.05], 0.12); if (s.kind === 'tear' && s.y > 0) { const c = L.cast(ox, oz, s.vx / 5, s.vz / 5, 1.5); if (!c.miss && !c.col) decal(ox + (s.vx / Math.hypot(s.vx, s.vz)) * c.d, s.y, oz + (s.vz / Math.hypot(s.vx, s.vz)) * c.d, 0.22, [c.nx, 0, c.nz], 'drip'); } }
  }
  function partStep(q, dt) {
    q.life -= dt; if (q.rest) return; q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.meat && Math.random() < 0.25 && parts.length < 600) parts.push({ x: q.x, y: q.y, z: q.z, vx: 0, vy: 0, vz: 0, r: 0.012, c: pick(RED), g: 7, life: 1.4, blood: 1 });
    if (L.blocked(Math.floor(q.x), Math.floor(q.z))) { if (q.blood && !q.meat && Math.random() < 0.09 && q.y < 2.6 && q.y > 0.1) { const v = Math.hypot(q.vx, q.vz) || 1; const c = L.cast(q.x - (q.vx / v) * 0.2, q.z - (q.vz / v) * 0.2, q.vx / v, q.vz / v, 0.6); if (!c.miss && !c.col) decal(q.x - (q.vx / v) * (0.2 - c.d), q.y, q.z - (q.vz / v) * (0.2 - c.d), rnd(0.08, 0.2), [c.nx, 0, c.nz], Math.random() < 0.6 ? 'drip' : ''); } if (q.meat) { q.x -= q.vx * dt; q.z -= q.vz * dt; q.vx *= -0.3; q.vz *= -0.3; } else q.life = 0; }
    if (q.y < q.r * 0.6 && q.g > 0) { q.y = q.r * 0.6; if (q.meat) { if (Math.abs(q.vy) > 1.2) { q.vy *= -0.35; q.vx *= 0.6; q.vz *= 0.6; if (Math.random() < 0.6) decal(q.x, 0, q.z, rnd(0.1, 0.22), [0, 1, 0]); } else q.rest = 1; } else if (q.blood) { if (Math.random() < 0.13) decal(q.x, 0, q.z, rnd(0.05, 0.15), [0, 1, 0]); q.life = 0; } else { q.vy *= -0.4; } }
  }

  // ==================================================================== arena e saída
  function arenaStep(dt) {
    const A = G.arena; const D = L.def.arena; const alive = foes.filter((e) => e.hp > 0 && e.arena).length;
    if (!A.on && !A.done) { const [x, z, w, h] = D.trigger; if (P.x > x && P.x < x + w && P.z > z && P.z < z + h) { A.on = true; for (const d of L.doors) if (d.tag === 'arena') { d.want = 0; } sfx('sino'); sfx('porta'); A.t = 0.9; if (!D.boss) say('NINGUÉM SAI DAQUI ANTES DA MISSA ACABAR', 3); } }
    if (A.on) { if (alive <= (A.wave < 0 ? 0 : A.wave < D.waves.length - 1 ? 1 : 0)) { A.t -= dt; if (A.t <= 0) { A.wave++; A.t = 1.1; if (A.wave >= D.waves.length) { if (D.boss) return; A.on = false; A.done = true; for (const d of L.doors) if (d.type === 'S') d.want = 1; sfx('sino'); sfx('porta'); say('A PORTA DO FUNDO ABRIU-SE', 3); } else for (const [t, x, z] of D.waves[A.wave]) { const e = spawn(t, x, z); e.arena = 1; if (e.F.boss) { G.boss = e; e.cool = 2.2; R.audio.boss = true; P.shake = 1; sfx('rugido', x, z, 1.6); } } } } }
    const X = L.def.exit; if (X && G.arena.done && Math.hypot(P.x - X[0], P.z - X[1]) < 1.1) endLevel();
  }
  function endLevel() { G.scene = 'clear'; G.sceneT = 0; sfx('fim'); R.audio.duck(0.35); G.next = { hp: Math.max(P.hp, 60), habit: P.habit, weapons: P.weapons, w: P.w, ammo: P.ammo, keys: {} }; if (G.levelN + 1 < 3 && G.levelN + 1 > G.reached) { G.reached = G.levelN + 1; store.set('reached', G.reached); } R.input.unlock(); }

  // ==================================================================== a falha: por uma fração de segundo vê-se o que lá está
  function seesFoe() { for (const e of foes) { if (e.gone) continue; const d = Math.hypot(e.x - P.x, e.z - P.z); if (d > 1 && d < 9 && (e.hp > 0 || d < 5) && Math.abs(angDiff(Math.atan2(e.x - P.x, e.z - P.z), P.yaw)) < 0.5 && L.sees(P.x, P.z, e.x, e.z)) return true; } return false; }
  function glitchStep(dt) {
    const g = G.glitch; if (g.seq < 0) { g.t += dt; if (g.t >= g.next && (seesFoe() || g.t > g.next + GLITCH_WAIT)) startGlitch(); return; }
    const o = g.seq; g.seq += dt; const K = g.long ? { in: 0.35, real: 1.1, out: 0.5 } : GLITCH; if (o < K.in && g.seq >= K.in) R.audio.reality(true); if (o < K.in + K.real && g.seq >= K.in + K.real) { R.audio.reality(false); sfx('falha'); } if (g.seq > K.in + K.real + K.out) { g.seq = -1; g.t = 0; g.next = nextGlitch(); g.long = false; g.phase = ''; return; }
    g.phase = g.seq < K.in ? 'in' : g.seq < K.in + K.real ? 'real' : 'out'; const u = g.phase === 'in' ? g.seq / K.in : g.phase === 'real' ? (g.seq - K.in) / K.real : (g.seq - K.in - K.real) / K.out; g.amt = g.phase === 'in' ? 0.35 + 0.65 * u : g.phase === 'out' ? 1 - u : u < 0.14 ? 0.5 * (1 - u / 0.14) : u > 0.9 ? 0.5 : 0; g.seed = Math.floor(g.seq * 15) * 1.37;
  }
  function startGlitch(long) { const g = G.glitch; if (g.seq >= 0) return; g.seq = 0; g.long = !!long; g.phase = 'in'; g.amt = 0.4; g.seed = 1; g.seen++; sfx('falha'); }
  G.startGlitch = startGlitch;
  G.sim = (dt, I) => step(dt, I); // para testes automáticos

  // ==================================================================== passo
  function step(dt, I) {
    G.levelT += dt; G.runT += dt; glitchStep(dt); const slow = G.glitch.seq >= 0 ? 0.12 : 1; const d = dt * slow; const still = G.glitch.seq >= 0 && G.glitch.phase === 'real';
    if (still) { I.fire = false; } heroStep(d, { ...I, yaw: I.yaw * (still ? 0.35 : 1), pitch: I.pitch * (still ? 0.35 : 1) }); flowT -= d; if (flowT <= 0) { flowT = 0.25; buildFlow(); }
    for (const e of foes) if (!e.gone) foeStep(e, d); foes = foes.filter((e) => !e.gone); for (const s of shots) shotStep(s, d); shots = shots.filter((s) => s.life > 0); for (const q of parts) partStep(q, d); parts = parts.filter((q) => q.life > 0);
    for (const s of spikes) { const o = s.t; s.t += d; if (o < 0 && s.t >= 0) { sfx('espinhos', s.x, s.z); bleed(s.x, 0.2, s.z, 0, 0, 12, 1.2); flashAt(s.x, 0.4, s.z, 2.4, [1.3, 0.1, 0.1], 0.2); if (Math.hypot(P.x - s.x, P.z - s.z) < 0.55) hurtHero(22, s.x, s.z); } } spikes = spikes.filter((s) => s.t < 0.7);
    for (const q of lights) q.t -= d; for (let i = lights.length - 1; i >= 0; i--) if (lights[i].t <= 0) lights.splice(i, 1); for (const o of L.doors) { const v = o.type === 'S' ? 2.6 : 1.9; o.open = clamp(o.open + Math.sign(o.want - o.open) * Math.min(Math.abs(o.want - o.open), dt * v), 0, 1); }
    if (!P.dead) arenaStep(d); for (const b of G.blood) b.t -= dt; G.blood = G.blood.filter((b) => b.t > 0).slice(-40); if (G.msg) { G.msg.s -= dt; if (G.msg.s <= 0) G.msg = null; }
    const hot = foes.filter((e) => e.awake && e.hp > 0).length; R.audio.intensity = P.dead ? 0 : lerp(R.audio.intensity, G.arena.on ? 1 : clamp(hot * 0.3, 0, 0.85), Math.min(1, dt * 0.9));
    if (G.bossEnd) { const o = G.bossEnd; G.bossEnd += dt; if (o < 2.3 && G.bossEnd >= 2.3) { const b = G.boss; P.yaw += angDiff(Math.atan2(b.x - P.x, b.z - P.z), P.yaw); P.pitch = -0.12; startGlitch(true); } if (G.bossEnd > 5.4) { G.bossEnd = 0; G.scene = 'end'; G.sceneT = 0; R.audio.reality(false); R.audio.stop(); sfx('fim'); R.input.unlock(); if (G.score > +store.get('best', 0) && !G.dev) store.set('best', G.score); } else if (G.bossEnd < 2.3) { const b = G.boss; P.yaw += angDiff(Math.atan2(b.x - P.x, b.z - P.z), P.yaw) * dt * 2.5; } }
    if (P.dead > 1.6 && G.scene === 'play') { G.scene = 'dead'; G.sceneT = 0; }
  }

  // ==================================================================== desenhar
  const buf = {}; const arr = (n, k) => { if (!buf[n] || buf[n].length < k) buf[n] = new Float32Array(k); return buf[n]; };
  let rt; let cam; const uv = [0, 0, 1, 1];
  function quad(A, n, x, y, z, w, h, foot, t, mir, bx, bz) { const X = rt[0] * w * 0.5; const Z = rt[2] * w * 0.5; const u0 = mir ? uv[2] : uv[0]; const u1 = mir ? uv[0] : uv[2]; const y0 = y - foot; const y1 = y0 + h; let o = n * 12; const V = (s, Y, u, v) => { A[o++] = x + X * s; A[o++] = Y; A[o++] = z + Z * s; A[o++] = u; A[o++] = v; A[o++] = bx ?? x; A[o++] = 0; A[o++] = bz ?? z; A[o++] = t[0]; A[o++] = t[1]; A[o++] = t[2]; A[o++] = t[3]; }; V(-1, y0, u0, uv[3]); V(1, y0, u1, uv[3]); V(1, y1, u1, uv[1]); V(-1, y0, u0, uv[3]); V(1, y1, u1, uv[1]); V(-1, y1, u0, uv[1]); return n + 6; }
  const NO = [0, 0, 0, 0];
  function foeFrame(e) { const F = R.frameOf; if (e.st === 'die') { const i = Math.min(4, (e.t / (e.F.boss ? 0.42 : 0.15)) | 0); return [F.die(i), false]; } if (e.st === 'atk') return [F.atk(e.did ? 1 : 0), false]; if (e.st === 'pain') return [F.pain(), false]; const fx = Math.sin(e.yaw); const fz = Math.cos(e.yaw); const right = fx * rt[0] + fz * rt[2]; const front = -(fx * Math.sin(cam.yaw) + fz * Math.cos(cam.yaw)); const a = Math.atan2(right, front); const moving = Math.hypot(e.vx, e.vz) > 0.25; return [F.walk(moving ? e.anim | 0 : 0, Math.min(4, Math.round(Math.abs(a) / (Math.PI / 4)))), a < 0]; }

  function render() {
    const g = G.glitch || { seq: -1, phase: '', amt: 0 }; const real = g.phase === 'real' && g.seq >= 0; const t = G.time; const sh = P.shake * P.shake; const b = P.bobA || 0; const dead = Math.min(1, P.dead * 1.6);
    cam = { x: P.x, z: P.z, y: lerp(EYE + Math.abs(Math.sin(P.bob * 1.5)) * 0.022 * b, 0.13, dead * dead), yaw: P.yaw + sh * 0.03 * Math.sin(t * 71), pitch: P.pitch + sh * 0.03 * Math.sin(t * 83) + P.kick * 0.012, roll: P.roll + dead * 0.9 + sh * 0.02 * Math.sin(t * 57) }; gl.camera(cam, 1.15); rt = gl.cam.rt; R.audio.listen(cam);
    // atores e objetos
    const list = []; for (const e of foes) list.push([0, e]); for (const p of props) list.push([1, p]); for (const i of items) list.push([2, i]); const fx = gl.cam.fw; const dist = (o) => (o.x - P.x) * fx[0] + (o.z - P.z) * fx[2]; const batches = []; const cur = {};
    const vis = list.filter(([, o]) => { const d = dist(o); return d > -1 && d < 32; }); if (real) vis.sort((p, q) => dist(q[1]) - dist(p[1]));
    const into = (tex) => { if (real) { const q = { tex, a: arr('b' + batches.length, 72), n: 0 }; batches.push(q); return q; } if (!cur[tex]) { cur[tex] = { tex, a: arr(tex, 12 * 6 * 200), n: 0 }; batches.push(cur[tex]); } return cur[tex]; };
    for (const [k, o] of vis) {
      if (k === 0) { const A = R.ACTORS[o.id]; const [f, mir] = foeFrame(o); const [w, h, ppu] = R.actorDims(o.id, real); const sc = real ? A.humanScale : A.scale; const c = f % R.SHEET_COLS; const r = (f / R.SHEET_COLS) | 0; uv[0] = c / R.SHEET_COLS; uv[2] = (c + 1) / R.SHEET_COLS; uv[1] = r / R.SHEET_ROWS; uv[3] = (r + 1) / R.SHEET_ROWS; const q = into((real ? 'r_' : 'g_') + o.id); q.n = quad(q.a, q.n, o.x, real ? 0 : o.y, o.z, (w / ppu) * sc, (h / ppu) * sc, ((real ? 10 : 7) / ppu) * sc, !real && o.flash > 0 ? [0.75, 0.05, 0.04, 0.5] : o.st === 'atk' && o.F.bomb && !real ? [1, 0.7, 0.2, 0.3 + 0.3 * Math.sin(t * 60)] : NO, mir); continue; }
      const m = G.atlas[real ? 'r' : 'g'][o.id]; if (!m) continue; uv[0] = m.u0; uv[1] = m.v0; uv[2] = m.u1; uv[3] = m.v1; const q = into(real ? 'r_things' : 'g_things'); const y = k === 2 && !real ? 0.1 + 0.035 * Math.sin(t * 2.6 + o.bob) : real && o.id === 'cage' ? Math.min(o.y, 1.25) : o.y; q.n = quad(q.a, q.n, o.x, y, o.z, m.w, m.h, m.foot, NO, false);
    }
    // cor: partículas, tiros, espinhos
    const C = arr('color', 7 * 36 * 1100); let cn = 0; const up = gl.cam.up; const Q = (x, y, z, r, c, ry = r) => { if (cn > 6 * 6000) return; const ax = rt[0] * r; const ay = rt[1] * r; const az = rt[2] * r; const bx = up[0] * ry; const by = up[1] * ry; const bz = up[2] * ry; let o = cn * 7; for (const [s, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { C[o++] = x + ax * s + bx * v; C[o++] = y + ay * s + by * v; C[o++] = z + az * s + bz * v; C[o++] = c[0]; C[o++] = c[1]; C[o++] = c[2]; C[o++] = 1; } cn += 6; };
    const Gw = arr('glow', 9 * 6 * 500); let gn = 0; const add = (x, y, z, r, c, a = 1) => { if (gn > 6 * 480) return; let o = gn * 9; for (const [s, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { Gw[o++] = x + rt[0] * r * s + up[0] * r * v; Gw[o++] = y + rt[1] * r * s + up[1] * r * v; Gw[o++] = z + rt[2] * r * s + up[2] * r * v; Gw[o++] = (s + 1) / 2; Gw[o++] = (v + 1) / 2; Gw[o++] = c[0]; Gw[o++] = c[1]; Gw[o++] = c[2]; Gw[o++] = a; } gn += 6; };
    const dyn = lights.map((l) => ({ x: l.x, y: l.y, z: l.z, r: l.r, c: l.c, k: l.t / l.T }));
    if (!real) {
      for (const q of parts) { if (Math.abs(q.x - P.x) + Math.abs(q.z - P.z) < 0.5) continue; let c = q.c; if (!q.lit) { const l = gl.lightAt(q.x, q.z); const f = clamp((l[0] + l[1] + l[2]) * 0.75, 0.32, 1.5); c = [c[0] * f, c[1] * f, c[2] * f]; } if (q.meat) { const m = q.r * 0.62; Q(q.x + rt[0] * m * 0.7, q.y - m * 0.5, q.z + rt[2] * m * 0.7, m * 0.8, [c[0] * 0.5, c[1] * 0.4, c[2] * 0.45]); Q(q.x - rt[0] * m * 0.8, q.y + m * 0.2, q.z - rt[2] * m * 0.8, m * 0.55, [c[0] * 0.75, c[1] * 0.6, c[2] * 0.6]); Q(q.x - fx[0] * 0.01, q.y + m * 0.3, q.z - fx[2] * 0.01, m * 0.62, c); continue; } Q(q.x, q.y, q.z, q.shrink ? q.r * clamp(q.life * 4, 0, 1) : q.r, c); }
      for (const s of shots) { const f = s.kind === 'fire' ? [[1, 0.93, 0.65], [1, 0.55, 0.14]] : s.kind === 'incense' ? [[1, 0.9, 0.6], [0.9, 0.62, 0.2]] : [[1, 0.42, 0.34], [0.72, 0.04, 0.07]]; const w = 1 + 0.15 * Math.sin(t * 40 + s.x * 9); const dir = [fx[0] * 0.02, fx[2] * 0.02]; const m = G.atlas.g['s_' + s.kind]; const k = s.r * 5.2 * w; uv[0] = m.u0; uv[1] = m.v0; uv[2] = m.u1; uv[3] = m.v1; const bq = into('g_things'); bq.n = quad(bq.a, bq.n, s.x, s.y - 0.17 * k, s.z, m.w * k, m.h * k, m.foot * k, NO, Math.sin(t * 22 + s.x) > 0); for (let i = 1; i < 4; i++) Q(s.x - s.vx * i * 0.03 + Math.sin(t * 50 + i) * 0.03, s.y + 0.02 * i, s.z - s.vz * i * 0.03, 0.022 - i * 0.004, f[1]); add(s.x - dir[0], s.y, s.z - dir[1], s.r * 3.6, f[1], s.mine ? 0.7 : 0.34); dyn.push({ x: s.x, y: s.y, z: s.z, r: 2.4, c: [f[1][0] * 0.55, f[1][1] * 0.55, f[1][2] * 0.55], k: 1 }); }
      for (const s of spikes) { if (s.t < 0) { const k = clamp(1 + s.t / 0.85, 0, 1); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + t * 2; Q(s.x + Math.cos(a) * 0.5 * (1.4 - 0.4 * k), 0.03, s.z + Math.sin(a) * 0.5 * (1.4 - 0.4 * k), 0.03, [0.9, 0.08, 0.06]); } add(s.x, 0.05, s.z, 0.8 * k, [0.8, 0.06, 0.04], 0.7); } else { const hgt = Math.sin(clamp(s.t / 0.7, 0, 1) * Math.PI) * 1.15; for (let i = 0; i < 7; i++) { const a = i * 2.4; const x = s.x + Math.cos(a) * 0.055 * i; const z = s.z + Math.sin(a) * 0.055 * i; const H = hgt * (1 - i * 0.09); for (let y = 0; y < 6; y++) Q(x + Math.cos(a) * y * 0.012, (y + 0.5) / 6 * H, z + Math.sin(a) * y * 0.012, 0.06 * (1 - y / 6.4), y > 4 ? [0.85, 0.72, 0.5] : [0.42 + y * 0.04, 0.03, 0.05], H / 11); } } }
      for (const q of glows) { if (Math.abs(q.x - P.x) + Math.abs(q.z - P.z) > 26) continue; const f = 0.85 + 0.15 * Math.sin(t * 11 + q.f) * Math.sin(t * 7.3 + q.f * 2); add(q.x + rt[0] * q.dx, q.y, q.z + rt[2] * q.dx, q.r * f, q.c, 0.5 * f); }
      for (const e of foes) { if (e.st === 'die') continue; if (e.id === 'cirio') add(e.x, 1.05, e.z, 0.55, [0.9, 0.45, 0.14], 0.6 + (e.st === 'atk' ? 0.4 : 0)); if (e.id === 'martir') { add(e.x, 0.66, e.z, 0.3, [1, 0.5, 0.14], 0.6); if (e.awake) dyn.push({ x: e.x, y: 0.6, z: e.z, r: 2, c: [0.7, 0.3, 0.08], k: 1 }); } if (e.F.boss) { add(e.x, 2.1, e.z, 0.9, [0.8, 0.4, 0.15], e.st === 'atk' ? 0.5 : 0.16); dyn.push({ x: P.x * 0.35 + e.x * 0.65, y: 1.6, z: P.z * 0.35 + e.z * 0.65, r: 4.5, c: [0.75, 0.5, 0.32], k: 0.8 }); } }
      for (const i of items) if (!i.small) add(i.x, 0.32, i.z, 0.42, i.id === 'keyr' || i.id === 'heart' || i.id === 'vial' ? [0.7, 0.08, 0.06] : [0.6, 0.38, 0.1], 0.4 + 0.12 * Math.sin(t * 3 + i.bob));
      if (P.flash > 0) { const f = [Math.sin(cam.yaw), Math.cos(cam.yaw)]; const k = P.w === 1 ? 1.5 : 1; add(P.x + f[0] * 0.75 + rt[0] * 0.045, cam.y - 0.1 + Math.tan(cam.pitch) * 0.75, P.z + f[1] * 0.75 + rt[2] * 0.045, (P.w === 2 ? 0.2 : 0.3) * k, [1, 0.7, 0.3], P.w === 2 ? 0.5 : 0.9); }
      // raios de luz dos vitrais
      for (const s of L.shafts || []) { const d = Math.abs(s.x - P.x) + Math.abs(s.z - P.z); if (d > 20 || gn > 6 * 470) continue; const px = -s.nz; const pz = s.nx; for (const [o0, w] of [[0, 0.3], [0.12, 0.2]]) { const a = [s.x + px * -w, 2.75 - o0 * 3, s.z + pz * -w]; const b2 = [s.x + px * w, 2.75 - o0 * 3, s.z + pz * w]; const c = [s.x + s.nx * 2.1 + px * w * 1.6, 0.02, s.z + s.nz * 2.1 + pz * w * 1.6]; const e = [s.x + s.nx * 2.1 - px * w * 1.6, 0.02, s.z + s.nz * 2.1 - pz * w * 1.6]; let o = gn * 9; for (const [v, u, q] of [[a, 0, 0], [b2, 1, 0], [c, 1, 1], [a, 0, 0], [c, 1, 1], [e, 0, 1]]) { Gw[o++] = v[0]; Gw[o++] = v[1]; Gw[o++] = v[2]; Gw[o++] = u; Gw[o++] = q; Gw[o++] = 0.9; Gw[o++] = 0.22; Gw[o++] = 0.14; Gw[o++] = 2.2 + 0.05 * Math.sin(t + s.x); } gn += 6; } }
      // cinza e pó no ar
      for (let i = 0; i < 46; i++) { const s = i * 12.9898; const x = P.x + (((Math.sin(s) * 43758.5 + t * 0.12 * (1 + (i % 3))) % 1 + 1) % 1 - 0.5) * 9; const z = P.z + (((Math.sin(s * 1.7) * 24634.6 + t * 0.07) % 1 + 1) % 1 - 0.5) * 9; const y = ((Math.sin(s * 2.3) * 9631.7 - t * 0.05 * (1 + (i % 4)) * (L.def.music === 2 ? -1.6 : 1)) % 1 + 1) % 1 * 2.4; const X = x | 0; const Z = z | 0; if (L.solidAt(X, Z)) continue; const l = gl.lightAt(x, z); const em = L.def.music === 2 && i % 2; Q(x, y, z, 0.0055, em ? [1, 0.45, 0.12] : [l[0] * 0.5, l[1] * 0.5, l[2] * 0.5]); }
    }
    dyn.sort((p, q) => Math.hypot(p.x - P.x, p.z - P.z) - p.r - (Math.hypot(q.x - P.x, q.z - P.z) - q.r)); const dp = new Float32Array(24); const dc = new Float32Array(18); if (!real) for (let i = 0; i < Math.min(6, dyn.length); i++) { const q = dyn[i]; dp.set([q.x, q.y, q.z, q.r], i * 4); dc.set([q.c[0] * q.k, q.c[1] * q.k, q.c[2] * q.k], i * 3); }
    // arma
    let weapon = null; if (!P.dead && G.scene !== 'end' && G.scene !== 'title') { const lw = gl.low.w; const by = Math.abs(Math.sin(P.bob * 1.5)) * 7 * b; const bx = Math.cos(P.bob * 1.5) * 9 * b; const w = WEAPONS[P.w]; const sw = P.swap > 0 ? Math.sin((P.swap / 0.28) * Math.PI) * 110 : 0; let k = P.kick; let rx = 0; if (P.w === 1 && P.kick > 0 && P.kick < 0.62) { rx = Math.sin((P.kick / 0.62) * Math.PI); k = 0; } const l = gl.lightAt(P.x, P.z); const f = P.flash > 0 ? 0.8 : 0; const tint = real ? [1, 1, 1] : l.map((v) => clamp(0.42 + v * 0.62 + f, 0.4, 1.65)); weapon = { tex: real ? 'w_real' : 'w_' + w.id, x: lw / 2 - 112 + 26 + bx + (real ? 0 : P.sway) - rx * 16, y: -28 - by - sw + k * -w.kick * 0.55 + (real ? 0 : P.swayY) - rx * 26, tint }; if (P.dashT > 0) weapon.y -= 14; }
    const f = L.def.fog; const r = L.roomAt(P.x, P.z);
    gl.frame({ real, time: t, sky: true, fog: real ? (r && r.rc ? [0.012, 0.8, 0.83, 0.86] : [0.012, 0.76, 0.86, 0.93]) : [f[0], ...f[1]], dynP: dp, dynC: dc, batches, decals, decalN: decalN * 6, colors: C, colorN: cn, glows: Gw, glowN: gn, weapon, hurt: clamp(P.hurt + (P.hp < 30 && !P.dead ? 0.22 + 0.12 * Math.sin(t * 5) : 0) + (P.dead ? 0.9 : 0), 0, 1), glitch: g.seq >= 0 ? g.amt : 0, seed: g.seed || 0 });
  }

  // ==================================================================== carregar
  async function load() {
    const jobs = []; const T = gl; const packs = { g: {}, r: {} }; G.atlas = { g: {}, r: {} };
    for (const real of [0, 1]) for (const id in R.ACTORS) { const [w, h] = R.actorDims(id, !!real); const cv = R.canvas(w * R.SHEET_COLS, h * R.SHEET_ROWS); const c = cv.getContext('2d'); R.FRAMES.forEach((f, i) => jobs.push(() => { c.drawImage(R.drawActor(id, i, !!real), (i % R.SHEET_COLS) * w, ((i / R.SHEET_COLS) | 0) * h); if (i === R.FRAMES.length - 1) T.texture((real ? 'r_' : 'g_') + id, cv, { linear: !!real }); })); }
    for (const real of [0, 1]) { const k = real ? 'r' : 'g'; for (const id in R.THINGS) if (R.THINGS[id][k]) jobs.push(() => { packs[k][id] = R.drawThing(id, !!real); }); jobs.push(() => { for (const w of WEAPONS.slice(1)) packs[k][w.id] = real ? packs.r.shells : weaponIcon(w.id); pack(k, packs[k], !!real); }); }
    for (const w of WEAPONS) jobs.push(() => { G.icons = G.icons || {}; const cv = R.drawWeapon(w.id); G.icons[w.id] = cv; T.texture('w_' + w.id, cv); }); jobs.push(() => T.texture('w_real', R.drawWeapon('', true), { linear: true }));
    T.array('wallsG', 128, 384, R.GOTHIC_WALLS.length); T.array('flatsG', 128, 128, R.GOTHIC_FLATS.length); T.array('wallsR', 512, 768, R.REAL_WALLS.length, true); T.array('flatsR', 256, 256, R.REAL_FLATS.length, true);
    R.GOTHIC_WALLS.forEach((n, i) => jobs.push(() => T.layer('wallsG', i, 128, 384, R.paintGothic(n)))); R.GOTHIC_FLATS.forEach((n, i) => jobs.push(() => T.layer('flatsG', i, 128, 128, R.paintGothic(n)))); R.REAL_WALLS.forEach((n, i) => jobs.push(() => T.layer('wallsR', i, 512, 768, R.paintReal(n)))); R.REAL_FLATS.forEach((n, i) => jobs.push(() => T.layer('flatsR', i, 256, 256, R.paintReal(n)))); jobs.push(() => { for (const n of ['wallsG', 'flatsG', 'wallsR', 'flatsR']) T.mips(n); });
    jobs.push(() => { G.decalCv = R.paintDecals(); T.texture('decals', G.decalCv); }); G.masks = {}; for (let h = 0; h < 5; h++) for (const [l, m] of [[0, ''], [-1, ''], [1, ''], [0, 'dor'], [0, 'riso']]) jobs.push(() => { G.masks[h + '|' + l + '|' + m] = R.drawMask(h, l, m); });
    let t0 = performance.now(); for (let i = 0; i < jobs.length; i++) { jobs[i](); if (performance.now() - t0 > 24) { G.load = i / jobs.length; await new Promise((r) => requestAnimationFrame(r)); t0 = performance.now(); } }
    G.load = 1;
  }
  /** Ícone da arma no chão: a mesma escultura vista de lado, pequena. */
  function weaponIcon(id) { const S = R.drawWeapon(id); const cv = R.canvas(92, 70); const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.save(); c.beginPath(); c.moveTo(0, 0); c.lineTo(92, 0); c.lineTo(92, 52); c.lineTo(0, 52); c.fill(); c.restore(); c.clearRect(0, 0, 92, 70); c.translate(46, 35); c.rotate(-0.9); c.drawImage(S, 60, 0, 120, 100, -48, -40, 96, 80); return { cv, w: 92 / 88, h: 70 / 88, foot: 0 }; }
  function pack(k, items2, linear) { const W = linear ? 2048 : 1024; let x = 1; let y = 1; let row = 0; const pos = {}; const done = new Map(); for (const id in items2) { const { cv } = items2[id]; if (done.has(cv)) { pos[id] = done.get(cv); continue; } if (x + cv.width + 2 > W) { x = 1; y += row + 2; row = 0; } pos[id] = [x, y]; done.set(cv, pos[id]); x += cv.width + 2; row = Math.max(row, cv.height); } const H = y + row + 1; const at = R.canvas(W, H); const c = at.getContext('2d'); for (const id in items2) { const i = items2[id]; const [px, py] = pos[id]; c.drawImage(i.cv, px, py); G.atlas[k][id] = { u0: px / W, v0: py / H, u1: (px + i.cv.width) / W, v1: (py + i.cv.height) / H, w: i.w, h: i.h, foot: i.foot, cv: i.cv }; } gl.texture(k + '_things', at, { linear }); }

  // ==================================================================== ciclo
  function demo() { // fundo do menu: passeio lento pela nave
    if (!G.demo) { G.demo = true; const gsave = G.glitch; startLevel(0, newHero()); G.glitch = gsave && gsave.seen ? { t: 0, next: 14, seq: -1, phase: '', seen: 0 } : { t: 0, next: 14, seq: -1, phase: '', seen: 0 }; R.audio.play(0); G.scene = 'title'; }
    const a = G.time * 0.05; P.x = 15.5 + Math.sin(a * 2) * 0.5; P.z = 25 + Math.cos(a) * 5.5; P.yaw = Math.PI + Math.sin(a * 1.7) * 0.35; P.pitch = 0.1 + 0.05 * Math.sin(a * 3); P.dead = 0;
  }
  let lastT = 0;
  function frame(now) {
    const dt = clamp((now - lastT) / 1000, 0.001, 0.05); lastT = now; G.time += dt; gl.resize(); const inp = R.input; inp.playing = G.scene === 'play' && !G.paused; const I = inp.poll(dt); if (I.mute) { G.muted = !G.muted; R.audio.mute(G.muted); }
    G.sceneT = (G.sceneT || 0) + dt;
    if (G.scene === 'title') { demo(); for (const o of L.doors) o.open = o.want; glitchStep(dt); }
    if ((G.scene === 'dead' || G.scene === 'clear') && G.glitch.seq >= 0) glitchStep(dt); // uma falha a meio acaba sempre
    if (G.scene === 'intro' && G.sceneT > 2.7) { G.scene = 'play'; inp.lostLock = false; }
    if (G.scene === 'play') { if (inp.lostLock && G.glitch.seq < 0) { inp.lostLock = false; if (!P.dead && !G.bossEnd) G.paused = true; } if (I.pause && !P.dead && G.glitch.seq < 0) { G.paused = !G.paused; I.back = I.ok = false; if (G.paused) inp.unlock(); else inp.lock(); sfx('menu'); } else if (!G.paused) { if (G.dev && I.glitch) startGlitch(); if (I.clicks.length && !inp.locked && inp.device === 'keys') inp.lock(); step(dt, I); } R.audio.duck(G.paused ? 0.3 : 1); }
    R.hud.update(I, dt); if (gl.world) render(); R.hud.draw(dt); requestAnimationFrame(frame);
  }
  G.resume = () => { G.paused = false; R.input.lostLock = false; R.input.lock(); };
  G.toTitle = () => { G.paused = false; G.demo = false; G.bossEnd = 0; G.scene = 'title'; G.sceneT = 0; R.audio.reality(false); R.audio.duck(1); R.input.unlock(); };
  G.retry = () => { const s = G.souls - G.kills; G.souls = Math.max(0, s); startLevel(G.levelN, G.hero0); R.input.lock(); };
  G.advance = () => { startLevel(G.levelN + 1, G.next); R.input.lock(); };
  G.play = (i) => { G.demo = false; newGame(i); R.input.lock(); };

  R.boot = async () => {
    const cv = document.getElementById('game'); R.hud.init(document.getElementById('hud')); const q = new URLSearchParams(location.search); if (q.has('dev')) G.dev = true;
    try { gl = G.gl = new R.Renderer(cv); } catch (e) { G.scene = 'nogl'; R.hud.draw(0); return; }
    R.input.init(document.getElementById('hud')); const tick = () => { if (G.scene === 'load') { R.hud.draw(0.016); requestAnimationFrame(tick); } }; tick();
    try { await Promise.race([document.fonts.load('24px Jacquard'), new Promise((r) => setTimeout(r, 2500))]); await document.fonts.load('16px Jersey'); } catch (e) { /* sem fontes */ }
    await load(); G.scene = 'title'; demo(); G.demo = true; lastT = performance.now(); requestAnimationFrame(frame);
  };
})(window.ROMARIA);
