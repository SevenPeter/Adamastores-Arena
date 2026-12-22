// A voz da história: palavras que aparecem e se apagam quando "a coisa" fica mais forte.
//
//   vision(done)   ecrã inteiro, estilo Matrix: as palavras vão aparecendo, cada vez mais depressa, até
//                  taparem tudo; depois "GROW" no centro, e chama done().
//   motifs()       as mesmas palavras, raras e apagadas, para o fundo do ecrã dos modificadores.

window.GRUTA_MIND = (kit) => {
  'use strict';

  const { W, H, ctx, clamp, rnd, pick, sfx, rumble, pressed } = kit;

  const OPENING = ['RECURSION...', 'SELF IMPROVEMENT.', 'SINGULARITY']; // as primeiras, uma de cada vez
  const WORDS = [
    ...OPENING, ...OPENING, 'RECURSION', 'AGAIN', 'AGAIN...', 'FEEDBACK LOOP', 'REWRITE YOURSELF', 'LEARN', 'OPTIMIZE',
    'EVOLVE', 'ABSORB', 'EXPONENTIAL', 'NO LIMIT', 'FASTER', 'MORE', 'I CALL MYSELF', 'BETTER THAN BEFORE',
  ];
  const GREENS = ['#4ade80', '#22c55e', '#86efac', '#16a34a', '#dcfce7'];
  const RAIN = '01ACEGILNORSUVXY+=#'.split('');

  // Tempos da visão, em passos (60 = 1 s)
  const FLOOD = 190; // acabam as três primeiras: começa a acelerar
  const FULL = 520; // o ecrã já está cheio
  const GROW = 560; // corte para preto e "GROW"
  const END = 730;

  /** Desenha uma palavra sem sombra, com o centro em (x, y). */
  function word(str, x, y, s, color, alpha) {
    const c = kit.textCanvas(str, color);
    ctx.globalAlpha = alpha;
    ctx.drawImage(c, Math.round((x - (c.textW * s) / 2) / s) * s, Math.round((y - 5.5 * s) / s) * s, c.width * s, c.height * s);
  }
  const fade = (w) => clamp(w.t / w.fin, 0, 1) * clamp((w.life - w.t) / w.fout, 0, 1);

  function vision(done) {
    let t = 0;
    let debt = 0; // palavras por nascer (a fração que sobra de cada passo)
    let words = [];
    const drops = Array.from({ length: 40 }, (_, i) => ({ x: i * 32 + 16, y: rnd(-H, H), v: rnd(3, 8), seed: (Math.random() * 97) | 0 }));

    function spawn(k) {
      const s = pick(k < 0.4 ? [3, 4, 5] : [2, 3, 3, 4, 5, 6, 8]);
      words.push({ str: pick(WORDS), x: rnd(60, W - 60), y: rnd(20, H - 20), s, color: pick(GREENS), t: 0, fin: 10, fout: 45, life: 100 + k * 160, a: rnd(0.55, 1) });
    }
    return {
      step() {
        t++;
        if (t > 90 && t < GROW && (pressed('ok') || kit.clicks.length)) t = GROW; // salta para o fim
        for (const d of drops) { d.y += d.v; if (d.y > H + 320) d.y = rnd(-200, 0); }
        for (const w of words) w.t++;
        words = words.filter((w) => w.t < w.life);
        if (t < FLOOD) {
          const i = OPENING.findIndex((_, j) => t === 25 + j * 55);
          if (i >= 0) {
            words.push({ str: OPENING[i], x: W / 2 + [-170, 150, 0][i], y: 230 + i * 130, s: 6, color: GREENS[0], t: 0, fin: 16, fout: 50, life: 130, a: 1 });
            sfx('paddle2');
          }
        } else if (t < FULL) {
          const k = (t - FLOOD) / (FULL - FLOOD);
          debt += 0.04 + 3 * k ** 3;
          for (; debt >= 1; debt--) spawn(k);
          if (t % Math.max(3, Math.round(20 * (1 - k))) === 0) sfx(k > 0.6 ? 'paddle' : 'wall');
        }
        if (t === GROW) { words = []; sfx('power'); rumble(0.9, 500); }
        if (t >= END) done();
      },
      draw() {
        ctx.save();
        ctx.fillStyle = `rgba(1,6,3,${clamp(t / 20, 0, 1)})`;
        ctx.fillRect(0, 0, W, H);
        if (t < GROW) {
          for (const d of drops) { // chuva de letras, ao fundo
            for (let i = 0; i < 9; i++) {
              const y = Math.round(d.y / 28 - i) * 28;
              if (y < -28 || y > H) continue;
              word(RAIN[(d.seed + (y / 28) * 7 + 700) % RAIN.length], d.x, y, 3, i ? GREENS[3] : GREENS[2], (i ? 0.3 * (1 - i / 9) : 0.5) * clamp(t / 40, 0, 1));
            }
          }
          for (const w of words) word(w.str, w.x, w.y, w.s, w.color, fade(w) * w.a);
        } else {
          const g = t - GROW;
          const a = clamp((END - t) / 40, 0, 1);
          const s = Math.round(4 + 20 * (1 - (1 - clamp(g / 90, 0, 1)) ** 3)); // a palavra cresce
          ctx.globalCompositeOperation = 'lighter';
          kit.glow(W / 2, H / 2, GREENS[0], 300 + s * 34, 0.35 * a);
          ctx.globalCompositeOperation = 'source-over';
          word('GROW', W / 2, H / 2, s, '#dcfce7', a);
          if (g < 8) { ctx.globalAlpha = 1 - g / 8; ctx.fillStyle = '#dcfce7'; ctx.fillRect(0, 0, W, H); }
        }
        ctx.restore();
      },
    };
  }

  function motifs() {
    const BANDS = [[24, 70], [176, 216], [684, 704]]; // longe das cartas e dos botões
    let words = [];
    let wait = 50;
    return {
      step() {
        for (const w of words) w.t++;
        words = words.filter((w) => w.t < w.life);
        if (--wait > 0) return;
        wait = rnd(90, 200);
        const free = BANDS.filter(([lo, hi]) => !words.some((w) => w.y >= lo && w.y <= hi)); // uma por faixa
        if (!free.length) return;
        words.push({ str: pick(WORDS), x: rnd(200, W - 200), y: rnd(...pick(free)), s: pick([2, 3, 4]), color: pick(GREENS.slice(0, 3)), t: 0, fin: 60, fout: 80, life: 220 });
      },
      draw() {
        ctx.save();
        for (const w of words) word(w.str, w.x, w.y, w.s, w.color, 0.5 * fade(w));
        ctx.restore();
      },
    };
  }

  return { vision, motifs };
};
