// Autoclismo: as cenas. O Dom Folha Dupla (um rolo de papel higiénico que fala) rouba os poderes, e no fim devolve-os.
//
// Uma cena é uma lista de tempos: { who, say } é uma fala (escreve-se letra a letra; ENTER / A / um toque acaba-a e
// depois passa à seguinte, ou passa sozinha ao fim de um bocado); { dur } é só ação. Em qualquer deles:
//   set   muda de cenário      go(v)  valores para onde as coisas vão (ver V)      on()  acontece uma vez, ao começar
// Mudar as piadas é mudar os textos de OPENING e ENDING.

window.GRUTA_FILM = (kit) => {
  'use strict';

  const { G, W, H, PX, ctx, clamp, rnd, sfx, text, glow, pressed, clicks, hit } = kit;
  const { MODS, BIGS } = window.GRUTA_CORE;
  const FLOOR = 640;
  const SKIP = { x: W - 340, y: 0, w: 340, h: 64 };
  const TYPE = 0.7; // letras por passo
  const PAPER = '#f8fafc';

  /** Música de casa de banho, para a cena do roubo. */
  const LOUNGE = {
    bpm: 104,
    speed: 1,
    lead: 'E5:3 G5:1 B5:4 A5:3 G5:1 E5:4 D5:3 F5:1 A5:4 G5:3 F5:1 D5:4 C5:3 E5:1 G5:4 A5:2 G5:2 E5:4 D5:4 B4:4 C5:6 -:2',
    bass: 'C3:3 G3:1 C3:2 G2:2 A2:3 E3:1 A2:2 E2:2 D3:3 A3:1 D3:2 A2:2 G2:3 D3:1 G2:2 B2:2',
    drums: 'k:2 h:2 h:1 h:1 h:2 k:2 h:2 s:2 h:2',
  };

  const hero = () => ({ ...G.run.look(), weapon: null });
  /** O que foi roubado, em etiquetas [texto, cor]. */
  function loot() {
    const { mods, bigs } = G.run.stolen || { mods: {}, bigs: {} };
    const all = [
      ...Object.keys(bigs).map((k) => [BIGS[k].name, BIGS[k].color]),
      ...Object.keys(mods).map((k) => [`${MODS[k].name}${mods[k] > 1 ? ' ×' + mods[k] : ''}`, MODS[k].color]),
    ];
    if (!all.length) all.push([kit.WEAPONS[G.run.look().weapon].name, G.run.look().color], ['Pontaria', '#fde047'], ['Reflexos', '#4ade80']);
    return all.slice(0, 13);
  }

  // ==================================================================== os textos
  const OPENING = () => [
    { set: 'cave', v: { hx: 120, cab: -340 }, go: { hx: 560 }, dur: 100 },
    { who: 'hero', say: G.run.flushDone ? `25 NÍVEIS. ${G.run.kills} MONSTROS.` : '25 NÍVEIS. MONTES DE MONSTROS.' },
    { who: 'hero', say: 'E NEM UMA ÚNICA IDA À CASA DE BANHO.', v: { shake: 1 } },
    { go: { cab: 0 }, dur: 50, at: { 34() { sfx('popBig'); G.shake = 18; } } },
    { who: 'hero', say: 'UM MILAGRE!', v: { shake: 0 } },
    { go: { hx: 905 }, dur: 60, v: { run: 1 }, at: { 50() { sfx('door'); } } },
    { set: 'wc', v: { dom: 800, r: 60, strip: 0, eyes: 0, power: 0 }, dur: 60 },
    { who: 'hero', say: 'AHHHHH...' },
    { who: 'hero', say: 'PRONTO. ORA ONDE É QUE ANDA O PAPEL...', go: { reach: 1 } },
    { who: 'what', say: 'NEM PENSES.', v: { eyes: 1, reach: 0 }, on() { sfx('zap2'); G.shake = 10; } },
    { who: 'hero', say: 'O PAPEL FALA?!' },
    { who: 'dom', say: 'FALO. OUÇO. E, INFELIZMENTE, VEJO.' },
    { who: 'dom', say: 'DOM FOLHA DUPLA. PERDI O MEU IRMÃO NESTA SANITA.' },
    { who: 'hero', say: 'OS MEUS SENTIMENTOS. FOI HÁ MUITO TEMPO?' },
    { who: 'dom', say: 'FOI ONTEM. ERA NOITE DE FEIJOADA.' },
    { who: 'dom', say: 'HOJE É AO CONTRÁRIO. HOJE LIMPO-TE EU A TI.', v: { angry: 1 } },
    { go: { strip: 1 }, dur: 40, on() { sfx('rip'); } },
    { steal: true, dur: 60 + loot().length * 20 },
    { who: 'dom', say: 'E A DIGNIDADE? ONDE É QUE A GUARDAS?', v: { power: 1 } },
    { who: 'hero', say: 'ESSA PERDI-A NO NÍVEL 3.' },
    { who: 'dom', say: 'HMMM. PODER ABSOLUTO. E TÃO MACIO.', go: { strip: 0 } },
    { who: 'hero', say: 'DEVOLVE-ME ISSO! OU PELO MENOS DEIXA UMA FOLHA!' },
    { who: 'dom', say: 'UMA FOLHA? TENS DUAS MÃOS, CAMPEÃO.' },
    { who: 'dom', say: 'ATÉ À PRÓXIMA OBRA!' },
    { go: { dom: 1500 }, dur: 70, v: { roll: 1 }, on() { sfx('rip'); }, at: { 45() { sfx('door'); G.shake = 14; } } },
    { who: 'hero', say: 'LEVOU-ME OS PODERES.' },
    { who: 'hero', say: 'LEVOU-ME AS ARMAS.' },
    { who: 'hero', say: '...LEVOU O PAPEL.', v: { zoom: 1 } },
    { who: 'hero', say: 'ISTO AGORA É PESSOAL.', v: { zoom: 1, plunger: 1 }, on() { sfx('roar2'); G.shake = 12; } },
    { set: 'title', dur: 190, on() { kit.music.stop(); sfx('flush'); } },
  ];
  const ENDING = () => [
    { set: 'bin', v: { hx: 420, dom: 700, r: 44, eyes: 1, tube: 1 }, dur: 50 },
    { who: 'dom', say: 'OLHA BEM PARA MIM. SOU SÓ CARTÃO.' },
    { who: 'hero', say: 'OS MEUS PODERES. JÁ.' },
    { who: 'dom', say: 'TOMA LÁ. DAVAM-ME AZIA.' },
    { back: true, dur: 60 + loot().length * 14 },
    { who: 'hero', say: 'E A DIGNIDADE?' },
    { who: 'dom', say: 'ESSA NUNCA CHEGOU A SAIR DO NÍVEL 3.' },
    { who: 'dom', say: 'E AGORA? VAIS DEITAR-ME NO LIXO?' },
    { who: 'hero', say: 'NO LIXO?! NÃO SOU NENHUM ANIMAL.' },
    { who: 'hero', say: 'CARTÃO É NO AZUL.', v: { zoom: 1 } },
    { go: { toss: 1 }, dur: 50, v: { zoom: 0 }, on() { sfx('jump'); }, at: { 46() { sfx('thud'); G.shake = 12; } } },
    { who: 'dom', say: 'ESTÁ AQUI UMA CAIXA DE PIZZA COM MUITO MAU ASPETO.' },
    { set: 'cave', v: { hx: 300, cab: 0, run: 1 }, go: { hx: 780 }, dur: 80 },
    { who: 'hero', say: 'AGORA SIM. FINALMENTE.', v: { run: 0, shake: 1 } },
    { who: 'door', say: 'TEM GENTE!', v: { shake: 0 }, on() { sfx('thud'); G.shake = 10; } },
    { who: 'hero', say: '...' },
    { who: 'hero', say: G.run.flushDone ? 'NÍVEL 26. EU AGUENTO.' : 'AGUENTO MAIS 25 NÍVEIS.' },
  ];

  // ==================================================================== passar a cena
  let F = null;
  const clean = () => ({ hx: 0, cab: -340, shake: 0, run: 0, reach: 0, dom: 0, r: 60, strip: 0, eyes: 0, power: 0, angry: 0, roll: 0, zoom: 0, plunger: 0, tube: 0, toss: 0 });

  function start(name, onEnd) {
    F = { beats: name === 'opening' ? OPENING() : ENDING(), i: -1, t: 0, set: '', v: clean(), from: {}, onEnd, loot: loot(), got: 0, dark: 0, walk: 0 };
    G.film = true;
    if (name === 'opening') kit.music.play(LOUNGE);
    next();
  }
  function end() {
    const f = F.onEnd;
    F = null;
    G.film = false;
    clicks.length = 0;
    f();
  }
  function next() {
    if (F.i >= 0) Object.assign(F.v, beat().go); // quem salta uma fala não perde o que ela movia
    if (++F.i >= F.beats.length) { end(); return; }
    const b = beat();
    F.t = 0;
    if (b.set) { F.set = b.set; F.v = clean(); F.dark = 24; }
    Object.assign(F.v, b.v);
    F.from = { ...F.v };
    if (b.steal || b.back) F.got = 0;
    if (b.on) b.on();
  }
  const beat = () => F.beats[F.i];
  const typed = () => Math.floor(F.t * TYPE);

  function step() {
    const b = beat();
    F.t++;
    F.walk += 0.3;
    if (F.dark > 0) F.dark--;
    if (b.at && b.at[F.t]) b.at[F.t]();
    if (b.go) {
      const k = clamp(F.t / (b.dur || 40), 0, 1);
      const e = b.go.cab !== undefined ? Math.min(1, (k * 1.45) ** 2) : 1 - (1 - k) ** 2; // o que cai acelera; o resto trava
      for (const q in b.go) F.v[q] = F.from[q] + (b.go[q] - F.from[q]) * e;
    }
    if (b.steal || b.back) {
      const n = clamp(Math.floor((F.t - 40) / (b.steal ? 20 : 14)), 0, F.loot.length);
      if (n > F.got) { F.got = n; sfx('catch'); if (b.steal) F.v.r += 3; }
    }
    if (b.say && typed() < b.say.length && F.t % 4 === 0) sfx(b.who === 'hero' ? 'talkHero' : 'talkDom');

    if (F.t > 10 && ((pressed('back') && !pressed('pause')) || clicks.some((c) => hit(c, SKIP)))) { end(); return; }
    const go = F.t > 6 && (pressed('ok') || clicks.length > 0);
    if (b.say) {
      if (go && typed() < b.say.length) F.t = Math.ceil(b.say.length / TYPE);
      else if (go || F.t > b.say.length / TYPE + 170) next();
    } else if (F.t >= b.dur || (go && F.t > 20)) next();
  }

  // ==================================================================== desenho: peças
  const box = (col, x, y, w, h) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x / PX) * PX, Math.round(y / PX) * PX, Math.round(w / PX) * PX, Math.round(h / PX) * PX); };

  /** O Dom, visto de frente: o buraco do rolo é a boca. */
  function drawDom(x, y, v, talking) {
    const n = Math.round(v.r / PX);
    const gx = Math.round(x / PX);
    const gy = Math.round(y / PX);
    const hole = n * (v.tube ? 0.5 : talking ? 0.3 + 0.12 * Math.abs(Math.sin(G.tick * 0.35)) : 0.24);
    const spin = v.roll ? -G.tick * 0.3 : 0;
    for (let j = -n; j <= n; j++) {
      for (let i = -n; i <= n; i++) {
        const d = Math.hypot(i, j);
        if (d > n + 0.3) continue;
        const a = Math.atan2(j, i) - spin;
        let col = PAPER;
        if (v.tube) col = d > n - 1 ? '#7c5a3a' : '#b98a5a';
        else if (d > n - 1) col = '#94a3b8';
        else if (Math.abs(d - n * 0.72) < 0.5 && Math.sin(a * 5) > -0.6) col = '#d5dbe8';
        else if (Math.abs(d - n * 0.5) < 0.5 && Math.sin(a * 4 + 1) > -0.4) col = '#e2e8f0';
        if (d < hole + 1.4 && !v.tube) col = '#a87b4f';
        if (d < hole) col = '#1c1024';
        ctx.fillStyle = col;
        ctx.fillRect((gx + i) * PX, (gy + j) * PX, PX, PX);
      }
    }
    if (!v.eyes || v.roll) return;
    const ey = gy - Math.round(n * (v.tube ? 0.74 : 0.58));
    const gap = Math.max(2, Math.round(n * 0.34));
    const blink = G.tick % 170 < 6;
    for (const s of [-1, 1]) {
      const ex = gx + s * gap;
      box('#1c1024', (ex - 1) * PX, (blink ? ey : ey - 1) * PX, 3 * PX, (blink ? 1 : 3) * PX);
      if (!blink) box(v.power ? '#ff4fa3' : PAPER, ex * PX - (x > 760 ? PX : 0), ey * PX, PX, PX);
      if (v.angry) for (let q = -2; q <= 2; q++) box('#1c1024', (ex + q) * PX, (ey - 3 - Math.round((q * s) / 2)) * PX, PX, PX);
    }
    if (v.tube) return;
    for (let q = -Math.round(n * 0.4); q <= n * 0.4; q++) box('#1c1024', (gx + q) * PX, (gy - Math.ceil(hole) - 2 + (Math.abs(q) > n * 0.28 ? 1 : 0)) * PX, PX, PX); // bigode
    // chapéu de mafioso
    const top = gy - n;
    box('#231436', (gx - Math.round(n * 0.9)) * PX, top * PX, Math.round(n * 1.8) * PX, 2 * PX);
    box('#231436', (gx - Math.round(n * 0.55)) * PX, (top - 6) * PX, Math.round(n * 1.1) * PX, 6 * PX);
    box('#ff4fa3', (gx - Math.round(n * 0.55)) * PX, (top - 2) * PX, Math.round(n * 1.1) * PX, 2 * PX);
  }

  function drawToilet(x, y) {
    box('#94a3b8', x - 100, y - 232, 60, 124);
    box('#e2e8f0', x - 96, y - 228, 52, 116);
    box('#fde047', x - 80, y - 240, 20, 8);
    box('#cbd5e1', x - 48, y - 120, 152, 20);
    box('#f1f5f9', x - 44, y - 100, 136, 40);
    box('#cbd5e1', x - 28, y - 60, 104, 20);
    box('#94a3b8', x - 12, y - 40, 72, 40);
  }

  /** O herói ao dobro do tamanho; sentado, tapam-se as pernas e desenham-se outras. */
  function drawBig(x, y, seated, aim) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(2, 2);
    if (seated) { ctx.beginPath(); ctx.rect(-120, -140, 240, 140 - 9 * PX); ctx.clip(); }
    kit.drawHero(0, 0, hero(), { facing: 1, walk: 0, moving: false, aim });
    ctx.restore();
    if (!seated) return;
    const c = hero().color;
    box(c, x, y - 72, 72, 8);
    box(c, x + 64, y - 72, 8, 72);
    box(c, x + 64, y - 8, 24, 8);
    box('#475569', x + 56, y - 24, 24, 12); // calças em baixo
  }
  function drawPlunger(x, y) {
    box('#d9a066', x, y - 88, 8, 88);
    box('#dc2626', x - 12, y - 108, 32, 20);
    box('#f87171', x - 12, y - 108, 32, 4);
  }

  /** Faixa de papel com ondas, de (x0, y0) a (x1, y1); k = até onde já chegou. */
  function drawStrip(x0, y0, x1, y1, k) {
    const n = Math.floor((Math.hypot(x1 - x0, y1 - y0) / 8) * k);
    const m = Math.hypot(x1 - x0, y1 - y0) / 8;
    for (let i = 0; i < n; i++) {
      const y = y0 + ((y1 - y0) * i) / m + Math.sin(i * 0.35 - G.tick * 0.2) * 12;
      box(i % 7 === 0 ? '#cbd5e1' : PAPER, x0 + ((x1 - x0) * i) / m, y - 16, 8, 32);
    }
  }

  function drawLoot(from, to, back) {
    const every = back ? 14 : 20;
    F.loot.forEach(([name, col], i) => {
      const k = (F.t - 12 - i * every) / 30;
      if (k <= 0 || k >= 1) return;
      const y = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * (90 + (i % 3) * 40);
      text(name, from.x + (to.x - from.x) * k, y, k > 0.85 ? 2 : 3, col, 'center');
    });
  }

  // ==================================================================== desenho: cenários
  function drawCabin(x, dy) {
    const y = FLOOR + dy;
    if (dy < 0) for (let i = 0; i < 5; i++) box('#fef9c3', x - 60 + i * 28, 48, 4, Math.max(0, y - 300));
    box('#0c4a6e', x - 88, y - 268, 176, 268);
    box('#0284c7', x - 80, y - 260, 160, 256);
    box('#0369a1', x - 60, y - 204, 120, 200);
    box('#e0f2fe', x - 92, y - 284, 184, 20);
    text('WC', x, y - 246, 5, '#e0f2fe', 'center', null);
    box('#e0f2fe', x + 36, y - 108, 12, 12);
    for (let i = 0; i < 4; i++) box('#0c4a6e', x - 36, y - 184 + i * 12, 72, 4);
  }
  function drawCave(v) {
    kit.drawWorld();
    drawCabin(920, v.cab);
    if (v.hx >= 880) return; // já entrou
    const moving = beat().go && beat().go.hx !== undefined;
    const jit = v.shake ? ((G.tick >> 1) & 1) * PX : 0;
    kit.drawHero(v.hx + jit, FLOOR, hero(), { facing: 1, walk: v.shake ? G.tick * 0.5 : F.walk * (v.run ? 1.6 : 0.8), moving: moving || !!v.shake });
  }
  function drawWc(v, talking) {
    for (let y = 0; y < 640; y += 64) {
      for (let x = 0; x < W; x += 64) {
        ctx.fillStyle = ((x + y) / 64) & 1 ? '#17505c' : '#1b5a67';
        ctx.fillRect(x, y, 64, 64);
        ctx.fillStyle = '#103c46';
        ctx.fillRect(x, y + 60, 64, 4);
        ctx.fillRect(x + 60, y, 4, 64);
      }
    }
    box('#7a2f5b', 0, FLOOR, W, 80);
    box('#a3487c', 0, FLOOR, W, 8);
    // rabiscos na porta
    text('O PIRES ESTEVE AQUI', 90, 200, 2, '#2f8294', 'left', null);
    text('E NÃO LAVOU AS MÃOS', 90, 224, 2, '#2f8294', 'left', null);
    text('LIGA À LARA', 1060, 460, 2, '#2f8294', 'left', null);
    const away = v.dom > 1000;
    box('#94a3b8', 788, 296, 24, 12); // suporte do papel
    box('#64748b', 796, 300, 8, 40);
    drawToilet(480, FLOOR);
    const c = { x: 470, y: FLOOR - 104 + 72 };
    if (v.strip > 0) drawStrip(v.dom - 30, 380, c.x + 20, 490, v.strip);
    drawBig(c.x, c.y, !v.plunger, v.plunger ? 'up' : v.reach > 0.3 ? 'side' : null);
    if (v.strip > 0.95) for (let i = 0; i < 3; i++) box(PAPER, c.x - 28, c.y - 128 + i * 20, 60, 12); // embrulhado
    if (v.plunger) drawPlunger(c.x + 32, c.y - 160);
    const dy = v.roll ? FLOOR - v.r : 380;
    if (v.roll) box(PAPER, 800, FLOOR - 8, Math.max(0, v.dom - 800), 8);
    if (!away || v.dom < W + 80) drawDom(v.dom + (v.power && !v.roll ? Math.round(rnd(-1, 1)) * PX : 0), dy, v, talking);
    if (beat().steal) drawLoot({ x: c.x + 10, y: c.y - 160 }, { x: 800, y: 380 });
    if (v.power && !v.roll) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(v.dom, 380, '#ff4fa3', 420, 0.35 + 0.1 * Math.sin(G.tick * 0.2));
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
  function drawBin(v, talking) {
    box('#120b26', 0, 0, W, H);
    for (let i = 0; i < 24; i++) box('#ff4fa3', (i * 211) % W, 60 + ((i * 97) % 380), 4, 4);
    box('#2a1745', 0, FLOOR, W, 80);
    box('#ff4fa3', 0, FLOOR, W, 4);
    // ecoponto azul
    box('#1e3a8a', 940, FLOOR - 232, 200, 232);
    box('#2563eb', 948, FLOOR - 224, 184, 220);
    box('#1e3a8a', 932, FLOOR - 252, 216, 28);
    box('#0b1020', 980, FLOOR - 200, 120, 20);
    text('PAPEL', 1040, FLOOR - 130, 4, '#dbeafe', 'center', null);
    text('E CARTÃO', 1040, FLOOR - 94, 2, '#dbeafe', 'center', null);
    drawBig(v.hx, FLOOR, false, v.toss > 0 && v.toss < 1 ? 'side' : null);
    if (v.toss < 1) {
      const k = v.toss;
      drawDom(v.dom + (1040 - v.dom) * k, FLOOR - v.r - Math.sin(k * Math.PI * 0.86) * 330 - k * 30, v, talking);
    }
    if (beat().back) drawLoot({ x: v.dom, y: FLOOR - 60 }, { x: v.hx, y: FLOOR - 120 }, true);
  }
  function drawTitle() {
    box('#07030f', 0, 0, W, H);
    const t = F.t;
    for (let y = 0; y < H; y += 8) {
      const k = 0.5 + 0.5 * Math.sin(y * 0.02 + t * 0.05);
      ctx.globalAlpha = 0.28 * k * clamp(t / 40, 0, 1);
      ctx.fillStyle = y > H / 2 ? '#ff4fa3' : '#22d3ee';
      ctx.fillRect(0, y, W, 8);
    }
    ctx.globalAlpha = 1;
    if (t < 16) return;
    const off = t < 40 ? Math.round(rnd(-2, 2)) * PX : 0; // o néon a pegar
    text('AUTOCLISMO', W / 2 - 8 + off, 268, 16, '#22d3ee', 'center', null);
    text('AUTOCLISMO', W / 2 + off, 260, 16, '#ff4fa3', 'center', '#3b0764');
    if (t > 60) text('ACABOU-SE O PAPEL. COMEÇOU A LIMPEZA.', W / 2, 432, 3, '#fef9c3', 'center');
  }

  const NAMES = { what: ['???', '#ff4fa3'], dom: ['DOM FOLHA DUPLA', '#ff4fa3'], door: ['VOZ LÁ DE DENTRO', '#38bdf8'] };
  function drawSay(b) {
    const [name, col] = b.who === 'hero' ? [G.run.look().name.toUpperCase(), G.run.look().color] : NAMES[b.who];
    box(col, 60, 76, W - 120, 124); // em cima, para não tapar quem está sentado
    box('#0b0716', 64, 80, W - 128, 116);
    text(name, 92, 96, 3, col, 'left', null);
    text(b.say.slice(0, typed()), 92, 140, 4, '#f8fafc', 'left', null);
    if (typed() >= b.say.length && (G.tick >> 4) & 1) text('▼', W - 100, 168, 3, col, 'center', null);
  }

  function draw() {
    const b = beat();
    const v = F.v;
    const talking = (b.who === 'dom' || b.who === 'what') && typed() < b.say.length;
    ctx.save();
    kit.shakeScreen();
    if (v.zoom) { // aproxima-se da cara dele
      ctx.translate(W / 2, 330);
      ctx.scale(1.5, 1.5);
      ctx.translate(-(F.set === 'wc' ? 520 : 560), F.set === 'wc' ? -440 : -480);
    }
    if (F.set === 'cave') drawCave(v);
    else if (F.set === 'wc') drawWc(v, talking);
    else if (F.set === 'bin') drawBin(v, talking);
    else drawTitle();
    ctx.restore();
    if (F.set !== 'title') { box('#000000', 0, 0, W, 64); box('#000000', 0, H - 48, W, 48); }
    if (b.say) drawSay(b);
    text(kit.isTouch() ? 'SALTAR CENA ▶' : kit.isPad() ? 'B SALTA A CENA ▶' : 'BACKSPACE SALTA ▶', W - 24 - (kit.isTouch() ? 100 : 0), 26, 2, '#64748b', 'right', null);
    if (F.dark > 0) { ctx.fillStyle = `rgba(0,0,0,${F.dark / 24})`; ctx.fillRect(0, 0, W, H); }
  }

  return { start, step, draw, drawDom, on: () => !!F, stop() { F = null; G.film = false; }, debug: () => F };
};
