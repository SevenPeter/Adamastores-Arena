/* Gruta Viva: a música lofi de cada estação e o som da chuva e da trovoada.
 *
 * Tudo sintetizado (WebAudio, sem ficheiros). Cada canção é texto: acordes, melodia e padrões de bateria.
 * O motor não tem temporizadores: o jogo chama pump() a cada passo e marcam-se as notas do próximo meio segundo.
 * Se o jogo parar (separador escondido), a música também para.
 *
 * As canções têm 8 compassos de acordes. A melodia tem duas frases (a, b) e vai descansando, para não cansar.
 * O início, o meio e o pleno de cada estação são a mesma canção, cada vez mais cheia.
 */
window.GRUTA_LOFI = (() => {
  'use strict';

  const IDX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const freq = (n) => {
    const m = /^([A-G])([#b]?)(\d)$/.exec(n);
    const midi = 12 * (+m[3] + 1) + IDX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 440 * 2 ** ((midi - 69) / 12);
  };
  /** 'baixo | notas do acorde', um por compasso. */
  const chords = (list) => list.map((s) => { const [b, c] = s.split(' | '); return { bass: freq(b), notes: c.split(' ').map(freq) }; });
  /** Melodia: 'NOTA:semicolcheias', compassos separados por '|'. Devolve, por compasso, as notas e o passo em que entram. */
  const tune = (s) => s.split('|').map((bar) => {
    let at = 0;
    const out = [];
    for (const tok of bar.trim().split(/\s+/)) {
      const [n, d] = tok.split(':');
      if (n !== '-') out.push({ at, f: freq(n), dur: +d });
      at += +d;
    }
    if (at !== 16) throw new Error(`compasso com ${at}: ${bar}`);
    return out;
  });

  // Padrões: 16 semicolcheias por compasso, cada algarismo é a força (1-9) e '.' é silêncio. Vários compassos alternam.
  // comp = quando soa o acorde (0 = todas as notas); bass: r tónica, f quinta, o oitava
  const SONGS = [
    { // primavera: caixinha de música, leve
      id: 'spring', bpm: 80, swing: 0.16, space: 0.3, tone: 4200,
      chords: chords(['G2 | B3 D4 F#4 A4', 'E2 | G3 B3 D4 F#4', 'C2 | B3 D4 E4 G4', 'D2 | C4 E4 F#4 B4', 'G2 | B3 D4 F#4 A4', 'B1 | A3 D4 F#4 A4', 'C2 | B3 D4 E4 G4', 'D2 | C4 E4 G4 A4']),
      a: tune('B5:3 A5:3 F#5:2 D5:8 | E5:3 F#5:3 G5:2 B5:8 | A5:3 G5:3 E5:2 D5:4 E5:4 | F#5:6 E5:2 -:8 | B5:3 A5:3 F#5:2 D5:4 B5:4 | D6:6 B5:2 A5:4 F#5:4 | G5:3 E5:3 G5:2 B5:4 A5:4 | A5:8 -:8'),
      b: tune('-:4 D5:2 G5:2 A5:4 B5:4 | G5:6 F#5:2 E5:8 | -:4 E5:2 G5:2 B5:4 D6:4 | B5:6 A5:2 F#5:8 | -:4 D5:2 F#5:2 B5:4 A5:4 | F#5:6 D5:2 A5:8 | E5:4 G5:4 B5:4 G5:4 | E5:4 G5:4 A5:8'),
      keys: 'ep', lead: 'bell', leadVol: 0.95,
      comp: ['8.....5...6.....', '8.......5.....4.'], bass: ['r.....r...f.....', 'r.......f...o...'],
      kick: ['8......4.6......', '8.........6..4..'], snare: ['....6.......6...', '....6.......6..2'], hat: ['4.2.4.2.4.2.4.22'],
      arp: ['..3.4.3...3.4.3.'],
    },
    { // verão tropical: bossa nova, viola e marimba
      id: 'tropical', bpm: 86, swing: 0.03, space: 0.18, tone: 5000,
      chords: chords(['F2 | A3 C4 E4 G4', 'D2 | F3 A3 C4 E4', 'G2 | Bb3 D4 F4 A4', 'C2 | Bb3 D4 E4 A4', 'A2 | G3 C4 E4 G4', 'D2 | F#3 C4 E4 A4', 'G2 | Bb3 D4 F4 A4', 'C2 | Bb3 D4 F4 G4']),
      a: tune('C5:3 A4:1 C5:2 E5:4 D5:2 C5:4 | A4:3 C5:3 D5:2 F5:4 E5:4 | D5:3 F5:3 A5:4 G5:2 F5:4 | E5:6 D5:2 -:8 | C5:3 E5:3 G5:4 E5:2 C5:4 | F#5:3 E5:3 D5:4 A4:2 C5:4 | Bb4:3 D5:3 F5:4 A5:2 G5:4 | F5:6 D5:2 C5:4 -:4'),
      b: tune('-:2 A5:2 G5:2 E5:4 C5:2 E5:4 | F5:3 E5:3 C5:2 A4:8 | -:2 Bb5:2 A5:2 F5:4 D5:2 F5:4 | E5:3 D5:3 Bb4:2 A4:8 | -:2 G5:2 E5:2 C5:4 E5:2 G5:4 | A5:3 F#5:3 E5:2 D5:8 | F5:3 D5:3 Bb4:2 D5:4 F5:4 | G5:6 F5:2 D5:4 C5:4'),
      keys: 'nylon', lead: 'marimba', leadVol: 1.15,
      comp: ['7..6..6...6..5..', '..6...6..6..5...'], bass: ['r.....f.f.....r.'],
      kick: ['6.....3.6.....3.'], rim: ['6..5..5...5..5..', '..5...5..5..5...'], shaker: ['4232423242324232'],
      arp: ['....4.....3.4...'],
    },
    { // calor: lenta e abafada, em mi frígio, guitarra do deserto
      id: 'fire', bpm: 68, swing: 0.2, space: 0.34, tone: 2800,
      chords: chords(['E2 | G3 B3 D4 E4', 'F2 | A3 C4 E4 G4', 'E2 | G3 B3 D4 E4', 'D2 | F3 A3 C4 E4', 'A1 | G3 B3 C4 E4', 'F2 | A3 B3 E4 G4', 'B1 | A3 C4 D#4 F#4', 'E2 | G3 B3 D4 E4']),
      a: tune('E4:6 F4:2 G4:4 B4:4 | A4:6 G4:2 E4:8 | B4:4 D5:2 B4:2 G4:4 E4:4 | F4:6 E4:2 D4:8 | C5:4 B4:2 A4:2 E5:8 | B4:3 A4:3 G4:2 E4:8 | D#5:4 C5:4 B4:4 A4:4 | G4:4 F4:2 E4:10'),
      b: tune('-:8 B4:2 D5:2 E5:4 | E5:4 C5:4 A4:8 | -:8 G4:2 A4:2 B4:4 | C5:4 A4:4 F4:8 | -:4 E4:4 A4:4 C5:4 | B4:8 A4:4 G4:4 | F#4:4 A4:4 C5:4 D#5:4 | E5:12 -:4'),
      keys: 'ep', lead: 'nylon', leadVol: 1.7,
      comp: ['8.........5.....', '8.....4.........'], bass: ['r......r..r.....', 'r......r....f...'],
      kick: ['9......5..7.....', '9..4......7.....'], snare: ['....7.......7...', '....7..2....7...'], hat: ['4...3...4...3.2.'],
      arp: ['......3...3...3.'],
    },
    { // outono: jazz de fim de tarde, trompete com surdina e contrabaixo a andar
      id: 'autumn', bpm: 76, swing: 0.24, space: 0.26, tone: 3400,
      chords: chords(['A1 | G3 B3 C4 E4', 'D2 | F#3 B3 C4 E4', 'G1 | F#3 A3 B3 D4', 'E2 | G3 B3 D4 F#4', 'C2 | E3 G3 B3 D4', 'B1 | F#3 A3 D4', 'F#2 | E3 A3 C4 E4', 'B1 | A3 D#4 F#4']),
      a: tune('E5:6 D5:2 C5:4 B4:4 | B4:6 A4:2 F#4:8 | D5:6 B4:2 A4:4 B4:4 | G4:12 -:4 | G4:3 B4:3 D5:2 E5:8 | D5:4 F#5:4 D5:4 A4:4 | C5:6 A4:2 E4:8 | F#4:4 A4:4 D#5:4 B4:4'),
      b: tune('-:4 C5:2 E5:2 G5:8 | F#5:6 E5:2 C5:4 B4:4 | -:4 B4:2 D5:2 F#5:8 | E5:6 D5:2 B4:8 | -:4 E4:2 G4:2 B4:4 D5:4 | D5:6 B4:2 A4:8 | A4:4 C5:4 E5:4 C5:4 | B4:12 -:4'),
      keys: 'ep', lead: 'horn', leadVol: 1.25,
      comp: ['7.....6.........', '..6.......5...4.'], bass: ['r...f...o...f...', 'r...o...f...r...'],
      kick: ['6.........5.....'], snare: ['....4..2....4...', '....4.......4.2.'], hat: ['5...4..25...4..2'],
      arp: ['........3..3..3.'],
    },
    { // gelo: quase parada, sinos de vidro e muito eco
      id: 'ice', bpm: 60, swing: 0, space: 0.6, tone: 5200,
      chords: chords(['Ab1 | C4 Eb4 G4 Bb4', 'G1 | Bb3 D4 F4 G4', 'C2 | Bb3 D4 Eb4 G4', 'Eb2 | Bb3 D4 F4 G4', 'F1 | Ab3 C4 Eb4 G4', 'G1 | Bb3 D4 F4 G4', 'Ab1 | C4 Eb4 G4 Bb4', 'Bb1 | Ab3 C4 Eb4 F4']),
      a: tune('G5:8 D6:8 | -:4 Bb5:4 F5:8 | Eb5:4 G5:4 Bb5:8 | F5:12 -:4 | G5:8 C6:8 | D6:6 Bb5:2 G5:8 | Eb5:4 G5:4 D6:8 | C6:4 Bb5:4 F5:8'),
      b: tune('-:8 C6:4 D6:4 | Bb5:8 G5:8 | -:8 G5:4 Eb5:4 | D5:8 F5:8 | -:8 Ab5:4 C6:4 | Bb5:12 -:4 | G5:4 Bb5:4 Eb6:8 | D6:4 C6:4 Bb5:8'),
      keys: 'pad', lead: 'bell', leadVol: 0.95,
      comp: ['7...............'], bass: ['r...............', 'r.........f.....'],
      kick: ['6...............', '6.........4.....'], rim: ['........4.......'], hat: ['....2.......2...'],
      arp: ['..3...3...3...3.'],
    },
  ];

  const LOOK = 0.5; // segundos marcados à frente

  /** Liga-se a um AudioContext. out = para onde sai o som. */
  function make(ac, out = ac.destination) {
    let seed = 20;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const gainNode = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const filter = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
    const glide = (p, v, t, secs) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, secs / 3); };
    const noise = (secs, fn) => {
      const b = ac.createBuffer(1, Math.round(ac.sampleRate * secs), ac.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = fn(i, d.length);
      return b;
    };
    const loop = (buffer, to, rate = 1) => { const s = ac.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(); return s; };

    // ---------------------------------------------------------------- mesa: fita (oscila um nada), sala e volume
    const master = gainNode(1, out);
    const muffle = filter('lowpass', 16000, 0.4, master); // fecha na pausa
    const tape = ac.createDelay(0.05);
    tape.delayTime.value = 0.012;
    tape.connect(muffle);
    for (const [f, d] of [[0.45, 0.0013], [5.3, 0.00003]]) {
      const o = ac.createOscillator();
      o.frequency.value = f;
      o.connect(gainNode(d, tape.delayTime));
      o.start();
    }
    const white = noise(2, () => rand() * 2 - 1);
    const room = ac.createConvolver();
    {
      const n = Math.round(ac.sampleRate * 1.9);
      const b = ac.createBuffer(2, n, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { y += ((rand() * 2 - 1) - y) * 0.35; d[i] = y * (1 - i / n) ** 3; } }
      room.buffer = b;
    }
    room.connect(muffle);
    // disco de vinil: estalidos e um sopro
    const vinyl = gainNode(0, muffle);
    { let pop = 0; loop(noise(6.7, () => { if (rand() < 0.00016) pop = (rand() * 2 - 1) * (0.3 + rand() * 0.7); pop *= 0.8; return pop + (rand() * 2 - 1) * 0.012; }), filter('bandpass', 2400, 0.4, vinyl)); }

    // ---------------------------------------------------------------- instrumentos: (canção, freq, quando, duração, força)
    function osc(type, f, t, end, to) {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(to);
      o.start(t);
      o.stop(end);
      return o;
    }
    /** Filtro que mexe: contas uma vez por bloco e não por amostra (poupa muito no telemóvel). */
    const sweep = (f, q, to) => { const l = filter('lowpass', f, q, to); try { l.frequency.automationRate = 'k-rate'; } catch (e) { /* fica por amostra */ } return l; };
    /** Envolvente: sobe em a, cai para s com a constante d e larga em t+len. */
    function env(to, t, vol, a, d, s, len, rel) {
      const g = gainNode(0, to);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + a);
      g.gain.setTargetAtTime(vol * s, t + a, d);
      g.gain.setTargetAtTime(0, t + len, rel);
      return g;
    }
    const PLAY = {
      ep(bus, f, t, len, v) { // piano elétrico (FM)
        const end = t + len + 0.9;
        const g = env(bus, t, v * 0.16, 0.008, 0.7, 0.35, len, 0.18);
        const c = osc('sine', f, t, end, g);
        const m = gainNode(0, c.frequency);
        m.gain.setValueAtTime(f * 1.5 * v, t);
        m.gain.setTargetAtTime(f * 0.18, t, 0.28);
        osc('sine', f, t, end, m);
      },
      pad(bus, f, t, len, v) {
        const end = t + len + 2.4;
        const g = env(bus, t, v * 0.085, 0.9, 1, 0.8, len, 0.6);
        osc('triangle', f, t, end, g).detune.value = -5;
        osc('triangle', f, t, end, g).detune.value = 6;
      },
      nylon(bus, f, t, len, v) {
        const end = t + 1.1;
        const g = env(bus, t, v * 0.2, 0.004, 0.22, 0, 0.9, 0.05);
        const l = sweep(2600, 0.6, g);
        l.frequency.setValueAtTime(700 + 2200 * v, t);
        l.frequency.setTargetAtTime(500, t, 0.14);
        osc('triangle', f, t, end, l);
        osc('sawtooth', f, t, end, gainNode(0.22, l)).detune.value = 3;
      },
      marimba(bus, f, t, len, v) {
        osc('sine', f, t, t + 1.1, env(bus, t, v * 0.26, 0.003, 0.17, 0, 0.9, 0.05));
        osc('sine', f * 3.93, t, t + 0.3, env(bus, t, v * 0.07, 0.002, 0.035, 0, 0.2, 0.02));
      },
      bell(bus, f, t, len, v) {
        osc('sine', f, t, t + 2.6, env(bus, t, v * 0.2, 0.004, 0.55, 0, 2.2, 0.1));
        osc('sine', f * 3, t, t + 1, env(bus, t, v * 0.045, 0.002, 0.16, 0, 0.8, 0.05));
        osc('sine', f * 5.4, t, t + 0.4, env(bus, t, v * 0.02, 0.002, 0.05, 0, 0.3, 0.03));
      },
      horn(bus, f, t, len, v) { // trompete com surdina
        const end = t + len + 0.5;
        const g = env(bus, t, v * 0.15, 0.06, 0.5, 0.75, len * 0.92, 0.09);
        const l = sweep(900, 0.9, g);
        l.frequency.setValueAtTime(600, t);
        l.frequency.linearRampToValueAtTime(1500, t + 0.09);
        l.frequency.setTargetAtTime(1050, t + 0.09, 0.3);
        const o = osc('sawtooth', f, t, end, l);
        o.detune.setValueAtTime(-28, t);
        o.detune.linearRampToValueAtTime(0, t + 0.08);
        if (len > 0.5) { // vibrato só nas notas longas
          const d = gainNode(0, o.detune);
          d.gain.setValueAtTime(0, t + 0.25);
          d.gain.linearRampToValueAtTime(13, t + 0.7);
          osc('sine', 5, t, end, d);
        }
      },
      bass(bus, f, t, len, v) {
        const end = t + len + 0.4;
        const g = env(bus, t, v * 0.34, 0.012, 0.5, 0.55, len, 0.07);
        osc('sine', f, t, end, g);
        osc('triangle', f * 2, t, end, gainNode(0.22, g)); // para se ouvir nas colunas do telemóvel
      },
      kick(bus, t, v) {
        const o = osc('sine', 120, t, t + 0.4, env(bus, t, v * 0.5, 0.003, 0.075, 0, 0.3, 0.02));
        o.frequency.setValueAtTime(125, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
      },
      hiss(bus, t, v, type, f, q, a, d) {
        const s = ac.createBufferSource();
        s.buffer = white;
        s.connect(filter(type, f, q, env(bus, t, v, a, d, 0, d * 6, 0.01)));
        s.start(t, rand() * 1.5, d * 6 + 0.1);
      },
      snare(bus, t, v) { PLAY.hiss(bus, t, v * 0.3, 'bandpass', 1500, 0.6, 0.002, 0.055); osc('triangle', 185, t, t + 0.2, env(bus, t, v * 0.12, 0.002, 0.035, 0, 0.15, 0.02)); },
      hat(bus, t, v) { PLAY.hiss(bus, t, v * 0.12, 'highpass', 6500, 0.5, 0.002, 0.018); },
      shaker(bus, t, v) { PLAY.hiss(bus, t, v * 0.13, 'bandpass', 5200, 0.8, 0.018, 0.022); },
      rim(bus, t, v) { osc('triangle', 1650, t, t + 0.08, env(bus, t, v * 0.17, 0.001, 0.012, 0, 0.06, 0.005)); osc('sine', 820, t, t + 0.08, env(bus, t, v * 0.12, 0.001, 0.014, 0, 0.06, 0.005)); },
    };

    // ---------------------------------------------------------------- a canção a tocar
    let cur = null; // { song, stage, bus, step, next }
    let want = { season: -1, stage: 0, rain: 0, duck: false };
    const LEVEL = 0.28;
    function begin(song, t) {
      const fade = gainNode(0, tape);
      const tone = filter('lowpass', song.tone, 0.5, fade);
      fade.connect(gainNode(song.space, room));
      fade.gain.setValueAtTime(0, t);
      fade.gain.setTargetAtTime(LEVEL, t, 0.8);
      return { song, bus: tone, fade, step: 0, next: t + 0.1 };
    }
    function leave(c, t) {
      c.fade.gain.cancelScheduledValues(t);
      c.fade.gain.setTargetAtTime(0, t, 0.6);
      setTimeout(() => c.fade.disconnect(), 4500);
    }
    const strength = (pat, bar, s) => { const ch = pat && pat[bar % pat.length][s]; return !ch || ch === '.' ? 0 : +ch / 9; };
    function sixteenth(c, t) {
      const { song: S, bus } = c;
      const beat = 60 / S.bpm / 4;
      const s = c.step % 16;
      const bar = Math.floor(c.step / 16);
      const pass = Math.floor(bar / 8); // quantas vezes já se deu a volta aos acordes
      const ch = S.chords[bar % 8];
      const at = t + (s % 2 ? beat * S.swing : 0) + rand() * 0.008; // balanço e mão humana
      const hum = () => 0.88 + rand() * 0.24;
      const stage = want.stage;

      let v = strength(S.comp, bar, s);
      if (v) {
        const next = S.comp[bar % S.comp.length].slice(s + 1).search(/\d/);
        const len = ((next < 0 ? 16 - s : next + 1) * beat) * 0.96;
        ch.notes.forEach((f, i) => PLAY[S.keys](bus, f, at + i * (S.keys === 'nylon' ? 0.009 : 0.014), len, v * 0.84 * hum()));
      }
      const b = S.bass[bar % S.bass.length];
      if (b[s] !== '.') {
        const rest = b.slice(s + 1).search(/[^.]/);
        const f = ch.bass * { r: 1, f: 1.5, o: 2 }[b[s]];
        // a quinta de um acorde meio diminuto (fá#) seria dó#, fora do tom: fica a tónica
        PLAY.bass(bus, b[s] === 'f' && S.id === 'autumn' && bar % 8 === 6 ? ch.bass : f, at, (rest < 0 ? 16 - s : rest + 1) * beat * 0.85, 0.62 * hum());
      }
      // a bateria entra ao terceiro compasso; no início da estação vai mais baixinha
      if (bar >= 2) {
        const soft = [1.05, 1.5, 1.5][stage];
        for (const k of ['kick', 'snare', 'hat', 'rim', 'shaker']) if ((v = strength(S[k], bar, s))) PLAY[k](bus, at, v * soft * hum());
      }
      // melodia: a, b e um descanso (no início da estação descansa mais)
      const phrase = [['a', null, 'b', null], ['a', 'b', null], ['a', 'b', 'a', null]][stage];
      const line = bar >= 2 || S.id === 'ice' ? phrase[pass % phrase.length] : null;
      if (line) for (const n of S[line][bar % 8]) if (n.at === s) PLAY[S.lead](bus, n.f, at + 0.01, n.dur * beat, S.leadVol * hum());
      // pleno: um dedilhado por cima do acorde
      if (stage === 2 && (v = strength(S.arp, bar, s))) PLAY[S.keys === 'pad' ? 'bell' : S.keys](bus, ch.notes[(s + bar) % ch.notes.length] * 2, at, beat * 2, v * 1.3 * hum());
    }

    // ---------------------------------------------------------------- chuva e trovoada
    const rain = gainNode(0, muffle);
    {
      let y = 0;
      const soft = noise(5.3, () => { y += ((rand() * 2 - 1) - y) * 0.12; return y; });
      loop(white, filter('highpass', 1400, 0.3, filter('lowpass', 7500, 0.3, gainNode(0.11, rain))), 0.93); // o chiado
      loop(soft, filter('lowpass', 900, 0.4, gainNode(0.5, rain))); // a massa de água no chão
      let drop = 0; // pingos grossos, por perto
      let ring = 0;
      loop(noise(4.1, (i) => { if (rand() < 0.0009) { drop = 0.3 + rand() * 0.7; ring = 0.12 + rand() * 0.16; } drop *= 0.994; return Math.sin(i * ring) * drop * drop; }), gainNode(0.07, rain));
    }
    /** Um trovão. near = 0 (longe) a 1 (por cima). */
    function thunder(near = rand(), t = ac.currentTime + 0.25 + (1 - near) * 1.5) {
      const g = gainNode(0, muffle);
      const low = filter('lowpass', 120, 0.5, g);
      const s = ac.createBufferSource();
      s.buffer = white;
      s.loop = true;
      s.playbackRate.value = 0.5;
      s.connect(low);
      low.frequency.setValueAtTime(260 + near * 1100, t);
      low.frequency.exponentialRampToValueAtTime(90, t + 1.2 + (1 - near));
      // rola: várias pancadas, cada vez mais fracas
      const vol = 0.36 + near * 0.26;
      let at = t;
      g.gain.setValueAtTime(0, t);
      for (let i = 0; i < 6; i++) {
        const v = vol * (1 - i / 7) * (0.55 + rand() * 0.45);
        g.gain.linearRampToValueAtTime(v, at + (i ? 0.12 : 0.03 + (1 - near) * 0.2));
        at += 0.35 + rand() * 0.4;
        g.gain.linearRampToValueAtTime(v * 0.35, at);
      }
      g.gain.linearRampToValueAtTime(0, at + 1.4);
      s.start(t);
      s.stop(at + 1.5);
      if (near > 0.6) PLAY.hiss(muffle, t, near * 0.15, 'bandpass', 1900, 0.4, 0.004, 0.09); // o estalo
    }

    /** Marca o que falta até now + ahead. Chama-se a cada passo do jogo. */
    function pump(now = ac.currentTime, ahead = LOOK) {
      const S = SONGS[want.season] || null;
      if ((cur && cur.song) !== S) {
        if (cur) leave(cur, now);
        cur = S ? begin(S, now + (cur ? 0.8 : 0)) : null;
      }
      if (!cur) return;
      const beat = 60 / cur.song.bpm / 4;
      if (cur.next < now - 0.05) cur.next = now + 0.05; // esteve parado
      while (cur.next < now + ahead) { sixteenth(cur, cur.next); cur.next += beat; cur.step++; }
    }
    let hushed = false;
    return {
      /** season: 0-4 ou -1 (sem música); stage: 0-2; rain: 0-1; duck: baixinho (pausa). */
      set(s, now = ac.currentTime) {
        const old = want;
        want = { ...want, ...s };
        if (hushed) { hushed = false; glide(master.gain, 1, now, 0.4); }
        if (want.rain !== old.rain) glide(rain.gain, want.rain * 0.45, now, 1.2);
        if (want.season !== old.season) glide(vinyl.gain, want.season < 0 ? 0 : 0.2, now, 1.5);
        if (want.duck !== old.duck) { glide(muffle.frequency, want.duck ? 700 : 16000, now, 0.3); }
      },
      pump,
      thunder,
      /** Cala tudo já (separador escondido); o próximo set() volta a ligar. */
      hush() { hushed = true; master.gain.cancelScheduledValues(ac.currentTime); master.gain.setTargetAtTime(0, ac.currentTime, 0.05); },
    };
  }

  return { make, songs: SONGS };
})();
