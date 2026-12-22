// Modo história ("Story mode"), capítulo 1: raquetes.
//
// Três níveis. Cada inimigo destruído dá-nos o poder dele, e o poder são os gráficos: começa em
// 3 cores chapadas, passa a pixel art simples e depois a néon. No fim a raquete vira o Adamastor
// escolhido, já na gruta.
//
// Aqui só está o campo (raquetes, bola, inimigo). Vidas, nível e modificadores são da Run (run.js).
// Modificadores que já contam aqui: Tiros Rápidos (a bola volta mais depressa para o inimigo),
// Balas Gordas (bola maior), Gelo Eterno (inimigo mais lento) e Escudo de Faíscas (aguenta 1 golo).

window.GRUTA_MODES.story = (kit) => {
  'use strict';

  const { G, W, H, PX, HEROES, ctx, clamp, rnd, pick, snap, held, pressed, sfx, rumble, burst, flashAt, glow, text } = kit;

  // ==================================================================== constantes
  const TOP = 56; // paredes do campo
  const BOT = 640; // o chão da gruta
  const MID_Y = (TOP + BOT) / 2;
  const ME_X = 96;
  const FOE_X = W - 96;
  const HALF_W = 8; // meia largura das raquetes
  const ME_H = 120;
  const ME_SPEED = 10; // px por passo
  const BALL_R = 10;
  const MAX_ANGLE = 0.95; // rad: bola na ponta da raquete
  const LIVES = 3;
  const FADE = 50; // passos que um texto demora a desaparecer
  const WIPE = 55; // passos da onda que troca os gráficos

  /**
   * Os três inimigos. hp = golos para o destruir; speed = px por passo; miss = erro máximo (px) ao
   * adivinhar onde a bola vai cair; react = x a partir do qual começa a reagir.
   */
  const FOES = [
    { hp: 3, h: 120, speed: 4, miss: 100, react: 540, ball: [8.5, 13] },
    { hp: 4, h: 124, speed: 4.4, miss: 105, react: 530, ball: [9, 14] },
    { hp: 5, h: 128, speed: 4.8, miss: 110, react: 520, ball: [9.5, 15] },
  ];
  const INTRO = 'DESTROY THE ENEMY';
  const AFTER = [ // o que se lê depois de cada nível limpo
    'GOOD, KEEP TAKING THEIR POWER',
    'THEIR LIGHT IS YOURS. ONE MORE.',
    'YOU TOOK IT ALL',
  ];

  // Cores de cada fase dos gráficos: [raquete, inimigo, bola]. A fase 0 só usa preto, branco e vermelho.
  const heroColor = () => HEROES[G.hero].color;
  const COLORS = [
    () => ['#ffffff', '#ff2e4d', '#ffffff'],
    () => [heroColor(), '#e0405e', '#fde68a'],
    () => [heroColor(), '#ff3b5c', '#fff7cc'],
    () => [heroColor(), '#ff3b5c', '#fff7cc'],
  ];
  const END = 3; // fase dos gráficos do final: a gruta completa

  let S = null; // o campo
  const run = () => G.run;
  const chapterLevel = () => (G.level - 1) % FOES.length; // 0, 1, 2
  const foeDef = () => FOES[chapterLevel()];
  const ballR = () => BALL_R + run().shotPad() / 2;

  // ==================================================================== montar o campo
  function enter() {
    G.player = { y: MID_Y, vy: 0, inv: 0, dead: false };
    S = { stage: 0, first: true, moved: false, motes: [], trail: [], msg: null, wipe: null, hero: null, serveTo: -1 };
    nextLevel();
  }
  /** Prepara o nível G.level: inimigo novo e o texto de abertura. */
  function nextLevel() {
    S.stage = chapterLevel();
    G.lives = Math.max(G.lives, LIVES);
    newFoe();
    say(S.stage ? AFTER[S.stage - 1] : INTRO);
    S.phase = 'intro';
  }
  function newFoe() {
    const d = foeDef();
    S.foe = { y: MID_Y, h: d.h, hp: d.hp, max: d.hp, miss: 0, hitT: 0, off: 200 }; // off = ainda fora do ecrã
    S.ball = null;
    S.trail = [];
  }
  function say(str, hold = 110) { S.msg = { str, t: 0, hold }; }

  function serve() {
    S.phase = 'play';
    S.first = false;
    S.speed = foeDef().ball[0];
    S.trail = [];
    S.ball = { x: W / 2, y: MID_Y + rnd(-120, 120), vx: 0, vy: 0, wait: 45 };
    aimFoe();
  }
  /** O inimigo volta a adivinhar (com erro) onde a bola vai cair. */
  function aimFoe() { S.foe.miss = rnd(-1, 1) * foeDef().miss; }

  // ==================================================================== jogador
  function stepPlayer() {
    const p = G.player;
    const y0 = p.y;
    const { stick, touchY } = kit.steer();
    let want = (held('md') || held('gd') ? 1 : 0) - (held('mu') || held('gu') ? 1 : 0);
    if (!want) want = stick;
    if (touchY !== null) want = clamp((touchY - p.y) / ME_SPEED, -1.6, 1.6); // a raquete vai atrás do dedo
    p.vy += clamp(want * ME_SPEED - p.vy, -2.5, 2.5);
    if (touchY !== null) p.vy = want * ME_SPEED;
    p.y = clamp(p.y + p.vy, TOP + ME_H / 2, BOT - ME_H / 2);
    p.vy = p.y - y0;
    if (want && S.phase === 'play') S.moved = true;
  }

  // ==================================================================== bola
  /** Altura a que a bola vai passar em x, já com os ressaltos nas paredes. */
  function predict(b, x) {
    const r = ballR();
    const lo = TOP + r;
    const span = BOT - r - lo;
    const y = b.y + (b.vy / b.vx) * (x - b.x) - lo;
    const m = ((y % (2 * span)) + 2 * span) % (2 * span);
    return lo + (m > span ? 2 * span - m : m);
  }
  /** Bate numa raquete: o ângulo depende de onde acerta, e cada toque acelera a bola. */
  function bounceOff(y, h, dir) {
    const b = S.ball;
    const off = clamp((b.y - y) / (h / 2 + ballR()), -1, 1);
    S.speed = Math.min(foeDef().ball[1], S.speed * 1.06);
    const v = S.speed * (dir > 0 ? run().projSpeed() : 1);
    const a = off * MAX_ANGLE + rnd(-0.06, 0.06);
    b.vx = Math.cos(a) * v * dir;
    b.vy = Math.sin(a) * v;
    const [me, foe] = COLORS[S.stage]();
    hitFx(b.x, b.y, dir > 0 ? me : foe, 6 + S.stage * 6);
    sfx(dir > 0 ? 'paddle' : 'paddle2');
  }
  /** Efeito de impacto, conforme o que os gráficos desta fase já sabem fazer. */
  function hitFx(x, y, color, n) {
    if (S.stage === 0) return;
    burst(x, y, [color, '#ffffff'], n, 4);
    if (S.stage > 1) flashAt(x, y, color, 130, 9);
  }

  function stepBall() {
    const b = S.ball;
    const p = G.player;
    const f = S.foe;
    if (b.wait > 0) {
      if (--b.wait === 0) {
        const a = rnd(-0.45, 0.45);
        b.vx = Math.cos(a) * S.speed * S.serveTo;
        b.vy = Math.sin(a) * S.speed;
        sfx('paddle');
      }
      return;
    }
    const r = ballR();
    const x0 = b.x;
    S.trail.push({ x: b.x, y: b.y });
    if (S.trail.length > 14) S.trail.shift();
    b.x += b.vx;
    b.y += b.vy;
    if ((b.y < TOP + r && b.vy < 0) || (b.y > BOT - r && b.vy > 0)) {
      b.y = clamp(b.y, TOP + r, BOT - r);
      b.vy = -b.vy;
      sfx('wall');
      hitFx(b.x, b.y < MID_Y ? TOP : BOT, '#94a3b8', 4);
    }
    const meFace = ME_X + HALF_W + r;
    const foeFace = FOE_X - HALF_W - r;
    if (b.vx < 0 && x0 >= meFace && b.x < meFace && Math.abs(b.y - p.y) <= ME_H / 2 + r) {
      b.x = meFace;
      bounceOff(p.y, ME_H, 1);
      rumble(0.15, 40);
      aimFoe();
    } else if (b.vx > 0 && x0 <= foeFace && b.x > foeFace && Math.abs(b.y - f.y) <= f.h / 2 + r) {
      b.x = foeFace;
      f.hitT = 6;
      bounceOff(f.y, f.h, -1);
    } else if (b.x < -r) {
      if (run().absorbHit()) { // o Escudo de Faíscas devolve a bola
        b.x = r;
        b.vx = Math.abs(b.vx);
        S.trail = [];
        sfx('zap2');
      } else loseBall();
    } else if (b.x > W + r) hurtFoe();
  }

  function stepFoe() {
    const f = S.foe;
    const b = S.ball;
    if (f.off > 0) f.off = Math.max(0, f.off - 5);
    if (f.hitT > 0) f.hitT--;
    let want = MID_Y;
    let k = 0.35; // sem bola para defender volta devagar ao meio
    if (S.phase === 'play' && b.vx > 0) {
      if (b.x < foeDef().react) return;
      want = predict(b, FOE_X - HALF_W - ballR()) + f.miss;
      k = 1;
    }
    const sp = foeDef().speed * k * run().monsterMul();
    f.y = clamp(f.y + clamp(want - f.y, -sp, sp), TOP + f.h / 2, BOT - f.h / 2);
  }

  // ==================================================================== golos
  function loseBall() {
    S.ball = null;
    S.trail = [];
    S.serveTo = -1;
    G.lives--;
    sfx('miss');
    rumble(0.6, 200);
    if (S.stage) G.shake = 10;
    S.phase = 'point';
    S.t = 0;
    if (G.lives <= 0) { // sem ecrã de fim de jogo: repete-se só este nível
      G.lives = LIVES;
      newFoe();
      S.foe.off = 0;
      say('TRY AGAIN', 60);
      S.phase = 'intro';
    }
  }
  /** Cada golo arranca um bocado ao inimigo. */
  function hurtFoe() {
    const f = S.foe;
    const y = S.ball.y;
    S.ball = null;
    S.trail = [];
    S.serveTo = 1;
    f.hp--;
    f.hitT = 30;
    sfx('score');
    const color = COLORS[S.stage]()[1];
    if (S.stage) G.shake = 8;
    hitFx(W - 8, y, color, 20);
    if (f.hp > 0) {
      shatter(10);
      f.h = Math.round(foeDef().h * (0.55 + (0.45 * f.hp) / f.max));
      S.phase = 'point';
      S.t = 0;
      return;
    }
    shatter(60);
    if (S.stage) G.shake = 20;
    if (S.stage > 1) flashAt(FOE_X, f.y, color, 420, 20);
    sfx('popBig');
    rumble(0.8, 350);
    S.phase = 'clear';
    S.t = 0;
  }
  /** Bocados do inimigo: saltam e depois voam para a nossa raquete (é o poder dele). */
  function shatter(n) {
    const f = S.foe;
    const color = COLORS[S.stage]()[1];
    for (let i = 0; i < n; i++) {
      S.motes.push({
        x: FOE_X + rnd(-HALF_W, HALF_W), y: f.y + rnd(-f.h / 2, f.h / 2), vx: rnd(-7, 2), vy: rnd(-6, 6),
        t: 0, wait: rnd(18, 50), color, size: pick([8, 8, 12]),
      });
    }
  }
  function stepMotes() {
    const p = G.player;
    for (const m of S.motes) {
      m.t++;
      if (m.t > m.wait) {
        const dx = ME_X - m.x;
        const dy = p.y - m.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(26, 4 + (m.t - m.wait) * 0.7);
        m.vx = (dx / d) * sp;
        m.vy = (dy / d) * sp;
        if (d < sp + 14) {
          m.dead = true;
          S.glowT = 14;
          if (G.tick % 3 === 0) sfx('catch');
        }
      } else { m.vx *= 0.95; m.vy *= 0.95; }
      m.x += m.vx;
      m.y += m.vy;
    }
    S.motes = S.motes.filter((m) => !m.dead);
    if (S.glowT > 0) S.glowT--;
  }

  // ==================================================================== passo
  function step() {
    kit.tickScreen();
    if (run().tickShield()) sfx('catch');
    if (S.wipe && ++S.wipe.t >= WIPE) S.wipe = null;
    if (S.msg && ++S.msg.t >= S.msg.hold + FADE) S.msg = null;
    if (S.phase === 'end') { stepEnd(); return; }
    stepPlayer();
    stepMotes();
    if (S.phase === 'clear') { stepClear(); return; }
    stepFoe();
    if (S.phase === 'intro' && (!S.msg || S.msg.t >= S.msg.hold)) serve(); // o texto começa a sumir: joga-se
    else if (S.phase === 'point' && ++S.t > 40) serve();
    else if (S.phase === 'play') stepBall();
  }

  /** Inimigo destruído: absorve-se o poder e os gráficos melhoram a partir da nossa raquete. */
  function stepClear() {
    if (++S.t < 60 || S.motes.length) return;
    const from = S.stage;
    if (from < FOES.length - 1) {
      G.level++;
      nextLevel();
    } else {
      S.stage = END;
      S.phase = 'end';
      S.t = 0;
      S.hero = { x: ME_X, y: G.player.y + 44, vy: 0, walk: 0, land: false };
      say(AFTER[2], 130);
    }
    S.wipe = { t: 0, from, x: ME_X, y: G.player.y };
    G.parts = [];
    sfx('power');
    rumble(0.4, 300);
  }

  /** Final: a raquete virou Adamastor. Cai no chão da gruta e anda até ao meio. */
  function stepEnd() {
    const h = S.hero;
    S.t++;
    if (S.t < WIPE) return;
    if (!h.land) {
      h.vy += 0.6;
      h.y += h.vy;
      if (h.y >= BOT) {
        h.y = BOT;
        h.land = true;
        G.shake = 8;
        sfx('runner');
        burst(h.x, BOT, ['#94a3b8', '#475569'], 14, 4);
      }
    } else if (h.x < W / 2) {
      h.x = Math.min(W / 2, h.x + 4.5);
      h.walk += 0.22;
    } else if (!h.done) {
      h.done = S.t;
      flashAt(h.x, BOT - 50, heroColor(), 300, 20);
      sfx('life');
    }
    if (h.done && S.t > h.done + 60 && (pressed('ok') || kit.clicked())) kit.toTitle();
  }

  // ==================================================================== desenho: fundos
  /** Fundo da fase 1: a gruta em meia dúzia de cores chapadas, sem brilhos. */
  const flatBg = (() => {
    const c = document.createElement('canvas');
    c.width = W / PX;
    c.height = H / PX;
    const g = c.getContext('2d');
    const rect = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const top = TOP / PX;
    const bot = BOT / PX;
    rect('#1b1d42', 0, 0, c.width, c.height);
    for (let x = 0; x < c.width; x += 8) { // montes em degraus
      const a = Math.round((Math.sin(x * 0.035) + Math.sin(x * 0.09 + 2)) * 2) * 4;
      rect('#262a5c', x, bot - 40 - a, 8, 40 + a);
      const b = Math.round((Math.sin(x * 0.05 + 4) + Math.sin(x * 0.021)) * 2) * 4;
      rect('#343a78', x, bot - 16 - b, 8, 16 + b);
      const s = Math.max(0, Math.round((Math.sin(x * 0.11) + Math.sin(x * 0.047 + 1)) * 2)) * 4;
      rect('#262a5c', x, top, 8, 4 + s);
    }
    for (let i = 0; i < 46; i++) rect(i % 5 ? '#4b52a0' : '#8f98e8', (i * 73) % c.width, top + 14 + ((i * 41) % 76), 1, 1);
    rect('#0f1028', 0, 0, c.width, top);
    rect('#0f1028', 0, bot, c.width, c.height - bot);
    for (let x = 0; x < c.width; x += 8) { // tijolos das paredes
      rect('#5a62b8', x, top - 2, 7, 2);
      rect('#5a62b8', x, bot, 7, 2);
      rect('#343a78', x + 4, bot + 3, 7, 2);
    }
    return c;
  })();

  const box = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x / PX) * PX, Math.round(y / PX) * PX, w, h); };

  function drawBack(st) {
    if (st === 0) {
      box('#000000', 0, 0, W, H);
      box('#ffffff', 0, TOP - 8, W, 8);
      box('#ffffff', 0, BOT, W, 8);
      for (let y = TOP + 16; y < BOT - 16; y += 48) box('#ffffff', W / 2 - 4, y, 8, 24);
      return;
    }
    if (st === 1) {
      ctx.drawImage(flatBg, 0, 0, W, H);
      for (let y = TOP + 16; y < BOT - 16; y += 32) box('#4b52a0', W / 2 - 4, y, 8, 16);
      return;
    }
    kit.drawWorld();
    if (st === END) return;
    ctx.fillStyle = 'rgba(3,3,8,.35)';
    ctx.fillRect(0, 0, W, H);
    box('rgba(5,4,12,.85)', 0, 0, W, TOP - PX);
    for (let y = TOP + 16; y < BOT - 16; y += 32) box('rgba(103,232,249,.28)', W / 2 - 2, y, PX, 16);
    box('#67e8f9', 0, TOP - PX, W, PX);
    box('#67e8f9', 0, BOT, W, PX);
  }

  // ==================================================================== desenho: raquetes e bola
  function drawPaddle(st, x, y, h, color, mine) {
    const left = x - HALF_W;
    const top = y - h / 2;
    if (st === 0) { box(color, left, top, HALF_W * 2, h); return; }
    if (st === 1) { // três tons e gomos
      const n = Math.round(h / PX);
      box('#0f1028', left - PX, top - PX, HALF_W * 2 + 2 * PX, n * PX + 2 * PX);
      box(color, left, top, HALF_W * 2, n * PX);
      box('#ffffff', mine ? left + 3 * PX : left, top + PX, PX, (n - 2) * PX);
      for (let i = 5; i < n - 1; i += 6) box('#0f1028', left, top + i * PX, HALF_W * 2, PX);
      return;
    }
    // néon: moldura da cor, miolo quase branco
    box(color, left, top, HALF_W * 2, h);
    box('#ffffff', left + PX, top + PX, HALF_W * 2 - 2 * PX, h - 2 * PX);
    box(color, left + PX, y - PX, HALF_W * 2 - 2 * PX, 2 * PX);
  }

  function drawFoe(st) {
    const f = S.foe;
    if (f.hp <= 0 || (S.wipe && st === S.wipe.from)) return; // na onda, o novo só aparece no lado novo
    const x = FOE_X + f.off;
    const blink = f.hitT > 6 && (f.hitT >> 2) & 1;
    const color = COLORS[st]()[1];
    if (st === 0) { if (!blink) drawPaddle(0, x, f.y, f.h, color); return; }
    if (st === 1) { // a raquete já tem um olho, que segue a bola
      drawPaddle(1, x, f.y, f.h, blink ? '#ffffff' : color);
      const look = S.ball ? clamp(Math.round((S.ball.y - f.y) / 90), -1, 1) : 0;
      box('#0f1028', x - 5 * PX, f.y - 3 * PX, 7 * PX, 7 * PX);
      box('#ffffff', x - 4 * PX, f.y - 2 * PX, 5 * PX, 5 * PX);
      box('#0f1028', x - 4 * PX, f.y + (look - 0.5) * PX, 2 * PX, 2 * PX);
      return;
    }
    // néon: um Trovejante a segurar uma barreira
    kit.drawFlyer({ kind: 'big', x: x + 48, y: f.y, hp: 2, hitT: f.hitT > 6 ? f.hitT : 0 });
    drawPaddle(2, x, f.y, f.h, blink ? '#ffffff' : color);
  }

  function drawBall(st) {
    const b = S.ball;
    if (!b || (b.wait > 0 && (b.wait >> 3) & 1)) return;
    const r = ballR();
    const color = COLORS[st]()[2];
    if (st === 0) { box(color, b.x - r, b.y - r, r * 2, r * 2); return; }
    const trail = b.vx > 0 ? COLORS[st]()[0] : COLORS[st]()[1];
    S.trail.forEach((q, i) => {
      const k = (i + 1) / S.trail.length;
      if (st === 1) { if (i % 4 === 1) box(trail, q.x - PX, q.y - PX, 2 * PX, 2 * PX); return; }
      const s = Math.max(1, Math.round((k * r * 1.6) / PX)) * PX;
      ctx.globalAlpha = k * 0.6;
      box(trail, q.x - s / 2, q.y - s / 2, s, s);
    });
    ctx.globalAlpha = 1;
    const n = Math.round((r * 2) / PX) * PX; // redonda: um quadrado sem os cantos
    box(color, b.x - n / 2 + PX, b.y - n / 2, n - 2 * PX, n);
    box(color, b.x - n / 2, b.y - n / 2 + PX, n, n - 2 * PX);
    box('#ffffff', b.x - n / 2 + PX, b.y - n / 2 + PX, 2 * PX, 2 * PX);
  }

  /** Vida dos dois lados, por cima da parede. */
  function drawPips(st) {
    const [me, foe] = COLORS[st]();
    const s = st === 0 ? 16 : 20;
    const left = kit.isTouch() ? 72 : 32;
    const right = W - (kit.isTouch() ? 112 : 32) - s;
    const pip = (x, color, on) => {
      if (st === 0) { if (on) box(color, x, 16, s, s); return; }
      box(color, x, 16, s, s);
      if (!on) box('#0f1028', x + PX, 16 + PX, s - 2 * PX, s - 2 * PX);
      else box('#ffffff', x + PX, 16 + PX, PX, PX);
    };
    for (let i = 0; i < Math.max(LIVES, G.lives); i++) pip(left + i * 28, me, i < G.lives);
    for (let i = 0; i < S.foe.max; i++) pip(right - i * 28, foe, i < S.foe.hp);
  }

  /** Setas a pulsar por cima e por baixo da raquete, até o jogador se mexer. */
  function drawHint(st) {
    if (S.moved || S.phase !== 'play' || (G.tick >> 4) & 1) return;
    const color = COLORS[st]()[0];
    text('▲', ME_X, G.player.y - ME_H / 2 - 52, 4, color, 'center', null);
    text('▼', ME_X, G.player.y + ME_H / 2 + 24, 4, color, 'center', null);
  }

  function drawBloom(st) {
    const [me, foe, ball] = COLORS[st]();
    const p = G.player;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bar = (x, y, h, color) => { for (let i = -1; i <= 1; i++) glow(x, y + (i * h) / 3, color, 130, 0.4); };
    bar(ME_X, p.y, ME_H, me);
    if (S.foe.hp > 0) bar(FOE_X + S.foe.off, S.foe.y, S.foe.h, foe);
    if (S.ball) {
      glow(S.ball.x, S.ball.y, ball, 120, 0.8);
      glow(S.ball.x, S.ball.y, S.ball.vx > 0 ? me : foe, 240, 0.35);
    }
    for (const m of S.motes) glow(m.x, m.y, m.color, 60, 0.5);
    for (const f of G.flashes) glow(f.x, f.y, f.color, f.size * 1.6, f.t / f.max);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ==================================================================== desenho: a cena numa fase dos gráficos
  function drawStage(st) {
    if (st === 0 && S.first) { // abertura: só o texto
      box('#000000', 0, 0, W, H);
      return;
    }
    ctx.save();
    if (st) kit.shakeScreen();
    drawBack(st);
    if (st === END) drawEnd();
    else {
      drawPips(st);
      const p = G.player;
      drawFoe(st);
      drawPaddle(st, ME_X, p.y, ME_H, S.glowT > 0 && (S.glowT >> 1) & 1 ? COLORS[st]()[1] : COLORS[st]()[0], true);
      drawBall(st);
      for (const m of S.motes) box(m.color, m.x - m.size / 2, m.y - m.size / 2, m.size, m.size);
      if (st > 1) { kit.drawParts(); drawBloom(st); } else if (st === 1) for (const q of G.parts) box(q.color, q.x, q.y, PX, PX);
      drawHint(st);
    }
    ctx.restore();
  }

  function drawEnd() {
    const h = S.hero;
    const t = S.t;
    kit.drawFlyer({ kind: 'big', x: 960 + Math.sin(t * 0.01) * 60, y: 230 + Math.sin(t * 0.03) * 20 });
    kit.drawFlyer({ kind: 'small', x: 330 + Math.sin(t * 0.02) * 60, y: 250 + Math.cos(t * 0.05) * 24 });
    kit.drawHero(h.x, h.y, HEROES[G.hero], { facing: 1, walk: h.walk, moving: h.land && !h.done, aim: h.done ? 'up' : null, ready: true });
    kit.drawParts();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(h.x, h.y - 50, heroColor(), 260, 0.35);
    for (const f of G.flashes) glow(f.x, f.y, f.color, f.size * 1.6, f.t / f.max);
    ctx.restore();
    ctx.globalAlpha = 1;
    if (!h.done) return;
    const k = clamp((t - h.done) / 40, 0, 1);
    ctx.globalAlpha = k;
    kit.titleText('TO BE CONTINUED', W / 2, 330, 9, '#a5f3fc', '#8b5cf6');
    if (t > h.done + 60) text(kit.isTouch() ? 'TOCA PARA VOLTAR AO MENU' : 'ENTER, A OU CLIQUE PARA VOLTAR AO MENU', W / 2, 450, 2, '#cbd5e1', 'center');
    ctx.globalAlpha = 1;
  }

  // ==================================================================== desenho: textos
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const melt = document.createElement('canvas');
  /** Texto a desfazer-se pixel a pixel (k = 1 inteiro, 0 nada): na fase 0 não há meios-tons. */
  function meltText(str, x, y, s, color, k) {
    const src = kit.textCanvas(str, color);
    melt.width = src.width; // também limpa
    melt.height = src.height;
    const g = melt.getContext('2d');
    g.drawImage(src, 0, 0);
    for (let j = 0; j < src.height; j++) for (let i = 0; i < src.width; i++) if ((BAYER[(j % 4) * 4 + (i % 4)] + 0.5) / 16 > k) g.clearRect(i, j, 1, 1);
    ctx.drawImage(melt, Math.round(x - (src.textW * s) / 2), y - 2 * s, src.width * s, src.height * s);
  }
  function drawMsg() {
    const m = S.msg;
    if (!m) return;
    const k = Math.min(clamp(m.t / 20, 0, 1), clamp((m.hold + FADE - m.t) / FADE, 0, 1));
    const s = m.str.length > 20 ? 5 : 8;
    const y = S.stage === END ? 110 : 300;
    if (S.stage === 0) { meltText(m.str, W / 2, y, s, '#ffffff', k); return; }
    ctx.globalAlpha = k;
    if (S.stage === 1) text(m.str, W / 2, y, s, '#fde68a', 'center', '#0f1028');
    else kit.titleText(m.str, W / 2, y, s, '#a5f3fc', '#8b5cf6');
    ctx.globalAlpha = 1;
  }

  /** Recorta um círculo em degraus de pixel. */
  function clipCircle(x, y, r) {
    const s = PX * 2;
    ctx.beginPath();
    for (let j = -Math.ceil(r / s); j <= r / s; j++) {
      const w = Math.round(Math.sqrt(Math.max(0, r * r - (j * s) ** 2)) / s) * s;
      if (w) ctx.rect(x - w, Math.round(y / s) * s + j * s, 2 * w, s);
    }
    ctx.clip();
  }
  function draw() {
    if (S.wipe) { // os gráficos novos abrem em onda a partir da nossa raquete
      const k = S.wipe.t / WIPE;
      drawStage(S.wipe.from);
      ctx.save();
      clipCircle(S.wipe.x, S.wipe.y, k * k * 1400);
      drawStage(S.stage);
      ctx.restore();
    } else drawStage(S.stage);
    drawMsg();
  }

  // ==================================================================== o modo
  return {
    id: 'story',
    name: 'Story',
    grid: false,
    vertical: true,
    ownHud: true,
    weapon: () => 'blaster',
    enter,
    exit() {},
    step,
    draw,
    body: () => ({ x: ME_X, y: G.player.y, floor: BOT }),
    clearField() {},
    nextLevel,
    respawn() {},
    onCard() {},
    startAnte() {},
    anteText: '',
    progress: () => ({ k: 1 - S.foe.hp / S.foe.max, label: '' }),
    levels: FOES.length,
    blurb: { name: 'CAPÍTULO 1', desc: 'Destrói o inimigo e fica com o poder dele' },
    help: (touch) => (touch
      ? ['3 NÍVEIS · CADA INIMIGO DESTRUÍDO MELHORA OS GRÁFICOS', 'TELEMÓVEL: ARRASTA O DEDO PARA CIMA E PARA BAIXO, A RAQUETE VAI ATRÁS']
      : ['3 NÍVEIS · CADA INIMIGO DESTRUÍDO MELHORA OS GRÁFICOS', 'W/S OU ↑/↓ MEXE A RAQUETE · COMANDO XBOX: ANALÓGICO OU D-PAD · ESC / ☰ PAUSA']),
    debug: () => S,
  };
};
