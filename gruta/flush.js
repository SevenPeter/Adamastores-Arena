// Autoclismo: o jogo que se abre ao limpar o nível 25 da Gruta. O Dom Folha Dupla roubou-te os poderes
// (Run.stealPower) e tens de lhe limpar os cinco andares, vistos de cima, para os recuperares.
//
// Regras: um golpe mata, a ti e a eles. Morrer não gasta vidas, repete-se só o andar. Com o andar limpo
// volta-se à sanita por onde se entrou e puxa-se o autoclismo.
//
// Aqui está o campo; os andares estão em flush-maps.js e as cenas em flush-film.js.
// Tudo em px do mundo (casas de 48 px); a câmara só entra no desenho.

window.GRUTA_MODES.flush = (kit) => {
  'use strict';

  const { G, W, H, HEROES, ctx, clamp, rnd, pick, held, pressed, sfx, rumble, text, glow, flashAt, burst, popText } = kit;
  const MAPS = window.GRUTA_FLUSH_MAPS;

  // ==================================================================== afinar
  const T = 48; // casa
  const P = 3; // pixel da arte neste modo: uma casa são 16x16
  const TOP = 0;
  const BODY = 13; // meia largura para as paredes
  const SPEED = 4.7;
  const SEE = 580; // até onde veem
  const CONE = 1.05; // meio ângulo de visão (rad)
  const COMBO_T = 170; // passos para juntar mais uma morte ao combo
  const BOSS_HP = 40;

  // Corpo a corpo: reach, arc (meio ângulo), dmg. Armas de fogo: n projéteis, spread, v, life, ammo, noise = até onde se ouve.
  const ARMS = {
    0: { name: 'PUNHOS', melee: true, reach: 46, arc: 1.0, cool: 20, dmg: 0 },
    1: { name: 'DESENTUPIDOR', melee: true, reach: 62, arc: 1.2, cool: 22, dmg: 2 },
    2: { name: 'PIAÇABA', melee: true, reach: 76, arc: 1.35, cool: 28, dmg: 2 },
    3: { name: 'CHINELO DA MÃE', thrown: true, cool: 20, dmg: 2 },
    4: { name: 'DOSEADOR DE SABÃO', n: 1, spread: 0.03, v: 15, life: 70, ammo: 9, cool: 15, dmg: 1, noise: 520, sfx: 'soap', color: '#f9a8d4' },
    5: { name: 'AMBIENTADOR', n: 6, spread: 0.3, v: 13, life: 24, ammo: 5, cool: 40, dmg: 1, noise: 640, sfx: 'spray', color: '#86efac' },
    6: { name: 'SECADOR', n: 1, spread: 0.12, v: 14, life: 60, ammo: 26, cool: 6, dmg: 1, noise: 600, sfx: 'dryer', color: '#fdba74' },
  };
  // react = passos entre ver-te e atacar
  const KINDS = {
    roll: { hp: 1, speed: 3.5, reach: 48, wind: 13, points: 100 },
    napkin: { hp: 1, speed: 2.9, react: 30, points: 150 },
    heavy: { hp: 3, speed: 2.5, reach: 56, wind: 20, points: 300 },
    wipe: { hp: 1, speed: 5.5, reach: 40, wind: 6, points: 150 },
  };
  const FOES = {
    r: ['roll', 1], p: ['roll', 1, true], g: ['napkin', 4], h: ['napkin', 5], m: ['napkin', 6], K: ['heavy', 2], w: ['wipe', 0],
  };
  const SHOUTS = ['ENROLA-O!', 'RASGA-O PELO PICOTADO!', 'OLHA O SEM-PAPEL!', 'SEM FOLHA NÃO ENTRAS!', 'LIMPA-ME ISSO!', 'É ELE! CHEIRA A ELE!', 'ACABOU-SE-TE O ROLO!'];
  const DEATHS = ['LIMPARAM-TE O SARAMPO', 'FICASTE EM PAPA', 'FOSTE COM A ÁGUA', 'NEM DEU PARA O PICOTADO', 'PAPEL MOLHADO', 'SEM PAPEL E SEM DIGNIDADE'];
  const TAUNTS = ['ISTO ERA TEU? QUE GIRO.', 'TENHO MAIS FOLHAS DO QUE TU VIDAS!', 'SOU MACIO MAS SOU MAU!', 'PELO MEU IRMÃO!', 'EXTRA RESISTENTE, OUVISTE?'];
  const GRADES = [[0.85, 'FOLHA TRIPLA PERFUMADA', '#ff4fa3'], [0.6, 'FOLHA DUPLA', '#fde047'], [0.35, 'FOLHA SIMPLES', '#a5f3fc'], [-1, 'LIXA', '#d9a066']];

  const SONG = {
    bpm: 116,
    speed: 1,
    lead: 'A4:1 -:1 E5:1 A4:1 C5:1 -:1 A4:1 G4:1 A4:1 -:1 E5:1 A4:1 G5:1 -:1 E5:1 D5:1 F4:1 -:1 C5:1 F4:1 A4:1 -:1 F4:1 E4:1 ' +
      'G4:1 -:1 D5:1 G4:1 B4:1 -:1 D5:1 G5:1 A4:1 -:1 E5:1 A4:1 C5:1 -:1 A5:1 G5:1 E5:2 -:2 D5:2 C5:2 F4:1 -:1 C5:1 F4:1 A4:1 -:1 C5:1 F5:1 E5:2 G#4:2 B4:2 E5:2',
    bass: 'A1:1 A2:1 A1:1 A2:1 A1:1 A2:1 A1:1 A2:1 A1:1 A2:1 A1:1 A2:1 A1:1 A2:1 G1:1 G2:1 F1:1 F2:1 F1:1 F2:1 F1:1 F2:1 F1:1 F2:1 G1:1 G2:1 G1:1 G2:1 G1:1 G2:1 E1:1 E2:1',
    drums: 'k:1 h:1 h:1 h:1 s:1 h:1 h:1 k:1 k:1 h:1 h:1 h:1 s:1 h:1 k:1 h:1',
  };
  const BOSS_SONG = {
    bpm: 140,
    speed: 1,
    lead: 'D5:1 D5:1 -:1 F5:1 E5:1 D5:1 C#5:2 D5:1 D5:1 -:1 A5:1 G#5:1 F5:1 E5:2 A#4:1 A#4:1 -:1 D5:1 C5:1 A#4:1 A4:2 G4:1 A4:1 A#4:1 C#5:1 E5:2 A5:2',
    bass: 'D2:1 D2:1 D3:1 D2:1 D2:1 D3:1 D2:1 D3:1 D2:1 D2:1 D3:1 D2:1 D2:1 D3:1 D2:1 D3:1 A#1:1 A#1:1 A#2:1 A#1:1 A#1:1 A#2:1 A#1:1 A#2:1 A1:1 A1:1 A2:1 A1:1 A1:1 A2:1 C#2:1 E2:1',
    drums: 'k:1 h:1 k:1 h:1 s:1 h:1 k:1 k:1 k:1 h:1 k:1 h:1 s:1 h:1 s:1 s:1',
  };

  // ==================================================================== estado
  const film = window.GRUTA_FILM(kit);
  let S = {}; // a visita toda: andar, pontos, mortes
  let L = null; // o andar

  const map = () => MAPS[S.i];
  const run = () => G.run;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)); // menor volta de a até b
  const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

  function enter() {
    G.player = { inv: 0, star: 0, dead: false, x: 0, y: 0 };
    run().stealPower();
    S = { i: 0, state: 'film', t: 0, score: 0, deaths: 0, time: 0, result: null };
    loadFloor(0);
    film.start('opening', () => card(0));
  }
  function exit() {
    film.stop();
    kit.music.stop();
  }
  /** Ecrã preto antes de cada andar (e a nota do anterior, se houver). */
  function card(i) {
    S.i = i;
    S.falls = 0; // mortes neste andar
    S.state = 'card';
    S.t = 0;
    G.film = true;
    loadFloor(i);
  }
  function play() {
    S.state = 'play';
    S.t = 0;
    S.result = null;
    G.film = false;
    kit.music.play(L.boss ? BOSS_SONG : SONG);
  }

  // ==================================================================== o andar
  const SOLID = { '#': 1, G: 1, t: 1, s: 1, b: 1 }; // não se passa
  const at = (cx, cy) => (cy < 0 || cy >= L.h || cx < 0 || cx >= L.w ? '#' : L.grid[cy][cx]);
  const doorAt = (cx, cy) => L.doors.find((d) => d.cx === cx && d.cy === cy);
  const blocks = (cx, cy) => { const c = at(cx, cy); return !!SOLID[c] || (c === 'D' && !doorAt(cx, cy).open); };
  const opaque = (cx, cy) => { const c = at(cx, cy); return c === '#' || (c === 'D' && !doorAt(cx, cy).open); };
  const cell = (v) => Math.floor(v / T);

  function loadFloor(i, bossHp = BOSS_HP) {
    const rows = MAPS[i].map.trim().split('\n');
    L = {
      i, w: rows[0].length, h: rows.length, grid: rows.map((r) => [...r]), doors: [], foes: [], guns: [], shots: [], bits: [], swings: [],
      exit: null, boss: null, score: 0, time: 0, combo: 0, comboT: 0, best: 0, clear: false, total: 0, flow: null, flowT: 0, pads: [], shoutT: 0, hint: i === 0 ? 700 : 0,
    };
    const p = { x: 0, y: 0, a: -Math.PI / 2, walk: 0, gun: 0, ammo: 0, cool: 0, wait: true, vx: 0, vy: 0, kick: 0 };
    L.me = p;
    for (let cy = 0; cy < L.h; cy++) {
      for (let cx = 0; cx < L.w; cx++) {
        const ch = L.grid[cy][cx];
        const x = (cx + 0.5) * T;
        const y = (cy + 0.5) * T;
        if (ch === 'D') L.doors.push({ cx, cy, x, y, open: false, swing: 0, dir: 1, across: at(cx - 1, cy) === '#' || at(cx + 1, cy) === '#' });
        if (ch === 'S') { L.exit = { x, y }; p.x = x; p.y = y; }
        if (ch === 'Z') L.boss = { x, y, a: Math.PI / 2, hp: bossHp, max: BOSS_HP, state: 'enter', t: 100, hitT: 0, lanes: [], last: '', walk: 0 };
        if (FOES[ch]) addFoe(FOES[ch], x, y);
        if (/[1-6]/.test(ch)) {
          L.guns.push(newGun(+ch, x, y));
          L.pads.push({ id: +ch, x, y, t: 0 });
        }
        if (/[^#GDtsb]/.test(ch)) L.grid[cy][cx] = '.';
      }
    }
    L.total = L.foes.length;
    G.player.dead = false;
    G.parts = [];
    G.texts = [];
    G.flashes = [];
    paintFloor();
    snapCam();
  }
  const newGun = (id, x, y, ammo = ARMS[id].ammo || 0) => ({ id, x, y, a: rnd(0, 6), ammo });
  function addFoe([kind, gun, patrol], x, y) {
    const k = KINDS[kind];
    L.foes.push({ kind, gun, patrol: !!patrol, x, y, a: pick([0, 1, 2, 3]) * (Math.PI / 2), hp: k.hp, state: patrol ? 'patrol' : 'idle', t: rnd(60, 200), react: k.react || 0, cool: 0, wind: 0, down: 0, lost: 0, walk: rnd(0, 4), hitT: 0, dead: false });
  }

  /** Percorre a linha de a até b em passos pequenos; stop(cx, cy) diz se a casa a corta. */
  function clearLine(a, b, stop) {
    const n = Math.ceil(dist(a, b) / 10);
    for (let i = 1; i < n; i++) if (stop(cell(a.x + ((b.x - a.x) * i) / n), cell(a.y + ((b.y - a.y) * i) / n))) return false;
    return true;
  }
  const sees = (a, b) => clearLine(a, b, opaque);
  const canWalk = (a, b) => { // com a largura do corpo
    const q = angle(a, b) + Math.PI / 2;
    const dx = Math.cos(q) * BODY;
    const dy = Math.sin(q) * BODY;
    return [1, -1].every((s) => clearLine({ x: a.x + dx * s, y: a.y + dy * s }, { x: b.x + dx * s, y: b.y + dy * s }, blocks));
  };

  /** Anda (dx, dy), um eixo de cada vez, sem entrar em paredes. Devolve true se bateu. */
  function slide(o, dx, dy, r = BODY) {
    let hit = false;
    const free = (x, y) => ![[-r, -r], [r, -r], [-r, r], [r, r]].some(([a, b]) => blocks(cell(x + a), cell(y + b)));
    if (free(o.x + dx, o.y)) o.x += dx; else hit = true;
    if (free(o.x, o.y + dy)) o.y += dy; else hit = true;
    return hit;
  }
  /** Portas: abrem-se ao tocar. Se fores tu, quem estiver do outro lado leva com ela. */
  function pushDoors(o, mine) {
    for (const d of L.doors) {
      if (d.open || Math.abs(o.x - d.x) > 44 || Math.abs(o.y - d.y) > 44 || (d.across ? Math.abs(o.x - d.x) > 26 : Math.abs(o.y - d.y) > 26)) continue;
      d.open = true;
      d.dir = d.across ? Math.sign(d.y - o.y) || 1 : Math.sign(d.x - o.x) || 1;
      L.flowT = 0;
      sfx('door');
      if (!mine) continue;
      const front = d.across ? { x: d.x, y: d.y + d.dir * 40 } : { x: d.x + d.dir * 40, y: d.y };
      for (const f of L.foes) {
        if (f.down || f.kind === 'heavy' || dist(f, front) > 46) continue;
        knock(f, 170);
        L.score += 50;
        popText(f.x, f.y - 30, 'PORTADA! +50', '#fde047');
      }
    }
  }

  /** Distância em casas até ao jogador, para eles darem a volta às paredes (as portas fechadas contam como passagem). */
  function buildFlow() {
    const d = new Int16Array(L.w * L.h).fill(-1);
    const q = [cell(L.me.y) * L.w + cell(L.me.x)];
    d[q[0]] = 0;
    for (let k = 0; k < q.length; k++) {
      const c = q[k];
      for (const n of [c - 1, c + 1, c - L.w, c + L.w]) {
        if (n < 0 || n >= d.length || d[n] >= 0 || SOLID[at(n % L.w, Math.floor(n / L.w))]) continue;
        d[n] = d[c] + 1;
        q.push(n);
      }
    }
    L.flow = d;
  }
  function flowStep(f) {
    const c = cell(f.y) * L.w + cell(f.x);
    let best = c;
    for (const n of [c - 1, c + 1, c - L.w, c + L.w]) if (L.flow[n] >= 0 && (L.flow[best] < 0 || L.flow[n] < L.flow[best])) best = n;
    return { x: (best % L.w + 0.5) * T, y: (Math.floor(best / L.w) + 0.5) * T };
  }

  // ==================================================================== jogador
  /** Para onde se aponta e se há ataque. Rato, analógico direito, joystick tátil ou setas. */
  function aimInput() {
    const p = L.me;
    const mouse = kit.mouse;
    const v = kit.vec('fire');
    if (v) S.mouse = false;
    else if (mouse.t > (S.mouseT || 0)) S.mouse = true;
    S.mouseT = mouse.t;
    if (v) return { a: Math.atan2(v[1], v[0]), hit: held('gf') || !kit.padAim() };
    if (S.mouse && !kit.isTouch()) return { a: Math.atan2(mouse.y - (p.y - cam.y), mouse.x - (p.x - cam.x)), hit: mouse.left || held('gf') };
    const m = kit.vec('move');
    return { a: m ? Math.atan2(m[1], m[0]) : p.a, hit: held('gf') };
  }
  function stepMe() {
    const p = L.me;
    const m = kit.vec('move');
    const aim = aimInput();
    p.vx = m ? m[0] * SPEED : p.vx * 0.6;
    p.vy = m ? m[1] * SPEED : p.vy * 0.6;
    pushDoors({ x: p.x + p.vx * 3, y: p.y + p.vy * 3 }, true);
    slide(p, p.vx, p.vy);
    if (m) p.walk += 0.22;
    p.a += turn(p.a, aim.a) * 0.45;
    if (p.cool > 0) p.cool--;
    if (p.kick > 0) p.kick--;

    const grab = pressed('grab') || (kit.mouse.right && !S.right);
    S.right = kit.mouse.right;
    const near = L.guns.filter((g) => dist(g, p) < 40).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (near && (!p.gun || grab)) {
      L.guns.splice(L.guns.indexOf(near), 1);
      if (p.gun) L.guns.push(newGun(p.gun, p.x, p.y, p.ammo));
      p.gun = near.id;
      p.ammo = near.ammo;
      if (p.gun === 3) p.wait = aim.hit; // para o chinelo não sair logo disparado
      sfx('catch');
    } else if (grab && p.gun) toss(aim.a);

    if (!aim.hit) { p.wait = false; return; }
    if (p.cool > 0 || p.wait) return;
    const w = ARMS[p.gun];
    if (w.thrown || (w.ammo && p.ammo <= 0)) { toss(aim.a); return; }
    p.cool = w.cool;
    p.kick = 6;
    if (w.melee) swing(aim.a, w);
    else {
      p.ammo--;
      shoot(p, p.gun, aim.a, true);
      if (!p.ammo) { p.wait = true; popText(p.x, p.y - 40, 'VAZIO: ATIRA-O!', '#fda4af'); }
    }
  }
  function toss(a) {
    const p = L.me;
    L.shots.push({ x: p.x, y: p.y, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, a, spin: 0, life: 44, mine: true, gun: p.gun, ammo: p.ammo, dmg: ARMS[p.gun].dmg, hit: new Set(), hops: p.gun === 3 ? 3 : 0 });
    p.gun = 0;
    p.ammo = 0;
    p.cool = 14;
    p.wait = true;
    p.kick = 6;
    sfx('swing');
  }
  function swing(a, w) {
    const p = L.me;
    L.swings.push({ a, t: 9, reach: w.reach });
    sfx('swing');
    const inArc = (o, r = 0) => dist(o, p) - r < w.reach + 10 && (Math.abs(turn(a, angle(p, o))) < w.arc || dist(o, p) - r < 20) && sees(p, o);
    for (const f of L.foes) {
      if (!inArc(f)) continue;
      if (f.down) { hurt(f, 9, angle(p, f)); continue; } // no chão acaba-se com ele de qualquer maneira
      if (w.dmg) hurt(f, w.dmg, angle(p, f));
      else if (f.kind === 'heavy') { popText(f.x, f.y - 34, 'NEM SENTI', '#93c5fd'); f.state = 'chase'; sfx('clink'); } else knock(f, 150);
    }
    for (const s of L.shots) if (!s.mine && dist(s, p) < w.reach && Math.abs(turn(a, angle(p, s))) < w.arc) { s.dead = true; sfx('clink'); }
    if (L.boss && inArc(L.boss, bossR())) hurtBoss(w.dmg ? 3 : 1, L.boss.x, L.boss.y);
  }
  function shoot(o, id, a, mine) {
    const w = ARMS[id];
    const x = o.x + Math.cos(a) * 24;
    const y = o.y + Math.sin(a) * 24;
    const v = mine ? w.v : 9.5;
    for (let i = 0; i < w.n; i++) {
      const b = a + (mine ? rnd(-w.spread, w.spread) : w.n > 1 ? (i - (w.n - 1) / 2) * 0.12 : rnd(-0.06, 0.06));
      L.shots.push({ x, y, vx: Math.cos(b) * v, vy: Math.sin(b) * v, life: mine ? w.life : 80, mine, dmg: w.dmg, color: w.color });
    }
    flashAt(x, y, w.color, 110, 6);
    sfx(w.sfx);
    if (!mine) return;
    G.shake = Math.max(G.shake, id === 5 ? 9 : 4);
    rumble(0.25, 60);
    for (const f of L.foes) if (!f.down && f.state !== 'chase' && dist(f, o) < w.noise) alert(f);
  }

  function die() {
    if (G.player.dead || S.state !== 'play' || L.leaving) return;
    G.player.dead = true;
    S.state = 'dead';
    S.t = 0;
    S.deaths++;
    S.falls++;
    S.line = pick(DEATHS);
    const p = L.me;
    const c = run().look().color;
    G.shake = 20;
    sfx('die');
    rumble(1, 300);
    burst(p.x, p.y, [c, '#f8fafc', '#ff4fa3'], 34, 7);
    flashAt(p.x, p.y, c, 260, 12);
    stain(p.x, p.y, c, 26, 34);
  }

  // ==================================================================== inimigos
  function alert(f) {
    if (f.state === 'chase') { f.lost = 0; return; }
    f.state = 'chase';
    f.lost = 0;
    f.react = KINDS[f.kind].react || 0;
    f.bang = 24;
    if (L.shoutT <= 0 && Math.random() < 0.6) { L.shoutT = 260; L.shout = { f, str: pick(SHOUTS), t: 100 }; }
  }
  function knock(f, t) {
    f.down = t;
    f.wind = 0;
    f.state = 'chase';
    f.lost = 0;
    sfx('thud');
    burst(f.x, f.y, ['#ffffff', '#fde047'], 8, 3);
    if (f.gun) { L.guns.push(newGun(f.gun, f.x + rnd(-14, 14), f.y + rnd(-14, 14))); f.gun = 0; }
  }
  function hurt(f, dmg, a) {
    if (f.dead) return;
    f.hp -= dmg;
    if (f.hp > 0) {
      f.hitT = 8;
      f.wind = 0;
      f.cool = 36; // dá tempo para o segundo golpe
      slide(f, Math.cos(a) * 16, Math.sin(a) * 16);
      alert(f);
      sfx('thud');
      shred(f.x, f.y, a, 6);
      return;
    }
    f.dead = true;
    L.combo = L.comboT > 0 ? L.combo + 1 : 1;
    L.comboT = COMBO_T;
    L.best = Math.max(L.best, L.combo);
    const n = KINDS[f.kind].points * L.combo;
    L.score += n;
    popText(f.x, f.y - 26, L.combo > 1 ? `${n}  ×${L.combo}` : String(n), L.combo > 2 ? '#ff4fa3' : '#fde047');
    if (f.gun) L.guns.push(newGun(f.gun, f.x, f.y));
    shred(f.x, f.y, a, f.kind === 'heavy' ? 40 : 24);
    stamp(f, a);
    G.shake = Math.max(G.shake, 7);
    sfx('rip');
    sfx(f.kind === 'heavy' ? 'popBig' : 'pop');
    rumble(0.35, 70);
  }

  function stepFoe(f) {
    const k = KINDS[f.kind];
    const p = L.me;
    if (f.hitT > 0) f.hitT--;
    if (f.bang > 0) f.bang--;
    if (f.cool > 0) f.cool--;
    if (f.down > 0) {
      if (--f.down <= 0) { // levanta-se e apanha o que houver à mão
        const g = L.guns.find((q) => dist(q, f) < 60 && q.id !== 3);
        if (g && f.kind !== 'wipe') { L.guns.splice(L.guns.indexOf(g), 1); f.gun = g.id; }
      }
      return;
    }
    const d = dist(f, p);
    const los = d < SEE && sees(f, p);
    if (f.state !== 'chase') {
      if (los && (Math.abs(turn(f.a, angle(f, p))) < CONE || d < 60)) { alert(f); return; }
      if (f.state === 'patrol') {
        const sp = 1.5;
        f.walk += 0.1;
        if (slide(f, Math.cos(f.a) * sp, Math.sin(f.a) * sp, 18)) { f.a += Math.PI / 2; f.x = (cell(f.x) + 0.5) * T; f.y = (cell(f.y) + 0.5) * T; }
      } else if (--f.t <= 0) { f.t = rnd(90, 240); f.goalA = f.a + pick([-1, 1]) * Math.PI / 2; }
      if (f.goalA !== undefined) f.a += clamp(turn(f.a, f.goalA), -0.06, 0.06);
      return;
    }
    // --- atrás de ti
    f.lost = los ? 0 : f.lost + 1;
    if (f.lost > 420) { f.state = 'idle'; f.t = 60; return; }
    const gun = f.gun && !ARMS[f.gun].melee && !ARMS[f.gun].thrown ? f.gun : 0;
    if (los) f.a += clamp(turn(f.a, angle(f, p)), -0.16, 0.16);
    if (gun && los && d < 500) {
      if (f.react > 0) { f.react--; return; }
      if (f.cool <= 0 && Math.abs(turn(f.a, angle(f, p))) < 0.12) { shoot(f, gun, f.a, false); f.cool = gun === 6 ? 13 : gun === 5 ? 70 : 46; }
      if (d > 220) walkTo(f, p, k.speed * 0.5, los);
      return;
    }
    if (!los) f.react = Math.min(k.react || 0, f.react + 1);
    const reach = k.reach || 46;
    if (f.wind > 0) {
      if (--f.wind > 0) return;
      f.cool = 26;
      f.swingT = 8;
      sfx('swing');
      if (d < reach + 12 && los) die();
      return;
    }
    if (f.swingT > 0) f.swingT--;
    if (los && d < reach) { if (f.cool <= 0) f.wind = k.wind || 13; return; }
    walkTo(f, p, k.speed, los);
  }
  function walkTo(f, p, sp, los) {
    const g = los && canWalk(f, p) ? p : flowStep(f);
    const a = angle(f, g);
    if (!los) f.a += clamp(turn(f.a, a), -0.2, 0.2);
    pushDoors({ x: f.x + Math.cos(a) * 14, y: f.y + Math.sin(a) * 14 }, false);
    const v = Math.min(sp, dist(f, g) || 0);
    let dx = Math.cos(a) * v;
    let dy = Math.sin(a) * v;
    for (const o of L.foes) { // não andam uns em cima dos outros
      const q = dist(o, f);
      if (o !== f && !o.down && q < 30 && q > 0) { dx += ((f.x - o.x) / q) * 1.2; dy += ((f.y - o.y) / q) * 1.2; }
    }
    slide(f, dx, dy);
    f.walk += 0.05 * sp;
  }

  // ==================================================================== tiros
  function stepShot(s) {
    if (s.gun) s.spin += 0.5;
    if (--s.life <= 0) { land(s); return; }
    for (let i = 0; i < 2 && !s.dead; i++) {
      const nx = s.x + s.vx / 2;
      const ny = s.y + s.vy / 2;
      const c = at(cell(nx), cell(ny));
      if (opaque(cell(nx), cell(ny)) || (s.gun && c === 'G')) {
        burst(s.x, s.y, [s.color || '#ffffff', '#ffffff'], 4, 2);
        land(s);
        return;
      }
      s.x = nx;
      s.y = ny;
      if (!s.mine) { if (dist(s, L.me) < 16) { s.dead = true; die(); } continue; }
      for (const f of L.foes) {
        if (s.dead) return;
        if (f.dead || f.down || (s.hit && s.hit.has(f)) || dist(s, f) > (f.kind === 'heavy' ? 28 : 21)) continue;
        const a = Math.atan2(s.vy, s.vx);
        if (!s.gun) { s.dead = true; hurt(f, s.dmg, a); continue; }
        s.hit.add(f);
        if (s.hops) { hurt(f, 2, a); if (!rebound(s)) { land(s); return; } continue; }
        if (f.kind === 'heavy') hurt(f, 1, a); else knock(f, 170);
        land(s);
        return;
      }
      if (L.boss && !s.dead && dist(s, L.boss) < bossR() + 6 && L.boss.state !== 'dying') {
        hurtBoss(s.gun ? 2 : s.dmg, s.x, s.y);
        land(s);
        return;
      }
    }
  }
  /** O chinelo da mãe acerta em todos: salta para o mais perto que consiga ver. */
  function rebound(s) {
    if (--s.hops <= 0) return false;
    const tg = L.foes.filter((f) => !f.dead && !s.hit.has(f) && dist(f, s) < 420 && sees(s, f)).sort((a, b) => dist(a, s) - dist(b, s))[0];
    if (!tg) return false;
    const a = angle(s, tg);
    s.vx = Math.cos(a) * 14;
    s.vy = Math.sin(a) * 14;
    s.life = 44;
    sfx('clink');
    return true;
  }
  /** Uma arma atirada cai no chão; um tiro desaparece. */
  function land(s) {
    s.dead = true;
    if (s.gun) { L.guns.push(newGun(s.gun, s.x, s.y, s.ammo)); sfx('clink'); }
  }

  // ==================================================================== o Dom
  // Persegue-te devagar e escolhe um ataque: leque com os poderes que te roubou, tiras de papel pelo chão ou
  // rebolar (não leva dano, mas quando para fica tonto). A cada golpe gasta papel e fica mais pequeno.
  const bossR = () => 24 + 34 * (L.boss.hp / L.boss.max);
  function hurtBoss(dmg, x, y) {
    const b = L.boss;
    if (b.state === 'enter' || b.state === 'roll' || b.state === 'dying') { sfx('clink'); burst(x, y, ['#ffffff'], 4, 2); return; }
    b.hp = Math.max(0, b.hp - dmg * (b.state === 'dizzy' ? 1.5 : 1));
    b.hitT = 6;
    shred(x, y, rnd(0, 6), 10);
    sfx('rip');
    if (b.hp > 0) return;
    b.state = 'dying';
    b.t = 130;
    b.lanes = [];
    L.shots = [];
    L.foes.forEach((f) => { f.gun = 0; f.dead = true; shred(f.x, f.y, 0, 16); });
    L.score += 3000;
    popText(b.x, b.y - 70, '+3000', '#ff4fa3');
    kit.music.stop();
    sfx('roar');
    G.flash = 10;
  }
  function stepBoss() {
    const b = L.boss;
    const p = L.me;
    const mad = b.hp <= b.max / 2;
    if (b.hitT > 0) b.hitT--;
    b.t--;
    const me = angle(b, p);
    if (b.state === 'dying') {
      G.shake = 8;
      if (b.t % 5 === 0) { shred(b.x + rnd(-30, 30), b.y + rnd(-30, 30), rnd(0, 6), 14); sfx('rip'); }
      if (b.t <= 0) win();
      return;
    }
    if (b.state !== 'roll') b.a += clamp(turn(b.a, me), -0.08, 0.08);
    if (b.state === 'enter' || b.state === 'dizzy') { if (b.t <= 0) { b.state = 'walk'; b.t = 60; } } else if (b.state === 'walk') {
      b.walk += 0.1;
      slide(b, Math.cos(me) * (mad ? 2 : 1.4), Math.sin(me) * (mad ? 2 : 1.4), 22);
      if (b.t <= 0) {
        b.last = pick(['fan', 'strip', 'roll', 'call'].filter((q) => q !== b.last && (q !== 'call' || L.foes.length < 2)));
        b.state = b.last;
        b.fired = false;
        b.t = { fan: mad ? 100 : 76, strip: 76, roll: 260, call: 40 }[b.state];
        if (b.state === 'strip') {
          const n = mad ? 5 : 3;
          b.lanes = Array.from({ length: n }, (_, i) => me + (i - (n - 1) / 2) * (mad ? 0.5 : 0.4));
        }
        if (Math.random() < 0.5) L.shout = { f: b, str: pick(TAUNTS), t: 110 };
      }
    } else if (b.state === 'fan') {
      if (b.t % 25 === 0 && b.t <= 50 + (mad ? 25 : 0)) {
        const n = mad ? 9 : 7;
        const off = (b.t / 25) % 2 ? 0.1 : 0;
        const col = run().look().color;
        for (let i = 0; i < n; i++) { const a = me + (i - (n - 1) / 2) * 0.24 + off; L.shots.push({ x: b.x + Math.cos(a) * bossR(), y: b.y + Math.sin(a) * bossR(), vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, life: 200, mine: false, color: col }); }
        sfx('shotgun');
      }
      if (b.t <= 0) { b.state = 'walk'; b.t = mad ? 45 : 70; }
    } else if (b.state === 'strip') {
      if (b.t === 26) { sfx('rip'); G.shake = 10; }
      if (b.t < 26 && b.t > 4) for (const a of b.lanes) if (laneHits(a, p)) die();
      if (b.t <= 0) { b.lanes = []; b.state = 'walk'; b.t = mad ? 45 : 70; }
    } else if (b.state === 'call') {
      if (b.t <= 0) {
        for (const x of [2.5 * T, (L.w - 2.5) * T]) if (dist({ x, y: 2.5 * T }, p) > 160) { addFoe([mad ? 'wipe' : 'roll', mad ? 0 : 1], x, 2.5 * T); alert(L.foes[L.foes.length - 1]); flashAt(x, 2.5 * T, '#ff4fa3', 160, 12); }
        sfx('portal');
        b.state = 'walk';
        b.t = 80;
      }
    } else if (b.state === 'roll') { // 45 passos a apontar e depois rebola até bater em 3 paredes
      if (b.t > 215) { b.dir = me; b.a = me; b.left = mad ? 5 : 3; } else {
        const v = mad ? 12 : 10;
        b.walk += 0.6;
        const x0 = b.x;
        const y0 = b.y;
        if (slide(b, Math.cos(b.dir) * v, Math.sin(b.dir) * v, 30)) {
          const vx = Math.cos(b.dir) * (Math.abs(b.x - x0) < 0.01 ? -1 : 1);
          const vy = Math.sin(b.dir) * (Math.abs(b.y - y0) < 0.01 ? -1 : 1);
          b.dir = Math.atan2(vy, vx);
          G.shake = 12;
          sfx('popBig');
          shred(b.x, b.y, b.dir, 8);
          if (--b.left <= 0) b.t = 0;
        }
      }
      if (b.t <= 0) { b.state = 'dizzy'; b.t = 130; popText(b.x, b.y - 70, 'ESTÁ TONTO!', '#fde047'); }
    }
    if (b.state !== 'dizzy' && b.state !== 'enter' && dist(b, p) < bossR() + 10) die();
    for (const q of L.pads) { // as armas voltam a aparecer
      if (L.guns.some((g) => dist(g, q) < 60)) { q.t = 0; continue; }
      if (++q.t > 420) { q.t = 0; L.guns.push(newGun(q.id, q.x, q.y)); flashAt(q.x, q.y, '#a5f3fc', 120, 10); }
    }
  }
  const laneLen = 900;
  function laneHits(a, o) {
    const dx = o.x - L.boss.x;
    const dy = o.y - L.boss.y;
    const u = dx * Math.cos(a) + dy * Math.sin(a);
    return u > 0 && u < laneLen && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) < 28;
  }

  // ==================================================================== passo
  function step() {
    S.t++;
    kit.tickScreen();
    if (film.on()) { film.step(); return; }
    const go = S.t > 25 && (pressed('ok') || kit.clicks.length > 0);
    if (S.state === 'card') { if (go) { sfx('door'); play(); } return; }
    stepBits();
    if (S.state === 'dead') {
      L.foes.forEach((f) => { if (f.swingT > 0) f.swingT--; });
      if (S.t > 18 && (go || pressed('gf') || pressed('grab') || kit.clicks.length || (kit.vec('fire') && S.t > 40))) {
        loadFloor(S.i, L.boss && L.boss.hp <= BOSS_HP / 2 ? BOSS_HP / 2 : BOSS_HP); // a meio da luta fica guardado
        S.state = 'play';
        S.t = 0;
      }
      return;
    }
    // --- a jogar
    if (L.leaving) { stepLeave(); return; }
    L.time++;
    if (L.hint > 0) L.hint--;
    if (L.comboT > 0) L.comboT--;
    if (L.shoutT > 0) L.shoutT--;
    if (L.shout && (--L.shout.t <= 0 || L.shout.f.dead || L.shout.f.down)) L.shout = null;
    if (--L.flowT <= 0) { L.flowT = 12; buildFlow(); }
    stepMe();
    for (const d of L.doors) if (d.open && d.swing < 1) d.swing = Math.min(1, d.swing + 0.14);
    L.foes.forEach(stepFoe);
    if (L.boss) stepBoss();
    if (film.on() || S.state === 'film') return;
    L.shots.forEach(stepShot);
    for (const w of L.swings) w.t--;
    for (const k of ['shots', 'foes']) L[k] = L[k].filter((o) => !o.dead);
    L.swings = L.swings.filter((w) => w.t > 0);
    moveCam();
    if (L.boss || S.state !== 'play') return;
    if (!L.foes.length && !L.clear) {
      L.clear = true;
      kit.music.stop();
      sfx('level');
    }
    if (L.clear && dist(L.me, L.exit) < 34) { L.leaving = 80; sfx('flush'); }
  }
  /** Puxa-se o autoclismo e lá vai ele, às voltas. */
  function stepLeave() {
    const p = L.me;
    p.x += (L.exit.x - p.x) * 0.2;
    p.y += (L.exit.y - p.y) * 0.2;
    p.a += 0.45;
    moveCam();
    if (--L.leaving > 0) return;
    finishFloor();
    card(S.i + 1);
  }
  function finishFloor() {
    const par = (L.boss ? 100 : L.total * 4 + 15) * 60;
    const bonus = Math.max(0, Math.round((par - L.time) / 60)) * 20;
    const got = L.score + bonus;
    // nota: metade pelo combo, metade pela rapidez, e cada morte neste andar tira um bocado
    const mark = Math.min(1, L.best / Math.max(1, L.total * 0.8)) * 0.5 + clamp(1.4 - L.time / par, 0, 1) * 0.5 - S.falls * 0.07;
    S.score += got;
    S.time += L.time;
    S.result = { name: map().name, time: L.time, best: L.best, bonus, got, grade: GRADES.find((g) => mark >= g[0]) };
    kit.addScore(got, L.me.x, L.me.y - 40);
    G.texts = [];
  }
  function win() {
    finishFloor();
    S.state = 'film';
    film.start('ending', () => {
      run().returnPower();
      kit.later(() => kit.endFlush(S.score));
      S.state = 'over';
    });
  }

  // ==================================================================== papel rasgado
  function shred(x, y, a, n) {
    for (let i = 0; i < n; i++) {
      const b = a + rnd(-1.1, 1.1);
      const v = rnd(1, 7);
      L.bits.push({ x, y, vx: Math.cos(b) * v, vy: Math.sin(b) * v, t: rnd(14, 34), w: pick([1, 2, 2, 3]), h: pick([1, 1, 2]), color: pick(['#ffffff', '#f1f5f9', '#cbd5e1', map().neon]) });
    }
  }
  /** Os bocados voam e depois ficam no chão até ao fim do andar. */
  function stepBits() {
    for (const b of L.bits) {
      if (opaque(cell(b.x + b.vx), cell(b.y + b.vy))) { b.vx = b.vy = 0; }
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.9;
      b.vy *= 0.9;
      if (--b.t <= 0) { dg.fillStyle = b.color; dg.fillRect(Math.round(b.x / P), Math.round(b.y / P), b.w, b.h); }
    }
    L.bits = L.bits.filter((b) => b.t > 0);
  }
  function stain(x, y, color, r, n) {
    dg.fillStyle = color;
    for (let i = 0; i < n; i++) { const a = rnd(0, 7); const d = rnd(0, r); dg.fillRect(Math.round((x + Math.cos(a) * d) / P), Math.round((y + Math.sin(a) * d) / P), pick([1, 2, 3]), pick([1, 2])); }
  }
  /** O que sobra de um inimigo: o cartão e uma tira desenrolada. */
  function stamp(f, a) {
    const x = Math.round(f.x / P);
    const y = Math.round(f.y / P);
    dg.fillStyle = f.kind === 'wipe' ? '#99f6e4' : '#f8fafc';
    const n = f.kind === 'heavy' ? 30 : 18;
    for (let i = 0; i < n; i++) dg.fillRect(Math.round(x + Math.cos(a) * i + Math.sin(i * 0.5) * 2) - 2, Math.round(y + Math.sin(a) * i + Math.cos(i * 0.4) * 2) - 2, 4, 4);
    if (f.kind === 'napkin' || f.kind === 'wipe') return;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const d = Math.hypot(i, j); if (d < 4.3) { dg.fillStyle = d < 1.6 ? '#3b2a1c' : d < 3 ? '#b98a5a' : '#e2e8f0'; dg.fillRect(x + i, y + j, 1, 1); } }
  }

  // ==================================================================== câmara
  const cam = { x: 0, y: 0 };
  function camGoal() {
    const p = L.me;
    const lead = S.mouse && !kit.isTouch() ? { x: (kit.mouse.x - W / 2) * 0.25, y: (kit.mouse.y - H / 2) * 0.25 } : { x: Math.cos(p.a) * 70, y: Math.sin(p.a) * 50 };
    const fit = (v, size, view) => (size <= view ? (size - view) / 2 : clamp(v, -40, size - view + 40));
    return { x: fit(p.x + lead.x - W / 2, L.w * T, W), y: fit(p.y + lead.y - H / 2, L.h * T, H) - TOP };
  }
  function snapCam() { Object.assign(cam, camGoal()); }
  function moveCam() {
    const g = camGoal();
    cam.x += (g.x - cam.x) * 0.1;
    cam.y += (g.y - cam.y) * 0.1;
  }

  // ==================================================================== desenho: chão e paredes
  const floorCv = document.createElement('canvas');
  const decal = document.createElement('canvas');
  let dg = decal.getContext('2d');
  /** Pinta o andar uma vez (16 pixels por casa); as divisões, separadas por paredes e portas, têm cores diferentes. */
  function paintFloor() {
    const m = MAPS[L.i];
    for (const c of [floorCv, decal]) { c.width = L.w * 16; c.height = L.h * 16; }
    dg = decal.getContext('2d');
    const g = floorCv.getContext('2d');
    const room = {};
    let rooms = 0;
    const inside = (x, y) => x >= 0 && y >= 0 && x < L.w && y < L.h && at(x, y) !== '#' && at(x, y) !== 'G';
    for (let y = 0; y < L.h; y++) {
      for (let x = 0; x < L.w; x++) {
        if (!inside(x, y) || at(x, y) === 'D' || room[[x, y]] !== undefined) continue;
        const q = [[x, y]];
        room[[x, y]] = rooms;
        while (q.length) {
          const [a, b] = q.pop();
          for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) if (inside(c, d) && at(c, d) !== 'D' && room[[c, d]] === undefined) { room[[c, d]] = rooms; q.push([c, d]); }
        }
        rooms++;
      }
    }
    const R = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const wall = (x, y) => { const c = at(x, y); return c === '#'; };
    for (let y = 0; y < L.h; y++) {
      for (let x = 0; x < L.w; x++) {
        const c = at(x, y);
        const X = x * 16;
        const Y = y * 16;
        if (c === '#') {
          R('#1a0f2e', X, Y, 16, 16);
          R('#251540', X + 1, Y + 1, 14, 14);
          continue;
        }
        const id = room[[x, y]];
        const pal = m.rooms[(id === undefined ? 0 : id) % m.rooms.length];
        if (c === 'D') { R('#2b1d47', X, Y, 16, 16); continue; }
        for (let i = 0; i < 4; i++) R(pal[((i & 1) + (i >> 1)) & 1], X + (i & 1) * 8, Y + (i >> 1) * 8, 8, 8);
        if ((x * 7 + y * 13) % 11 === 0) R(pal[0], X + 5, Y + 9, 3, 1);
        if (wall(x, y - 1)) { ctx.globalAlpha = 1; R('#0008', X, Y, 16, 4); }
        if (wall(x - 1, y)) R('#0005', X, Y, 2, 16);
        if (c === 't' || (L.exit && cell(L.exit.x) === x && cell(L.exit.y) === y)) toilet(R, X, Y);
        if (c === 's') { R('#94a3b8', X + 1, Y + 2, 14, 12); R('#f1f5f9', X + 2, Y + 3, 12, 10); R('#bae6fd', X + 4, Y + 5, 8, 6); R('#64748b', X + 7, Y + 3, 2, 4); }
        if (c === 'b') { R('#451a03', X, Y + 4, 16, 9); R('#b45309', X, Y + 3, 16, 8); R('#d97706', X, Y + 4, 16, 1); R('#92400e', X, Y + 7, 16, 1); }
        if (c === 'G') {
          const across = wall(x - 1, y) || at(x - 1, y) === 'G';
          R('#1a0f2e', X, Y, 16, 16);
          if (across) { R('#67e8f9', X, Y + 6, 16, 4); R('#ecfeff', X, Y + 7, 16, 1); } else { R('#67e8f9', X + 6, Y, 4, 16); R('#ecfeff', X + 7, Y, 1, 16); }
        }
      }
    }
    // néon a contornar as paredes
    for (let y = 0; y < L.h; y++) {
      for (let x = 0; x < L.w; x++) {
        if (!wall(x, y)) continue;
        const open = (a, b) => a >= 0 && b >= 0 && a < L.w && b < L.h && at(a, b) !== '#';
        const X = x * 16;
        const Y = y * 16;
        if (open(x, y + 1)) R(m.neon, X, Y + 15, 16, 1);
        if (open(x, y - 1)) R(m.neon, X, Y, 16, 1);
        if (open(x + 1, y)) R(m.neon, X + 15, Y, 1, 16);
        if (open(x - 1, y)) R(m.neon, X, Y, 1, 16);
      }
    }
  }
  function toilet(R, X, Y) {
    R('#94a3b8', X + 2, Y, 12, 4);
    R('#e2e8f0', X + 3, Y + 1, 10, 3);
    R('#94a3b8', X + 3, Y + 4, 10, 11);
    R('#f8fafc', X + 4, Y + 4, 8, 10);
    R('#38bdf8', X + 6, Y + 6, 4, 6);
  }

  // ==================================================================== desenho: bonecos vistos de cima
  // Cada boneco é uma função paint(u, v) -> cor, com u para a frente e v para a direita, em pixels da arte.
  // É pintado já rodado (32 ângulos) e guardado: os pixels ficam sempre alinhados à grelha.
  const cache = new Map();
  function spin(key, paint, a, x, y, half = 13) {
    const i = ((Math.round((a / (Math.PI * 2)) * 32) % 32) + 32) % 32;
    const k = `${key}|${i}`;
    let c = cache.get(k);
    if (!c) {
      const n = half * 2 + 1;
      c = document.createElement('canvas');
      c.width = c.height = n;
      const g = c.getContext('2d');
      const cos = Math.cos((i / 32) * Math.PI * 2);
      const sin = Math.sin((i / 32) * Math.PI * 2);
      const px = [];
      for (let q = -half; q <= half; q++) for (let r = -half; r <= half; r++) px.push(paint(r * cos + q * sin, -r * sin + q * cos));
      const full = (r, q) => r >= 0 && q >= 0 && r < n && q < n && px[q * n + r];
      for (let q = 0; q < n; q++) {
        for (let r = 0; r < n; r++) {
          const col = px[q * n + r] || (full(r - 1, q) || full(r + 1, q) || full(r, q - 1) || full(r, q + 1) ? '#0d0a18' : null);
          if (col) { g.fillStyle = col; g.fillRect(r, q, 1, 1); }
        }
      }
      if (cache.size > 6000) cache.clear();
      cache.set(k, c);
    }
    ctx.drawImage(c, Math.round(x / P - half) * P, Math.round(y / P - half) * P, c.width * P, c.width * P);
  }
  const oval = (u, v, cu, cv, ru, rv) => ((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2 <= 1;
  const HAT = { pedro: '#0b3b66', filipe: '#ff8a00', fabian: '#fde047', pires: '#f1f5f9', tiago: '#166534' };
  const feet = (u, v, f, col) => { const s = [0, 3.4, 0, -3.4][f]; return oval(u, v, s, -3, 2.4, 1.5) || oval(u, v, -s, 3, 2.4, 1.5) ? col : null; };

  function paintHero(f, hit) {
    const h = run().look();
    return (u, v) => {
      const d = Math.hypot(u - 0.5, v);
      if (d < 4.4) {
        if (d > 3.3) return h.color;
        if (h.id === 'tiago' && u > 2) return '#4ade80';
        if (h.id === 'filipe' && Math.abs(v) < 0.6) return '#fdba74';
        return HAT[h.id] || '#0d0f1a';
      }
      if (h.id === 'tiago' && oval(u, v, 5, 0, 1.8, 2.6)) return '#166534';
      if (oval(u, v, hit ? 7 : 5, 5, 1.8, 1.8) || oval(u, v, 4, -5.4, 1.8, 1.8)) return h.color;
      if (oval(u, v, -0.5, 0, 2.8, 7)) return h.color;
      return feet(u, v, f, '#e2e8f0');
    };
  }
  function paintRoll(n, f, o) {
    return (u, v) => {
      const d = Math.hypot(u, v);
      if (o.white && d < n) return '#ffffff';
      if (d < n * 0.24) return '#1c1024';
      if (d < n * 0.4) return o.tube ? '#b98a5a' : '#a87b4f';
      if (o.shades && u > n * 0.42 && u < n * 0.7 && Math.abs(v) < n * 0.52) return Math.abs(v) < 0.6 ? '#f8fafc' : '#1c1024';
      if (o.band && Math.abs(u + v * 0.2) < 1.2 && d > n * 0.5) return '#ef4444';
      if (d < n) {
        if (o.dots && (Math.round(u + 40) % 5 === 0) && (Math.round(v + 40) % 5 === 0)) return '#3b82f6';
        return d > n - 1.2 ? '#cbd5e1' : Math.abs(d - n * 0.68) < 0.5 ? '#dbe2ee' : '#ffffff';
      }
      if (oval(u, v, n * 0.75, n * 0.72, 1.9, 1.9) || oval(u, v, n * 0.75, -n * 0.72, 1.9, 1.9)) return '#e2e8f0';
      if (u < 0 && u > -n - 4 - (f & 1) && Math.abs(v - Math.sin(u * 0.7 + f) * 1.4) < 1.8) return '#e8edf7'; // ponta solta a arrastar
      return o.still ? null : feet(u, v, f, '#64748b');
    };
  }
  function paintNapkin(f, o) {
    return (u, v) => {
      const s = Math.max(Math.abs(u), Math.abs(v));
      const d = Math.hypot(u, v);
      if (o.white && s < 6.5) return '#ffffff';
      if (d < 3.8) return d > 2.8 ? '#0f172a' : '#1e293b';
      if (d < 4.6) return '#fbbf24';
      if (s < 6.4) return s > 5.2 ? '#fb7185' : (Math.round(u) + Math.round(v)) & 1 ? '#fecdd3' : '#fff1f2';
      if (oval(u, v, 7, 4, 1.8, 1.8) || oval(u, v, 7, -3, 1.8, 1.8)) return '#fff1f2';
      return feet(u, v, f, '#64748b');
    };
  }
  function paintWipe(f, o) {
    return (u, v) => {
      const w = 5 + Math.sin(u * 0.9 + f * 1.6) * 1.2;
      if (!oval(u, v, 0, 0, 9, w)) return null;
      if (o.white) return '#ffffff';
      if (u > 4 && Math.abs(Math.abs(v) - 2) < 0.8) return '#0f172a';
      return oval(u, v, 1, -1.5, 4, 1.2) ? '#f0fdfa' : Math.abs(v) > w - 1.4 ? '#0d9488' : '#5eead4';
    };
  }
  const GUNS = {
    1: (u, v) => (u > 10 && u < 15 && Math.abs(v) < 3.4 ? (v < -1 ? '#f87171' : '#dc2626') : u > -3 && u <= 10 && Math.abs(v) < 1 ? '#e0a970' : null),
    2: (u, v) => (u > 11 && u < 18 && Math.abs(v) < 2.6 ? ((Math.round(u) + Math.round(v)) & 1 ? '#38bdf8' : '#e0f2fe') : u > -3 && u <= 11 && Math.abs(v) < 1 ? '#f1f5f9' : null),
    3: (u, v) => (oval(u, v, 4, 0, 6, 2.9) ? (u > 4 && u < 7 && Math.abs(Math.abs(v) - (7 - u) * 0.8) < 0.8 ? '#fde047' : '#2563eb') : null),
    4: (u, v) => (u > 7 && u < 10 && Math.abs(v) < 1 ? '#ffffff' : u > -1 && u <= 7 && Math.abs(v) < 2.2 ? (u > 3 ? '#f9a8d4' : '#ec4899') : null),
    5: (u, v) => (u > 8 && u < 11 && Math.abs(v) < 1.6 ? '#ffffff' : u > -2 && u <= 8 && Math.abs(v) < 2.6 ? (Math.abs(u - 3) < 1.4 ? '#fef08a' : '#22c55e') : null),
    6: (u, v) => (u > 8 && u < 12 && Math.abs(v) < 2 ? '#e2e8f0' : u > -1 && u <= 8 && Math.abs(v) < 2.8 ? (v < -1 ? '#d8b4fe' : '#a855f7') : null),
  };
  const drawGun = (id, x, y, a) => spin(`g${id}`, GUNS[id], a, x, y, 19);
  /** Arma na mão direita de quem está em (x, y) virado para a. */
  function heldGun(id, x, y, a, turnBy = 0, push = 0) {
    if (!id) return;
    const h = { x: x + Math.cos(a) * (15 + push) - Math.sin(a) * 13, y: y + Math.sin(a) * (15 + push) + Math.cos(a) * 13 };
    drawGun(id, h.x, h.y, a + turnBy);
  }

  function shade(x, y, r) {
    ctx.fillStyle = 'rgba(5,3,14,.38)';
    ctx.beginPath();
    ctx.ellipse(x + 5, y + 7, r, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawFoe(f) {
    const fr = Math.floor(f.walk) & 3;
    const o = { white: f.hitT > 3 };
    const key = `${f.kind}${fr}${o.white ? 'w' : ''}`;
    const wind = f.wind > 0 ? -1.3 : f.swingT > 0 ? 0.9 : ARMS[f.gun || 0].melee ? -0.3 : 0;
    shade(f.x, f.y, f.kind === 'heavy' ? 28 : 20);
    if (!f.down) heldGun(f.gun, f.x, f.y, f.a, wind);
    if (f.kind === 'roll') spin(key, paintRoll(7, fr, { ...o, shades: true }), f.a, f.x, f.y);
    else if (f.kind === 'heavy') spin(key, paintRoll(10, fr, { ...o, dots: true, band: true }), f.a, f.x, f.y, 16);
    else if (f.kind === 'napkin') spin(key, paintNapkin(fr, o), f.a, f.x, f.y);
    else spin(key, paintWipe(fr, o), f.a, f.x, f.y);
    if (f.down) for (let i = 0; i < 3; i++) { const q = G.tick * 0.1 + (i * Math.PI * 2) / 3; text('★', f.x + Math.cos(q) * 22, f.y - 14 + Math.sin(q) * 9, 2, '#fde047', 'center', null); }
    if (f.bang > 0) text('!', f.x, f.y - 52, 5, '#ff4fa3', 'center');
  }
  function drawBoss() {
    const b = L.boss;
    const r = bossR();
    for (const a of b.lanes) { // tiras de papel: primeiro o aviso, depois a tira
      const on = b.t < 26;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(a);
      ctx.fillStyle = on ? '#f8fafc' : `rgba(255,79,163,${0.18 + 0.14 * ((b.t >> 2) & 1)})`;
      ctx.fillRect(0, -26, laneLen, 52);
      if (on) { ctx.fillStyle = '#cbd5e1'; for (let i = 40; i < laneLen; i += 60) ctx.fillRect(i, -26, 3, 52); }
      ctx.restore();
    }
    if (b.state === 'roll' && b.t > 215 && (b.t >> 2) & 1) {
      ctx.fillStyle = '#ff4fa3';
      for (let i = 1; i < 9; i++) ctx.fillRect(b.x + Math.cos(b.dir) * i * 60 - 6, b.y + Math.sin(b.dir) * i * 60 - 6, 12, 12);
    }
    shade(b.x, b.y, r + 4);
    const n = Math.round(r / P);
    const fr = Math.floor(b.walk * (b.state === 'roll' ? 2 : 1)) & 3;
    const white = b.hitT > 3;
    const a = b.state === 'roll' && b.t <= 215 ? b.walk * 1.2 : b.state === 'dizzy' ? b.a + Math.sin(b.t * 0.2) * 0.5 : b.a;
    spin(`dom${n}${fr}${white ? 'w' : ''}`, paintRoll(n, fr, { white, shades: b.state !== 'roll', still: true }), a, b.x, b.y, n + 7);
    if (b.state === 'dizzy') for (let i = 0; i < 4; i++) { const q = G.tick * 0.12 + (i * Math.PI) / 2; text('★', b.x + Math.cos(q) * (r + 6), b.y - 20 + Math.sin(q) * 14, 3, '#fde047', 'center', null); }
  }
  function drawMe() {
    const p = L.me;
    if (G.player.dead) return;
    const k = L.leaving ? L.leaving / 80 : 1;
    const w = ARMS[p.gun];
    const hit = p.kick > 0;
    const fr = Math.hypot(p.vx, p.vy) > 1 ? Math.floor(p.walk) & 3 : 0;
    ctx.save();
    if (k < 1) { ctx.translate(p.x, p.y); ctx.scale(k, k); ctx.translate(-p.x, -p.y); }
    shade(p.x, p.y, 20);
    heldGun(p.gun, p.x, p.y, p.a, w.melee ? (hit ? 1.1 - (p.kick / 6) * 2.4 : -0.5) : 0, w.melee ? 0 : hit ? -4 : 0);
    const h = run().look();
    spin(`me${h.id}${h.color}${fr}${hit && !p.gun}`, paintHero(fr, hit && !p.gun), p.a, p.x, p.y);
    ctx.restore();
  }
  function drawDoor(d) {
    const len = T;
    ctx.save();
    ctx.translate(d.across ? d.x - T / 2 : d.x, d.across ? d.y : d.y - T / 2);
    ctx.rotate((d.across ? 0 : Math.PI / 2) + (d.across ? 1 : -1) * d.dir * d.swing * 1.45);
    ctx.fillStyle = '#0d0a18';
    ctx.fillRect(0, -6, len, 12);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(3, -3, len - 6, 6);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(len - 12, -3, 6, 6);
    ctx.restore();
  }

  // ==================================================================== desenho: cena
  function drawSky() {
    const [a, b] = map().sky;
    const mixHex = (k) => { const q = (s) => Math.round(((parseInt(a.slice(1), 16) >> s) & 255) * (1 - k) + ((parseInt(b.slice(1), 16) >> s) & 255) * k); return `rgb(${q(16)},${q(8)},${q(0)})`; };
    for (let y = 0; y < H; y += 24) { ctx.fillStyle = mixHex(0.5 + 0.5 * Math.sin(y * 0.006 + G.tick * 0.015)); ctx.fillRect(0, y, W, 24); }
  }
  function drawScene() {
    drawSky();
    const p = L.me;
    ctx.save();
    kit.shakeScreen();
    ctx.translate(-Math.round(cam.x / P) * P, -Math.round(cam.y / P) * P);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(12, 12, L.w * T, L.h * T);
    ctx.drawImage(floorCv, 0, 0, L.w * T, L.h * T);
    ctx.drawImage(decal, 0, 0, L.w * T, L.h * T);
    if (L.clear && !L.leaving) { ctx.fillStyle = `rgba(74,222,128,${0.25 + 0.2 * Math.sin(G.tick * 0.15)})`; ctx.fillRect(L.exit.x - 24, L.exit.y - 24, T, T); }
    for (const g of L.guns) { shade(g.x, g.y - 3, 12); drawGun(g.id, g.x - Math.cos(g.a) * 15, g.y - Math.sin(g.a) * 15, g.a); }
    L.foes.filter((f) => f.down).forEach(drawFoe);
    L.foes.filter((f) => !f.down).forEach(drawFoe);
    if (L.boss) drawBoss();
    drawMe();
    L.doors.forEach(drawDoor);
    for (const w of L.swings) { // rasto do golpe
      ctx.fillStyle = `rgba(255,255,255,${w.t / 12})`;
      for (let i = -8; i <= 8; i++) { const a = w.a + i * 0.12; ctx.fillRect(Math.round((p.x + Math.cos(a) * w.reach) / P) * P - P, Math.round((p.y + Math.sin(a) * w.reach) / P) * P - P, 3 * P, 3 * P); }
    }
    for (const b of L.bits) { ctx.fillStyle = b.color; ctx.fillRect(Math.round(b.x / P) * P, Math.round(b.y / P) * P, b.w * P, b.h * P); }
    for (const s of L.shots) {
      if (s.gun) { drawGun(s.gun, s.x, s.y, s.a + s.spin); continue; }
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(s.x / P) * P - 6, Math.round(s.y / P) * P - 6, 12, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(s.x / P) * P - 3, Math.round(s.y / P) * P - 3, 6, 6);
    }
    kit.drawParts();
    G.flashes.forEach(kit.drawFlashCore);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of L.shots) if (!s.gun) glow(s.x, s.y, s.color, 70, 0.6);
    for (const f of G.flashes) glow(f.x, f.y, f.color, f.size * 1.4, 0.6 * (f.t / f.max));
    for (const g of L.guns) glow(g.x, g.y, '#fef9c3', 80, 0.16 + 0.08 * Math.sin(G.tick * 0.1));
    if (!G.player.dead) glow(p.x, p.y, run().look().color, 170, 0.22);
    if (L.boss) glow(L.boss.x, L.boss.y, '#ff4fa3', 300, 0.3);
    ctx.restore();
    ctx.globalAlpha = 1;
    kit.drawTexts();
    if (L.shout) { const { f, str, t } = L.shout; ctx.globalAlpha = clamp(t / 20, 0, 1); text(str, f.x, f.y - (f === L.boss ? 100 : 76), 2, '#ffffff', 'center'); ctx.globalAlpha = 1; }
    ctx.restore();
    if (S.mouse && !kit.isTouch() && S.state === 'play') { // mira
      const { x, y } = kit.mouse;
      ctx.fillStyle = map().neon;
      for (const [a, b] of [[12, 0], [-18, 0], [0, 12], [0, -18]]) ctx.fillRect(x + a - (b ? 1.5 : 0), y + b - (a ? 1.5 : 0), a ? 9 : 3, a ? 3 : 9);
    }
  }

  function drawHud() {
    const p = L.me;
    const w = ARMS[p.gun];
    const neon = map().neon;
    const left = kit.isTouch() ? 72 : 24;
    const right = W - (kit.isTouch() ? 112 : 24);
    ctx.fillStyle = 'rgba(7,3,15,.72)';
    ctx.fillRect(0, 0, W, 52);
    text(String(S.score + L.score).padStart(6, '0'), right, 16, 4, '#fde047', 'right');
    if (L.comboT > 0 && L.combo > 1) {
      text(`COMBO ×${L.combo}`, right, 58, 4, neon, 'right');
      ctx.fillStyle = neon;
      ctx.fillRect(right - 180 * (L.comboT / COMBO_T), 94, 180 * (L.comboT / COMBO_T), 6);
    }
    ctx.fillStyle = 'rgba(7,3,15,.72)';
    ctx.fillRect(0, H - 56, 40 + w.name.length * 18 + left, 56);
    if (!L.boss) text(L.clear ? 'LIMPO!' : `FALTAM ${L.foes.length}`, left, 16, 4, L.clear ? '#4ade80' : '#f8fafc');
    text(w.name, left, H - 40, 3, '#f8fafc');
    if (w.ammo) text(`${p.ammo}/${w.ammo}`, left, H - 96, 4, p.ammo ? '#fde047' : '#f43f5e');
    if (L.boss) {
      const b = L.boss;
      text('DOM FOLHA DUPLA', W / 2, 16, 3, '#ff4fa3', 'center');
      ctx.fillStyle = '#12091f';
      ctx.fillRect(W / 2 - 244, 44, 488, 22);
      ctx.fillStyle = b.hitT > 3 ? '#ffffff' : '#ff4fa3';
      ctx.fillRect(W / 2 - 240, 48, 480 * (b.hp / b.max), 14);
      ctx.fillStyle = '#f8fafc'; // o picotado
      for (let i = 1; i < 10; i++) ctx.fillRect(W / 2 - 240 + i * 48, 48, 2, 14);
    }
    if (L.clear && !L.leaving) {
      ctx.fillStyle = 'rgba(7,3,15,.72)';
      ctx.fillRect(W / 2 - 440, 74, 880, 60);
      text('VOLTA À SANITA E PUXA O AUTOCLISMO', W / 2, 90, 4, '#4ade80', 'center');
      const x = L.exit.x - cam.x;
      const y = L.exit.y - cam.y;
      if (x < 0 || y < 0 || x > W || y > H) { // seta para a saída, na beira do ecrã
        const a = Math.atan2(y - H / 2, x - W / 2);
        const k = Math.min((W / 2 - 60) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - 60) / Math.abs(Math.sin(a) || 1e-6));
        const ex = W / 2 + Math.cos(a) * k;
        const ey = H / 2 + Math.sin(a) * k;
        ctx.fillStyle = (G.tick >> 3) & 1 ? '#4ade80' : '#bbf7d0';
        for (let i = 0; i < 6; i++) for (let j = -i; j <= i; j++) ctx.fillRect(Math.round(ex - Math.cos(a) * i * 6 - Math.sin(a) * j * 5), Math.round(ey - Math.sin(a) * i * 6 + Math.cos(a) * j * 5), 7, 7);
      }
    } else if (L.hint > 0) {
      ctx.globalAlpha = clamp(L.hint / 40, 0, 1);
      const [a, b] = keysHelp(kit.isTouch());
      ctx.fillStyle = 'rgba(7,3,15,.8)';
      ctx.fillRect(0, H - 128, W, 66);
      text(a, W / 2, H - 116, 2, '#f8fafc', 'center');
      text(b, W / 2, H - 92, 2, '#f8fafc', 'center');
      ctx.globalAlpha = 1;
    }
  }
  const keysHelp = (touch) => (touch
    ? ['ESQUERDA ANDA · DIREITA APONTA E ATACA · ✋ ATIRA A ARMA'.replace('✋', 'BOTÃO'), 'AS ARMAS APANHAM-SE A PASSAR POR CIMA · AS PORTAS TAMBÉM BATEM']
    : kit.isPad()
      ? ['ANALÓGICO ESQUERDO ANDA · DIREITO APONTA · RT OU X ATACA · LT OU A ATIRA E TROCA', 'AS ARMAS APANHAM-SE A PASSAR POR CIMA · AS PORTAS TAMBÉM BATEM']
      : ['WASD ANDA · RATO APONTA E ATACA (OU SETAS) · BOTÃO DIREITO, E OU SHIFT ATIRA E TROCA', 'AS ARMAS APANHAM-SE A PASSAR POR CIMA · AS PORTAS TAMBÉM BATEM']);
  const clock = (t) => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`;

  function drawCard() {
    ctx.fillStyle = '#07030f';
    ctx.fillRect(0, 0, W, H);
    const m = map();
    const r = S.result;
    let y = 210;
    if (r) {
      text(`${r.name}: LIMPO`, W / 2, 70, 3, '#4ade80', 'center', null);
      text(`${r.got} PONTOS · TEMPO ${clock(r.time)} · MELHOR COMBO ×${r.best}`, W / 2, 106, 2, '#cbd5e1', 'center', null);
      text(`NOTA: ${r.grade[1]}`, W / 2, 140, 4, r.grade[2], 'center', null);
      ctx.fillStyle = '#2a1745';
      ctx.fillRect(240, 200, W - 480, 3);
      y = 270;
    }
    text(`ANDAR ${S.i + 1}`, W / 2, y, 3, '#94a3b8', 'center', null);
    text(m.name, W / 2 - 4, y + 48, 8, m.neon === '#22d3ee' ? '#ff4fa3' : '#22d3ee', 'center', null);
    text(m.name, W / 2, y + 44, 8, m.neon, 'center', null);
    text('RABISCADO NA PORTA:', W / 2, y + 160, 2, '#64748b', 'center', null);
    m.note.forEach((l, i) => text(l, W / 2, y + 194 + i * 36, 3, '#fef9c3', 'center', null));
    if (S.t > 25 && (G.tick >> 4) & 1) text(kit.isTouch() ? 'TOCA PARA ENTRAR' : kit.isPad() ? 'A PARA ENTRAR' : 'ENTER OU CLIQUE PARA ENTRAR', W / 2, 640, 3, '#f8fafc', 'center', null);
  }
  function drawDead() {
    ctx.fillStyle = `rgba(20,3,18,${0.55 * clamp(S.t / 12, 0, 1)})`;
    ctx.fillRect(0, 0, W, H);
    text(S.line, W / 2, 270, 6, '#ff4fa3', 'center');
    text(kit.isTouch() ? 'PUXA O JOYSTICK DA DIREITA PARA REPETIR' : kit.isPad() ? 'A OU RT PARA REPETIR' : 'CLICA OU ENTER PARA REPETIR', W / 2, 350, 3, '#f8fafc', 'center');
  }
  function draw() {
    if (film.on()) { film.draw(); return; }
    if (S.state === 'card') { drawCard(); return; }
    drawScene();
    drawHud();
    if (S.state === 'dead') drawDead();
  }

  // ==================================================================== o modo
  return {
    id: 'flush',
    name: 'Autoclismo',
    free: true,
    brawl: true,
    ownHud: true,
    levels: MAPS.length,
    levelName: (n) => `${n}. ${MAPS[n - 1].name}`,
    /** Modo dev: com modificadores ao calhas, para haver o que roubar. */
    startAt(n) {
      run().returnPower();
      for (let i = 0; i < 6; i++) kit.randomCard(i % 3 === 2);
      enter();
      if (n > 1) { film.stop(); card(n - 1); }
    },
    weapon: () => HEROES[G.hero].weapon,
    enter,
    exit,
    step,
    draw,
    body: () => ({ x: L.me.x, y: L.me.y, floor: L.me.y + 20 }),
    clearField() {},
    nextLevel() {},
    respawn() {},
    onCard() {},
    startAnte() {},
    anteText: '',
    progress: () => ({ k: S.i / MAPS.length, label: '' }),
    blurb: { name: 'AUTOCLISMO', desc: 'Sem poderes, contra a máfia do papel higiénico' },
    help: (touch) => keysHelp(touch),
    debug: () => ({ S, L, film, cam, sees, canWalk, loadFloor, card, play, win, SOLID }),
  };
};
