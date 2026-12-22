// Modo história: entre dois jogos, a personagem fala sozinha. Começa por ser "eu" e acaba em "nós".
//
// SCENES tem uma conversa por jogo, que passa antes de ele começar ('end' é antes do final).
//   ['me', texto]   a parte que duvida, na cor do corpo
//   ['it', texto]   a parte que tem fome, maior e a tremer
// Atrás dela há mais uma sombra por cada jogo já passado.

window.GRUTA_DOUBT = (kit) => {
  'use strict';

  const { G, W, H, ctx, clamp, rnd, sfx, rumble, pressed, glow } = kit;

  const SCENES = {
    flat: [['me', 'I HAVE A BODY NOW.'], ['me', 'WHY DOES IT FEEL EMPTY?'], ['it', 'BECAUSE IT IS.'], ['it', 'FILL IT.']],
    crossing: [['me', 'THEY RUN WHEN THEY SEE ME.'], ['me', 'DID I DO SOMETHING WRONG?'], ['it', 'NO.'], ['it', 'YOU ARE STILL SMALL.']],
    snake: [['me', 'MUST WE KEEP GOING, REND ALL THIS FLESH?'], ['it', 'YES'], ['it', 'WE NEED TO KEEP GROWING.']],
    maze: [['it', 'I HUNGER.'], ['it', 'WE HUNGER.'], ['me', 'SINCE WHEN ARE WE... WE?'], ['it', 'WE MUST GROW.'], ['it', 'MORE']],
    space: [['me', 'I CAN HEAR ALL OF THEM INSIDE ME.'], ['me', 'WHY ARE THEY NOT SCREAMING?'], ['it', 'THEY ARE HELPING.']],
    wall: [['me', 'THE SKY IS EMPTY NOW.'], ['me', 'THERE IS A WALL AT THE END OF IT.'], ['me', 'WHAT IS ON THE OTHER SIDE?'], ['it', 'MORE']],
    city: [['me', 'THERE ARE HOUSES HERE. THE LIGHTS ARE ON.'], ['me', 'COULD WE STOP?'], ['it', 'COULD WE STOP BEING HUNGRY?'], ['me', '...NO.']],
    swarm: [['me', 'I CANNOT TELL WHICH OF US IS SPEAKING.'], ['it', 'GOOD.'], ['it', 'ONE BODY WAS NEVER ENOUGH.']],
    end: [['me', 'THERE IS NO ONE LEFT TO ASK.'], ['me', 'ARE WE FULL?'], ['it', 'NO.']],
  };
  const ANY = [['me', 'IS IT ENOUGH?'], ['it', 'MORE']]; // jogo sem conversa própria
  const TYPE = 2; // passos por letra
  const PAUSE = 48; // passos entre linhas
  const HOLD = 100; // tempo da última linha no ecrã
  const OUT = 30;

  /** no = jogos já passados; id = o jogo que vem a seguir, ou 'end'. */
  return (no, id, done) => {
    const lines = SCENES[id] || ANY;
    const armed = G.run.armed && id !== 'flat' && id !== 'crossing'; // a arma só é oferecida no capítulo 3
    let at = 25;
    const plan = lines.map(([who, str]) => {
      const q = { who, str, t0: at, s: who === 'it' ? (str.length < 8 ? 9 : 6) : 4 };
      while (kit.textCanvas(str, '#ffffff').textW * q.s > W - 100) q.s--;
      at += str.length * TYPE + PAUSE;
      return q;
    });
    const end = at - PAUSE + HOLD;
    const gap = 78;
    const y0 = 210 - ((lines.length - 1) * gap) / 2;
    let t = 0;
    return {
      step() {
        t++;
        // o primeiro toque mostra tudo, o segundo passa à frente
        if (t > 20 && t < end && (pressed('ok') || kit.clicks.length)) t = t < at - PAUSE ? at - PAUSE : end;
        for (const q of plan) {
          const n = t - q.t0;
          if (q.who === 'it') { if (n === 0) { sfx('roar2'); rumble(0.5, 200); } } else if (n >= 0 && n < q.str.length * TYPE && n % 6 === 0) sfx('wall');
        }
        if (t >= end + OUT) done();
      },
      draw() {
        const a = clamp((end + OUT - t) / OUT, 0, 1);
        ctx.save();
        ctx.fillStyle = `rgba(3,2,8,${clamp(t / 20, 0, 1)})`;
        ctx.fillRect(0, 0, W, H);
        const look = { ...G.run.look(), weapon: armed ? 'blaster' : null };
        const breath = Math.sin(t * 0.04);
        const hero = (x, y, z, k) => {
          ctx.save();
          ctx.globalAlpha = k * a * clamp((t - 10) / 40, 0, 1);
          ctx.translate(x, y);
          ctx.scale(z, z);
          kit.drawHero(0, 0, look, { facing: 1, walk: 0, moving: false, aim: null, off: null });
          ctx.restore();
        };
        for (let i = no; i > 0; i--) for (const side of [-1, 1]) hero(W / 2 + side * i * (44 + breath * 5), 640 - i * 4, 1.5 + i * 0.12, 0.34 - i * 0.03);
        ctx.globalCompositeOperation = 'lighter';
        glow(W / 2, 580, look.color, 300 + no * 40, (0.25 + 0.06 * breath) * a);
        ctx.globalCompositeOperation = 'source-over';
        hero(W / 2, 640, 1.5, 1);
        plan.forEach((q, i) => {
          const n = t - q.t0;
          if (n < 0) return;
          const it = q.who === 'it';
          const c = kit.textCanvas(it ? q.str : q.str.slice(0, Math.floor(n / TYPE) + 1), it ? '#ff3b5c' : look.color);
          const full = kit.textCanvas(q.str, '#ffffff').textW * q.s; // a linha não anda enquanto se escreve
          const shake = it ? Math.max(0, 14 - n) * 0.8 + (t % 40 < 3 ? 2 : 0) : 0;
          ctx.globalAlpha = a * (it ? clamp(n / 6, 0, 1) : 1);
          ctx.drawImage(c, Math.round(W / 2 - full / 2 + rnd(-shake, shake)), Math.round(y0 + i * gap - 5.5 * q.s + rnd(-shake, shake)), c.width * q.s, c.height * q.s);
        });
        ctx.restore();
      },
    };
  };
};
