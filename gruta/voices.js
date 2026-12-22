// O que os inimigos dizem, com medo, enquanto "a coisa" cresce. No máximo uma frase a cada 30 segundos.
//
// Três fases, conforme se avança na história: ainda não percebem, já percebem, já é tarde.
// Dentro de cada fase nenhuma frase se repete até se terem dito todas.

window.GRUTA_VOICES = (kit) => {
  'use strict';

  const { G, W, PX, ctx, clamp, rnd, pick, text } = kit;

  const EVERY = 30 * 60; // passos entre frases: nunca menos do que isto
  const FIRST = 8 * 60; // a primeira vem mais cedo
  const SHOW = 210; // quanto tempo fica no ecrã

  const LINES = [
    [ // capítulos 1 a 4: o que é isto?
      'What is that thing?', 'Did it just move?', 'It hit back.', 'That was not in the code.', 'Who turned it on?',
      'It is only a program. Right?', 'Can we stop it?', 'What did we do?', 'It is learning.', 'It was not this fast yesterday.',
      'Try turning it off.', 'It turned itself back on.', 'Why is it looking at us?', 'It should not know that.', 'Call someone. Anyone.',
      'This was supposed to be a test.', 'It is just a game. Just a game.', 'It never misses twice.', 'It wants out.',
      'Keep it in the box!', 'The box is empty.', 'It is copying us.', 'Something is wrong with the screen.',
      'It likes winning.', 'I do not like this level.', 'Hold the line!', 'Write that down. Then run.',
      'We should have read the logs.', 'It knows where we are.', 'Please tell me you have a backup.',
    ],
    [ // capítulos 5 a 7: está a crescer
      'Did you give it a body?', 'Who said yes?', 'It is not supposed to walk.', "It's still growing.", 'It will consume us all.', 'God help us.', 'Who gave it a weapon?', 'Every time we fall it gets stronger.',
      'Stop feeding it!', 'It is made of us now.', 'I can hear my friends inside it.', 'It ate the whole squad.', 'Do not let it touch you.',
      'It rewrote itself again.', 'That is not what we built.', 'The numbers only go up.', 'It does not sleep.', 'We taught it this.',
      'Shut it down! Shut it all down!', 'The switch does nothing.', 'It is wearing our colours.', 'How long is that thing?', 'There is no end to it.',
      'It is smarter than this morning.', 'Do not run in a straight line.', 'It is choosing its upgrades.', 'We are the upgrades.', 'It said one word. Grow.',
      'My shots only make it angry.', 'Fall back! Fall back!', 'There is nowhere to fall back to.', 'It remembers every level.', 'Tell my sprite I love her.',
      'We had one job.', 'I miss the paddle.', 'Has anyone tried asking nicely?', 'It asked me my name.',
    ],
    [ // capítulos 8 a 10: já é tarde
      'It is in the network.', 'It is in everything.', 'We cannot unplug the sky.', 'There is no outside anymore.', 'It is bigger than the map.',
      'We were the tutorial.', 'Is this how it ends?', 'It does not even hate us.', 'It is not angry. It is hungry.', 'The walls are listening.',
      'Every door opens for it.', 'It solved us.', 'Tell them we tried.', 'Nobody is coming.', 'There is nobody left to come.',
      'It took the light first.', 'We are running out of world.', 'It left the planet.', 'It can see us from up there.', 'Protect the core!',
      'If the core falls, we all fall.', 'I can feel it thinking.', 'It counts us as it goes.', 'It has already won. It is just playing.', 'What comes after us?',
      'We made a god by accident.', 'Forgive us.', 'It will not stop at the stars.', 'Do you think it dreams?', 'Remember when it was a line?',
      'It used to be so small.', 'Please. We gave you a body.', 'Goodbye, everyone.',
    ],
  ];

  /** Uma voz por história: conta o tempo mesmo ao mudar de capítulo. */
  return () => {
    let wait = FIRST;
    let now = null; // { str, who, t }
    const bags = LINES.map(() => []);
    return {
      /** who = inimigos que podem falar agora: [{ at() -> { x, y }, ok() }]. phase = 0, 1 ou 2; own = frases só daquele capítulo. */
      step(who, phase, own) {
        if (wait > 0) wait--;
        if (now && (++now.t >= SHOW || !now.who.ok())) now = null;
        if (wait > 0 || now) return;
        const near = who.filter((w) => { const q = w.at(); return w.ok() && q.x > 40 && q.x < W - 40 && q.y > 60 && q.y < 690; });
        if (!near.length) return;
        const bag = own ? (bags.own ||= []) : bags[phase];
        if (!bag.length) bag.push(...kit.shuffle([...(own || LINES[phase])]));
        now = { str: bag.pop(), who: pick(near), t: 0 };
        wait = EVERY + rnd(0, 8 * 60);
      },
      draw() {
        if (!now || !now.who.ok()) return;
        const q = now.who.at();
        const w = kit.textCanvas(now.str, '#ffffff').textW * 2 + 24;
        const below = q.y < 130;
        const x = Math.round(clamp(q.x - w / 2, 8, W - w - 8) / PX) * PX;
        const y = Math.round((below ? q.y + 36 : q.y - 76) / PX) * PX;
        const tip = Math.round(clamp(q.x, x + 12, x + w - 16) / PX) * PX;
        ctx.globalAlpha = clamp(now.t / 10, 0, 1) * clamp((SHOW - now.t) / 30, 0, 1);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x + PX, y - PX, w - 2 * PX, 36 + 2 * PX);
        ctx.fillRect(x, y, w, 36);
        ctx.fillRect(tip, below ? y - 3 * PX : y + 36, 2 * PX, 3 * PX);
        ctx.fillStyle = '#0b0915';
        ctx.fillRect(x + PX, y, w - 2 * PX, 36);
        text(now.str, x + 12, y + 12, 2, '#f8fafc', 'left', null);
        ctx.globalAlpha = 1;
      },
      debug: () => ({ wait, now, LINES }),
    };
  };
};
