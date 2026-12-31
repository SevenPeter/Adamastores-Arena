// Som todo sintetizado: órgão, sinos, tambores e guitarra de doom metal; tiros, carne e gritos.
// Quando a imagem falha, isto cala-se de repente e ouve-se uma rua: carros ao longe e pássaros.

((R) => {
  'use strict';
  let ac = null; let master; let music; let fxBus; let verb; let street; let nz; let muted = false; let duckV = 1;
  const A = R.audio = { intensity: 0, track: 0, boss: false, playing: false };

  A.unlock = () => {
    try { if (!ac) init(); if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; }
  };
  A.context = () => ac;

  function init() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ac.destination);
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(comp);
    music = ac.createGain(); music.gain.value = 0.5; music.connect(master);
    fxBus = ac.createGain(); fxBus.gain.value = 0.8; fxBus.connect(master);
    street = ac.createGain(); street.gain.value = 0; street.connect(master);
    nz = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // reverberação de catedral
    const L = (ac.sampleRate * 2.8) | 0; const ir = ac.createBuffer(2, L, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let lp = 0; for (let i = 0; i < L; i++) { const t = i / L; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * t); q[i] = lp * (1 - t) ** 3.2; } }
    verb = ac.createConvolver(); verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = 0.55; verb.connect(vg); vg.connect(master); A.verb = verb;
    // a rua
    const s = ac.createBufferSource(); s.buffer = nz; s.loop = true; s.playbackRate.value = 0.5; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; const g = ac.createGain(); g.gain.value = 0.35; s.connect(f); f.connect(g); g.connect(street); s.start();
  }
  A.mute = (m) => { muted = m; if (ac) master.gain.value = m ? 0 : 0.85; };

  // ---------------------------------------------------------------- peças
  const env = (g, t, a, v, d, end = 0.0008) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); };
  function tone(out, t, type, f0, f1, v, a, d, o = {}) {
    const s = ac.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(8, f1), t + a + d); if (o.det) s.detune.value = o.det;
    const g = ac.createGain(); env(g, t, a, v, d); let last = s; if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lp1) f.frequency.exponentialRampToValueAtTime(o.lp1, t + a + d); f.Q.value = o.q || 0.7; s.connect(f); last = f; } last.connect(g); g.connect(out); s.start(t); s.stop(t + a + d + 0.05); return s;
  }
  function noise(out, t, type, f0, f1, v, a, d, q = 1) {
    const s = ac.createBufferSource(); s.buffer = nz; const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + d); const g = ac.createGain(); env(g, t, a, v, d); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
  }
  const shape = (k) => { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 512) - 1; c[i] = Math.tanh(x * k); } return c; };
  const curve = shape(9);

  // ---------------------------------------------------------------- efeitos: fn(saída, t)
  const FX = {
    pistola: (o, t) => { noise(o, t, 'lowpass', 5200, 300, 0.75, 0.001, 0.16); tone(o, t, 'square', 210, 45, 0.32, 0.001, 0.12); noise(o, t + 0.02, 'bandpass', 2600, 1200, 0.2, 0.001, 0.06, 3); },
    bacamarte: (o, t) => { noise(o, t, 'lowpass', 3800, 120, 1.25, 0.001, 0.5); tone(o, t, 'sawtooth', 130, 26, 0.6, 0.001, 0.32); noise(o, t + 0.42, 'bandpass', 1900, 900, 0.22, 0.004, 0.05, 4); noise(o, t + 0.56, 'bandpass', 2600, 1500, 0.24, 0.004, 0.05, 4); },
    orgao: (o, t) => { noise(o, t, 'bandpass', 2400, 700, 0.55, 0.001, 0.07, 0.8); tone(o, t, 'sawtooth', [147, 175, 220, 165][(t * 13 | 0) % 4] * 2, 110, 0.15, 0.001, 0.09, { lp: 2600 }); tone(o, t, 'square', 90, 40, 0.24, 0.001, 0.06); },
    turibulo: (o, t) => { noise(o, t, 'lowpass', 900, 160, 0.9, 0.004, 0.3); tone(o, t, 'sine', 190, 52, 0.6, 0.002, 0.24); tone(o, t, 'triangle', 1480, 1460, 0.1, 0.002, 0.6); },
    boom: (o, t) => { noise(o, t, 'lowpass', 2600, 50, 1.6, 0.002, 1.0); tone(o, t, 'sine', 95, 22, 1.0, 0.002, 0.7); noise(o, t + 0.05, 'bandpass', 700, 200, 0.5, 0.01, 0.6); },
    empty: (o, t) => tone(o, t, 'square', 900, 500, 0.08, 0.001, 0.04),
    carne: (o, t) => { noise(o, t, 'lowpass', 1500, 260, 0.6, 0.002, 0.13); tone(o, t, 'sine', 170, 60, 0.32, 0.002, 0.1); for (let i = 0; i < 3; i++) noise(o, t + 0.03 + Math.random() * 0.12, 'bandpass', 700 + Math.random() * 900, 300, 0.24, 0.002, 0.04, 5); },
    gib: (o, t) => { noise(o, t, 'lowpass', 2200, 90, 1.15, 0.002, 0.42); tone(o, t, 'sawtooth', 110, 28, 0.5, 0.002, 0.25, { lp: 700 }); for (let i = 0; i < 9; i++) noise(o, t + 0.05 + Math.random() * 0.5, 'bandpass', 500 + Math.random() * 1200, 220, 0.36, 0.002, 0.06, 6); for (let i = 0; i < 3; i++) tone(o, t + Math.random() * 0.12, 'square', 900 - i * 200, 200, 0.07, 0.001, 0.03); },
    dor: (o, t) => { const f = 150 + Math.random() * 30; tone(o, t, 'sawtooth', f * 1.35, f, 0.42, 0.01, 0.24, { lp: 900, q: 5 }); noise(o, t, 'bandpass', 900, 500, 0.2, 0.01, 0.2, 2); },
    morte: (o, t) => { tone(o, t, 'sawtooth', 240, 52, 0.5, 0.02, 1.0, { lp: 1000, lp1: 220, q: 6 }); noise(o, t, 'bandpass', 800, 260, 0.36, 0.02, 0.9, 2); },
    dash: (o, t) => noise(o, t, 'bandpass', 500, 2400, 0.4, 0.03, 0.16, 1.4),
    porta: (o, t) => { noise(o, t, 'lowpass', 380, 150, 0.7, 0.05, 0.9); tone(o, t, 'sawtooth', 52, 40, 0.24, 0.05, 0.9, { lp: 380, q: 8 }); tone(o, t + 0.1, 'sawtooth', 320, 240, 0.05, 0.1, 0.5, { lp: 900, q: 12 }); },
    trancada: (o, t) => { for (let i = 0; i < 2; i++) { noise(o, t + i * 0.13, 'lowpass', 900, 200, 0.5, 0.001, 0.07); tone(o, t + i * 0.13, 'square', 100, 70, 0.2, 0.001, 0.06); } },
    apanha: (o, t) => { [523, 659, 784].forEach((f, i) => tone(o, t + i * 0.05, 'triangle', f, f, 0.16, 0.003, 0.18)); },
    arma: (o, t) => { [196, 294, 392, 587].forEach((f, i) => { tone(o, t + i * 0.07, 'sawtooth', f, f, 0.15, 0.01, 0.5, { lp: 1800 }); }); noise(o, t, 'bandpass', 2400, 1200, 0.3, 0.002, 0.08, 3); },
    chave: (o, t) => { [880, 1175, 1480, 1760].forEach((f, i) => tone(o, t + i * 0.08, 'sine', f, f, 0.14, 0.003, 0.5)); },
    sino: (o, t) => { for (const [m, v, d] of [[1, 0.5, 3.4], [2.02, 0.28, 2.4], [2.76, 0.2, 1.7], [3.9, 0.13, 1.0], [5.4, 0.08, 0.6]]) tone(o, t, 'sine', 110 * m, 110 * m * 0.997, v, 0.003, d); noise(o, t, 'bandpass', 1500, 700, 0.2, 0.001, 0.07, 2); },
    fogo: (o, t) => { noise(o, t, 'bandpass', 400, 1500, 0.45, 0.03, 0.32, 1); tone(o, t, 'sine', 160, 330, 0.12, 0.02, 0.26); },
    choro: (o, t) => { const s = tone(o, t, 'sawtooth', 620, 430, 0.13, 0.05, 0.6, { lp: 1700, q: 7 }); s.frequency.setValueAtTime(620, t); s.frequency.linearRampToValueAtTime(790, t + 0.16); s.frequency.linearRampToValueAtTime(420, t + 0.62); tone(o, t, 'triangle', 700, 470, 0.13, 0.05, 0.6); },
    rugido: (o, t) => { tone(o, t, 'sawtooth', 92, 54, 0.55, 0.05, 0.6, { lp: 620, q: 5 }); tone(o, t, 'square', 61, 38, 0.24, 0.05, 0.6, { lp: 420 }); noise(o, t, 'bandpass', 520, 260, 0.36, 0.04, 0.55, 1.6); },
    grito: (o, t) => { tone(o, t, 'sawtooth', 480, 300, 0.24, 0.03, 0.45, { lp: 1500, q: 6 }); noise(o, t, 'bandpass', 1500, 900, 0.26, 0.03, 0.42, 3); },
    chicote: (o, t) => { noise(o, t, 'bandpass', 1200, 4800, 0.55, 0.01, 0.08, 1.6); noise(o, t + 0.08, 'highpass', 3000, 2000, 0.4, 0.001, 0.05); },
    cutelo: (o, t) => { noise(o, t, 'bandpass', 400, 1900, 0.6, 0.02, 0.18, 1.4); tone(o, t + 0.12, 'triangle', 1900, 1700, 0.09, 0.001, 0.3); },
    espinhos: (o, t) => { noise(o, t, 'lowpass', 1200, 100, 1, 0.004, 0.45); tone(o, t, 'sawtooth', 70, 160, 0.4, 0.005, 0.25, { lp: 700 }); },
    falha: (o, t) => { for (let i = 0; i < 16; i++) { const q = t + i * 0.021; tone(o, q, 'square', 60 * 2 ** (Math.random() * 6), 60 * 2 ** (Math.random() * 6), 0.09, 0.001, 0.016); if (Math.random() < 0.5) noise(o, q, 'highpass', 2500, 5000, 0.16, 0.001, 0.014); } },
    menu: (o, t) => { tone(o, t, 'triangle', 220, 330, 0.16, 0.002, 0.08); },
    fim: (o, t) => { [98, 147, 196, 233, 294].forEach((f) => { tone(o, t, 'sawtooth', f, f, 0.12, 0.05, 3.2, { lp: 1500 }); }); FX.sino(o, t); },
  };
  let listener = null; const last = {};
  A.listen = (cam) => { listener = cam; };
  /** Toca um som; com x e z vem do sítio certo e chega mais fraco de longe. */
  A.sfx = (n, x, z, vol = 1) => {
    if (!ac || ac.state !== 'running' || !FX[n]) return; const t = ac.currentTime; if (last[n] && t - last[n] < 0.03) return; last[n] = t;
    const g = ac.createGain(); let v = vol; let pan = 0; let wet = 0.18; if (x !== undefined && listener) { const dx = x - listener.x; const dz = z - listener.z; const d = Math.hypot(dx, dz); v *= 1 / (1 + d * d * 0.045); if (v < 0.01) return; pan = d > 0.3 ? ((-Math.cos(listener.yaw) * dx + Math.sin(listener.yaw) * dz) / d) * 0.75 : 0; wet = 0.3; }
    g.gain.value = v; const p = ac.createStereoPanner ? ac.createStereoPanner() : null; if (p) { p.pan.value = pan; g.connect(p); p.connect(fxBus); } else g.connect(fxBus); const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(verb); FX[n](g, t); setTimeout(() => { g.disconnect(); w.disconnect(); if (p) p.disconnect(); }, 4500);
  };

  // ---------------------------------------------------------------- música: doom em ré menor (frígio nos ossos)
  const N = (m) => 440 * 2 ** ((m - 69) / 12);
  const TRK = [
    { bpm: 76, chords: [[38, 50, 53, 57], [34, 46, 53, 58], [31, 46, 50, 55], [33, 45, 49, 57]], riff: [0, -1, 0, -1, 3, -1, 0, 1, 0, -1, 0, -1, 6, 5, 3, 1], mel: [74, -1, 77, 76, 74, -1, 69, -1, 70, -1, 74, 72, 69, -1, -1, -1] },
    { bpm: 68, chords: [[36, 48, 51, 55], [37, 49, 53, 56], [36, 48, 51, 55], [34, 46, 49, 53]], riff: [0, -1, -1, 1, 0, -1, -1, -1, 0, -1, 6, -1, 5, -1, 1, -1], mel: [72, -1, -1, 73, 72, -1, 67, -1, 68, -1, 72, -1, 70, 68, 67, -1] },
    { bpm: 92, chords: [[38, 50, 53, 57], [39, 51, 55, 58], [36, 48, 51, 55], [38, 50, 54, 57]], riff: [0, 0, -1, 0, 1, -1, 0, 0, -1, 0, 3, -1, 6, 5, 3, 1], mel: [74, 75, 74, -1, 81, -1, 79, 77, 75, -1, 77, 75, 74, -1, 73, -1] },
  ];
  let step = 0; let nextT = 0; let inten = 0;
  function organ(t, m, d, v) { for (const [k, q, det] of [[1, 1, -4], [2, 0.55, 3], [3, 0.2, 0], [4, 0.22, 5]]) { const s = ac.createOscillator(); s.type = k === 1 ? 'sawtooth' : 'square'; s.frequency.value = N(m) * k; s.detune.value = det; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 950 + inten * 700; const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * q, t + 0.14); g.gain.setValueAtTime(v * q, t + d - 0.12); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.16); s.connect(f); f.connect(g); g.connect(music); g.connect(verb); s.start(t); s.stop(t + d + 0.2); } }
  function guitar(t, m, d, v) { const ws = ac.createWaveShaper(); ws.curve = curve; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1700; const g = ac.createGain(); env(g, t, 0.004, v, d); for (const q of [0, 7, 12]) { const s = ac.createOscillator(); s.type = 'sawtooth'; s.frequency.value = N(m + q); s.detune.value = q ? 4 : -4; const p = ac.createGain(); p.gain.value = 0.35; s.connect(p); p.connect(ws); s.start(t); s.stop(t + d + 0.05); } ws.connect(f); f.connect(g); g.connect(music); }
  function schedule() {
    if (!ac || ac.state !== 'running' || !A.playing) return; const T = TRK[A.track % 3]; const st = 60 / T.bpm / 4; if (nextT < ac.currentTime - 0.3) nextT = ac.currentTime + 0.06;
    while (nextT < ac.currentTime + 0.22) {
      const t = nextT; const i = step % 16; const bar = (step >> 4) % 8; const ch = T.chords[(bar >> 1) % 4]; inten += (A.intensity - inten) * 0.09; const I = A.boss ? 1 : inten;
      if (i === 0 && bar % 2 === 0) for (const m of ch.slice(1)) organ(t, m, st * 31, 0.034);
      if (i === 0) tone(music, t, 'sine', N(ch[0] - 12), N(ch[0] - 12), 0.32, 0.03, st * 14);
      if (I < 0.35 && bar >= 4 && i % 2 === 0) { const m = T.mel[(i >> 1) + (bar % 2) * 8]; if (m > 0) { tone(music, t, 'triangle', N(m), N(m), 0.075, 0.02, st * 3); tone(verb, t, 'sine', N(m + 12), N(m + 12), 0.03, 0.02, st * 3); } }
      if (i === 0 && bar === 0) { for (const [k, v, d] of [[1, 0.2, 3], [2.02, 0.1, 2], [2.76, 0.08, 1.4]]) tone(verb, t, 'sine', N(50) * k, N(50) * k * 0.997, v, 0.003, d); }
      if (I > 0.25) { // combate: tambores e guitarra
        const v = Math.min(1, (I - 0.2) * 1.6); const r = T.riff[i]; if (r >= 0) guitar(t, ch[0] - 0 + r - (ch[0] > 40 ? 12 : 0), st * (T.riff[(i + 1) % 16] < 0 ? 1.9 : 0.8), 0.2 * v);
        const kick = I > 0.75 ? i % 2 === 0 && i !== 4 && i !== 12 || (bar % 4 === 3 && i > 11) : [0, 3, 6, 10].includes(i); if (kick) { tone(music, t, 'sine', 125, 38, 0.8 * v, 0.001, 0.17); noise(music, t, 'lowpass', 3200, 500, 0.16 * v, 0.001, 0.015); }
        if (i === 4 || i === 12) { noise(music, t, 'bandpass', 1900, 1100, 0.55 * v, 0.001, 0.17, 0.7); tone(music, t, 'triangle', 215, 120, 0.3 * v, 0.001, 0.1); } if (i % 2 === 0) noise(music, t, 'highpass', 7500, 7500, 0.09 * v, 0.001, 0.035); if (i === 0 && bar % 4 === 0) noise(music, t, 'highpass', 4200, 5200, 0.22 * v, 0.001, 1.1);
      }
      step++; nextT += st;
    }
  }
  setInterval(schedule, 60);
  A.play = (track, boss) => { A.track = track; A.boss = !!boss; A.playing = true; step = 0; nextT = 0; };
  A.stop = () => { A.playing = false; };
  A.duck = (v) => { duckV = v; if (ac) music.gain.setTargetAtTime(0.5 * v, ac.currentTime, 0.12); };

  /** on: a rua ouve-se e o resto cala-se de repente. */
  A.reality = (on) => {
    if (!ac) return; const t = ac.currentTime; for (const [g, v] of [[music, on ? 0 : 0.5 * duckV], [fxBus, on ? 0 : 0.8], [street, on ? 0.9 : 0], [A.verb, 0]]) { if (!g.gain) continue; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v, t); }
    if (on) for (let i = 0; i < 7; i++) { const q = t + 0.02 + i * 0.075; const f = 2700 + Math.random() * 1500; tone(street, q, 'sine', f, f * (Math.random() < 0.5 ? 1.35 : 0.75), 0.07, 0.008, 0.045); }
  };
})(window.ROMARIA);
