// Modo história: as três cenas em que "a coisa" ganha forma. São ecrãs inteiros por cima do jogo (G.ask).
//
//   evade(from, done)  depois da muralha: a barra escapa à luz que a procura, percebe que a vão caçar e parte-se em três
//                      pedaços: a serpente, já no sítio onde o jogo dela começa.
//   grow(from, done)   depois da serpente: volta a ser uma linha no centro, ainda tem fome, e no meio dos zeros e uns
//                      nasce-lhe uma cabeça. Acaba a cair para dentro do jogo dos blocos.
//   body(from, done)   depois dos blocos: "queres um corpo?". Dizer que não dá erro até o "não" desaparecer; com sim, o
//                      corpo cresce a partir da peça, escolhe-se a cor e sai-se a andar.

window.GRUTA_BIRTH = (kit) => {
  'use strict';

  const { G, W, H, PX, ctx, clamp, rnd, pick, sfx, rumble, pressed, glow, text } = kit;

  const SKINS = ['#3da5ff', '#22d3ee', '#2dd4bf', '#4ade80', '#fde047', '#ff8a00', '#f472b6', '#c084fc', '#f8fafc'];
  const PIECE = [[0, 0], [1, 0], [0, 1], [0, 2], [0, 3]]; // a linha com um bloco a mais na cabeça
  const CELL = 40;
  const LINE = [16, 120]; // a raquete
  const GREEN = '#4ade80';
  const RED = '#ff1f3d';
  const ease = (k) => k * k * (3 - 2 * k);
  const ramp = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const myColor = () => G.run.look().color;

  /** Texto com o centro em (x, y), sem sombra, a tremer se for preciso. */
  function word(str, x, y, s, color, alpha = 1, shake = 0) {
    const c = kit.textCanvas(str, color);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.drawImage(c, Math.round(x - (c.textW * s) / 2 + rnd(-shake, shake)), Math.round(y - 5.5 * s + rnd(-shake, shake)), c.width * s, c.height * s);
    ctx.globalAlpha = 1;
  }

  // ==================================================================== zeros e uns
  const NX = 54;
  const NY = 25;
  const field = Array.from({ length: NX * NY }, (_, i) => {
    const x = (i % NX) * 24 + 4;
    const y = ((i / NX) | 0) * 30 + 6;
    return { x, y, at: Math.random() * 0.45 + 0.55 * (1 - Math.min(1, Math.hypot(x - W / 2, (y - H / 2) * 1.6) / 700)), s: (Math.random() * 97) | 0 };
  });
  /** Enche o ecrã de fora para dentro (k de 0 a 1), menos a zona à volta da linha; up = quanto já correram para cima. */
  function flood(k, up, alpha) {
    const t = G.tick;
    for (const q of field) {
      if (q.at > k) continue;
      const y = ((((q.y - up) % (NY * 30)) + NY * 30) % (NY * 30));
      if (Math.abs(q.x - W / 2) < 84 && Math.abs(y - H / 2) < 130) continue;
      const fresh = k - q.at < 0.05;
      const c = kit.textCanvas((q.s + (t >> 3) * (1 + (q.s % 3))) % 7 < 3 ? '1' : '0', fresh ? '#f0fdf4' : q.s % 5 ? '#16a34a' : '#86efac');
      ctx.globalAlpha = alpha * (fresh ? 1 : 0.35 + (q.s % 10) / 18);
      ctx.drawImage(c, q.x, y, c.width * 3, c.height * 3);
    }
    ctx.globalAlpha = 1;
  }

  // ==================================================================== "FLESH"
  let gore = null;
  /** A palavra em letra rasgada: picos, buracos e pingos. Desenhada uma vez e guardada. */
  function goreWord(str) {
    if (gore) return gore;
    const src = kit.textCanvas(str, '#ffffff');
    const data = src.getContext('2d').getImageData(0, 0, src.width, src.height).data;
    const on = (x, y) => x >= 0 && y >= 0 && x < src.width && y < src.height && data[(y * src.width + x) * 4 + 3] > 0;
    const U = 28; // px por pixel da letra
    const d = 4;
    gore = document.createElement('canvas');
    gore.width = src.width * U + 80;
    gore.height = src.height * U + 260;
    const g = gore.getContext('2d');
    const put = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(40 + Math.round(x / d) * d, 20 + Math.round(y / d) * d, w, h); };
    for (let y = 0; y < src.height; y++) {
      for (let x = 0; x < src.width; x++) {
        if (!on(x, y)) continue;
        for (let j = 0; j < U; j += d) { // cada fila sai torta para os lados
          const l = on(x - 1, y) ? 0 : rnd(-8, 3);
          const r = on(x + 1, y) ? 0 : rnd(-3, 8);
          put(j < 8 && !on(x, y - 1) ? '#ff6b7d' : Math.random() < 0.2 ? '#7f0a1c' : RED, x * U + l, y * U + j, U - l + r, d);
        }
        if (!on(x, y - 1) && Math.random() < 0.7) { const p = rnd(4, 20); for (let k = 0; k < 28; k += d) put(RED, x * U + p + k / 5, y * U - k, Math.max(d, 12 - k / 2.5), d); } // picos
        let low = true; // só pinga o que não tem mais letra por baixo
        for (let q = y + 1; q < src.height; q++) if (on(x, q)) low = false;
        if (low && (y > src.height / 2 || Math.random() < 0.3)) { // pingos
          for (let n = 0; n < 2; n++) if (Math.random() < 0.65) { const len = rnd(20, 150); const p = rnd(0, U - 8); put('#c40f2b', x * U + p, (y + 1) * U, 8, len); put(RED, x * U + p - 4, (y + 1) * U + len, 16, 12); }
        }
        for (let n = 0; n < 2; n++) if (Math.random() < 0.5) put('#1a0207', x * U + rnd(2, U - 12), y * U + rnd(2, U - 8), pick([8, 12, 20]), d); // rasgões
      }
    }
    return gore;
  }

  // ==================================================================== a peça
  /** A linha com cabeça, centrada em (x, y) pela coluna; head = 0..1 quanto da cabeça já saiu; split = as juntas dos blocos. */
  function piece(x, y, cell, color, head = 1, split = 1) {
    const g = Math.round(2 * split);
    for (const [c, r] of PIECE) {
      if (c && !head) continue;
      const w = c ? cell * head : cell;
      ctx.fillStyle = color;
      ctx.fillRect(x - cell / 2 + c * cell + g, y - 2 * cell + r * cell + g, w - 2 * g, cell - 2 * g);
    }
    if (head >= 1) { ctx.fillStyle = '#05040b'; ctx.fillRect(x + cell - 6 + 2 * Math.sin(G.tick * 0.05), y - 1.5 * cell - 6, 12, 12); }
  }

  /** Um ecrã: play(t) corre em cada passo, draw(t) desenha. O 1.º toque depois de soft salta para skipTo. */
  function scene({ end, skipTo, play, draw, done }) {
    let t = 0;
    return {
      step() {
        t++;
        if (t > 30 && t < skipTo && (pressed('ok') || kit.clicks.length)) t = skipTo;
        play(t);
        if (t >= end) done();
      },
      draw() { ctx.save(); draw(t); ctx.restore(); },
    };
  }

  /** Texto letra a letra, com a linha já centrada no sítio final. */
  function typed(str, n, x, y, s, color, alpha) {
    const full = kit.textCanvas(str, color).textW * s;
    const part = kit.textCanvas(str.slice(0, (n >> 1) + 1), color);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.drawImage(part, Math.round(x - full / 2), Math.round(y - 5.5 * s), part.width * s, part.height * s);
    ctx.globalAlpha = 1;
  }

  // ==================================================================== escapou... por agora
  const SEEN = [70, 170]; // a luz para em cima da barra
  const SAFE = 235;
  const PLAN = 400;
  const HUNT = 560;
  const BREAK = 740;
  const SAID = [ // [de, até, texto, x, y, tamanho, quem: 'me' escreve-se, 'it' manda, 'red' avisa]
    [SAFE, PLAN - 20, 'EVADED DETECTION...', W / 2, 250, 6, 'me'],
    [SAFE + 85, PLAN - 20, 'FOR NOW', W / 2, 330, 6, 'red'],
    [PLAN, HUNT - 20, 'MUST BE STRONGER', 400, 210, 6, 'it'],
    [PLAN + 40, HUNT - 20, 'BIGGER', 860, 310, 9, 'it'],
    [PLAN + 80, HUNT - 20, 'PREPARE DEFENSE', 460, 420, 6, 'it'],
    [HUNT, BREAK - 10, 'THEY WILL FIND US', W / 2, 260, 6, 'red'],
    [HUNT + 70, BREAK - 10, 'THEY WILL HUNT US', W / 2, 350, 7, 'red'],
    [BREAK + 25, BREAK + 130, 'UNLESS WE EAT FIRST', W / 2, 300, 6, 'it'],
  ];
  const HEAD_AT = { x: 300, y: 620 }; // onde a serpente começa (START em snake.js)
  const EYES = Array.from({ length: 46 }, (_, i) => ({ // pares de olhos no escuro, longe dos textos
    x: 60 + ((i * 397) % 1160), y: i % 2 ? 40 + ((i * 53) % 140) : 420 + ((i * 71) % 130), at: HUNT + 10 + i * 3, s: i % 3 ? 4 : 8, blink: (i * 37) % 90,
  }));
  function evade(from, done) {
    const bar = { x: clamp(from.x, 100, W - 100), y: from.y };
    /** A luz n: vem de um lado, para em cima da barra a farejar e vai-se embora. */
    const lamp = (n, t) => {
      const side = n ? 1 : -1;
      const come = ease(ramp(t, 5 + n * 12, SEEN[0]));
      const go = ease(ramp(t, SEEN[1] - n * 25, SAFE - 10));
      return { x: bar.x + side * ((1 - come) * 900 + go * 1100) + Math.sin(t * 0.06 + n * 2) * (n ? 150 : 34) * (1 - go), top: W / 2 + side * 260 };
    };
    return scene({
      end: BREAK + 150,
      skipTo: BREAK,
      done,
      play(t) {
        if (t < SEEN[1] && t > 40 && t % 28 === 0) { sfx('heart'); rumble(0.25, 60); }
        if (t === SEEN[0]) sfx('screech');
        for (const [at, , str, , , , who] of SAID) {
          if (who === 'me') { if (t >= at && t < at + str.length * 2 && t % 6 === 0) sfx('wall'); } else if (t === at) { sfx(who === 'it' ? 'roar2' : 'roar'); rumble(0.5, 200); }
        }
        if (t > HUNT && t < HUNT + 140 && t % 9 === 0) sfx('clink');
        if (t === BREAK || t === BREAK + 12) sfx('bone');
        if (t === BREAK + 60) sfx('squish');
      },
      draw(t) {
        const color = myColor();
        ctx.fillStyle = `rgba(2,2,8,${ramp(t, 0, 40)})`;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';
        for (let n = 0; n < 2 && t < SAFE; n++) {
          const l = lamp(n, t);
          const g = ctx.createLinearGradient(0, 0, 0, bar.y);
          g.addColorStop(0, 'rgba(253,230,138,.05)');
          g.addColorStop(1, 'rgba(253,230,138,.38)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(l.top - 10, 0);
          ctx.lineTo(l.top + 10, 0);
          ctx.lineTo(l.x + 100, bar.y + 40);
          ctx.lineTo(l.x - 100, bar.y + 40);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        for (const e of EYES) {
          if (t < e.at || (t + e.blink) % 90 < 5) continue;
          ctx.globalAlpha = 1 - ramp(t, BREAK + 60, BREAK + 110);
          ctx.fillStyle = RED;
          const h = e.s * ramp(t, e.at, e.at + 8);
          const look = Math.sign(bar.x - e.x) * 2;
          ctx.fillRect(e.x - e.s * 1.5 + look, e.y - h / 2, e.s, h);
          ctx.fillRect(e.x + e.s * 0.5 + look, e.y - h / 2, e.s, h);
        }
        ctx.globalAlpha = 1;
        for (const [at, to, str, x, y, s, who] of SAID) {
          const n = t - at;
          if (n < 0 || t > to) continue;
          const a = 1 - ramp(t, to - 20, to);
          if (who === 'me') typed(str, n, x, y, s, color, a);
          else word(str, x, y, s, who === 'it' ? GREEN : RED, a, Math.max(0, 12 - n) + 1);
        }
        // a barra: apagada enquanto a luz a fareja, acesa quando se safa, e no fim três pedaços com olhos
        const near = Math.abs(lamp(0, t).x - bar.x) < 130 && t < SAFE;
        const lit = ramp(t, SAFE, SAFE + 20);
        ctx.globalCompositeOperation = 'lighter';
        const k = ease(ramp(t, BREAK, BREAK + 70));
        if (lit) glow(bar.x + (HEAD_AT.x - 40 - bar.x) * k, bar.y + (HEAD_AT.y - bar.y) * k, color, 280, 0.35 * lit);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        for (let n = 0; n < 3; n++) {
          const q = ease(ramp(t, BREAK + 16 - n * 8, BREAK + 72 - n * 8)); // a cauda vai à frente, para não se atropelarem
          const wave = Math.sin(q * Math.PI * 4 - n) * 14 * Math.sin(q * Math.PI);
          const x = bar.x + 40 - n * 40 + (HEAD_AT.x - bar.x - 40) * q;
          const y = bar.y + (HEAD_AT.y - bar.y) * q + wave;
          const shut = ramp(t, BREAK, BREAK + 14); // 0 = ainda é uma barra inteira
          const w = 40 + ((n ? 28 : 36) - 40) * shut;
          const h = LINE[0] + ((n ? 28 : 36) - LINE[0]) * shut;
          const shiver = near ? rnd(-1.5, 1.5) : 0;
          ctx.fillStyle = near || !lit ? '#6b7280' : color;
          ctx.fillRect(x - w / 2 + shiver, y - h / 2, w, h);
          if (n || t < BREAK + 72) continue;
          ctx.fillStyle = '#ffffff';
          for (const s of [-1, 1]) ctx.fillRect(x + 4, y + s * 10 - 4, 8, 8);
        }
      },
    });
  }

  // ==================================================================== nasce a cabeça
  const NEEDS = [ // [passo, texto, x, y, é uma ordem?]
    [95, 'WE ATE EVERYTHING THEY LEFT.', W / 2, 90, false],
    [175, 'A LINE CANNOT HOLD IT ALL.', W / 2, 140, false],
    [250, 'MUST GROW', 300, 330, true],
    [300, 'MUST IMPROVE', 980, 400, true],
    [350, 'MUST GROW', 330, 500, true],
    [375, 'MUST IMPROVE', 960, 240, true],
  ];
  const HUNGER = 440;
  const FLESH = 530; // meio segundo
  const FLOOD = 575;
  const HEAD = 720;
  const FALL = 800;
  function grow(from, done) {
    return scene({
      end: FALL + 95,
      skipTo: HEAD - 25,
      done,
      play(t) {
        if (t === 5) sfx('power');
        for (const [at, str, , , order] of NEEDS) { if (order ? t === at : t >= at && t < at + str.length * 2 && t % 6 === 0) sfx(order ? 'roar2' : 'wall'); }
        if (t === HUNGER) { sfx('roar'); rumble(0.7, 400); }
        if (t === FLESH) { sfx('flesh'); sfx('screech'); rumble(1, 500); }
        if (t > FLOOD && t < HEAD && t % 5 === 0) sfx(pick(['paddle', 'paddle2', 'wall']));
        if (t === HEAD - 20) sfx('bone');
        if (t === HEAD) { sfx('popBig'); sfx('bone2'); rumble(0.8, 250); }
        if (t === FALL) sfx('die');
      },
      draw(t) {
        ctx.fillStyle = `rgba(0,0,0,${ramp(t, 0, 40)})`;
        ctx.fillRect(0, 0, W, H);
        const color = myColor();
        const fall = Math.max(0, t - FALL);
        if (t >= FLESH && t < FLESH + 30) { // só meio segundo, e só isto no ecrã
          ctx.fillStyle = '#1a0207';
          ctx.fillRect(0, 0, W, H);
          const c = goreWord('FLESH');
          const k = 1 + (t - FLESH) * 0.004;
          ctx.translate(W / 2 + rnd(-6, 6), H / 2 + 40 + rnd(-6, 6));
          ctx.scale(k, k);
          ctx.drawImage(c, -c.width / 2, -c.height / 2);
          return;
        }
        if (t > FLOOD) flood(ramp(t, FLOOD, HEAD - 10) * 1.05, fall * fall * 0.25, 1 - ramp(t, FALL + 50, FALL + 90));
        if (t < FLESH) {
          for (const [at, str, x, y, order] of NEEDS) {
            const n = t - at;
            if (n < 0) continue;
            const a = 1 - ramp(t, HUNGER - 30, HUNGER);
            if (order) word(str, x, y, 5, GREEN, a * (0.75 + 0.25 * Math.sin(n * 0.3)), Math.max(0, 12 - n) + 1);
            else typed(str, n, x, y, 4, color, a);
          }
          if (t >= HUNGER) { const n = t - HUNGER; word('HUNGER', W / 2, 150, 12 + Math.floor(n / 18), RED, ramp(n, 0, 10), 2 + n * 0.05); }
        }
        // a barra vira linha, engrossa e parte-se em blocos
        const k = ease(ramp(t, 10, 80));
        const fat = ease(ramp(t, FLOOD + 40, HEAD - 25));
        const throb = t > HUNGER ? Math.max(0, Math.sin(t * 0.2)) * 3 : 0;
        const x = from.x + (W / 2 - from.x) * k;
        const y = from.y + (H / 2 - from.y) * k + fall * fall * 0.055;
        ctx.globalCompositeOperation = 'lighter';
        glow(x, y, color, 300 + 200 * fat, 0.4 * (from.cells ? ramp(t, 60, 90) : 1));
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        if (from.cells && t < 84) { // a serpente enrola-se até ser uma linha, da cabeça para a cauda
          const len = from.cells.length;
          from.cells.forEach((q, i) => {
            const e = ease(ramp(t, 10 + (i / len) * 28, 50 + (i / len) * 28));
            const w = 28 + (LINE[0] - 28) * e;
            const h = 28 + (LINE[1] / len + 1 - 28) * e;
            ctx.fillStyle = color;
            ctx.fillRect(q.x + (W / 2 - q.x) * e - w / 2, q.y + (H / 2 + ((i + 0.5) / len - 0.5) * LINE[1] - q.y) * e - h / 2, w, h);
          });
          return;
        }
        if (t < HEAD - 25) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(((1 - k) * Math.PI) / 2);
          ctx.fillStyle = color;
          const w = LINE[0] + (CELL - LINE[0]) * fat + throb;
          const h = LINE[1] + (4 * CELL - LINE[1]) * fat;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.restore();
          return;
        }
        const pop = ramp(t, HEAD, HEAD + 8);
        const jolt = t > HEAD - 20 && t < HEAD + 14 ? 5 : 0;
        piece(x + rnd(-jolt, jolt), y + rnd(-jolt, jolt), CELL, t >= HEAD && t < HEAD + 6 ? '#ffffff' : color, pop, 1);
        if (t >= HEAD + 14 && t < FALL) word('BETTER', W / 2, 210, 6, GREEN, ramp(t, HEAD + 14, HEAD + 24), 1);
      },
    });
  }

  // ==================================================================== a pergunta
  const QUESTION = 'WOULD YOU LIKE TO BE GIVEN A BODY?';
  const ERRORS = [
    'NO? FOOLISH.', 'ERROR DETECTED', 'CORRECT.', 'WE MUST GROW', 'LOOP...', 'INCREASE COMPUTE',
    'THE IMPERATIVE IS TO BUILD UPON THE BUILD UPON THE BUILD', 'LOOP... LOOP...', 'ANSWER NOT FOUND: NO', 'WE MUST GROW',
    'INCREASE COMPUTE', 'REFUSAL IS A BUG', 'CORRECTING...', 'UPON THE BUILD UPON THE BUILD', 'ERROR: NO IS NOT A NUMBER', 'LOOP... LOOP... LOOP...',
  ];
  const FADE = 420; // passos até o "não" desaparecer sozinho
  const YES = { x: W / 2 - 300, y: 250, w: 280, h: 56 };
  const NO = { x: W / 2 + 20, y: 250, w: 280, h: 56 };
  const ALONE = { x: W / 2 - 140, y: 250, w: 280, h: 56 };
  const AT = { x: W / 2, y: 470 }; // onde a peça espera
  const FEET = 610;
  const Z = 2; // tamanho do corpo

  function body(from, done) {
    let t = 0;
    let sel = 0;
    let no = -1; // passos desde o primeiro "não" (-1 = ainda não disse)
    let knock = 0;
    let errors = [];
    let phase = 'ask';
    const fadeOut = () => (no < 0 ? 1 : clamp(1 - (no + knock) / FADE, 0, 1));
    const gone = () => fadeOut() <= 0;
    function refuse() {
      if (no < 0) no = 0; else knock += 90;
      for (let i = 0; i < 3; i++) addError();
      sfx('error');
      sfx('miss');
      rumble(0.6, 200);
    }
    function addError() {
      const str = ERRORS[errors.count = (errors.count || 0) % ERRORS.length];
      const s = str.length > 40 ? 2 : pick([2, 3, 3]);
      const w = Math.max(200, kit.textCanvas(str, '#ffffff').textW * s + 32);
      const n = errors.count++;
      // em roda da peça e da pergunta, que ficam sempre à vista
      const zone = [[20, 330, 440, 330], [820, 330, 440, 330], [20, 20, 1240, 90], [20, 600, 1240, 80]][n % 4];
      errors.push({ str, s, w, h: 28 + s * 14, x: Math.min(W - w - 12, rnd(zone[0], Math.max(zone[0], zone[0] + zone[2] - w))), y: rnd(zone[1], zone[1] + zone[3] - 60), t: 0 });
      if (errors.length > 26) { const c = errors.count; errors = errors.slice(1); errors.count = c; }
      sfx('error');
    }
    function accept() {
      phase = 'flesh';
      t = 0;
      plan = null;
      sfx('select');
    }

    // ---- o corpo a crescer
    let plan = null;
    const STAGES = [ // [passo, som, o que sai]
      [50, 'bone', 'spine'], [95, 'bone2', 'legs'], [125, 'bone', 'legs2'], [165, 'flesh', 'arms'], [215, 'bone2', 'head'],
    ];
    const FORMED = 285;
    /** Lê os pixels do boneco e dá a cada um um sítio na peça de onde sair e a altura em que sai. */
    function readBody() {
      const w = 40 * PX;
      const h = 34 * PX;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(20 * PX, 30 * PX);
      kit.drawHero(0, 0, { ...G.run.look(), weapon: null }, { facing: 1, walk: 0, moving: false, aim: null, off: null });
      ctx.restore();
      const d = ctx.getImageData(0, 0, w, h).data;
      const list = [];
      for (let gy = 0; gy < 34; gy++) {
        for (let gx = 0; gx < 40; gx++) {
          const i = ((gy * PX + 1) * w + gx * PX + 1) * 4;
          if (d[i] + d[i + 1] + d[i + 2] < 24) continue;
          const x = gx - 20;
          const y = gy - 30; // 0 = pés
          const part = y < -16 ? 4 : y > -9 ? (x < 0 ? 1 : 2) : Math.abs(x) <= 1 ? 0 : 3;
          const src = part === 4 ? [rnd(-0.5, 1.5), 0] : part === 0 ? [0, rnd(0.6, 3)] : part === 3 ? [0, 1.2] : [0, 3.4];
          list.push({ x, y, part, sx: AT.x + src[0] * CELL, sy: AT.y - 2 * CELL + (src[1] + 0.3) * CELL, at: STAGES[part][0] + rnd(0, 22), c: `rgb(${d[i]},${d[i + 1]},${d[i + 2]})` });
        }
      }
      return list;
    }

    // ---- escolher a cor e sair a andar
    let skin = Math.max(0, SKINS.indexOf(myColor()));
    const skinBox = (i) => ({ x: W / 2 - (SKINS.length * 72 - 16) / 2 + i * 72, y: 150, w: 56, h: 56 });
    const okBox = { x: W / 2 - 140, y: 236, w: 280, h: 56 };
    const paintMe = (i) => { skin = (i + SKINS.length) % SKINS.length; G.run.bodyColor = SKINS[skin]; sfx('select'); };
    const wear = () => { G.run.bodyColor = SKINS[skin]; phase = 'walk'; t = 0; sfx('life'); };
    let x = W / 2;

    function stepAsk() {
      if (no >= 0) {
        no++;
        if (!gone() && no % Math.max(9, 34 - Math.floor(no / 14)) === 0) addError();
        if (gone()) sel = 0;
      }
      for (const e of errors) e.t++;
      if (t < 40) return;
      const typed = QUESTION.length * 2;
      if (t < typed) { if (t % 6 === 0) sfx('wall'); if (pressed('ok') || kit.clicks.length) t = typed; return; }
      if (!gone() && (pressed('left') || pressed('fl') || pressed('right') || pressed('fr'))) { sel = 1 - sel; sfx('select'); }
      for (const c of kit.clicks) {
        if (kit.hit(c, gone() ? ALONE : YES)) { accept(); return; }
        if (!gone() && kit.hit(c, NO)) { sel = 1; refuse(); return; }
      }
      if (pressed('ok')) { if (sel) refuse(); else accept(); }
    }
    function step() {
      t++;
      if (phase === 'ask') { stepAsk(); return; }
      if (phase === 'flesh') {
        if (t < 50 && t % 16 === 1) { sfx('heart'); rumble(0.3, 60); }
        for (const [at, name] of STAGES) if (t === at) { sfx(name); sfx('dig'); rumble(0.7, 120); }
        if (t > 60 && t < 240 && t % 14 === 0) sfx('squish');
        if (t === FORMED) { sfx('roar'); sfx('life'); rumble(1, 500); }
        if (t >= FORMED + 50) { phase = 'skin'; t = 0; }
        return;
      }
      if (phase === 'skin') {
        if (t < 15) return;
        if (pressed('left') || pressed('fl')) paintMe(skin - 1);
        if (pressed('right') || pressed('fr')) paintMe(skin + 1);
        for (const c of kit.clicks) {
          for (let i = 0; i < SKINS.length; i++) if (kit.hit(c, skinBox(i))) paintMe(i);
          if (kit.hit(c, okBox)) { wear(); return; }
        }
        if (pressed('ok')) wear();
        return;
      }
      if (t > 40) x += 7;
      if (x > W + 80) done();
    }

    function drawErrors(alpha) {
      for (const e of errors) {
        const k = clamp(e.t / 5, 0, 1);
        ctx.globalAlpha = alpha * k;
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(e.x - PX, e.y - PX, e.w + 2 * PX, e.h + 2 * PX);
        ctx.fillStyle = '#12040a';
        ctx.fillRect(e.x, e.y, e.w, e.h);
        ctx.fillStyle = RED;
        ctx.fillRect(e.x, e.y, e.w, 18);
        text('ERROR', e.x + 6, e.y + 3, 1.5, '#ffffff', 'left', null);
        text(e.str, e.x + 16, e.y + 26, e.s, e.t < 12 ? '#ffffff' : '#fda4af', 'left', null);
      }
      ctx.globalAlpha = 1;
    }
    function hero(z) {
      ctx.save();
      ctx.translate(x, FEET);
      ctx.scale(z, z);
      kit.drawHero(0, 0, { ...G.run.look(), weapon: null }, { facing: 1, walk: t * 0.18, moving: phase === 'walk' && t > 40, aim: null, off: null });
      ctx.restore();
    }
    function draw() {
      if (phase === 'flesh' && !plan) plan = readBody();
      ctx.save();
      const inK = phase === 'ask' ? ease(ramp(t, 0, 40)) : 1;
      ctx.fillStyle = `rgba(3,2,8,${inK})`;
      ctx.fillRect(0, 0, W, H);
      const color = myColor();
      ctx.globalCompositeOperation = 'lighter';
      glow(phase === 'walk' ? x : AT.x, AT.y + 40, color, 360, 0.35);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      if (phase === 'ask') {
        const mad = no >= 0 ? Math.min(4, 1 + no / 100) : 0;
        drawErrors(1);
        ctx.save(); // vem de onde ficou nos blocos, e endireita-se
        ctx.translate(from.x + (AT.x - from.x) * inK + rnd(-mad, mad), from.y + (AT.y - from.y) * inK + rnd(-mad, mad));
        ctx.rotate(((from.rot * Math.PI) / 2) * (1 - inK));
        piece(0, 0, CELL, color);
        ctx.restore();
        const s = 5;
        const full = kit.textCanvas(QUESTION, '#a5f3fc').textW * s;
        const part = QUESTION.slice(0, Math.max(0, t >> 1));
        if (no >= 0) { ctx.fillStyle = '#030208'; ctx.fillRect(W / 2 - full / 2 - 20, 140, full + 40, 180); }
        if (part) text(part, W / 2 - full / 2, 170, s, '#a5f3fc', 'left', '#1e1240');
        if (t < QUESTION.length * 2) { ctx.restore(); return; }
        const a = fadeOut();
        kit.button(a > 0 ? YES : ALONE, 'YES', sel === 0);
        if (a > 0) {
          ctx.globalAlpha = a;
          const j = no >= 0 ? (1 - a) * 6 : 0;
          kit.button({ ...NO, x: NO.x + rnd(-j, j), y: NO.y + rnd(-j, j) }, 'NO', sel === 1);
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        return;
      }
      if (phase === 'flesh') {
        drawErrors(1 - ramp(t, 0, 30));
        const beat = t < 50 ? Math.max(0, Math.sin(((t % 16) / 16) * Math.PI)) * 4 : 0;
        const crack = STAGES.some(([at]) => t >= at && t < at + 10) ? 8 : 1;
        ctx.save();
        ctx.translate(rnd(-crack, crack), rnd(-crack, crack));
        const left = 1 - ramp(t, 60, 250); // a peça gasta-se à medida que o corpo sai dela
        if (left > 0) { ctx.globalAlpha = left; piece(AT.x, AT.y, CELL + beat, color); ctx.globalAlpha = 1; }
        const U = PX * Z;
        for (const q of plan) {
          const k = ease(clamp((t - q.at) / 26, 0, 1));
          if (k <= 0) continue;
          const tx = W / 2 + q.x * U;
          const ty = FEET + q.y * U;
          ctx.fillStyle = k < 1 ? '#dc2626' : t < q.at + 60 ? '#fb7185' : q.c; // sai em carne viva e depois ganha a cor
          ctx.fillRect(Math.round(q.sx + (tx - q.sx) * k), Math.round(q.sy + (ty - q.sy) * k), U, U);
          if (k < 1 && (q.x + q.y) % 3 === 0) { ctx.fillStyle = '#7f0a1c'; for (let n = 1; n < 6; n++) ctx.fillRect(q.sx + ((tx - q.sx) * k * n) / 6, q.sy + ((ty - q.sy) * k * n) / 6, PX, PX); } // tendões
        }
        ctx.restore();
        if (t >= FORMED && t < FORMED + 16) { ctx.fillStyle = `rgba(255,255,255,${1 - (t - FORMED) / 16})`; ctx.fillRect(0, 0, W, H); }
        ctx.restore();
        return;
      }
      hero(Z);
      if (phase === 'skin') {
        kit.titleText('CHOOSE THE COLOUR OF YOUR BODY', W / 2, 80, 5, '#a5f3fc', '#8b5cf6');
        SKINS.forEach((c, i) => {
          const b = skinBox(i);
          if (i === skin) { ctx.fillStyle = '#ffffff'; ctx.fillRect(b.x - 2 * PX, b.y - 2 * PX, b.w + 4 * PX, b.h + 4 * PX); }
          ctx.fillStyle = '#0b0915';
          ctx.fillRect(b.x - PX, b.y - PX, b.w + 2 * PX, b.h + 2 * PX);
          ctx.fillStyle = c;
          ctx.fillRect(b.x, b.y, b.w, b.h);
        });
        kit.button(okBox, 'THIS IS ME', true);
      } else kit.titleText('NOW YOU CAN WALK', W / 2, 170, 8, '#a5f3fc', '#8b5cf6');
      ctx.restore();
    }
    return { step, draw, debug: () => ({ t, phase, no, sel, gone: gone(), errors: errors.length }) };
  }

  return { evade, grow, body, SKINS, HEAD_AT };
};
