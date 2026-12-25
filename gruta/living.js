// Gruta Viva: a mesma gruta, pintada à maneira dos fundos de 256 cores com paleta animada (homenagem ao
// trabalho de Mark Ferrari; a cena é original). Aqui só há pintura: as regras são as do modo Gruta, em game.js.
//
// Como funciona: a cena é pintada UMA vez, em índices de 0 a 255 (um byte por pixel, `base`). Depois disso os
// pixels nunca mudam; o que muda é a paleta. Rodar um grupo de cores faz a água correr, os cristais pulsar e o
// mar brilhar, e trocar a paleta toda muda a hora do dia. Só a chuva e os pingos são postos por cima.
//
// Medidas em pixels da arte (1 = 4 px do jogo). A tela vai além dos 320x180 porque a câmara se afasta
// depois de "Aumentar a parada": x de -56 a 376 e y de 0 a 250.
window.GRUTA_LIVING = (() => {
  'use strict';

  const X0 = -56;
  const TW = 432;
  const TH = 250;
  const VW = 320; // o que se vê sem afastar a câmara
  const VH = 180;
  const FLOOR = 160;
  const HORIZON = 104;
  const TUN_TOP = 200; // túnel dos gophers (TUN_Y, em game.js)
  const TUN_BOT = 222;

  // ==================================================================== paleta
  // Cada grupo tem as cores às 5 horas do dia: noite, madrugada, manhã, pôr do sol e tempestade.
  // As cores dadas são pontos do degradé; os tons do meio são calculados.
  const TIMES = ['NOITE', 'MADRUGADA', 'MANHÃ', 'PÔR DO SOL', 'TEMPESTADE'];
  const rgb = (h) => { const n = parseInt(h, 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const SLOTS = {}; // nome -> { at, n }
  const KEYS = TIMES.map(() => new Float32Array(256 * 3)); // a paleta inteira de cada hora
  const CYCLES = []; // { at, n, speed }: grupos que rodam (cores por segundo)
  let used = 1; // o 0 é preto
  /** Reserva n cores. keys: 5 listas de cores (ou 1, igual a todas as horas). cycle: cores por segundo. */
  function slots(name, n, keys, cycle = 0) {
    const s = { at: used, n };
    SLOTS[name] = s;
    used += n;
    if (used > 256) throw new Error('paleta cheia: ' + name);
    KEYS.forEach((pal, t) => {
      const cs = (keys[t] || keys[0]).split(' ').map(rgb);
      if (cycle || cs.length < 2) cs.push(cs[0]); // um grupo que roda tem de fechar em círculo
      for (let i = 0; i < n; i++) {
        const p = (i / (cycle ? n : Math.max(1, n - 1))) * (cs.length - 1);
        const k = Math.min(cs.length - 2, Math.floor(p));
        for (let c = 0; c < 3; c++) pal[(s.at + i) * 3 + c] = cs[k][c] + (cs[k + 1][c] - cs[k][c]) * (p - k);
      }
    });
    if (cycle) CYCLES.push({ at: s.at, n, speed: cycle });
    return s;
  }
  const SKY = slots('sky', 14, ['070a22 0c1844 18356e 34669a', '181242 452868 98487e e0857a', '0d3164 1c5590 3a82a8 7fb0b2', '260f44 661c50 ae3a40 e8843c', '0a1216 14242a 263e3c 435e54']);
  const CLOUD = slots('cloud', 10, ['0c1436 1a2c5c 3e5e92 96b4d0', '2a1a50 64367a bc6484 f8b898', '265486 5288ae 94bac4 dce8dc', '381344 822a4a d2583c f8c468', '0c1418 182629 2b4043 516c69']);
  const MOON = slots('moon', 10, ['070a22']); // disco da lua: 5 tons de céu x 2; fora da noite iguala-se ao céu
  const SUN = slots('sun', 6, ['070a22']);
  const HALO = slots('halo', 14, ['070a22']); // céu com o clarão da lua ou do sol
  const HALO2 = slots('halo2', 13, ['070a22']); // o mesmo, mais perto da luz (tons 1 a 13)
  const HEAD = slots('head', 9, ['060b22 0d1a3e 203a66 5880a6', '1e163e 42265a 844670 d8887e', '1c3c5a 315a74 57838c 98b2a6', '260e34 50193e 8c343e e87a46', '070c10 111c1f 202f2e 3f524d']);
  const SEA = slots('sea', 12, ['071230 0c1e46 18396a 0c1e46 3a6a96 0e2450', '2a1c50 4e2e68 8c507e 4e2e68 cc868c 5a3470', '0c3c5e 125676 267f90 125676 70b4b0 14607e', '2c1040 5c1c46 983a3e 5c1c46 dc7c44 6a2048', '081014 122024 223836 122024 4a645a 142428'], 5);
  const GLIT = slots('glit', 12, ['0c1c48 24487c 98c0dc f4fcff 5c90b8 183464', '5a3470 b0608a ffc49c fff0d0 d88890 7a4078', '14607e 3c98a4 a8dcd0 ffffff 5cb0b0 1c7088', '8a2c48 dc5c3c ffc858 fff4c0 f08840 a03844', '142428 223836 3c5a54 6c8c80 2c4642 182a2c'], 7);
  const ROCK = slots('rock', 14, ['030309 0a0a1c 181d3c 34466e 84a8c6', '07040e 190e26 3e2446 804a64 eca28c', '060807 171c1b 363c35 6a6f58 c8c494', '080308 1e0b18 461a24 8e3c2c faa454', '020304 090d0f 182022 32413e 708a7e']);
  const FAR = slots('far', 10, ['060820 101a3e 24406c 5c88ae', '1c1238 42265a 84486e e8968a', '1a3444 34565e 648480 b8c4a4', '260c30 5a1c3a a0403a f8984c', '080e12 141f22 26373a 536c68']);
  const MOSS = slots('moss', 10, ['030c0e 0a2224 184440 46887a', '0a0c16 222a36 545648 c49e6c', '061204 1a3810 466c20 a8bc4c', '0e0808 301c10 704a1c e8a63c', '030807 0b1a15 1b3428 466c52']);
  const CLIT = slots('clit', 11, ['020810 052234 0a4e66 1e98ac a0f0ec']); // rocha à luz dos cristais azuis
  const VLIT = slots('vlit', 11, ['07030e 1e0a3a 48197c 8c42c6 ecb0ff']); // ...e dos roxos
  const CRY = slots('cry', 10, ['0e6a88 1cb0c8 5ce4ec e8ffff 5ce4ec 1cb0c8'], 5);
  const VRY = slots('vry', 10, ['5a20a0 8c44dc c088ff fcecff c088ff 8c44dc'], 4);
  const FALL = slots('fall', 12, ['14306a 28549a 5c94c4 c4e4f4 5c94c4 28549a 1c3c78 4478b0', '3e2a62 6c4882 b07c9c f8d0c0 b07c9c 6c4882 4c3470 9c6890', '1c5c7c 3c8c9c 84c4c4 f4fff8 84c4c4 3c8c9c 246c88 64acb0', '4c1c44 86384c c86c4c ffe09c c86c4c 86384c 5c2448 b0583c', '142628 263e3e 4c6a64 9cb8ac 4c6a64 263e3e 1a2e30 3c5854'], 24);
  const POOL = slots('pool', 12, ['081838 0e2850 1c4678 5488b4 1c4678 0e2850', '241844 40285e 744676 d08c94 744676 40285e', '0a3444 0f4e5c 20747a 74b8a8 20747a 0f4e5c', '281038 4e1a42 88363e f09c54 88363e 4e1a42', '081012 101c1e 1e302e 4c645a 1e302e 101c1e'], 9);
  const WET = slots('wet', 10, ['0a1026 14264c 2c5484 7cacd0 2c5484 14264c', '1c1232 3c224e 7c446c e09c90 7c446c 3c224e', '101e20 1e3c40 46706c a4c8ac 46706c 1e3c40', '200a20 48182c 8a3a34 f8a858 8a3a34 48182c', '060a0c 0f1719 1f2e2d 506860 1f2e2d 0f1719'], 2.5);
  const MIST = slots('mist', 8, ['182c5a 28487c 4470a0 28487c', '5a3866 84507a b87c90 84507a', '2c6474 508c94 8cb8b4 508c94', '6a2844 a0483e d88050 a0483e', '18282a 283c3c 40585a 283c3c'], 3);
  const FUNGI = slots('fungi', 8, ['0c3a2c 1c7a54 58d490 d8ffd0 58d490 1c7a54'], 3);
  const EYES = slots('eyes', 4, ['000000']);
  const EARTH = slots('earth', 11, ['05040c 100c20 201834 3a2c50 665078', '08040c 1a0e20 341c30 5c3448 966068', '080604 1a1410 342a20 5c4c38 988460', '080406 1c0c10 3a1a18 68341f a8643c', '030405 0b0e10 191e20 303836 5a6660']);
  const ORE = slots('ore', 8, ['7a2408 d85810 ffb030 fff0a0 ffb030 d85810'], 3);

  // ==================================================================== ruído
  const hash = (x, y, s = 0) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  function noise(x, y, s) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = smooth(0, 1, x - xi);
    const v = smooth(0, 1, y - yi);
    const a = hash(xi, yi, s) + (hash(xi + 1, yi, s) - hash(xi, yi, s)) * u;
    const b = hash(xi, yi + 1, s) + (hash(xi + 1, yi + 1, s) - hash(xi, yi + 1, s)) * u;
    return a + (b - a) * v;
  }
  const fbm = (x, y, s) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 1) * 0.28 + noise(x * 4.3, y * 4.3, s + 2) * 0.17;
  /** Pedra facetada: a célula mais perto, com uma inclinação ao calhas (nx, ny) e a distância à racha (crack). */
  const facetOut = { nx: 0, ny: 0, crack: 0, lum: 0 };
  function facet(x, y, size, s) {
    const wx = (x + (noise(x / 9, y / 9, s + 5) - 0.5) * 8) / size;
    const wy = (y + (noise(x / 9, y / 9, s + 6) - 0.5) * 8) / size;
    const cx = Math.floor(wx);
    const cy = Math.floor(wy);
    let d1 = 9;
    let d2 = 9;
    let ix = 0;
    let iy = 0;
    let px = 0;
    let py = 0;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const qx = cx + i + hash(cx + i, cy + j, s) - wx;
        const qy = cy + j + hash(cx + i, cy + j, s + 1) - wy;
        const d = Math.hypot(qx, qy);
        if (d < d1) { d2 = d1; d1 = d; ix = cx + i; iy = cy + j; px = -qx; py = -qy; } else if (d < d2) d2 = d;
      }
    }
    const a = hash(ix, iy, s + 2) * 6.283;
    facetOut.nx = Math.cos(a) * 0.55 + px * 0.9; // inclinação da face + um pouco de bojo
    facetOut.ny = Math.sin(a) * 0.55 + py * 0.9;
    facetOut.crack = d2 - d1;
    facetOut.lum = hash(ix, iy, s + 3);
    return facetOut;
  }

  // ==================================================================== pintura
  const base = new Uint8Array(TW * TH);
  const open = new Uint8Array(TW * TH); // 1 = vê-se o céu ou o mar (é aí que chove)
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bay = (x, y) => (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
  const put = (x, y, i) => { if (x >= X0 && x < X0 + TW && y >= 0 && y < TH) base[y * TW + x - X0] = i; };
  /** Pinta com o tom v (0..1) do grupo, com pontilhado ordenado entre os dois tons vizinhos. */
  const tone = (s, v, x, y) => s.at + clamp(Math.floor(clamp(v, 0, 1) * (s.n - 1) + bay(x, y)), 0, s.n - 1);
  const ramp = (x, y, s, v) => put(x, y, tone(s, v, x, y));
  const inSlots = (i, s) => i >= s.at && i < s.at + s.n;

  const LIGHTS = [ // cristais: iluminam a rocha à volta com a sua cor
    { x: 38, y: 126, r: 30, c: 0 }, { x: 146, y: 158, r: 22, c: 1 }, { x: 217, y: 130, r: 34, c: 1 }, { x: 292, y: 118, r: 30, c: 0 },
    { x: 198, y: 159, r: 20, c: 0 }, { x: 18, y: 58, r: 26, c: 1 }, { x: -34, y: 100, r: 34, c: 0 }, { x: 350, y: 84, r: 36, c: 1 },
    { x: 70, y: 206, r: 26, c: 0 }, { x: 236, y: 218, r: 28, c: 1 }, { x: 340, y: 236, r: 26, c: 0 }, { x: -20, y: 236, r: 26, c: 1 },
  ];
  /** Rocha com o tom v; perto dos cristais passa (em pontilhado) para as cores deles. */
  function rock(x, y, v, s = ROCK) {
    for (const l of LIGHTS) {
      const d = Math.hypot(x - l.x, (y - l.y) * 1.1) / l.r;
      if (d >= 1) continue;
      const k = (1 - d) * (1 - d);
      if (k * 2.4 > bay(x + 1, y + 2)) { ramp(x, y, l.c ? VLIT : CLIT, v * 0.75 + k * 0.5); return; }
    }
    ramp(x, y, s, v);
  }

  const MAIN = { x: 138, y: 84, rx: 82, ry: 64 };
  const SIDE = { x: 251, y: 88, rx: 20, ry: 42 };
  const hole = (o, x, y) => ((Math.abs((x - o.x) / o.rx) ** 2.3 + Math.abs((y - o.y) / o.ry) ** 2.3) ** (1 / 2.3) - 1) * Math.min(o.rx, o.ry);
  /** Distância à boca da gruta: negativa lá fora, positiva na rocha. */
  const wallDist = (x, y) => Math.min(hole(MAIN, x, y) + (fbm(x / 13, y / 13, 40) - 0.5) * 22, hole(SIDE, x, y) + (fbm(x / 7, y / 7, 44) - 0.5) * 12);
  const bankY = (x) => 127 + (fbm(x / 26, 3, 50) - 0.5) * 16 + Math.abs(x - 140) * 0.012 - smooth(190, 230, x) * 6;

  const MOON_AT = [108, 46, 9];
  const SUN_AT = [106, 99, 12];

  const stars = []; // [x, y, fase]: só se acendem de noite, por cima do céu que lá estiver
  function paintSky() {
    for (let y = 0; y < HORIZON; y++) {
      for (let x = 40; x < 280; x++) {
        const v = clamp((y - 14) / (HORIZON - 16), 0, 1) ** 1.15;
        let i = tone(SKY, v, x, y);
        const lev = i - SKY.at;
        // o clarão usa os mesmos tons do céu num grupo à parte, que a paleta ilumina ou apaga
        const dm = Math.hypot(x - MOON_AT[0], y - MOON_AT[1]);
        const ds = Math.hypot((x - SUN_AT[0]) * 0.7, y - SUN_AT[1]);
        const gl = Math.max(1 - dm / 58, 1 - ds / 62) * 2.1 - bay(x + 2, y + 1);
        if (gl > 1 && lev) i = HALO2.at + lev - 1;
        else if (gl > 0) i = HALO.at + lev;
        const h = hash(x, y, 9);
        if (y < 92 && h > 0.991 && dm > 15) stars.push([x, y, h * 1e4]);
        if (dm <= MOON_AT[2]) {
          const mare = noise(x / 3, y / 3, 71) > 0.53 || dm > MOON_AT[2] - 0.8 ? 1 : 0;
          i = MOON.at + clamp(lev - 3, 0, 4) * 2 + mare;
        }
        if (Math.hypot(x - SUN_AT[0], y - SUN_AT[1]) <= SUN_AT[2]) i = SUN.at + clamp(lev - 8, 0, 5);
        put(x, y, i);
      }
    }
    // nuvens: bancos compridos, iluminados por cima, a rasgar junto ao horizonte
    for (let y = 16; y < HORIZON - 1; y++) {
      for (let x = 40; x < 280; x++) {
        const stretch = 1 + (y / HORIZON) * 1.6;
        const n = (a) => fbm(x / (17 * stretch), a / (6.5 - y * 0.026), 60);
        const c = n(y);
        const cover = 0.565 - smooth(56, 94, y) * 0.055 + (Math.hypot(x - 108, y - 46) < 17 ? 0.07 : 0) + smooth(26, 6, Math.abs(x - 158)) * 0.09; // céu limpo atrás do perfil do gigante
        if (c < cover) continue;
        const lit = (c - n(y - 2.2)) * 5 + 0.35 + (c - cover) * 0.9;
        if (c - cover < 0.02 && bay(x, y) > (c - cover) * 45) continue; // orla desfeita
        ramp(x, y, CLOUD, lit);
      }
    }
  }

  function paintSea() {
    for (let y = HORIZON; y < 150; y++) {
      const depth = (y - HORIZON) / 26;
      for (let x = 40; x < 280; x++) {
        const w = noise(x / (4 + depth * 11), y * 0.83, 80) * 2 + noise(x / (2 + depth * 4), y * 1.7, 81);
        const p = Math.floor(w * 11 + y * 2.3);
        const spread = 5 + depth * 17;
        const g = 1 - Math.abs(x - 107 + (noise(1, y * 0.9, 83) - 0.5) * 9) / spread;
        const s = g > bay(x, y) * 0.8 ? GLIT : SEA;
        put(x, y, s.at + (((p % s.n) + s.n) % s.n));
      }
    }
    for (let x = 40; x < 280; x++) ramp(x, HORIZON, CLOUD, 0.25 + 0.3 * noise(x / 6, 1, 84)); // névoa na linha do horizonte
  }

  /** O cabo ao fundo é o Adamastor: um gigante de pedra, de perfil, a olhar o mar. */
  const PROFILE = [[38, 206], [40, 196], [43, 187], [47, 179], [52, 173], [57, 169], [61, 165], [63, 161], [66, 160], [68, 163], [70, 167], [72, 167], [75, 162], [78, 157], [81, 153], [83, 153], [84, 158], [86, 162], [88, 158], [89, 157], [90, 162], [91, 164], [92, 159], [94, 158], [95, 163], [97, 157], [99, 151], [101, 146], [103, 141], [104, 139]];
  function paintGiant() {
    let k = 0;
    for (let y = 38; y <= HORIZON; y++) {
      while (k < PROFILE.length - 2 && PROFILE[k + 1][0] <= y) k++;
      const [ya, xa] = PROFILE[k];
      const [yb, xb] = PROFILE[k + 1];
      const edge = Math.round(xa + ((xb - xa) * (y - ya)) / (yb - ya));
      for (let x = edge; x < 280; x++) {
        const back = 38 + Math.max(0, x - 210) * 0.5 + (fbm(x / 9, 1, 90) - 0.5) * 8;
        if (y < back) continue;
        const d = x - edge;
        const f = facet(x, y * 0.8, 10, 91);
        let v = 0.17 + 0.2 * Math.exp(-d / 9) - f.nx * 0.09 + (fbm(x / 5, y / 5, 93) - 0.5) * 0.2;
        if (d < 1.5) v = 0.85; // contorno à luz
        else if (d < 4) v += 0.16;
        if (y < back + 2) v += 0.25;
        // cara: sobrancelha, olho fundo, maçã do rosto, narina, boca e barba
        const eye = Math.hypot((x - 171) / 6, (y - 70) / 2.6);
        if (eye < 1) v = 0.02;
        if (Math.abs(y - 65 - (x - 160) * 0.05) < 1.6 && x < 184) v = 0.62 - (x - 160) * 0.015;
        const cheek = Math.hypot((x - 174) / 9, (y - 80) / 5);
        if (cheek < 1) v += (1 - cheek) * 0.35 - (y - 80) * 0.03;
        if (Math.hypot((x - 160) / 2.5, (y - 83) / 1.2) < 1) v = 0.05;
        if ((y === 90 || y === 91) && x < 173) v = 0.03;
        if (y > 91 || (y > 82 && x > 178 && x < 196)) v += Math.sin(x * 0.9 - (y - 90) * 0.5 + noise(x / 7, y / 7, 94) * 5) * 0.14 + 0.06;
        ramp(x, y, HEAD, v);
      }
      if (y === HORIZON) for (let x = edge - 4; x < 280; x++) if (hash(x >> 1, 1, 95) < 0.7) ramp(x, y, CLOUD, 0.75); // rebentação
    }
  }

  function paintWalls() {
    for (let y = 0; y < FLOOR + 4; y++) {
      for (let x = X0; x < X0 + TW; x++) {
        const d = wallDist(x, y);
        if (d < 0) { open[y * TW + x - X0] = 1; continue; }
        const dx = 142 - x; // a luz vem da boca da gruta
        const dy = 78 - y;
        const m = Math.hypot(dx, dy) || 1;
        const f = facet(x, y * 0.62, 15, 20);
        const big = f.nx * (dx / m) + f.ny * (dy / m);
        const crackA = f.crack;
        const lum = f.lum;
        const g = facet(x, y * 0.8, 6, 24);
        const small = g.nx * (dx / m) + g.ny * (dy / m);
        const near = Math.exp(-d / 19);
        let v = 0.12 + near * 0.32 + big * (0.1 + near * 0.26) + small * (0.04 + near * 0.12) + (lum - 0.5) * 0.07 + (fbm(x / 6, y / 11, 27) - 0.5) * 0.14;
        if (crackA < 0.09) v -= 0.12 + near * 0.12;
        if (d < 1.6) v += 0.3; // aresta iluminada
        v -= smooth(0, 90, Math.abs(x - 142) - 100) * 0.1;
        rock(x, y, clamp(v, 0.02, 0.92));
      }
    }
  }

  /** Margem à frente do mar: pedras molhadas, com musgo por cima. */
  function paintBank() {
    for (let x = X0; x < X0 + TW; x++) {
      if (x < 30 || x > 290) continue;
      const top = Math.round(bankY(x) - Math.abs(Math.sin(x * 0.19 + fbm(x / 9, 0, 52) * 5)) * 4);
      for (let y = top; y < FLOOR; y++) {
        open[y * TW + x - X0] = 0;
        const f = facet(x, y * 1.35, 11, 54);
        const depth = (y - top) / (FLOOR - top);
        let v = 0.25 - f.ny * 0.26 - f.nx * 0.08 + (fbm(x / 4, y / 4, 56) - 0.5) * 0.2 - depth * 0.1;
        if (f.crack < 0.1) v -= 0.14;
        if (y - top < 2) v += 0.24;
        const moss = fbm(x / 10, y / 7, 58) + (y - top < 4 ? 0.14 : 0) - f.crack * 0.05;
        if (moss > 0.6 && -f.ny > -0.25) ramp(x, y, MOSS, v + 0.08);
        else rock(x, y, clamp(v, 0.03, 0.72));
      }
    }
  }

  const FALL_X = 55;
  function paintWater() {
    // lago
    for (let y = 134; y <= 151; y++) {
      for (let x = 26; x < 122; x++) {
        const e = ((x - 72) / 46) ** 2 + ((y - 143) / 8) ** 2 + (noise(x / 5, y / 3, 100) - 0.5) * 0.5;
        if (e > 1) { if (e < 1.18 && y > 141) rock(x, y, 0.5 - (y - 142) * 0.02); continue; }
        const r = Math.hypot(x - FALL_X, (y - 139) * 3.2); // ondas a abrir de onde cai a cascata
        const p = Math.floor(-r * 0.42 + noise(x / 4, y / 1.3, 101) * 4.5);
        put(x, y, POOL.at + (((p % 12) + 12) % 12));
      }
    }
    // cascata: cada coluna tem a sua fase, e a paleta fá-la cair
    for (let x = FALL_X - 9; x <= FALL_X + 9; x++) {
      const side = Math.abs(x - FALL_X) / 9;
      const ph = Math.floor(noise(x / 2.2, 1, 102) * 20 + hash(x, 1, 102) * 3);
      const stop = 139 + Math.round((1 - side) * 2);
      for (let y = 0; y < stop; y++) {
        const w = 0.5 + y * 0.0036 + noise(y / 16, x > FALL_X ? 1 : 2, 103) * 0.24;
        if (side > w) continue;
        if (side > w - 0.2 && hash(x, y >> 2, 104) < 0.45) continue; // fios soltos nas pontas
        const ledge = noise(x / 3, 4, 105) * 6 + 74; // bate numa saliência a meio
        const p = ph - Math.floor((y + (y > ledge ? 5 : 0)) / 3.2 + noise(x / 2, y / 13, 106) * 2);
        if (Math.abs(y - ledge) < 1.4) ramp(x, y, FAR, 0.95);
        else put(x, y, FALL.at + (((p % 12) + 12) % 12));
      }
    }
    // névoa onde a água bate
    for (let y = 122; y < 146; y++) {
      for (let x = FALL_X - 26; x < FALL_X + 28; x++) {
        const k = 1 - Math.hypot((x - FALL_X) / 25, (y - 139) / 13);
        if (k * (0.45 + 0.9 * noise(x / 6, y / 4, 107)) > bay(x, y)) put(x, y, MIST.at + ((Math.floor(noise(x / 5, y / 4, 108) * 12) - ((y / 3) | 0) + 32) % 8));
      }
    }
  }

  /** Estalactite (dir 1) ou estalagmite (dir -1): cone com anéis, iluminado do lado da boca da gruta. */
  function spike(cx, y0, h, w, dir, s, lift = 0) {
    for (let i = 0; i < h; i++) {
      const k = i / h;
      const hw = w * ((1 - k) ** 1.35) * 0.5 + 0.35 + Math.sin(i * 0.75 + cx) * 0.35 * (1 - k);
      const mid = cx + Math.sin(i * 0.09 + cx) * 0.9;
      const y = Math.round(y0 + i * dir);
      for (let x = Math.round(mid - hw); x <= Math.round(mid + hw); x++) {
        const u = (x - mid) / (hw + 0.5);
        const l = x < 142 ? u : -u;
        const v = 0.2 + lift + l * 0.25 + (l > 0.55 ? 0.16 : 0) + (noise(x / 2, y / 5, 110) - 0.5) * 0.2 - (Math.sin(i * 0.75 + cx) < -0.6 ? 0.07 : 0);
        if (y >= 0 && y < TH) { open[y * TW + x - X0] = 0; rock(x, y, clamp(v, 0.03, 0.9), s); }
      }
    }
  }
  const TIPS = []; // pontas de onde caem pingos
  function paintSpikes() {
    const ceil = (x) => { let y = 0; while (y < 60 && wallDist(x, y) > 0) y++; return y < 60 ? y : 14; };
    for (let i = 0; i < 26; i++) { // ao fundo, na orla da abertura
      const x = Math.round(62 + i * 6.3 + (hash(i, 1, 111) - 0.5) * 6);
      if (Math.abs(x - 108) < 13) continue; // deixa ver a lua
      spike(x, ceil(x) - 5, 7 + hash(i, 2, 111) ** 2 * (x > 150 && x < 215 ? 10 : 26), 4 + hash(i, 3, 111) * 4, 1, FAR, 0.05);
    }
    const near = [[-44, 40, 14], [-22, 30, 10], [2, 34, 11], [24, 46, 13], [37, 26, 8], [78, 34, 10], [90, 22, 7], [132, 26, 8], [158, 18, 7], [186, 20, 8], [205, 22, 8], [226, 58, 15], [237, 32, 9], [262, 30, 9], [277, 50, 13], [298, 34, 11], [318, 42, 12], [342, 30, 11], [364, 46, 14]];
    for (const [x, h, w] of near) {
      const c = ceil(x);
      const y0 = c === 14 ? -2 - Math.round(hash(x, 5, 111) * 4) : Math.max(0, c - 6);
      spike(x, y0, h, w, 1, ROCK, 0.03);
      if (x > 0 && x < 320) TIPS.push([x, y0 + h]);
    }
    // coluna que separa as duas aberturas
    for (let y = 0; y < 140; y++) {
      const hw = 5.5 + Math.abs(y - 78) ** 1.7 * 0.0055 + noise(y / 7, 1, 113) * 3;
      const mid = 226 + Math.sin(y * 0.05) * 2;
      for (let x = Math.round(mid - hw); x <= mid + hw; x++) {
        const u = (x - mid) / hw;
        const v = 0.24 - u * 0.2 + (u < -0.6 ? 0.24 : 0) + (u > 0.75 ? 0.16 : 0) + (noise(x / 2.2, y / 9, 114) - 0.5) * 0.28 - (noise(1, y / 3, 115) > 0.68 ? 0.09 : 0);
        open[y * TW + x - X0] = 0;
        rock(x, y, clamp(v, 0.03, 0.85));
      }
    }
    for (const [x, h, w] of [[262, 24, 10], [273, 38, 13], [284, 20, 9], [32, 24, 10], [238, 15, 8], [205, 12, 7], [-30, 40, 14], [346, 44, 15]]) spike(x, 141, h, w, -1, ROCK, 0.05);
  }

  /** Cristal: a face da esquerda é um grupo que roda (a luz sobe por ela), a da direita fica na sombra. */
  function shard(bx, by, ang, len, w, c) {
    const ux = Math.sin(ang);
    const uy = -Math.cos(ang);
    const cyc = c ? VRY : CRY;
    const dark = c ? VLIT : CLIT;
    for (let y = Math.floor(by - len - 3); y <= by + 2; y++) {
      for (let x = Math.floor(bx - len - 3); x <= bx + len + 3; x++) {
        const a = (x - bx) * ux + (y - by) * uy;
        const b = (x - bx) * -uy + (y - by) * ux;
        if (a < 0 || a > len) continue;
        const hw = a > len * 0.68 ? (w * (len - a)) / (len * 0.32) : w * (0.8 + (0.2 * a) / (len * 0.68));
        if (Math.abs(b) > hw + 0.15) continue;
        if (b > hw * 0.15) ramp(x, y, dark, 0.42 + (a / len) * 0.3 - (b > hw - 0.8 ? 0.16 : 0));
        else put(x, y, cyc.at + (((Math.floor(a * 0.55 + b * 0.6) % 10) + 10) % 10));
      }
    }
  }
  function cluster(x, y, k, c, seed) {
    for (const o of [-3, 3, -2, 2, -1, 1, 0]) { // de fora para dentro
      const r = hash(o, seed, 120);
      if (Math.abs(o) === 3 && r < 0.35) continue;
      const far = Math.abs(o) / 3;
      shard(x + o * 2.1 * k, y + 1, o * 0.23 + (r - 0.5) * 0.2, (21 - far * 13 + r * 4) * k, (2.7 - far * 0.9 + r * 0.5) * k ** 0.7, c);
    }
  }

  /** Bocas dos túneis de onde saem os rastejantes (o mesmo sítio e tamanho da gruta antiga). */
  function paintMouths() {
    for (const [cx, out] of [[10, -1], [310, 1]]) {
      for (let y = FLOOR - 38; y < FLOOR; y++) {
        for (let x = cx - 66; x <= cx + 34; x++) {
          const xx = out > 0 ? 2 * cx - x : x;
          const dx = xx > 10 === (cx === 10) || cx === 310 ? Math.max(0, (xx - cx) * -out) : 0;
          const e = Math.hypot(dx / 24, (y - FLOOR) / 30) + (fbm(xx / 6, y / 6, 130) - 0.5) * 0.12;
          if (e > 1.2) continue;
          if (e > 1) { const a = Math.atan2(y - FLOOR, xx - cx); rock(xx, y, 0.56 - (e - 1) * 1.4 + (Math.sin(a * 22) > 0.4 ? 0.12 : -0.06)); } // aduela de pedra
          else if (e > 0.93) ramp(xx, y, ROCK, 0.05);
          else ramp(xx, y, ROCK, Math.max(0, (e - 0.72) * 0.55));
        }
      }
      for (const [ex, ey] of [[cx + out * -4, FLOOR - 17], [cx + out * 3, FLOOR - 10]]) { // olhos que pestanejam lá dentro
        const e = EYES.at + (ey === FLOOR - 17 ? 0 : 2);
        put(ex, ey, e); put(ex + 3, ey, e); put(ex, ey + 1, e + 1); put(ex + 3, ey + 1, e + 1);
      }
    }
  }

  function paintFloor() {
    for (let x = X0; x < X0 + TW; x++) {
      const lip = Math.round(noise(x / 5, 1, 140) * 1.4);
      for (let y = FLOOR; y < 186; y++) {
        const k = (y - FLOOR) / 20;
        const f = facet(x * 0.75, y * 2.2, 11, 141);
        let v = 0.36 - k * 0.22 - f.ny * 0.13 + (fbm(x / 5, y / 2.5, 143) - 0.5) * 0.2;
        if (f.crack < 0.08) v -= 0.12;
        // poças: refletem a claridade lá de fora
        const p = fbm(x / 21, y / 5, 145) - Math.abs(y - 169) * 0.012;
        if (y > FLOOR + 2 && p > 0.54) {
          const q = Math.floor(noise(x / 7, y * 0.8, 146) * 9 + (Math.abs(x - 135) > 90 ? 0 : 1));
          put(x, y, WET.at + (q % 10));
          continue;
        }
        if (y > FLOOR + 2 && p > 0.515) v = 0.5 - k * 0.2;
        if (y <= FLOOR + lip) ramp(x, y, MOSS, y === FLOOR ? 0.86 : 0.55);
        else rock(x, y, clamp(v, 0.03, 0.7));
      }
    }
    // ervas no rebordo (curtas: não tapam ninguém)
    for (let i = 0; i < 150; i++) {
      const x = Math.floor(X0 + hash(i, 1, 147) * TW);
      const h = 1 + Math.floor(hash(i, 2, 147) * 3.4);
      const lean = hash(i, 3, 147) < 0.5 ? -1 : 1;
      if ((x > -24 && x < 34) || (x > 286 && x < 344)) continue;
      for (let j = 0; j < h; j++) ramp(x + (j > 1 ? lean : 0), FLOOR - 1 - j, MOSS, 0.4 + j * 0.14);
    }
  }

  function paintUnder() {
    for (let x = X0; x < X0 + TW; x++) {
      const a = TUN_TOP + (fbm(x / 9, 1, 150) - 0.5) * 8;
      const b = TUN_BOT + (fbm(x / 11, 2, 150) - 0.5) * 6;
      for (let y = 180 + Math.round(noise(x / 6, 4, 151) * 5); y < TH; y++) {
        if (y > a && y < b) { ramp(x, y, EARTH, 0.03 + smooth(a + 14, b, y) * 0.12); continue; }
        const f = facet(x, y * 1.3, 13, 152);
        const strata = Math.sin(y * 0.55 + fbm(x / 30, y / 10, 153) * 9) * 0.08;
        let v = 0.36 + strata - f.ny * 0.16 - f.nx * 0.06 + (fbm(x / 4, y / 4, 154) - 0.5) * 0.16 - (y - 182) * 0.002;
        if (f.crack < 0.09) v -= 0.16;
        if (Math.abs(y - a) < 1 || (y >= b && y < b + 1.2)) v = 0.82;
        const vein = Math.abs(fbm(x / 24, y / 16, 156) - 0.5);
        if (vein < 0.009 && y > 186 && noise(x / 30, y / 30, 157) > 0.45) { put(x, y, ORE.at + (((x + y) >> 1) & 7)); continue; }
        if (vein < 0.03) v += 0.16;
        rock(x, y, clamp(v, 0.03, 0.9), EARTH);
      }
    }
    for (const [x, y, k, c, s] of [[70, 201, 0.55, 0, 11], [236, 223, 0.6, 1, 12]]) cluster(x, y + 1, k, c, s);
  }

  function paintPlants() {
    // heras a cair da orla da abertura
    for (let i = 0; i < 30; i++) {
      const x0 = Math.round(66 + hash(i, 1, 160) * 196);
      if (Math.abs(x0 - 108) < 12 || (x0 > 150 && x0 < 180)) continue;
      let y = 0;
      while (y < 60 && !open[y * TW + x0 - X0]) y++;
      if (y >= 60) continue;
      const len = 6 + hash(i, 2, 160) ** 2 * (x0 > 178 && x0 < 210 ? 10 : 24);
      for (let j = -3; j < len; j++) {
        const x = x0 + Math.round(Math.sin(j * 0.17 + i) * 1.6);
        ramp(x, y + j, MOSS, 0.2 + (j / len) * 0.2);
        if ((j + i) % 3 === 0) { ramp(x + 1, y + j, MOSS, 0.55); ramp(x + ((j & 1) ? 2 : -1), y + j + 1, MOSS, 0.36); }
      }
    }
    // fetos
    const fern = (x, y, r) => {
      for (let b = 0; b < 9; b++) {
        const a = -Math.PI / 2 + (b - 4) * 0.33;
        for (let j = 0; j < r; j++) {
          const k = j / r;
          const px = Math.round(x + Math.cos(a) * j + (b - 4) * k * k * 0.6);
          const py = Math.round(y + Math.sin(a) * j + k * k * r * 0.5 * Math.abs(b - 4) * 0.3);
          ramp(px, py, MOSS, 0.26 + k * 0.4);
          if (j % 2 && j > 2) { ramp(px, py + 1, MOSS, 0.2 + k * 0.2); ramp(px + (b < 4 ? -1 : 1), py - 1, MOSS, 0.42 + k * 0.3); }
        }
      }
    };
    for (const [x, y, r] of [[131, 143, 8], [176, 140, 9], [252, 143, 9], [104, 131, 7], [243, 152, 7], [276, 146, 8], [168, 153, 6], [-12, 124, 9], [334, 126, 9]]) fern(x, y, r);
    // cogumelos que brilham
    for (const [x, y, k] of [[180, 151, 2], [185, 154, 3], [190, 152, 2], [262, 153, 3], [267, 155, 2], [113, 154, 2], [118, 156, 3], [35, 151, 2], [-48, 152, 3], [362, 153, 3], [306, 74, 2], [311, 77, 3], [8, 92, 2]]) {
      for (let j = 0; j < k + 1; j++) ramp(x, y - j, FAR, 0.6);
      for (let i = -k; i <= k; i++) put(x + i, y - k - 1, FUNGI.at + ((i + k) & 7));
      for (let i = -k + 1; i < k; i++) put(x + i, y - k - 2, FUNGI.at + ((i + k + 2) & 7));
    }
  }

  let built = false;
  const DISC = { moon: [3, 4, 5, 6, 7], sun: [8, 9, 10, 11, 12, 13] }; // tons do céu por trás da lua e do sol
  function build() {
    if (built) return;
    built = true;
    paintSky();
    paintSea();
    paintGiant();
    paintWalls();
    paintBank();
    paintSpikes();
    paintWater();
    paintPlants();
    paintFloor();
    paintMouths();
    paintUnder();
    LIGHTS.forEach((l, i) => { if (l.y < 180) cluster(l.x, l.y, [0.75, 0.42, 1, 0.85, 0.36, 0.6, 1, 1][i], l.c, i); });
  }

  // ==================================================================== a paleta de agora
  const lut = new Uint32Array(256);
  const now = new Float32Array(256 * 3);
  const rot = new Float32Array(16 * 3);
  let hour = 0; // 0..5, anda sempre para a frente até à hora pedida
  let flash = 0; // relâmpago
  let nextFlash = 200;
  let weights = [1, 0, 0, 0, 0];

  function setHour(to, instant) {
    if (instant) { hour = to; return; }
    const d = (((to - hour) % 5) + 5) % 5;
    if (d < 0.004 || d > 4.99) hour = to;
    else hour = (hour + Math.min(d, 0.007)) % 5; // ~2,4 s por hora do dia
  }
  const glowRgb = [[150, 180, 220], [255, 190, 130], [200, 220, 200], [255, 170, 70], [0, 0, 0]];
  function palette(tick) {
    const a = Math.floor(hour) % 5;
    const b = (a + 1) % 5;
    const k = smooth(0, 1, hour - Math.floor(hour));
    weights = [0, 0, 0, 0, 0];
    weights[a] = 1 - k;
    weights[b] += k;
    for (let i = 0; i < now.length; i++) now[i] = KEYS[a][i] + (KEYS[b][i] - KEYS[a][i]) * k;

    // lua, sol e clarão: tons do céu, puxados para a luz conforme a hora
    const sky = (lev, c) => now[(SKY.at + lev) * 3 + c];
    const moonOn = weights[0];
    const sunOn = weights[1] * 0.85 + weights[3];
    // os tons escuros do clarão ficam em cima, à volta da lua; os claros em baixo, à volta do sol
    const haloOn = (lev) => { const low = smooth(4, 10, lev); return (weights[0] * 0.26 + weights[2] * 0.2) * (1 - low * 0.6) + (weights[1] * 0.32 + weights[3] * 0.46) * low; };
    for (let c = 0; c < 3; c++) {
      let gl = 0;
      for (let t = 0; t < 5; t++) gl += glowRgb[t][c] * weights[t];
      const lit = (lev, q) => sky(lev, q) + (gl - sky(lev, q)) * haloOn(lev);
      DISC.moon.forEach((lev, i) => {
        now[(MOON.at + i * 2) * 3 + c] = lit(lev, c) + ([248, 250, 236][c] - lit(lev, c)) * moonOn;
        now[(MOON.at + i * 2 + 1) * 3 + c] = lit(lev, c) + ([196, 210, 224][c] - lit(lev, c)) * moonOn;
      });
      DISC.sun.forEach((lev, i) => { now[(SUN.at + i) * 3 + c] = lit(lev, c) + ([255, 244 - i * 6, 196 - i * 14][c] - lit(lev, c)) * sunOn; });
      for (let i = 0; i < HALO.n; i++) now[(HALO.at + i) * 3 + c] = sky(i, c) + (gl - sky(i, c)) * haloOn(i) * 0.5;
      for (let i = 0; i < HALO2.n; i++) now[(HALO2.at + i) * 3 + c] = lit(i + 1, c);
    }

    // olhos nos túneis: abertos quase sempre, a pestanejar desencontrados
    for (let i = 0; i < 2; i++) {
      const p = (tick + i * 171) % (i ? 410 : 290);
      const o = p < 70 ? 0 : p < 78 || (p > 180 && p < 186) ? 0.4 : 1;
      for (let j = 0; j < 2; j++) for (let c = 0; c < 3; c++) now[(EYES.at + i * 2 + j) * 3 + c] = [[255, 196, 60], [190, 70, 20]][j][c] * o * 0.8;
    }

    // relâmpago: clareia o céu, o mar e as arestas da rocha (devagar, sem estroboscópio)
    if (weights[4] > 0.8) {
      if (--nextFlash <= 0) { flash = 1; nextFlash = 420 + Math.random() * 500; }
    }
    flash = Math.max(0, flash - 0.022);
    if (flash > 0) {
      const f = flash * flash * 0.5 * weights[4];
      const lift = (s, m) => { for (let i = 0; i < s.n; i++) for (let c = 0; c < 3; c++) { const q = (s.at + i) * 3 + c; now[q] += ([190, 214, 220][c] - now[q]) * f * m * (0.3 + (0.7 * i) / s.n); } };
      for (const s of [SKY, HALO, HALO2, CLOUD, SEA, GLIT, MOON, SUN]) lift(s, 1);
      for (const s of [ROCK, FAR, HEAD]) lift(s, 0.6);
    }

    // rodar os grupos, com mistura entre cores vizinhas para não andar aos saltos
    for (const { at: s, n, speed } of CYCLES) {
      const off = ((tick / 60) * speed) % n;
      const o = Math.floor(off);
      const f = off - o;
      for (let i = 0; i < n * 3; i++) rot[i] = now[s * 3 + i];
      for (let i = 0; i < n; i++) {
        const p = ((i - o + n) % n) * 3;
        const q = ((i - o - 1 + 2 * n) % n) * 3;
        for (let c = 0; c < 3; c++) now[(s + i) * 3 + c] = rot[p + c] + (rot[q + c] - rot[p + c]) * f;
      }
    }
    // os cristais respiram: a rocha à volta acompanha
    for (const [s, ph] of [[CLIT, 0], [VLIT, 2.2]]) {
      const m = 0.86 + 0.16 * Math.sin(tick * 0.035 + ph);
      for (let i = s.at * 3; i < (s.at + s.n) * 3; i++) now[i] *= m;
    }
    for (let i = 0; i < 256; i++) lut[i] = 0xff000000 | (now[i * 3 + 2] << 16) | (now[i * 3 + 1] << 8) | now[i * 3];
  }

  // ==================================================================== desenhar
  let cv = null;
  let cg = null;
  let img = null;
  let px = null;
  function setup() {
    build();
    cv = document.createElement('canvas');
    cv.width = TW;
    cv.height = TH;
    cg = cv.getContext('2d');
    img = cg.createImageData(TW, TH);
    px = new Uint32Array(img.data.buffer);
  }
  let lastTick = -1;
  /** Põe a paleta de agora na tela. wide = também o que só se vê com a câmara afastada. */
  function refresh(tick, wide) {
    if (!cv) setup();
    if (tick === lastTick) return;
    lastTick = tick;
    palette(tick);
    const x0 = wide ? 0 : -X0 - 4; // 4 a mais, para o tremor do ecrã
    const x1 = wide ? TW : -X0 + VW + 4;
    const y1 = wide ? TH : VH + 4;
    for (let y = 0; y < y1; y++) for (let i = y * TW + x0, e = y * TW + x1; i < e; i++) px[i] = lut[base[i]];
    const night = weights[0] + weights[1] * 0.35;
    if (night > 0.02) {
      for (const [x, y, ph] of stars) {
        const q = y * TW + x - X0;
        const i = base[q];
        if (!open[q] || !(inSlots(i, SKY) || inSlots(i, HALO) || inSlots(i, HALO2))) continue; // tapada por uma nuvem
        const k = night * (0.45 + 0.4 * Math.sin(tick * 0.045 + ph));
        const u = lut[i];
        const m = (sh, to) => Math.round(((u >> sh) & 255) + (to - ((u >> sh) & 255)) * k) << sh;
        px[q] = 0xff000000 | m(16, 255) | m(8, 236) | m(0, 224);
      }
    }
    if (weights[4] > 0.05) { // chuva lá fora
      const n = Math.round(weights[4] * 130);
      for (let i = 0; i < n; i++) {
        const len = 3 + (i % 3);
        const cyc = Math.floor((tick * (3 + (i % 3) * 0.6) + hash(i, 1, 170) * 400) / 150);
        const y = Math.floor((tick * (3 + (i % 3) * 0.6) + hash(i, 1, 170) * 400) % 150);
        const x = Math.floor(50 + hash(i, cyc, 171) * 226 - y * 0.18);
        for (let j = 0; j < len; j++) {
          const q = (y + j) * TW + x - X0 - (j > 2 ? 1 : 0);
          if (y + j < VH && open[q]) px[q] = lut[CLOUD.at + 5 + (i % 3)];
        }
      }
    }
    TIPS.forEach(([x, y], i) => { // pingos das estalactites
      const T = 260 + i * 37;
      const t = (tick + i * 83) % T;
      if (t < 40) { if (t > 12) px[y * TW + x - X0] = lut[FALL.at + 2]; return; }
      const d = Math.floor(y + (t - 40) ** 2 * 0.045);
      if (d < FLOOR) { px[d * TW + x - X0] = lut[FALL.at + 2]; if (d > y + 6) px[(d - 1) * TW + x - X0] = lut[FALL.at + 4]; return; }
      const s = t - 40 - Math.sqrt((FLOOR - y) / 0.045);
      if (s < 14) { const r = 1 + (s >> 2); for (const q of [-r, r]) px[(FLOOR - (s < 7 ? 1 : 0)) * TW + x + q - X0] = lut[FALL.at + 2]; }
    });
    cg.putImageData(img, 0, 0, x0, 0, x1 - x0, y1);
  }

  /** O fundo, em coordenadas do jogo (já com a câmara aplicada). */
  function draw(ctx, tick, wide) {
    refresh(tick, wide);
    ctx.imageSmoothingEnabled = false;
    if (wide) ctx.drawImage(cv, X0 * 4, 0, TW * 4, TH * 4);
    else ctx.drawImage(cv, -X0 - 4, 0, VW + 8, VH + 4, -16, 0, (VW + 8) * 4, (VH + 4) * 4);
  }
  /** Miniatura para o botão do menu: um recorte da cena, 1 pixel da arte por pixel. */
  function thumb(ctx, tick, x, y, w, h) {
    refresh(tick, false);
    ctx.drawImage(cv, 40 - X0, 22, w, h, x, y, w, h);
  }

  // ==================================================================== personagens
  // Os atores são desenhados numa tela à parte, do tamanho da arte. Isso dá-lhes um contorno escuro (leem-se em
  // cima de qualquer fundo) e o reflexo no chão molhado.
  const mk = () => { const c = document.createElement('canvas'); c.width = TW; c.height = TH; return c; };
  let actors = null;
  let shape = null;
  /** Contexto onde se desenham os atores, já em coordenadas do jogo. */
  function begin() {
    if (!actors) { actors = mk().getContext('2d'); shape = mk().getContext('2d'); }
    actors.setTransform(1, 0, 0, 1, 0, 0);
    actors.globalAlpha = 1;
    actors.clearRect(0, 0, TW, TH);
    actors.setTransform(0.25, 0, 0, 0.25, -X0, 0);
    actors.imageSmoothingEnabled = false;
    return actors;
  }
  function end(ctx) {
    shape.globalCompositeOperation = 'source-over';
    shape.clearRect(0, 0, TW, TH);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) shape.drawImage(actors.canvas, x, y);
    shape.globalCompositeOperation = 'source-in';
    shape.fillStyle = '#04040c';
    shape.fillRect(0, 0, TW, TH);
    ctx.imageSmoothingEnabled = false;
    // reflexo: a cena ao contrário, uma linha sim, uma não, a desvanecer
    for (let i = 0; i < 9; i++) {
      ctx.globalAlpha = 0.34 * (1 - i / 9);
      ctx.drawImage(actors.canvas, 0, FLOOR - 2 - i * 2, TW, 1, X0 * 4 + ((i & 1) ? 4 : 0), (FLOOR + 2 + i) * 4, TW * 4, 4);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(shape.canvas, X0 * 4, 0, TW * 4, TH * 4);
    ctx.drawImage(actors.canvas, X0 * 4, 0, TW * 4, TH * 4);
  }

  /** Dá volume a um sprite chapado: luz de cima, sombra fria por baixo, em 5 tons com pontilhado. */
  const shaded = new WeakMap();
  function shade(s) {
    let out = shaded.get(s);
    if (out) return out;
    const { w, h } = s;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const src = s.c.getContext('2d').getImageData(0, 0, w, h);
    const d = src.data;
    const solid = (x, y) => (x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0 ? 1 : 0);
    const orig = new Uint8ClampedArray(d);
    const reach = Math.max(2, Math.min(5, Math.round(Math.min(w, h) / 7)));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const q = (y * w + x) * 4;
        if (!orig[q + 3]) continue;
        const lum = (orig[q] * 0.3 + orig[q + 1] * 0.59 + orig[q + 2] * 0.11) / 255;
        if (lum < 0.1 || lum > 0.93) continue; // olhos, contornos e o clarão branco de quando levam um tiro
        let nx = 0;
        let ny = 0;
        for (let i = 1; i <= reach; i++) { nx += solid(x - i, y) - solid(x + i, y); ny += solid(x, y - i) - solid(x, y + i); }
        const l = clamp(-(ny * 0.8 + nx * 0.35) / reach, -1, 1); // vazio por cima = virado para a luz
        const v = Math.round((l * 2 + (bay(x, y) - 0.5) * 0.9)) / 2; // -1..1 em degraus de meio
        const [tr, tg, tb] = v > 0 ? [255, 250, 225] : [22, 12, 58];
        const k = v > 0 ? v * 0.42 : -v * 0.5;
        d[q] = orig[q] + (tr - orig[q]) * k;
        d[q + 1] = orig[q + 1] + (tg - orig[q + 1]) * k;
        d[q + 2] = orig[q + 2] + (tb - orig[q + 2]) * k;
      }
    }
    g.putImageData(src, 0, 0);
    out = { c, w, h };
    shaded.set(s, out);
    return out;
  }

  /** Rastejante com corpo: um cão de gruta com carne em cima do esqueleto do antigo. 4 passos por paleta. */
  const HOUND_LEGS = [[-3, 2], [-1, 1], [2, -3], [1, -1]];
  const hounds = new WeakMap();
  function hound(pal, fr) {
    let set = hounds.get(pal);
    if (!set) {
      set = HOUND_LEGS.map((legs, f) => {
        const c = document.createElement('canvas');
        c.width = 27;
        c.height = 17;
        const g = c.getContext('2d');
        const P = (x, y, w = 1, h = 1) => g.fillRect(12 + x, 16 + y, w, h);
        const bob = f & 1;
        const limb = (hx, hy, o, far) => {
          const foot = hx + o;
          const knee = hx + Math.round(o / 2) + (far ? 1 : -1);
          g.fillStyle = far ? pal.s : pal.b;
          for (let y = hy; y <= -1; y++) {
            const k = (y - hy) / (-1 - hy);
            const x = Math.round(k < 0.5 ? hx + (knee - hx) * k * 2 : knee + (foot - knee) * (k - 0.5) * 2);
            P(x, y, k < 0.4 ? 3 : 2);
          }
          P(foot, -1, 3);
        };
        limb(-5, -6, legs[1], true); limb(4, -6, -legs[1], true);
        limb(-6, -6, legs[0], false); limb(3, -6, -legs[0], false);
        g.fillStyle = pal.b;
        for (let x = -7; x <= 6; x++) { // lombo: ancas e peito largos, barriga magra
          const top = Math.round(-9 - Math.sin((x + 7) / 13 * Math.PI) * 1.2 + (x > 2 ? -1 : 0));
          const bot = Math.round(-5 - Math.sin((x + 7) / 13 * Math.PI) * 1.4 + (x > 1 ? 1 : 0));
          P(x, top, 1, bot - top);
        }
        P(-9, -10 - bob, 3, 2); P(-11, -11 - bob, 2, 1); // cauda
        P(5, -12, 4, 5); P(8, -13, 4, 4); P(11, -12, 3, 2); // pescoço, crânio, focinho
        P(7, -15, 2, 2); // orelha
        g.fillStyle = pal.m;
        P(10, -9 + (bob ? 0 : -1), 3, 1); // boca
        g.fillStyle = '#fff7ed';
        P(12, -10); P(10, -10);
        g.fillStyle = pal.b;
        P(9, -8 + (bob ? 0 : -1), 4, 1); // queixo
        g.fillStyle = pal.s;
        for (const x of [-6, -3, 0, 3]) { P(x, -12); P(x, -11, 2); } // espinhos
        const s = shade({ c, w: c.width, h: c.height });
        const e = s.c.getContext('2d');
        e.fillStyle = pal.e;
        e.fillRect(12 + 10, 16 - 12, 1, 1);
        e.fillRect(12 + 9, 16 - 12, 1, 1);
        return s;
      });
      hounds.set(pal, set);
    }
    return set[fr & 3];
  }

  return { TIMES, draw, thumb, begin, end, shade, hound, setHour, lights: LIGHTS.filter((l) => l.y < 180), used: () => used };
})();
