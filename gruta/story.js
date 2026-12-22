// Modo história ("Story mode"): uma coisa sem corpo que fica com o poder de tudo o que derrota.
//
//   1. Raquetes (aqui): cada inimigo destruído melhora os gráficos. No fim oferecem-lhe um corpo.
//   2. Grelha vista de cima, sem arma (flat.js). No fim o tabuleiro roda e oferecem-lhe uma arma.
//   3. O Crossing mode normal (crossing.js).
//   4+. Outros jogos antigos, um por capítulo: snake.js, maze.js, space.js, wall.js, city.js,
//       swarm.js. Entre jogos a personagem fala sozinha (doubt.js). No fim volta aqui para o final.
//
// O realizador (G.story) liga os capítulos pela ordem da lista CHAPTERS. Cada um tem LAST_LEVEL níveis (G.level
// volta a 1) e é um modo à parte, com a mesma Run. Do 4.º em diante, tirar um da lista não mexe com os outros.
//
// O resto deste ficheiro é o capítulo 1 (raquetes, bola, inimigo). Vidas, nível e modificadores são da Run (run.js).
// Modificadores que já contam aqui: Tiros Rápidos (a bola volta mais depressa para o inimigo),
// Balas Gordas (bola maior), Gelo Eterno (inimigo mais lento) e Escudo de Faíscas (aguenta 1 golo).

window.GRUTA_MODES.story = (kit) => {
  'use strict';

  const { G, W, H, PX, ctx, clamp, rnd, pick, snap, held, pressed, sfx, rumble, burst, flashAt, glow, text, later } = kit;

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
  const heroColor = () => G.run.look().color;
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

  // ==================================================================== o realizador
  const LAST_LEVEL = 3; // níveis de cada capítulo
  /** Os capítulos, por ordem: [id do modo, nome no modo dev]. Do 4.º em diante podem trocar de ordem ou sair. */
  const CHAPTERS = [
    ['story', 'RAQUETES'],
    ['flat', 'GRELHA'],
    ['crossing', 'CROSSING'],
    ['snake', 'SERPENTE'],
    ['maze', 'LABIRINTO'],
    ['space', 'ÓRBITA'],
    ['wall', 'MURALHA'],
    ['city', 'CIDADE'],
    ['swarm', 'ENXAME'],
  ];
  const chapters = () => CHAPTERS.filter(([id]) => kit.MODES[id]);
  const chapterNo = () => chapters().findIndex(([id]) => id === G.story.chapter);
  const nextChapter = () => (chapters()[chapterNo() + 1] || [])[0];
  const SKINS = ['#3da5ff', '#22d3ee', '#2dd4bf', '#4ade80', '#fde047', '#ff8a00', '#f472b6', '#c084fc', '#f8fafc'];
  const ASK_BODY = ['WOULD YOU LIKE TO BE GIVEN A BODY?'];
  const ASK_WEAPON = ['WOULD YOU LIKE A WEAPON', 'TO DESTROY YOUR ENEMIES?'];
  const TAKE_WEAPON = ['THEY WILL NOT STOP HUNTING YOU.', 'TAKE THE WEAPON.'];
  const FINALE = 'NOTHING IS LEFT TO STOP US';

  const mind = window.GRUTA_MIND(kit);
  const doubt = window.GRUTA_DOUBT(kit);
  const newVoice = window.GRUTA_VOICES(kit);
  const director = {
    finale: false,
    awake: false, // já teve a visão que acaba em "GROW"
    /** Perdeu as vidas todas: repete só este nível. */
    retry() {
      G.lives = LIVES;
      kit.MODES[G.story.chapter].nextLevel();
      kit.MODES[G.story.chapter].respawn();
      G.story.say('TRY AGAIN');
    },
    say(str) {
      const m = kit.MODES[G.story.chapter];
      if (m.say) m.say(str);
      else G.banner = { text: str, t: 130 };
    },
    /** Nível limpo (do capítulo 3 em diante). Devolve true se a história trata do que vem a seguir. */
    cleared() {
      const last = G.level >= LAST_LEVEL;
      if (last && !nextChapter()) { travel(() => { G.story.finale = true; go('story'); }); return true; }
      if (!run().armed) { // daqui para a frente não se passa sem arma
        later(() => (last ? askWeapon(() => travel(() => go(nextChapter())), true) : askWeapon(kit.nextLevel)));
        return true;
      }
      if (!G.story.awake) { // antes do primeiro modificador, a visão
        G.story.awake = true;
        later(() => { G.ask = mind.vision(() => { G.ask = null; later(kit.openPick); }); });
        return true;
      }
      if (last) G.bossReward = true; // fim de capítulo: modificador grande
      return false;
    },
    /** Escolhido o modificador: se o capítulo acabou passa ao seguinte. */
    advance() {
      if (G.level < LAST_LEVEL || !nextChapter()) return false;
      travel(() => { go(nextChapter()); run().fillShield(); });
      return true;
    },
    /** As vozes dos inimigos, cada vez com mais medo. */
    tick(mode) { G.story.voice.step(mode.voices ? mode.voices() : [], clamp(Math.floor((chapterNo() * 3) / chapters().length), 0, 2)); },
    /** Fim do capítulo 2: a conversa e depois a oferta da arma. */
    askWeapon: () => travel(() => askWeapon(startCrossing)),
  };
  /** Entre dois jogos a personagem fala sozinha; depois segue-se next(). */
  function travel(next) {
    later(() => { G.ask = doubt(chapterNo() + 1, nextChapter() || 'end', () => { G.ask = null; later(next); }); });
  }
  /** Muda de capítulo. */
  function go(id) {
    G.story.chapter = id;
    G.level = 1;
    run().multiSeen = undefined; // conta por níveis, que voltaram a 1
    G.lives = Math.max(G.lives, LIVES);
    kit.enterMode(id);
  }
  function startCrossing() { go('crossing'); }

  /** Oferece a arma. Quem recusa joga o nível seguinte a fugir, e volta a ser perguntado no fim dele; forced = já não há "não". */
  function askWeapon(next, forced) {
    if (forced) {
      const take = () => { run().armed = true; sfx('power'); next(); };
      ask(TAKE_WEAPON, [['YES', take], ['GIVE IT TO ME', take]], true);
      return;
    }
    ask(ASK_WEAPON, [
      ['YES', () => { run().armed = true; sfx('power'); next(); G.story.say('TAKE THEIR POWER'); }],
      ['NO', () => { run().armed = false; next(); G.story.say('THEN RUN'); }],
    ], true);
  }
  /** Oferece o corpo. Sem corpo não se sai daqui: quem recusa fica só com respostas que dizem sim. */
  function askBody(again) {
    ask(again ? ['WITHOUT A BODY', 'YOU WILL NEVER LEAVE THIS PLACE'] : ASK_BODY, [
      [again ? 'GIVE ME A BODY' : 'YES', giveBody],
      again ? ['YES', giveBody] : ['NO', () => { sfx('miss'); G.shake = 14; askBody(true); }],
    ]);
  }

  // ==================================================================== perguntas
  const optBox = (i, n) => ({ x: W / 2 - (n * 300 - 20) / 2 + i * 300, y: 260, w: 280, h: 56 });
  /** Pergunta escrita letra a letra. opts: [[texto, ação], ...]; dim escurece o que está por trás. */
  function ask(lines, opts, dim) {
    const total = lines.join('').length;
    let t = 0;
    let sel = 0;
    const shown = () => Math.floor(t / 2);
    const choose = (i) => { G.ask = null; sfx('select'); opts[i][1](); };
    G.ask = {
      sel: () => sel,
      step() {
        t++;
        if (shown() <= total && t % 6 === 0) sfx('wall');
        if (t < 20) return; // para não responder com a tecla que se vinha a carregar
        if (shown() < total) { if (pressed('ok') || kit.clicks.length) t = total * 2; return; }
        if (pressed('left') || pressed('fl')) { sel = (sel + opts.length - 1) % opts.length; sfx('select'); }
        if (pressed('right') || pressed('fr')) { sel = (sel + 1) % opts.length; sfx('select'); }
        for (const c of kit.clicks) for (let i = 0; i < opts.length; i++) if (kit.hit(c, optBox(i, opts.length))) { choose(i); return; }
        if (pressed('ok')) choose(sel);
      },
      draw() {
        if (dim) { ctx.fillStyle = `rgba(3,3,8,${0.7 * clamp(t / 20, 0, 1)})`; ctx.fillRect(0, 0, W, H); }
        let left = shown();
        lines.forEach((l, i) => {
          const part = l.slice(0, Math.max(0, left)); // o resto fica em branco para a linha não andar
          left -= l.length;
          if (!part) return;
          const s = 5;
          const x0 = W / 2 - (kit.textCanvas(l, '#ffffff').textW * s) / 2;
          text(part, x0, 200 - (lines.length - 1 - i) * 56, s, '#a5f3fc', 'left', '#1e1240');
        });
        if (shown() >= total) opts.forEach(([label], i) => kit.button(optBox(i, opts.length), label, i === sel));
      },
    };
  }

  const skinBox = (i) => ({ x: W / 2 - (SKINS.length * 72 - 16) / 2 + i * 72, y: 548, w: 56, h: 56 });
  const okBox = { x: W / 2 - 140, y: 628, w: 280, h: 56 };
  /** A raquete vira corpo e escolhe-se a cor, que se vê logo no boneco. */
  function giveBody() {
    const h = S.hero;
    h.form = 'body';
    G.shake = 14;
    flashAt(h.x, h.y - 50, heroColor(), 420, 24);
    burst(h.x, h.y - 50, [heroColor(), '#ffffff'], 40, 7);
    sfx('power');
    rumble(0.6, 300);
    let t = 0;
    let sel = Math.max(0, SKINS.indexOf(heroColor()));
    const set = (i) => { sel = (i + SKINS.length) % SKINS.length; run().bodyColor = SKINS[sel]; sfx('select'); };
    const done = () => {
      run().bodyColor = SKINS[sel];
      G.ask = null;
      S.phase = 'walk';
      sfx('life');
      flashAt(h.x, h.y - 50, SKINS[sel], 300, 20);
      say('NOW YOU CAN WALK', 90);
    };
    G.ask = {
      step() {
        t++;
        if (t < 20) return;
        if (pressed('left') || pressed('fl')) set(sel - 1);
        if (pressed('right') || pressed('fr')) set(sel + 1);
        for (const c of kit.clicks) {
          for (let i = 0; i < SKINS.length; i++) if (kit.hit(c, skinBox(i))) set(i);
          if (kit.hit(c, okBox)) { done(); return; }
        }
        if (pressed('ok')) done();
      },
      draw() {
        kit.titleText('CHOOSE THE COLOUR OF YOUR BODY', W / 2, 200, 5, '#a5f3fc', '#8b5cf6');
        SKINS.forEach((c, i) => {
          const b = skinBox(i);
          if (i === sel) box('#ffffff', b.x - 2 * PX, b.y - 2 * PX, b.w + 4 * PX, b.h + 4 * PX);
          box('#0b0915', b.x - PX, b.y - PX, b.w + 2 * PX, b.h + 2 * PX);
          box(c, b.x, b.y, b.w, b.h);
        });
        kit.button(okBox, 'THIS IS ME', true);
      },
    };
  }

  // ==================================================================== montar o campo
  function enter() {
    if (!G.story) G.story = { ...director, chapter: 'story', motifs: mind.motifs(), voice: newVoice() };
    G.player = { y: MID_Y, vy: 0, inv: 0, dead: false };
    if (G.story.finale) { // veio do último capítulo
      S = { stage: END, phase: 'finale', t: 0, motes: [], trail: [], msg: null, wipe: null, foe: null, hero: { x: -40, y: BOT, vy: 0, walk: 0, form: 'body' } };
      say(FINALE, 130);
      return;
    }
    S = { stage: 0, first: true, moved: false, motes: [], trail: [], msg: null, wipe: null, hero: null, serveTo: -1 };
    nextLevel();
  }
  /** Prepara o nível G.level: inimigo novo e o texto de abertura. */
  function nextLevel() {
    S.stage = chapterLevel();
    if (S.stage) S.first = false;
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
  /** Um passo dos bocados: saltam, esperam e vão ter a (x, y). Devolve os que ainda não chegaram. */
  function stepMotes(motes, x, y, onHit) {
    for (const m of motes) {
      m.t++;
      if (m.t > m.wait) {
        const dx = x - m.x;
        const dy = y - m.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(26, 4 + (m.t - m.wait) * 0.7);
        m.vx = (dx / d) * sp;
        m.vy = (dy / d) * sp;
        if (d < sp + 14) {
          m.dead = true;
          if (onHit) onHit();
          if (G.tick % 3 === 0) sfx('catch');
        }
      } else { m.vx *= 0.95; m.vy *= 0.95; }
      m.x += m.vx;
      m.y += m.vy;
    }
    return motes.filter((m) => !m.dead);
  }

  // ==================================================================== passo
  function step() {
    kit.tickScreen();
    if (run().tickShield()) sfx('catch');
    if (S.wipe && ++S.wipe.t >= WIPE) S.wipe = null;
    if (S.msg && ++S.msg.t >= S.msg.hold + FADE) S.msg = null;
    if (S.stage === END) { stepEnd(); return; }
    stepPlayer();
    if (S.glowT > 0) S.glowT--;
    S.motes = stepMotes(S.motes, ME_X, G.player.y, () => { S.glowT = 14; });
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
      S.hero = { x: ME_X, y: G.player.y + 44, vy: 0, walk: 0, land: false, form: 'paddle' };
      say(AFTER[2], 130);
    }
    S.wipe = { t: 0, from, x: ME_X, y: G.player.y };
    G.parts = [];
    sfx('power');
    rumble(0.4, 300);
  }

  /**
   * Cenas na gruta completa. 'end': a raquete vai ao meio e oferecem-lhe um corpo; 'walk': com corpo,
   * cai no chão e sai pela direita para o capítulo 2; 'finale': o fim da história, por agora.
   */
  const FLOAT_Y = 480; // pés do boneco enquanto se escolhe
  function stepEnd() {
    const h = S.hero;
    S.t++;
    if (S.phase === 'end') {
      if (S.t < WIPE) return;
      h.x += (W / 2 - h.x) * 0.05;
      h.y += (FLOAT_Y - h.y) * 0.05;
      if (!S.msg && Math.abs(h.x - W / 2) < 2) { h.x = W / 2; h.y = FLOAT_Y; later(() => askBody(false)); }
      return;
    }
    if (S.phase === 'walk') {
      if (!h.land) {
        h.vy += 0.6;
        h.y += h.vy;
        if (h.y < BOT) return;
        h.y = BOT;
        h.land = true;
        G.shake = 8;
        sfx('runner');
        burst(h.x, BOT, ['#94a3b8', '#475569'], 14, 4);
        return;
      }
      h.x += 5;
      h.walk += 0.22;
      if (h.x > W + 60) travel(() => go('flat'));
      return;
    }
    if (h.x < W / 2) {
      h.x = Math.min(W / 2, h.x + 4.5);
      h.walk += 0.22;
    } else if (!h.done) {
      h.done = S.t;
      flashAt(h.x, BOT - 50, heroColor(), 300, 20);
      sfx('life');
    }
    if (h.done && S.t > h.done + 60 && (pressed('ok') || kit.clicks.length)) kit.toTitle();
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
    if (S.phase !== 'end') { // só depois da pergunta, para não tapar o texto
      const up = h.done ? (t - h.done) * 5 : 0; // no final fogem
      kit.drawFlyer({ kind: 'big', x: 960 + Math.sin(t * 0.01) * 60, y: 230 - up + Math.sin(t * 0.03) * 20 });
      kit.drawFlyer({ kind: 'small', x: 330 + Math.sin(t * 0.02) * 60, y: 250 - up + Math.cos(t * 0.05) * 24 });
    }
    if (h.form === 'paddle') drawPaddle(2, h.x, h.y - 44, ME_H, heroColor(), true);
    else {
      const look = run().look();
      const armed = S.phase === 'finale' && run().armed;
      const moving = S.phase === 'finale' ? !h.done : !!h.land;
      const k = h.done ? clamp((t - h.done) / 150, 0, 1) : 0; // no final cresce até não caber na gruta
      const z = 1 + 2 * k * k * (3 - 2 * k);
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.scale(z, z);
      kit.drawHero(0, 0, { ...look, weapon: armed ? 'blaster' : null }, { facing: 1, walk: h.walk, moving, aim: h.done && armed ? 'up' : null });
      ctx.restore();
    }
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
    kit.titleText('TO BE CONTINUED', W / 2, 190, 8, '#a5f3fc', '#8b5cf6');
    if (t > h.done + 60) text(kit.isTouch() ? 'TOCA PARA VOLTAR AO MENU' : 'ENTER, A OU CLIQUE PARA VOLTAR AO MENU', W / 2, 280, 2, '#cbd5e1', 'center');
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
  /** color = cor do texto, em vez da cor da fase. */
  function drawMsg(m, stage, y, color) {
    const k = Math.min(clamp(m.t / 20, 0, 1), clamp((m.hold + FADE - m.t) / FADE, 0, 1));
    const s = m.str.length > 20 ? 5 : 8;
    if (stage === 0) { meltText(m.str, W / 2, y, s, color || '#ffffff', k); return; }
    ctx.globalAlpha = k;
    if (stage === 1) text(m.str, W / 2, y, s, color || '#fde68a', 'center', '#0f1028');
    else kit.titleText(m.str, W / 2, y, s, color || '#a5f3fc', '#8b5cf6');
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
  /** Os gráficos novos abrem em onda a partir de (w.x, w.y); paint(st) desenha a cena na fase st. */
  function drawWipe(w, stage, paint) {
    const k = w.t / WIPE;
    paint(w.from);
    ctx.save();
    clipCircle(w.x, w.y, k * k * 1500);
    paint(stage);
    ctx.restore();
  }
  function draw() {
    if (S.wipe) drawWipe(S.wipe, S.stage, drawStage);
    else drawStage(S.stage);
    if (S.msg) drawMsg(S.msg, S.stage, S.stage === END ? 110 : 300);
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
    get levels() { return chapters().length * LAST_LEVEL; }, // modo dev: os níveis seguidos, capítulo a capítulo
    levelName: (n) => `${n} · ${chapters()[Math.floor((n - 1) / LAST_LEVEL)][1]}`,
    voices: () => (S.phase === 'play' && S.foe ? [{ at: () => ({ x: FOE_X, y: S.foe.y - S.foe.h / 2 + 30 }), ok: () => S.phase === 'play' || S.phase === 'point' }] : []),
    /** Começa logo a seguir a ter limpo o nível n - 1, com as escolhas feitas até aí ao calhas. */
    startAt(n) {
      const no = Math.floor((n - 1) / LAST_LEVEL);
      const id = chapters()[no][0];
      const level = ((n - 1) % LAST_LEVEL) + 1;
      if (no > 0) { run().bodyColor = pick(SKINS); go(id); }
      if (no === 2) {
        run().armed = Math.random() < 0.5;
        for (G.level = 1; G.level < level; G.level++) {
          if (run().armed) { kit.randomCard(false); G.story.awake = true; } else run().armed = Math.random() < 0.5; // sem arma volta a ser perguntado
        }
      } else if (no > 2) { // um modificador por nível limpo com arma, grande no fim de cada capítulo
        run().armed = G.story.awake = true;
        for (let L = 2 * LAST_LEVEL; L < n - 1; L++) {
          G.level = (L % LAST_LEVEL) + 1;
          if (G.level === 1) run().multiSeen = undefined;
          kit.randomCard(G.level === LAST_LEVEL);
        }
        if (level === 1) run().multiSeen = undefined;
      }
      G.level = level;
      kit.MODES[id].nextLevel();
      kit.MODES[id].respawn();
      if (id === 'crossing') G.story.say(run().armed ? 'TAKE THEIR POWER' : 'THEN RUN');
    },
    /** Peças que os outros capítulos também usam. */
    tools: { WIPE, FADE, box, stepMotes, drawMsg, drawWipe },
    blurb: { name: 'MODO HISTÓRIA', desc: 'Destrói os inimigos e fica com o poder deles' },
    help: (touch) => (touch
      ? [`${chapters().length} CAPÍTULOS · CADA INIMIGO DERROTADO TORNA-TE MAIS FORTE`, 'TELEMÓVEL: ARRASTA O DEDO PARA TE MEXERES']
      : [`${chapters().length} CAPÍTULOS · CADA INIMIGO DERROTADO TORNA-TE MAIS FORTE`, 'WASD OU SETAS PARA TE MEXERES · COMANDO XBOX: ANALÓGICO OU D-PAD · ESC / ☰ PAUSA']),
    debug: () => S,
  };
};
