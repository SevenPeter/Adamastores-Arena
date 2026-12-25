// Gruta Viva: a mesma gruta, pintada à maneira dos fundos de 256 cores com paleta animada (homenagem ao
// trabalho de Mark Ferrari; a cena é original). Aqui só há pintura: as regras são as do modo Gruta, em game.js.
//
// Como funciona: a cena é pintada UMA vez, em índices de 0 a 255 (um byte por pixel, `base`). Depois disso os
// pixels nunca mudam; o que muda é a paleta. Rodar um grupo de cores faz a água correr, os cristais pulsar e o
// mar brilhar, e trocar a paleta toda muda a hora do dia e a estação. Só o tempo que faz (chuva, neve, pétalas) e os
// pingos são postos por cima. Os heróis e os monstros estão em actors.js.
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
  const rgb = (h) => { const n = parseInt(h, 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const SLOTS = {}; // nome -> { at, n }
  const KEYS = [0, 1, 2, 3, 4].map(() => new Float32Array(256 * 3)); // a paleta inteira de cada hora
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
  const MIST = slots('mist', 6, ['182c5a 28487c 4470a0 28487c', '5a3866 84507a b87c90 84507a', '2c6474 508c94 8cb8b4 508c94', '6a2844 a0483e d88050 a0483e', '18282a 283c3c 40585a 283c3c'], 3);
  const FUNGI = slots('fungi', 6, ['0c3a2c 1c7a54 58d490 d8ffd0 58d490 1c7a54'], 3);
  const EYES = slots('eyes', 4, ['000000']);
  const EARTH = slots('earth', 11, ['05040c 100c20 201834 3a2c50 665078', '08040c 1a0e20 341c30 5c3448 966068', '080604 1a1410 342a20 5c4c38 988460', '080406 1c0c10 3a1a18 68341f a8643c', '030405 0b0e10 191e20 303836 5a6660']);
  const ORE = slots('ore', 6, ['7a2408 d85810 ffb030 fff0a0 ffb030 d85810'], 3);
  const LEAF = slots('leaf', 10, ['000000']); // o que cada estação tem de seu: flor, folha, brasa ou neve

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
        if (k * (0.45 + 0.9 * noise(x / 6, y / 4, 107)) > bay(x, y)) put(x, y, MIST.at + ((Math.floor(noise(x / 5, y / 4, 108) * 12) - ((y / 3) | 0) + 36) % 6));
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
        if (vein < 0.009 && y > 186 && noise(x / 30, y / 30, 157) > 0.45) { put(x, y, ORE.at + (((x + y) >> 1) % 6)); continue; }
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
      for (let i = -k; i <= k; i++) put(x + i, y - k - 1, FUNGI.at + ((i + k) % 6));
      for (let i = -k + 1; i < k; i++) put(x + i, y - k - 2, FUNGI.at + ((i + k + 2) % 6));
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

  // ==================================================================== estações
  // O ano dá a volta em 15 níveis: 5 estações de 3 níveis (início, meio, pleno), cada nível um pouco diferente do
  // anterior. Os níveis de chefe (5, 10, 15...) calham sempre com mau tempo.
  //   ramps    cores próprias, à luz do dia: a hora escurece-as (glow: as que têm luz própria e não escurecem)
  //   tint     multiplica as cores do céu, da água e da rocha
  //   flow     velocidade da cascata e do lago (1 = normal)
  //   light    por nível: quanto há de noite, madrugada, manhã, pôr do sol e tempestade
  //   weather  por nível: [o que cai, quantos]
  const SEASONS = [
    {
      id: 'spring', names: ['INÍCIO DA PRIMAVERA', 'MEIO DA PRIMAVERA', 'PLENA PRIMAVERA'],
      ramps: { leaf: '5a1f42 a8487c e88ab4 ffd0e2 fff4f8', moss: '0a1c08 245018 5c9030 c0e070' },
      tint: { sky: [1.02, 1, 1.06], water: [1, 1.03, 1.02], land: [1.02, 1.02, 1] }, flow: 1.1, ambient: '#ffc8e0',
      light: [[0.3, 0.7, 0, 0, 0], [0, 0.55, 0.45, 0, 0], [0, 0.12, 0.88, 0, 0]],
      weather: [['petal', 14], ['petal', 28], ['petal', 46]],
    },
    {
      id: 'tropical', names: ['INÍCIO DO VERÃO TROPICAL', 'MEIO DO VERÃO TROPICAL', 'PLENO VERÃO TROPICAL'],
      ramps: { leaf: '04200e 0c4a1e 1c8a34 6cc83c e4f078', moss: '04180a 0c4418 2a8424 b0d848', pool: '064050 0a7480 1cb0ac a0f0d8 1cb0ac 0a7480' },
      tint: { sky: [0.95, 1.06, 1.08], water: [0.85, 1.14, 1.1], land: [1.02, 1.03, 0.94] }, flow: 1.25, ambient: '#a8f0c0',
      light: [[0, 0, 1, 0, 0], [0, 0, 0.42, 0, 0.58], [0, 0, 0.4, 0.6, 0]],
      weather: [['petal', 5], ['rain', 130], ['petal', 9]],
    },
    {
      id: 'fire', names: ['INÍCIO DO CALOR', 'MEIO DO CALOR', 'PLENO CALOR'],
      ramps: { moss: '100806 341c0e 6c4018 b88838' },
      glow: { leaf: '4a0a04 a82408 f06010 ffb030 fff0b0', fall: '6a1404 c03408 f07818 ffd868 f07818 c03408 7c1c04 d85010', pool: '5a1004 9c2806 e06010 ffc048 e06010 9c2806', mist: '5c1c0c 98381a d07030 98381a' },
      tint: { sky: [1.1, 0.84, 0.72], water: [1.05, 0.8, 0.72], land: [1.14, 0.86, 0.76] }, flow: 0.32, ambient: '#ff8040',
      light: [[0, 0, 0.3, 0.7, 0], [0, 0, 0, 1, 0], [0.38, 0, 0, 0.62, 0]],
      weather: [['ember', 16], ['ember', 30], ['ember', 50]],
    },
    {
      id: 'autumn', names: ['INÍCIO DO OUTONO', 'MEIO DO OUTONO', 'PLENO OUTONO'],
      ramps: { sky: '20283c 564e58 b08850 f4c878', cloud: '2c2430 6c5450 c89868 ffe8b8', leaf: '3c0e0a 8c2810 d8641c f8ac38 ffe690', moss: '140c06 443014 8c6424 dca848' },
      tint: { sky: [1.05, 0.97, 0.9], water: [1.02, 0.98, 0.94], land: [1.06, 0.98, 0.9] }, flow: 0.8, ambient: '#ffb868',
      light: [[0, 0.2, 0.1, 0.25, 0.45], [0, 0.35, 0.2, 0.45, 0], [0.55, 0.25, 0, 0.2, 0]],
      weather: [['rain', 80], ['leaf', 24], ['leaf', 40]],
    },
    {
      id: 'ice', names: ['INÍCIO DO GELO', 'MEIO DO GELO', 'PLENO GELO'],
      ramps: { leaf: '34507c 6c90c0 a8cce8 e0f2fc ffffff', moss: '0a1e2c 24485c 5c8898 c0e0e8', fall: '3c70a0 7cb0d4 b4dcf0 e8faff b4dcf0 7cb0d4 5490bc 9cc8e4', pool: '34648c 5c94b8 94c4dc d8f4fc 94c4dc 5c94b8', wet: '2c4c70 4c7ca4 8cbcd8 d4f0fc 8cbcd8 4c7ca4' },
      tint: { sky: [0.88, 1, 1.12], water: [0.9, 1.04, 1.12], land: [0.84, 0.98, 1.2] }, flow: 0.4, ambient: '#a8dcff',
      light: [[0, 0.5, 0.5, 0, 0], [1, 0, 0, 0, 0], [0.45, 0, 0.1, 0, 0.45]],
      weather: [['snow', 34], ['snow', 60], ['snow', 170]],
    },
  ];
  const STAGES = 3;
  const YEAR = SEASONS.length * STAGES;
  const at = (L) => { const i = (((L - 1) % YEAR) + YEAR) % YEAR; return { s: SEASONS[Math.floor(i / STAGES)], stage: i % STAGES }; };
  const seasonName = (L) => { const { s, stage } = at(L); return s.names[stage]; };

  // --- o que cada estação acrescenta à cena
  const isIn = inSlots;
  /** Ramo ou tronco: linha grossa que afina, com a luz do lado do mar. */
  function bough(put2, x0, y0, x1, y1, w0, w1, s = ROCK) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) * 2;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const w = w0 + (w1 - w0) * k;
      const x = x0 + (x1 - x0) * k;
      const y = y0 + (y1 - y0) * k;
      for (let j = -w; j <= w; j += 0.5) put2(Math.round(x + j), Math.round(y), s, 0.22 + (j / (w + 0.4)) * 0.2 + (noise(x / 2, y / 4, 200) - 0.5) * 0.2);
    }
  }
  /** Copa: nuvem de folhas aos cachos. full = quanto está cheia (0..1). */
  function crown(put2, cx, cy, rx, ry, full, seed) {
    for (let y = Math.floor(cy - ry - 3); y <= cy + ry + 3; y++) {
      for (let x = Math.floor(cx - rx - 3); x <= cx + rx + 3; x++) {
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
        const f = facet(x, y * 1.2, 5.5, seed);
        const c = f.crack; const ny = f.ny; const nx = f.nx;
        if (d + (fbm(x / 4, y / 4, seed + 7) - 0.5) * 0.7 > 1) continue;
        if (hash(x, y, seed + 8) > full * 1.25 - d * 0.25 || fbm(x / 5, y / 5, seed + 9) > 0.25 + full * 0.62) continue;
        put2(x, y, LEAF, 0.5 - ny * 0.3 + nx * 0.12 - ((y - cy) / ry) * 0.2 - (c < 0.1 ? 0.2 : 0));
      }
    }
  }
  /** Árvore da margem: é sempre a mesma, só muda o que tem em cima. */
  function tree(put2, x, y, k, full, seed) {
    bough(put2, x, y, x + 2 * k, y - 17 * k, 2.3 * k, 1.5 * k);
    bough(put2, x + 2 * k, y - 16 * k, x - 9 * k, y - 31 * k, 1.3 * k, 0.4);
    bough(put2, x + 2 * k, y - 16 * k, x + 10 * k, y - 32 * k, 1.3 * k, 0.4);
    bough(put2, x + 1.5 * k, y - 18 * k, x + 1 * k, y - 38 * k, 1.1 * k, 0.4);
    bough(put2, x - 4 * k, y - 24 * k, x - 14 * k, y - 27 * k, 0.8 * k, 0.3);
    bough(put2, x + 6 * k, y - 24 * k, x + 15 * k, y - 27 * k, 0.8 * k, 0.3);
    if (!full) return;
    crown(put2, x + 1 * k, y - 36 * k, 11 * k, 8 * k, full, seed);
    crown(put2, x - 9 * k, y - 29 * k, 9 * k, 6.5 * k, full, seed + 1);
    crown(put2, x + 10 * k, y - 29 * k, 9 * k, 6.5 * k, full, seed + 2);
  }
  function palm(put2, x, y, h, lean, r) {
    let tx = x; let ty = y;
    for (let i = 0; i <= h; i++) {
      const k = i / h;
      tx = x + lean * k * k; ty = y - i;
      const w = 1.7 - k * 0.8 + (i % 4 === 0 ? 0.5 : 0);
      for (let j = Math.round(-w); j <= w; j++) put2(Math.round(tx + j), Math.round(ty), ROCK, 0.36 + j * 0.13 - (i % 4 === 0 ? 0.14 : 0));
    }
    for (let i = 0; i < 9; i++) { // folhas em arco
      const a = Math.PI * (0.02 + (i / 8) * 0.96);
      for (let j = 0; j < r; j++) {
        const k = j / r;
        const fx = tx + Math.cos(a) * j * 1.15; const fy = ty - Math.sin(a) * j * 0.85 + k * k * r * 0.75;
        put2(Math.round(fx), Math.round(fy), LEAF, 0.5 + Math.sin(a) * 0.2);
        const n = Math.round(3.6 * Math.sin(Math.PI * Math.min(1, k + 0.12)));
        for (let q = 1; q <= n; q++) if ((j + q) & 1 || q === 1) put2(Math.round(fx + Math.cos(a) * -q * 0.4), Math.round(fy + q), LEAF, 0.42 - q * 0.08);
      }
    }
    put2(Math.round(tx) - 1, Math.round(ty) + 1, ROCK, 0.5); put2(Math.round(tx) + 1, Math.round(ty) + 2, ROCK, 0.6);
  }

  /** A cena de um nível: a pintura de base mais o que a estação lhe põe. */
  function dress(level) {
    const { s, stage } = at(level);
    const out = base.slice();
    const get = (x, y) => (x >= X0 && x < X0 + TW && y >= 0 && y < TH ? out[y * TW + x - X0] : 0);
    const set = (x, y, sl, v) => { if (x >= X0 && x < X0 + TW && y >= 0 && y < TH) out[y * TW + x - X0] = tone(sl, v, x, y); };
    const air = (x, y) => { const i = base[y * TW + x - X0]; return isIn(i, SKY) || isIn(i, CLOUD) || isIn(i, HALO) || isIn(i, HALO2) || isIn(i, SUN) || isIn(i, MOON) || isIn(i, SEA) || isIn(i, GLIT) || isIn(i, HEAD); };
    // só se planta ao ar livre: as estalactites e a coluna ficam à frente
    const far = (x, y, sl, v) => { if (x > 40 && x < 280 && y >= 0 && y < FLOOR && (air(x, y) || y > 122)) set(x, y, sl, v); };
    const surf = (x) => { for (let y = 116; y < 156; y++) if (!air(x, y)) return y; return 156; }; // onde começa a margem
    const edge = (x) => { for (let y = 8; y < 90; y++) if (air(x, y)) return y; return 0; }; // teto da abertura
    const strand = (x, len, dens, sl, seed) => {
      const y0 = edge(x);
      if (!y0) return;
      for (let j = -2; j < len; j++) {
        const xx = x + Math.round(Math.sin(j * 0.2 + seed) * 1.2);
        const w = Math.round((1 - j / len) * 1.6);
        for (let q = -w; q <= w; q++) if (hash(xx + q, j, seed) < dens) set(xx + q, y0 + j, sl, 0.75 - (j / len) * 0.35 - Math.abs(q) * 0.08);
      }
    };
    const lawn = (dens, v0, v1, seed) => { // salpicos na margem e no rebordo do chão
      for (let i = 0; i < 1500; i++) {
        const x = Math.floor(66 + hash(i, 1, seed) * 214);
        const y = Math.floor(124 + hash(i, 2, seed) * 36);
        if (hash(i, 3, seed) < dens && isIn(get(x, y), MOSS)) { set(x, y, LEAF, v0 + hash(i, 4, seed) * (v1 - v0)); if (i & 1) set(x + 1, y, LEAF, v0 + 0.1); }
      }
      for (let x = X0; x < X0 + TW; x++) if (hash(x, 5, seed) < dens * 1.1) set(x, FLOOR - (hash(x, 6, seed) < 0.3 ? 1 : 0), LEAF, v0 + hash(x, 7, seed) * (v1 - v0));
    };

    if (s.id === 'spring') {
      const f = [0.42, 0.72, 1][stage];
      tree(far, 86, surf(86) + 2, 1, f, 210);
      tree(far, 254, surf(254) + 2, 0.72, f, 220);
      for (let i = 0; i < 5 + stage * 5; i++) strand(Math.round(118 + ((i * 47) % 150)), 6 + stage * 3 + hash(i, 1, 230) * 9, 0.62, LEAF, i);
      lawn(0.1 + stage * 0.12, 0.5, 1, 231);
    } else if (s.id === 'tropical') {
      tree(far, 254, surf(254) + 2, 0.72, 0.9, 220);
      palm(far, 88, surf(88) + 2, 44 + stage * 2, -7, 17 + stage);
      if (stage > 0) palm(far, 98, surf(98) + 2, 27 + stage * 3, 9, 13);
      if (stage > 1) palm(far, 270, surf(270) + 2, 34, -5, 12);
      for (let i = 0; i < 4 + stage * 4; i++) strand(Math.round(74 + ((i * 53) % 190)), 9 + stage * 4 + hash(i, 1, 240) * 14, 0.5, LEAF, i);
      for (let i = 0; i < 5 + stage * 3; i++) { // folhas largas
        const x = Math.round(118 + ((i * 41) % 150)); const y = 146 + (i * 7) % 11;
        for (let b = -2; b <= 2; b++) for (let j = 0; j < 8; j++) { const px = Math.round(x + b * j * 0.62); const py = Math.round(y - j * (1 - Math.abs(b) * 0.24) + (j * j) * 0.055 * Math.abs(b)); for (let q = 0; q < (j > 1 && j < 6 ? 2 : 1); q++) set(px, py + q, LEAF, 0.32 + j * 0.05 - q * 0.14); }
      }
      lawn(0.05, 0.6, 1, 241);
    } else if (s.id === 'fire') {
      tree(far, 86, surf(86) + 2, 1, 0, 210); // seca
      tree(far, 254, surf(254) + 2, 0.72, 0, 220);
      const hot = 0.61 - stage * 0.065;
      for (let y = 6; y < 186; y++) { // brasa nas rachas da rocha
        for (let x = X0; x < X0 + TW; x++) {
          if (!isIn(get(x, y), ROCK) && !(y > 122 && isIn(get(x, y), MOSS))) continue;
          if (y > 118 && y < FLOOR && (x < 38 || x > 282)) continue; // as bocas dos túneis ficam escuras
          const n = fbm(x / 26, y / 22, 250);
          if (n < hot) continue;
          const c = y >= FLOOR ? facet(x * 0.75, y * 2.2, 11, 141).crack : y > 126 && x > 60 && x < 282 ? facet(x, y * 1.35, 11, 54).crack : facet(x, y * 0.62, 15, 20).crack;
          const w = (y < 124 ? 0.03 : 0.05) + stage * 0.006;
          if (c < w) set(x, y, LEAF, 0.24 + Math.min(0.3, (n - hot) * 2) + (w - c) * 4);
          else if (c < w * 2.4) set(x, y, LEAF, 0.06 + (n - hot) * 0.6);
        }
      }
      for (let i = 0; i < 3 + stage * 2; i++) { // lava a escorrer do gigante
        let x = 184 + i * 9; let y = 40; while (y < 70 && !isIn(get(x, y), HEAD)) y++;
        const len = 14 + stage * 9 + hash(i, 1, 251) * 14;
        for (let j = 0; j < len; j++) { if (hash(i, j, 252) < 0.45) x += hash(i, j, 253) < 0.6 ? -1 : 1; if (isIn(get(x, y + j), HEAD) && !(x < 182 && y + j > 62)) set(x, y + j, LEAF, 0.85 - (j / len) * 0.55); }
      }
      for (let y = 68; y <= 72; y++) for (let x = 166; x < 178; x++) if (Math.hypot((x - 171) / 4, (y - 70) / 1.7) < 1) set(x, y, LEAF, 0.95 - Math.abs(x - 171) * 0.12); // o olho acende-se
    } else if (s.id === 'autumn') {
      const f = [1, 0.74, 0.4][stage];
      tree(far, 86, surf(86) + 2, 1, f, 210);
      tree(far, 254, surf(254) + 2, 0.72, f, 220);
      for (let i = 0; i < 10 - stage * 2; i++) strand(Math.round(118 + ((i * 47) % 150)), 7 + hash(i, 1, 260) * 10, 0.42, LEAF, i);
      lawn(0.16 + stage * 0.2, 0.25, 0.85, 261); // tapete de folhas
    } else {
      tree(far, 86, surf(86) + 2, 1, 0, 210);
      tree(far, 254, surf(254) + 2, 0.72, 0, 220);
      const deep = 1 + stage * 1.4;
      for (let x = 40; x < 280; x++) { // neve no gigante e em cima de tudo o que está ao ar livre
        let y = 30; while (y < 100 && !isIn(get(x, y), HEAD)) y++;
        const n = 2 + stage * 5 + fbm(x / 6, 1, 270) * 8;
        if (y < 100 && x > 172) for (let j = 0; j < n; j++) if (isIn(get(x, y + j), HEAD) && j / n < 0.55 + bay(x, y + j) * 0.5) set(x, y + j, LEAF, 0.72 - (j / n) * 0.4);
      }
      for (let y = 40; y < FLOOR; y++) {
        for (let x = 41; x < 282; x++) {
          if (air(x, y) || isIn(get(x, y), POOL) || isIn(get(x, y), FALL)) continue;
          let up = 9;
          for (let j = 1; j < 6; j++) if (air(x, y - j)) { up = j; break; }
          if (y > 116 && up <= deep + noise(x / 4, 2, 271) * 2) set(x, y, LEAF, 0.86 - up * 0.07);
          else if (y > 122 && isIn(get(x, y), MOSS) && get(x, y) - MOSS.at > 5 - stage && fbm(x / 7, y / 5, 272) > 0.62 - stage * 0.12) set(x, y, LEAF, 0.45 + (get(x, y) - MOSS.at) * 0.05);
        }
      }
      for (const [a, b] of [[66, 108], [240, 270]]) { // ramos com neve em cima
        for (let x = a; x < b; x++) for (let y = 86; y < 124; y++) if (isIn(get(x, y), ROCK) && !isIn(get(x, y - 1), ROCK) && air(x, y)) for (let j = 1; j <= 1 + (stage > 0 ? 1 : 0); j++) set(x, y - j, LEAF, 0.95 - j * 0.12);
      }
      for (let x = X0; x < X0 + TW; x++) { const n = Math.round(stage * 0.8 + noise(x / 5, 3, 273) * 1.8); for (let j = -(stage > 1 ? 1 : 0); j < n; j++) set(x, FLOOR + j, LEAF, 0.95 - j * 0.1); }
      for (let i = 0; i < 16 + stage * 12; i++) { // pingentes de gelo
        const x = Math.round(64 + hash(i, 1, 274) * 200); const y0 = edge(x);
        const len = 3 + hash(i, 2, 274) ** 2 * (8 + stage * 7);
        if (y0) for (let j = -1; j < len; j++) { set(x, y0 + j, LEAF, 0.7 + (j / len) * 0.25); if (j < len * 0.45) set(x + 1, y0 + j, LEAF, 0.35); }
      }
      for (let y = HORIZON + 3; y < 128; y++) for (let x = 60; x < 280; x++) { // placas de gelo no mar
        const i = get(x, y);
        if ((isIn(i, SEA) || isIn(i, GLIT)) && fbm(x / (5 + (y - HORIZON) * 0.7), y / 2.2, 275) > 0.68 - stage * 0.07) set(x, y, LEAF, 0.42 + noise(x / 3, y, 276) * 0.35);
      }
    }
    return out;
  }

  // ==================================================================== a paleta de agora
  // Cada nível tem a sua paleta de repouso; ao mudar de nível passa-se de uma para a outra em ~2,5 s, enquanto a
  // pintura nova aparece em pontilhado por cima da antiga.
  const DAYLIGHT = [[0.36, 0.48, 0.74], [0.8, 0.66, 0.8], [1, 1, 1], [0.98, 0.7, 0.54], [0.46, 0.55, 0.55]];
  const GROUPS = { sky: [SKY, CLOUD, HEAD], water: [SEA, GLIT, FALL, POOL, MIST, WET], land: [ROCK, FAR, EARTH] };
  const lut = new Uint32Array(256);
  const now = new Float32Array(256 * 3);
  const rot = new Float32Array(16 * 3);
  const mk0 = () => ({ pal: new Float32Array(256 * 3), light: [0, 0, 0, 0, 0], flow: 1, tint: [0, 0, 0] });
  let from = mk0();
  let to = null;
  let level = 0;
  let fade = 1; // 0..1
  let scene = null; // índices que estão no ecrã
  let next = null; // a pintura do nível novo, enquanto se mistura
  let weather0 = ['petal', 0];
  let flash = 0; // relâmpago
  let nextFlash = 200;
  let strike = false; // caiu um relâmpago desde a última pergunta (para o trovão)
  let weights = [1, 0, 0, 0, 0];
  let flow = 1;
  const phase = CYCLES.map(() => 0);

  function rest(L) {
    const { s, stage } = at(L);
    const st = mk0();
    st.light = s.light[stage];
    st.flow = s.flow * (s.id === 'ice' ? [1, 0.45, 0.12][stage] : 1); // no pleno gelo a cascata quase para
    st.tint = rgb(s.ambient.slice(1));
    KEYS.forEach((pal, t) => { if (st.light[t]) for (let i = 0; i < pal.length; i++) st.pal[i] += pal[i] * st.light[t]; });
    const strength = 0.7 + stage * 0.15; // a estação vai-se instalando
    for (const g in GROUPS) for (const sl of GROUPS[g]) for (let i = 0; i < sl.n; i++) for (let c = 0; c < 3; c++) st.pal[(sl.at + i) * 3 + c] *= 1 + (s.tint[g][c] - 1) * strength;
    const day = [0, 1, 2].map((c) => DAYLIGHT.reduce((a, d, t) => a + d[c] * st.light[t], 0));
    const own = (ramps, lit) => {
      for (const name in ramps || {}) {
        const sl = SLOTS[name];
        const cs = ramps[name].split(' ').map(rgb);
        const cyc = CYCLES.some((q) => q.at === sl.at);
        if (cyc) cs.push(cs[0]);
        for (let i = 0; i < sl.n; i++) {
          const p = (i / (cyc ? sl.n : sl.n - 1)) * (cs.length - 1);
          const k = Math.min(cs.length - 2, Math.floor(p));
          for (let c = 0; c < 3; c++) st.pal[(sl.at + i) * 3 + c] = (cs[k][c] + (cs[k + 1][c] - cs[k][c]) * (p - k)) * (lit ? 1 : day[c]);
        }
      }
    };
    own(s.ramps, false);
    own(s.glow, true);
    return st;
  }
  /** Muda para a cena do nível L (o ano repete-se de 15 em 15). */
  function setLevel(L, instant) {
    if (L === level && !instant) return;
    build();
    if (L !== level) next = dress(L);
    level = L;
    const k = smooth(0, 1, fade);
    if (to) { // parte-se de onde se estiver
      const mid = mk0();
      for (let i = 0; i < mid.pal.length; i++) mid.pal[i] = from.pal[i] + (to.pal[i] - from.pal[i]) * k;
      mid.light = from.light.map((v, i) => v + (to.light[i] - v) * k);
      mid.tint = from.tint.map((v, i) => v + (to.tint[i] - v) * k);
      mid.flow = flow;
      from = mid;
    }
    to = rest(L);
    fade = 0;
    weather0 = at(L).s.weather[at(L).stage];
    if (instant || !scene) { from = to; fade = 1; scene = next ? next : scene; next = null; }
  }
  function advance(n) {
    if (fade < 1) {
      fade = Math.min(1, fade + n / 150);
      if (next) { // aparece ponto a ponto, na ordem do pontilhado
        const k = fade * 1.3;
        for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) { const q = y * TW + x; if (scene[q] !== next[q] && bay(x, y) * 0.8 + ((x * 7 + y * 13) % 23) / 115 < k) scene[q] = next[q]; }
        if (fade >= 1) { scene = next; next = null; }
      }
    }
    const k = smooth(0, 1, fade);
    flow = from.flow + (to.flow - from.flow) * k;
    CYCLES.forEach((c, i) => { phase[i] = (phase[i] + (n / 60) * c.speed * (c.at === FALL.at || c.at === POOL.at ? flow : 1)) % c.n; });
  }
  const ambient = () => { const k = smooth(0, 1, fade); return `rgb(${from.tint.map((v, i) => Math.round(v + (to.tint[i] - v) * k)).join()})`; };

  const glowRgb = [[150, 180, 220], [255, 190, 130], [200, 220, 200], [255, 170, 70], [0, 0, 0]];
  function palette(tick) {
    const k = smooth(0, 1, fade);
    weights = from.light.map((v, i) => v + (to.light[i] - v) * k);
    for (let i = 0; i < now.length; i++) now[i] = from.pal[i] + (to.pal[i] - from.pal[i]) * k;

    // lua, sol e clarão: tons do céu, puxados para a luz conforme a hora
    const sky = (lev, c) => now[(SKY.at + lev) * 3 + c];
    const moonOn = clamp(weights[0] * 1.25 - weights[4] * 0.8, 0, 1);
    const sunOn = clamp(weights[1] * 0.85 + weights[3] - weights[4] * 0.6, 0, 1);
    // os tons escuros do clarão ficam em cima, à volta da lua; os claros em baixo, à volta do sol
    const haloOn = (lev) => { const low = smooth(4, 10, lev); return (weights[0] * 0.26 + weights[2] * 0.2) * (1 - low * 0.6) + (weights[1] * 0.32 + weights[3] * 0.46) * low; };
    for (let c = 0; c < 3; c++) {
      let gl = 0;
      for (let t = 0; t < 4; t++) gl += glowRgb[t][c] * weights[t];
      gl /= Math.max(0.2, 1 - weights[4]);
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
    if (weights[4] > 0.4 && weather0[0] === 'rain') {
      if (--nextFlash <= 0) { flash = 1; strike = true; nextFlash = 420 + Math.random() * 500; }
    }
    flash = Math.max(0, flash - 0.022);
    if (flash > 0) {
      const f = flash * flash * 0.4;
      const lift = (s, m) => { for (let i = 0; i < s.n; i++) for (let c = 0; c < 3; c++) { const q = (s.at + i) * 3 + c; now[q] += ([190, 214, 220][c] - now[q]) * f * m * (0.3 + (0.7 * i) / s.n); } };
      for (const s of [SKY, HALO, HALO2, CLOUD, SEA, GLIT, MOON, SUN]) lift(s, 1);
      for (const s of [ROCK, FAR, HEAD]) lift(s, 0.6);
    }

    // rodar os grupos, com mistura entre cores vizinhas para não andar aos saltos
    CYCLES.forEach(({ at: s, n }, id) => {
      const off = phase[id];
      const o = Math.floor(off);
      const f = off - o;
      for (let i = 0; i < n * 3; i++) rot[i] = now[s * 3 + i];
      for (let i = 0; i < n; i++) {
        const p = ((i - o + n) % n) * 3;
        const q = ((i - o - 1 + 2 * n) % n) * 3;
        for (let c = 0; c < 3; c++) now[(s + i) * 3 + c] = rot[p + c] + (rot[q + c] - rot[p + c]) * f;
      }
    });
    // os cristais respiram: a rocha à volta acompanha. No calor, a brasa também
    const breathe = (s, m) => { for (let i = s.at * 3; i < (s.at + s.n) * 3; i++) now[i] *= m; };
    breathe(CLIT, 0.86 + 0.16 * Math.sin(tick * 0.035));
    breathe(VLIT, 0.86 + 0.16 * Math.sin(tick * 0.035 + 2.2));
    if (at(level).s.id === 'fire') breathe(LEAF, 0.86 + 0.14 * Math.sin(tick * 0.05));
    for (let i = 0; i < 256; i++) lut[i] = 0xff000000 | (Math.min(255, now[i * 3 + 2]) << 16) | (Math.min(255, now[i * 3 + 1]) << 8) | Math.min(255, now[i * 3]);
  }

  /** O tempo que faz: chuva, neve, pétalas, folhas ou brasas. Um terço cai cá dentro, o resto só se vê lá fora. */
  const FALLS = { rain: [3.2, -0.55, 0], snow: [0.34, -0.12, 5], petal: [0.3, -0.2, 8], leaf: [0.42, -0.22, 11], ember: [-0.36, 0.08, 6] };
  function weather(tick, wide) {
    const [kind, count] = weather0;
    const [vy, vx, sway] = FALLS[kind];
    const n = Math.round(count * smooth(0.3, 1, fade));
    const H = 168;
    const x0 = wide ? X0 : -4;
    const span = wide ? TW : VW + 8;
    for (let i = 0; i < n; i++) {
      const v = 0.75 + hash(i, 1, 300) * 0.6;
      const trip = tick * vy * v + hash(i, 2, 300) * H * 7;
      const lap = Math.floor(trip / H);
      const y = Math.floor(trip - lap * H);
      let x = hash(i, lap, 301) * span + y * vx + Math.sin(tick * 0.03 * v + i) * sway * 0.5;
      x = Math.floor(((x % span) + span) % span) + x0;
      const inside = kind !== 'rain' && i % 3 === 0;
      const paint = (a, b, c) => {
        if (a < X0 || a >= X0 + TW || b < 0 || b >= FLOOR) return;
        const q = b * TW + a - X0;
        if (inside || open[q]) px[q] = lut[c];
      };
      if (kind === 'rain') { const len = 3 + (i % 3); for (let j = 0; j < len; j++) paint(x - (j > 2 ? 1 : 0), y + j, CLOUD.at + 5 + (i % 3)); continue; }
      const c = LEAF.at + (kind === 'snow' ? 6 + (i % 4) : kind === 'ember' ? 3 + (i % 3) + ((tick >> 3) + i) % 2 : 4 + (i % 4));
      paint(x, y, c);
      if (kind === 'snow' ? i % 5 === 0 : kind !== 'ember') { if (((tick >> 4) + i) & 1) paint(x + 1, y, c - 1); else paint(x, y + 1, c - 1); }
    }
  }
  /** Aurora: cortinas de luz nas noites de gelo. */
  function aurora(tick) {
    if (at(level).s.id !== 'ice' || weights[0] < 0.6) return;
    const on = (weights[0] - 0.6) * 2 * smooth(0.4, 1, fade);
    for (let x = 60; x < 276; x++) {
      const y0 = 42 + Math.sin(x * 0.035 + tick * 0.006) * 11 + Math.sin(x * 0.09 - tick * 0.009) * 4;
      const a = on * (0.55 + 0.45 * Math.sin(x * 0.42 + Math.sin(x * 0.05 + tick * 0.01) * 5));
      for (let j = 0; j < 30; j++) {
        const y = Math.round(y0) - j;
        if (y < 0) break;
        const q = y * TW + x - X0;
        const i = scene[q];
        if (!(isIn(i, SKY) || isIn(i, HALO) || isIn(i, HALO2) || isIn(i, CLOUD))) continue;
        const k = Math.round(a * (1 - j / 34) * (j < 3 ? 0.5 : 1) * 5 + bay(x, y) - 0.5) / 5 * 0.85;
        if (k <= 0) continue;
        const u = px[q];
        const m = (sh, v) => Math.round(((u >> sh) & 255) + (v - ((u >> sh) & 255)) * k) << sh;
        px[q] = 0xff000000 | m(16, 150 + j * 3) | m(8, 240 - j * 5) | m(0, 60 + j * 4);
      }
    }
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
    if (!to) setLevel(1, true); // o ecrã pode pintar-se antes do primeiro passo do jogo
  }
  let lastTick = -1;
  /** Põe a paleta de agora na tela. wide = também o que só se vê com a câmara afastada. */
  function refresh(tick, wide) {
    if (!cv) setup();
    if (tick === lastTick) return;
    advance(clamp(tick - lastTick, 1, 6));
    lastTick = tick;
    palette(tick);
    const x0 = wide ? 0 : -X0 - 4; // 4 a mais, para o tremor do ecrã
    const x1 = wide ? TW : -X0 + VW + 4;
    const y1 = wide ? TH : VH + 4;
    for (let y = 0; y < y1; y++) for (let i = y * TW + x0, e = y * TW + x1; i < e; i++) px[i] = lut[scene[i]];
    const night = weights[0] + weights[1] * 0.35;
    if (night > 0.02) {
      for (const [x, y, ph] of stars) {
        const q = y * TW + x - X0;
        const i = scene[q];
        if (!open[q] || !(inSlots(i, SKY) || inSlots(i, HALO) || inSlots(i, HALO2))) continue; // tapada por uma nuvem
        const k = night * (0.45 + 0.4 * Math.sin(tick * 0.045 + ph));
        const u = lut[i];
        const m = (sh, to) => Math.round(((u >> sh) & 255) + (to - ((u >> sh) & 255)) * k) << sh;
        px[q] = 0xff000000 | m(16, 255) | m(8, 236) | m(0, 224);
      }
    }
    aurora(tick);
    weather(tick, wide);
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

  /** O tempo que faz: rain 0-1 e strike se caiu um relâmpago desde a última vez. */
  function sky() {
    const [kind, count] = weather0;
    const s = { rain: kind === 'rain' ? (count / 130) * smooth(0.3, 1, fade) : 0, strike };
    strike = false;
    return s;
  }
  /** O fundo, em coordenadas do jogo (já com a câmara aplicada). */
  function draw(ctx, tick, wide) {
    refresh(tick, wide);
    ctx.imageSmoothingEnabled = false;
    if (wide) ctx.drawImage(cv, X0 * 4, 0, TW * 4, TH * 4);
    else ctx.drawImage(cv, -X0 - 4, 0, VW + 8, VH + 4, -16, 0, (VW + 8) * 4, (VH + 4) * 4);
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
    // a luz da estação toca em toda a gente
    actors.setTransform(1, 0, 0, 1, 0, 0);
    actors.globalCompositeOperation = 'source-atop';
    actors.globalAlpha = 0.08;
    actors.fillStyle = ambient();
    actors.fillRect(0, 0, TW, TH);
    actors.globalAlpha = 1;
    actors.globalCompositeOperation = 'source-over';
    ctx.drawImage(shape.canvas, X0 * 4, 0, TW * 4, TH * 4);
    ctx.drawImage(actors.canvas, X0 * 4, 0, TW * 4, TH * 4);
  }

  return { draw, begin, end, setLevel, seasonName, sky, lights: LIGHTS.filter((l) => l.y < 180) };
})();
