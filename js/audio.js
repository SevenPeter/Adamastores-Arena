// Sons sintetizados com WebAudio (sem ficheiros de áudio).

let ac = null;

/** O browser só deixa tocar som depois de uma interação (tecla, clique ou botão). */
export function ensureAudio() {
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
  } catch (e) { /* sem áudio, sem problema */ }
}

// [freq. inicial, freq. final, duração (s), forma de onda, volume]
const SOUNDS = {
  hit:    [260, 90, 0.08, 'square', 0.10],
  heavy:  [150, 45, 0.20, 'sawtooth', 0.16],
  shoot:  [700, 300, 0.09, 'triangle', 0.08],
  jump:   [300, 520, 0.08, 'sine', 0.05],
  ult:    [180, 900, 0.55, 'sawtooth', 0.13],
  ko:     [420, 40, 0.60, 'square', 0.16],
  flash:  [900, 150, 0.30, 'square', 0.12],
  select: [520, 760, 0.06, 'square', 0.05],
  water:  [400, 120, 0.18, 'sine', 0.12],
  bell:   [1600, 1500, 0.25, 'sine', 0.08],
  bark:   [300, 180, 0.10, 'sawtooth', 0.10],
  meow:   [700, 1100, 0.18, 'triangle', 0.07],
  gavel:  [220, 110, 0.07, 'square', 0.16],
  zap:    [1200, 2400, 0.08, 'square', 0.05],
  whistle:[2100, 2300, 0.45, 'sine', 0.08],
  stamp:  [120, 60, 0.15, 'square', 0.16],
  // ruído filtrado: [freq. do filtro inicial, final, duração, 'noise', volume]
  whoosh: [600, 2400, 0.14, 'noise', 0.22],
  splash: [2500, 500, 0.30, 'noise', 0.25],
  paper:  [3000, 5000, 0.10, 'noise', 0.12],
  skid:   [900, 400, 0.30, 'noise', 0.14],
  poof:   [1500, 300, 0.25, 'noise', 0.18],
  drum:   [180, 120, 0.06, 'square', 0.10],
  siren:  [700, 1100, 0.35, 'square', 0.06],
  heart:  [500, 900, 0.20, 'sine', 0.10],
  chomp:  [300, 80, 0.15, 'sawtooth', 0.16],
  oops:   [500, 200, 0.35, 'triangle', 0.10],
  magic:  [900, 1800, 0.35, 'triangle', 0.08],
  cheer:  [1800, 900, 0.40, 'noise', 0.12],
};

let noiseBuffer = null;
function playNoise(f0, f1, dur, vol) {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = ac.currentTime;
  const src = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  src.buffer = noiseBuffer;
  filter.type = 'bandpass';
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(f0, t);
  filter.frequency.exponentialRampToValueAtTime(f1, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t);
  src.stop(t + dur + 0.02);
}

export function sfx(name) {
  if (!ac || ac.state !== 'running') return;
  const s = SOUNDS[name];
  if (!s) return;
  const [f0, f1, dur, type, vol] = s;
  if (type === 'noise') { playNoise(f0, f1, dur, vol); return; }
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
