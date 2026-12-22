// O que é igual em todos os capítulos novos da história: textos, vidas, limpar o nível, morrer, a onda que
// muda os gráficos e a escolha do modificador. Cada capítulo (maze.js, space.js, snake.js) só tem o seu jogo.
//
// def:
//   id, name, grid | free      como em "modos de jogo" (game.js)
//   lines                      texto que abre cada nível; hints = [teclado, telemóvel]
//   looks                      gráficos por nível: { bg, ink, me, foe, msg }; ink = tudo desta cor (nível de uma cor)
//   arms                       ver arms.js; sem ela (e com noGun) o capítulo não tem armas nem modificadores
//   noBody                     true = o jogador ainda não tem corpo (ao morrer não saltam braços e pernas)
//   intro()                    um passo da entrada, enquanto se lê o texto (opcional)
//   leave()                    o que se segue ao último nível; com ela não há modificadores entre níveis
//   voiceLines                 frases só deste capítulo (ver voices.js)
//   msgY                       altura dos textos (300 se faltar)
//   band                       true = faixa escura por trás dos textos
//   setup(i)                   montar o nível i (0..2); place() pôr o jogador no sítio (início e depois de morrer)
//   step()                     um passo, com o jogador vivo; idle() = passo do resto do mundo, sempre
//   paint(look, i)             desenhar; bloom(i) = brilhos (só com gráficos néon)
//   foes()                     inimigos vivos { x, y, color }: desfazem-se quando o nível acaba, e falam
//   voices()                   quem pode falar, se não forem todos os foes()
//   goal()                     { n, of }: quanto falta; body() = { x, y }

window.GRUTA_CHAPTER = (kit, def) => {
  'use strict';

  const { G, W, H, PX, MODES, ctx, clamp, rnd, sfx, text, glow } = kit;
  const LIVES = 3;
  const MSG_Y = def.msgY || 300;
  const READ = 110; // passos para ler o texto antes de começar
  const tools = () => MODES.story.tools;
  const arms = def.arms || { reset() {}, step() {}, draw() {}, bloom() {}, onCard() {}, debug: () => null };
  let B = null;

  function enter() {
    G.player = { inv: 60, star: 0, dead: false };
    B = { i: 0, level: 0, in: 30, msg: null, wipe: null, motes: [], phase: 'play', t: 0, wait: 0 };
    if (G.story && G.story.carry && def.intro) { // vem direto do capítulo anterior, sem ecrã preto pelo meio
      snap.getContext('2d').drawImage(ctx.canvas, 0, 0);
      B.wipe = { t: 0, from: -1, ...G.story.carry };
      B.in = 0;
    }
    nextLevel();
  }
  const snap = document.createElement('canvas');
  snap.width = W;
  snap.height = H;
  /** Guarda o ecrã do nível que acabou, para a onda dos gráficos novos o ir tapando. */
  function takeSnap() {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    scene(B.i);
    ctx.restore();
    snap.getContext('2d').drawImage(ctx.canvas, 0, 0);
  }
  function nextLevel() {
    const b = B.level ? def.body() : null;
    if (B.level && B.level !== G.level) {
      takeSnap();
      B.wipe = { t: 0, from: -1, x: b.x, y: b.y };
      sfx('power');
    }
    B.level = G.level;
    B.i = clamp(G.level - 1, 0, 2);
    G.lives = Math.max(G.lives, LIVES);
    G.parts = [];
    Object.assign(B, { phase: 'play', t: 0, wait: READ, motes: [] });
    def.setup(B.i);
    def.place();
    arms.reset();
    say(def.lines[B.i]);
    if (B.wipe && B.level === 1) B.msg.t = -40; // espera que o texto do capítulo anterior desapareça
  }
  function say(str, hold = READ) { B.msg = { str, t: 0, hold }; }
  function respawn() {
    Object.assign(G.player, { dead: false, inv: 120, star: 0 });
    def.place();
  }

  function step() {
    kit.tickScreen();
    kit.tickRun();
    const p = G.player;
    if (B.in > 0) B.in--;
    if (B.wipe && ++B.wipe.t >= tools().WIPE) B.wipe = null;
    if (B.msg && ++B.msg.t >= B.msg.hold + tools().FADE) B.msg = null;
    if (B.wait > 0) { B.wait--; if (def.intro) def.intro(); return; }
    const b = def.body();
    B.motes = tools().stepMotes(B.motes, b.x, b.y);
    if (B.phase === 'clear') {
      if (++B.t >= 60 && !B.motes.length) {
        B.phase = 'done';
        if (!def.leave) kit.openPick();
        else if (G.level < def.lines.length) kit.later(kit.nextLevel);
        else def.leave();
      }
      return;
    }
    if (B.phase !== 'play') return;
    if (p.inv > 0) p.inv--;
    if (p.star > 0) p.star--;
    if (G.run.tickShield()) sfx('catch');
    def.idle();
    arms.step();
    if (p.dead && def.noBody) G.parts = G.parts.filter((q) => !q.limb);
    if (p.dead) { if (--G.deathT <= 0) kit.respawn(); return; }
    def.step();
    const g = def.goal();
    if (g.n >= g.of && !p.dead) clear();
  }
  function clear() {
    B.phase = 'clear';
    B.t = 0;
    sfx('popBig');
    G.shake = 14;
    for (const m of def.foes()) {
      for (let i = 0; i < 8; i++) B.motes.push({ x: m.x + rnd(-16, 16), y: m.y + rnd(-16, 16), vx: rnd(-5, 5), vy: rnd(-5, 5), t: 0, wait: rnd(14, 50), size: 8, color: def.looks[B.i].ink || m.color });
    }
    def.wipeFoes();
  }

  // ==================================================================== desenho
  function scene(i) {
    const L = def.looks[i];
    ctx.save();
    ctx.fillStyle = L.bg;
    ctx.fillRect(0, 0, W, H);
    kit.shakeScreen();
    def.paint(L, i);
    arms.draw(L.ink);
    for (const m of B.motes) tools().box(m.color, m.x - 4, m.y - 4, m.size, m.size);
    if (L.ink) for (const q of G.parts) tools().box(L.ink, q.x, q.y, PX, PX);
    else {
      G.rings.forEach(kit.drawRing);
      kit.drawParts();
      G.flashes.forEach(kit.drawFlashCore);
    }
    const p = G.player;
    if (G.shield && !p.dead) { const b = def.body(); kit.drawShield(b.x, b.y); }
    if (i === 2) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      def.bloom();
      arms.bloom();
      for (const m of B.motes) glow(m.x, m.y, m.color, 60, 0.5);
      if (p.star > 0 && !p.dead) { const b = def.body(); glow(b.x, b.y, '#fde047', 170, 0.4); }
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    hud(L);
  }
  /** Vidas à esquerda, o que falta à direita. */
  function hud(L) {
    const me = L.ink || G.run.look().color;
    const left = kit.isTouch() ? 72 : 32;
    const right = W - (kit.isTouch() ? 112 : 32);
    for (let i = 0; i < G.lives; i++) tools().box(me, left + i * 28, 16, 20, 20);
    const g = def.goal();
    text(`${Math.min(g.n, g.of)}/${g.of}`, right, 16, 3, L.msg, 'right', null);
  }
  function draw() {
    if (B.wipe) tools().drawWipe(B.wipe, B.i, (i) => (i < 0 ? ctx.drawImage(snap, 0, 0) : scene(i)));
    else scene(B.i);
    const L = def.looks[B.i];
    if (B.msg) {
      if (def.band) { // o campo tem linhas a mais para se ler por cima
        ctx.globalAlpha = 0.85 * Math.min(clamp(B.msg.t / 20, 0, 1), clamp((B.msg.hold + tools().FADE - B.msg.t) / tools().FADE, 0, 1));
        tools().box(L.bg, 0, MSG_Y - 24, W, 128);
        ctx.globalAlpha = 1;
      }
      tools().drawMsg(B.msg, B.i, MSG_Y, L.msg);
      if (B.level === 1 && !B.wipe) text(def.hints[kit.isTouch() ? 1 : 0], W / 2, MSG_Y + 72, 2, L.msg, 'center', null);
    }
    kit.drawTexts();
    if (B.in > 0) { ctx.fillStyle = `rgba(0,0,0,${B.in / 30})`; ctx.fillRect(0, 0, W, H); }
  }

  return {
    id: def.id,
    name: def.name,
    grid: def.grid,
    free: def.free,
    noGun: def.noGun,
    voiceLines: def.voiceLines,
    ownHud: true,
    weapon: () => def.weapon(),
    enter,
    exit() {},
    step,
    draw,
    body: () => ({ ...def.body(), floor: def.body().y + 30 }),
    clearField() {},
    nextLevel,
    respawn,
    say,
    voices: () => (B.phase === 'play' && !B.wait ? (def.voices || def.foes)().map((m) => ({ at: () => m, ok: () => !m.dead && B.phase === 'play' })) : []),
    onCard: (c) => arms.onCard(c),
    startAnte() {},
    anteText: '',
    progress: () => { const g = def.goal(); return { k: g.n / g.of, label: '' }; },
    debug: () => ({ B, ...def.debug(), arms: arms.debug() }),
  };
};
