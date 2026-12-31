// Paredes, chãos e tetos, pintados por código.
//
// Gótico: cada textura é um mapa de alturas + material, iluminado de cima e da esquerda e reduzido a poucas cores.
// Realidade: fachadas de uma vila normal, desenhadas com canvas 2D e sem pixelização.
// Paredes: 128 x 384 (1 casa de largura por 3 de altura). Chãos e tetos: 128 x 128. Tudo numa texture array.

((R) => {
  'use strict';
  const { clamp, noise, fbm, bayer, seeded, smooth } = R;
  const M = R.MATS;

  // ==================================================================== relevo
  class Relief {
    constructor(w, h, seed) {
      this.w = w; this.h = h; this.r = seeded(seed); this.seed = seed;
      this.H = new Float32Array(w * h); this.m = new Array(w * h).fill('marble'); this.t = new Float32Array(w * h);
      this.glow = new Float32Array(w * h);
    }
    /** Percorre os pixels de uma caixa: fn(x, y, k). */
    each(x0, y0, x1, y1, fn) {
      const { w, h } = this;
      for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1); y++) for (let x = Math.floor(x0); x < x1; x++) { const X = ((x % w) + w) % w; fn(x, y, y * w + X); }
    }
    all(fn) { this.each(0, 0, this.w, this.h, fn); return this; }
    /** Blocos de pedra com juntas. */
    blocks(x0, y0, x1, y1, bw, bh, o = {}) {
      const { depth = 3, mat, rough = 1 } = o;
      this.each(x0, y0, x1, y1, (x, y, k) => {
        const row = Math.floor((y - y0) / bh); const off = row % 2 ? bw / 2 : 0;
        const col = Math.floor((x + off) / bw); const cx = (((x + off) % bw) + bw) % bw; const cy = (y - y0) - row * bh;
        const n = Math.round(this.w / bw); const id = R.hash(((col % n) + n) % n, row, this.seed);
        const jag = noise(x / 6, y / 6, this.seed, 0) * 1.6;
        const e = Math.min(cx, bw - cx, cy, bh - cy) - jag;
        this.H[k] += e < 1 ? -depth : e < 2.4 ? -depth * 0.3 : id * 1.2; if (mat) this.m[k] = mat;
        this.t[k] += (id - 0.5) * 0.9 * rough + (fbm(x / 9, y / 9, this.seed, 3) - 0.5) * 1.6 * rough - (e < 1 ? 1.1 : 0);
      });
      return this;
    }
    ellipse(cx, cy, rx, ry, hgt, mat, tone = 0, pow = 0.5) {
      this.each(cx - rx, cy - ry, cx + rx + 1, cy + ry + 1, (x, y, k) => { const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2; if (d >= 1) return; this.H[k] = Math.max(this.H[k], this.base ?? -99) * 0 + (this.base || 0) + hgt * (1 - d) ** pow; if (mat) this.m[k] = mat; this.t[k] = tone; });
      return this;
    }
    line(x0, y0, x1, y1, r, hgt, mat, tone = 0) {
      const L = Math.hypot(x1 - x0, y1 - y0) || 1; const q = r + 1;
      this.each(Math.min(x0, x1) - q, Math.min(y0, y1) - q, Math.max(x0, x1) + q, Math.max(y0, y1) + q, (x, y, k) => {
        const u = clamp(((x + 0.5 - x0) * (x1 - x0) + (y + 0.5 - y0) * (y1 - y0)) / (L * L), 0, 1);
        const d = Math.hypot(x + 0.5 - x0 - (x1 - x0) * u, y + 0.5 - y0 - (y1 - y0) * u) / r; if (d >= 1) return;
        this.H[k] = (this.base || 0) + hgt * Math.sqrt(1 - d * d); if (mat) this.m[k] = mat; this.t[k] = tone;
      });
      return this;
    }
    rect(x0, y0, x1, y1, hgt, mat, tone = 0) { this.each(x0, y0, x1, y1, (x, y, k) => { this.H[k] = (this.base || 0) + hgt; if (mat) this.m[k] = mat; this.t[k] = tone; }); return this; }
    /** Coluna redonda encostada à parede. */
    shaft(cx, y0, y1, r, hgt, mat, tone = 0) { this.each(cx - r, y0, cx + r, y1, (x, y, k) => { const d = (x + 0.5 - cx) / r; this.H[k] = (this.base || 0) + hgt * Math.sqrt(Math.max(0, 1 - d * d)) + 1; this.m[k] = mat; this.t[k] = tone + (fbm(x / 5, y / 14, this.seed + 3, 2) - 0.5) * 1.2; }); return this; }
    moulding(y, h, hgt, mat, tone = 0) { this.each(0, y, this.w, y + h, (x, Y, k) => { const u = (Y - y) / h; this.H[k] = (this.base || 0) + hgt * Math.sin(Math.min(1, u * 1.4 + 0.1) * Math.PI * 0.75) ; this.m[k] = mat; this.t[k] = tone + (u > 0.86 ? -1.6 : 0); }); return this; }
    skull(cx, cy, r, mat = 'bone', tone = 0) {
      this.ellipse(cx, cy, r, r * 1.02, r * 0.75, mat, tone); this.ellipse(cx, cy + r * 0.85, r * 0.6, r * 0.5, r * 0.55, mat, tone - 0.2);
      for (const s of [-1, 1]) this.ellipse(cx + s * r * 0.4, cy + r * 0.15, r * 0.27, r * 0.3, -r * 0.2, 'void');
      this.ellipse(cx, cy + r * 0.52, r * 0.12, r * 0.18, 0, 'void'); this.rect(cx - r * 0.36, cy + r * 0.88, cx + r * 0.36, cy + r * 0.98, 0, 'void');
      return this;
    }
    /** Escorridos de sangue a partir de y. */
    drips(y0, n, max, o = {}) {
      for (let i = 0; i < n; i++) {
        const x = o.x !== undefined ? o.x + (this.r() - 0.5) * (o.w || 10) : this.r() * this.w; const L = max * (0.25 + this.r() * 0.75); const r = 0.8 + this.r() * 1.9;
        this.each(x - 4, y0, x + 4, y0 + L + 3, (px, py, k) => { const u = (py - y0) / L; const d = Math.abs(px + 0.5 - x - Math.sin(py / 9 + i) * 0.8); const w = r * (u > 0.93 ? 1.35 : 1 - u * 0.45); if (d < w && u < 1.02) { this.m[k] = 'blood'; this.t[k] = 0.5 - u * 0.4; this.H[k] += 0.6 * (1 - d / w); } });
      }
      return this;
    }
    splat(cx, cy, r, seed = 1) { this.each(cx - r, cy - r, cx + r, cy + r, (x, y, k) => { const a = Math.atan2(y - cy, x - cx); const d = Math.hypot(x - cx, y - cy) / r; if (d < 0.25 + 0.75 * noise(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, seed) ** 1.5) { this.m[k] = 'blood'; this.t[k] = 0.4; } }); return this; }

    /** Ilumina e devolve RGBA. Alfa: 255 = levou luz, 128 = brilha sozinho, 0 = buraco. */
    bake(tileY = false) {
      const { w, h, H, m, t, glow } = this; const D = new Uint8ClampedArray(w * h * 4);
      const at = (x, y) => H[(tileY ? ((y % h) + h) % h : clamp(y, 0, h - 1)) * w + (((x % w) + w) % w)];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const k = y * w + x; const o = k * 4; const mt = M[m[k]];
          if (mt.emi || glow[k]) { const c = mt.emi ? mt.ramp[0] : mt.ramp[clamp(Math.round(2.6 + t[k] + glow[k] + (bayer(x, y) - 0.5)), 0, 5)]; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 128; continue; }
          const dx = at(x + 1, y) - at(x - 1, y); const dy = at(x, y + 1) - at(x, y - 1);
          const nl = 1 / Math.hypot(dx, dy, 2.6); const nx = -dx * nl; const ny = -dy * nl; const nz = 2.6 * nl;
          const dif = Math.max(0, nx * -0.5 + ny * -0.62 + nz * 0.6);
          let occ = 0; const c0 = H[k];
          for (const [ax, ay] of [[-3, -4], [-1, -7], [0, -3], [3, -3], [-6, -2], [-2, -12]]) { const q = at(x + ax, y + ay) - c0; if (q > 1.5) occ += clamp(q / 9, 0, 1); }
          const sp = mt.gloss ? Math.max(0, nx * -0.3 + ny * -0.38 + nz * 0.87) ** 26 * mt.gloss * 2.4 : 0;
          let v = 0.35 + dif * 3.7 + sp - occ * 0.75 + t[k];
          v = clamp(v + (bayer(x, y) - 0.5) * 0.85, 0, 5);
          const c = mt.ramp[Math.round(v)]; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255;
        }
      }
      return D;
    }
  }

  const W = 128; const H3 = 384;
  // Arco ogival: devolve a que distância (px) o ponto está do rebordo; negativo = dentro.
  const ogive = (x, y, cx, hw, spring) => { // spring = y onde nasce o arco
    if (y >= spring) return Math.abs(x - cx) - hw;
    const rr = hw * 2.1; const c = x < cx ? cx + (rr - hw) : cx - (rr - hw); return Math.hypot(x - c, y - spring) - rr;
  };
  const archway = (T, cx, hw, spring, bottom, fn, rim = 7, mat = 'marble', tone = 0.2) => T.each(cx - hw - rim, 0, cx + hw + rim, bottom, (x, y, k) => {
    const d = ogive(x + 0.5, y + 0.5, cx, hw, spring);
    if (d < 0) fn(x, y, k, -d);
    else if (d < rim) { T.H[k] = 6 + 3.4 * Math.sin((d / rim) * Math.PI * 2.5) ** 2; T.m[k] = mat; T.t[k] = tone; }
  });
  /** Santo de pedra, com sangue nos olhos. */
  const saint = (T, cx, foot, s, mat = 'marble', o = {}) => {
    const b = T.base; T.base = -4;
    T.each(cx - 20 * s, foot - 82 * s, cx + 20 * s, foot, (x, y, k) => { const u = (foot - y) / (80 * s); const w = (u > 0.86 ? 9 * Math.sqrt(Math.max(0, 1 - ((u - 0.86) / 0.14) ** 2)) + 3 : 14.5 - 3.2 * u - 3.5 * Math.sin(u * 3) + (u < 0.12 ? 2 : 0)) * s; const d = (x + 0.5 - cx) / w; if (Math.abs(d) >= 1 || u > 1) return; T.H[k] = -4 + Math.sqrt(1 - d * d) * 13 * s + Math.sin(d * 11 + u * 3) * 1.9 * (1 - u); T.m[k] = mat; T.t[k] = 0.1; });
    T.base = 9 * s; T.ellipse(cx, foot - 86 * s, 7.4 * s, 9 * s, 7 * s, mat, 0.7); T.ellipse(cx, foot - 90 * s, 9 * s, 8 * s, 4 * s, mat, -0.2);
    T.ellipse(cx, foot - 85 * s, 5.6 * s, 7 * s, 8 * s, 'pale', 0.4);
    for (const q of [-1, 1]) { T.ellipse(cx + q * 2.4 * s, foot - 86 * s, 1.5 * s, 1.2 * s, 2, 'void'); T.line(cx + q * 2.4 * s, foot - 84 * s, cx + q * 3 * s, foot - (o.weep || 60) * s, 1 * s, 9 * s, 'blood', 0.8); T.line(cx + q * 13 * s, foot - 62 * s, cx + q * 11 * s, foot - 44 * s, 4 * s, 7 * s, mat, 0.2); T.line(cx + q * 11 * s, foot - 44 * s, cx, foot - 52 * s, 3.2 * s, 8 * s, mat, 0.5); }
    T.ellipse(cx, foot - 56 * s, 3.4 * s, 5 * s, 9 * s, 'pale', 0.3); T.base = b;
    for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.283; const r0 = 13 * s; const r1 = (i % 2 ? 17 : 20) * s; T.line(cx + Math.cos(a) * r0, foot - 86 * s + Math.sin(a) * r0, cx + Math.cos(a) * r1, foot - 86 * s + Math.sin(a) * r1, 0.9, 3, 'gold', 0.3); }
  };
  const ruin = (T, amt = 1) => T.all((x, y, k) => { const n = fbm(x / 26, y / 26, T.seed + 40, 4, 0); T.t[k] -= Math.max(0, n - 0.52) * 5 * amt; if (y > H3 - 40) T.t[k] -= ((y - H3 + 40) / 40) * 1.1 * amt; });

  const G = {}; // nome -> [largura, altura, função]

  // ---------------------------------------------------------------- paredes
  const wall = (seed, fn) => () => { const T = new Relief(W, H3, seed); fn(T); return T.bake(); };
  const cathedral = (T) => { T.blocks(0, 0, W, H3, 32, 24); T.moulding(238, 12, 9, 'marble', 0.3); T.moulding(124, 9, 8, 'marble', 0.2); T.moulding(H3 - 18, 18, 7, 'marble', -0.4); };

  G.nave = wall(11, (T) => { // arcada cega com janela alta
    cathedral(T);
    archway(T, 64, 40, 290, H3 - 18, (x, y, k, d) => { T.H[k] = -7 + Math.min(d, 3) * -0.6; T.m[k] = 'marble'; T.t[k] = -1.5 + (fbm(x / 8, y / 8, 4, 3) - 0.5) * 1.5; });
    archway(T, 44, 15, 312, H3 - 18, (x, y, k) => { T.H[k] = -12; T.m[k] = 'black'; T.t[k] = -0.6; }, 5); archway(T, 84, 15, 312, H3 - 18, (x, y, k) => { T.H[k] = -12; T.m[k] = 'black'; T.t[k] = -0.6; }, 5);
    T.base = -4; T.ellipse(64, 274, 10, 10, 5, 'marble', 0.3); for (let i = 0; i < 4; i++) T.ellipse(64 + Math.cos(i * 1.571 + 0.785) * 5, 274 + Math.sin(i * 1.571 + 0.785) * 5, 4, 4, -4, 'black', -0.5); T.base = 0;
    for (const x of [6, 122]) { T.shaft(x, 0, H3 - 18, 8, 11, 'marble', 0.15); T.shaft(x, 226, 238, 11, 13, 'gold', -0.5); T.shaft(x, H3 - 36, H3 - 18, 11, 13, 'marble', -0.2); }
    for (let i = 0; i < 8; i++) T.skull(8 + i * 16, 131 + (i % 2), 4.6, 'marble', -0.2);
    archway(T, 64, 26, 58, 116, (x, y, k) => { T.H[k] = -10; T.m[k] = 'black'; T.t[k] = 0; if (Math.abs(x - 64) < 2) { T.H[k] = 0; T.m[k] = 'marble'; } }, 6);
    T.drips(250, 5, 60); ruin(T);
  });

  G.nicho = wall(12, (T) => { // nicho com santa
    cathedral(T);
    archway(T, 64, 30, 262, H3 - 40, (x, y, k, d) => { const q = (x - 64) / 30; T.H[k] = -14 * Math.sqrt(Math.max(0, 1 - q * q)); T.m[k] = 'crimson'; T.t[k] = -1.2 + (Math.sin(x * 0.8) * Math.sin(y * 0.8) > 0.6 ? 1.5 : 0) - (d < 3 ? 1 : 0); }, 8, 'gold', -0.5);
    saint(T, 64, H3 - 42, 0.98, 'marble', { weep: 30 });
    T.base = 0; T.rect(26, H3 - 42, 102, H3 - 34, 12, 'gold', -0.3); T.rect(32, H3 - 34, 96, H3 - 18, 6, 'marble', -0.2); T.drips(H3 - 40, 9, 26, { x: 64, w: 44 });
    for (const x of [6, 122]) { T.shaft(x, 0, H3 - 18, 8, 11, 'marble', 0.15); T.shaft(x, 226, 238, 11, 13, 'gold', -0.5); T.shaft(x, H3 - 36, H3 - 18, 11, 13, 'marble', -0.2); }
    // ex-votos: corações pendurados
    for (let i = 0; i < 5; i++) { const x = 28 + i * 18; T.line(x, 134, x, 150 + (i % 2) * 9, 0.8, 3, 'gold'); T.ellipse(x - 2.5, 156 + (i % 2) * 9, 4, 4.5, 6, 'glass', 0); T.ellipse(x + 2.5, 156 + (i % 2) * 9, 4, 4.5, 6, 'glass', 0); T.line(x, 157 + (i % 2) * 9, x, 164 + (i % 2) * 9, 2.4, 5, 'glass', -0.3); }
    archway(T, 64, 26, 58, 116, (x, y, k) => { T.H[k] = -10; T.m[k] = 'black'; T.t[k] = 0; if (Math.abs(x - 64) < 2) { T.H[k] = 0; T.m[k] = 'marble'; } }, 6); ruin(T);
  });

  G.vitral = wall(13, (T) => { // vitral alto: um coração trespassado
    cathedral(T);
    archway(T, 64, 44, 92, 316, (x, y, k, d) => {
      const cx = x - 64; const cy = y - 188;
      const lead = d < 2.4 || Math.abs(cx) < 1.4 && Math.abs(cy) > 34 || y % 46 < 2 || Math.abs(Math.hypot(cx, cy) - 34) < 1.6 || (Math.hypot(cx, cy) > 35 && (Math.abs(((cx + cy) % 15 + 15) % 15 - 7) < 0.8 || Math.abs(((cx - cy) % 15 + 15) % 15 - 7) < 0.8));
      if (lead) { T.H[k] = -3; T.m[k] = 'black'; T.t[k] = -1; return; }
      T.H[k] = -8; const cell = R.hash(Math.floor((cx + cy) / 15), Math.floor((cx - cy) / 15), Math.floor(y / 46)); const hx = cx / 17; const hy = -(cy + 2) / 17;
      const heart = (hx * hx + hy * hy - 0.62) ** 3 - hx * hx * hy ** 3 * 0.9 < 0; const ray = Math.sin(Math.atan2(cy, cx) * 12) > 0;
      T.m[k] = heart ? 'glass' : Math.hypot(cx, cy) < 34 ? (ray ? 'gold' : 'glass') : cell < 0.4 ? 'glass' : cell < 0.6 ? 'gold' : cell < 0.82 ? 'crimson' : 'jeans';
      T.glow[k] = 0.01; T.t[k] = (heart ? 1.2 : Math.hypot(cx, cy) < 34 ? (ray ? 0.7 : -1.6) : -0.4) + (fbm(x / 6, y / 6, 3, 3) - 0.5) * 2.4 + (0.5 - Math.abs(cx) / 60);
    }, 8, 'marble', 0.3);
    T.base = 0; for (const s of [-1, 1]) T.line(64 - s * 24, 160, 64 + s * 24, 214, 1.8, 3, 'iron', 1.6);
    T.moulding(316, 10, 10, 'gold', -0.4); T.drips(322, 12, 44, { x: 64, w: 84 }); for (const x of [6, 122]) { T.shaft(x, 0, H3 - 18, 8, 11, 'marble', 0.1); T.shaft(x, H3 - 36, H3 - 18, 11, 13, 'marble', -0.2); } ruin(T, 0.8);
  });

  G.talha = wall(14, (T) => { // retábulo de talha dourada
    T.all((x, y, k) => { const u = Math.abs(((x + 64) % 128) - 64); T.m[k] = 'gold'; const a = Math.sin(u * 0.24) * Math.cos(y * 0.2 + Math.sin(u * 0.13) * 2.2); const b = Math.sin(u * 0.55 + Math.sin(y * 0.16) * 2) * Math.sin(y * 0.42); T.H[k] = a * 4 + b * 2.4; T.t[k] = -1.15 + (fbm(x / 7, y / 7, 2, 3) - 0.5) * 1.8 - (a < -0.5 ? 1 : 0); if (a < -0.72) T.m[k] = 'crimson'; });
    for (const x of [16, 112]) { T.each(x - 9, 0, x + 9, H3, (X, y, k) => { const d = (X + 0.5 - x) / 9; T.H[k] = 7 + 9 * Math.sqrt(Math.max(0, 1 - d * d)) + 3 * Math.sin(y * 0.22 + d * 2.4); T.m[k] = 'gold'; T.t[k] = -0.2; }); for (let y = 20; y < H3; y += 56) { T.base = 10; T.ellipse(x + 3 * Math.sin(y), y, 5, 5, 6, 'crimson', 0.3); } }
    T.base = 0; archway(T, 64, 28, 230, 344, (x, y, k) => { T.H[k] = -10; T.m[k] = 'crimson'; T.t[k] = -1.5; }, 8, 'gold', 0.4); saint(T, 64, 342, 1.02, 'gold', { weep: 10 });
    T.base = 6; for (const [y, r] of [[150, 13], [96, 10], [44, 13]]) { T.skull(64, y, r, 'bone', 0); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) T.line(64 + s * (r + 1), y + 2, 64 + s * (r + 20 - i * 2), y - 12 + i * 5, 2.6, 5, 'gold', 0.5); }
    T.base = 0; T.moulding(344, 12, 12, 'gold', 0.2); T.moulding(180, 8, 11, 'gold', 0.2); T.drips(168, 10, 110, { x: 64, w: 30 });
  });

  G.ossos = wall(15, (T) => { // capela dos ossos
    T.all((x, y, k) => { T.m[k] = 'bone'; T.t[k] = -2.4; T.H[k] = -9; });
    for (let y = 0; y < 27; y++) { const band = y % 5; for (let x = 0; x < 9; x++) { const px = x * 16 + (y % 2 ? 8 : 0) + (T.r() - 0.5) * 3; const py = y * 14.6 + 7 + (T.r() - 0.5) * 3; T.base = (T.r() - 0.5) * 3; if (band < 3) { T.skull(px % 128, py, 6.6 + T.r(), 'bone', -0.75 + T.r() * 0.8); } else { for (let q = 0; q < 2; q++) { T.ellipse((px + q * 8) % 128, py, 4.6, 4.8, 6, 'bone', -0.9 + T.r() * 1.1); T.ellipse((px + q * 8) % 128, py, 1.8, 2, 2, 'bone', -2); } } } }
    T.base = 0; ruin(T, 1.4); T.drips(120, 4, 90); T.drips(300, 4, 60);
  });

  G.cripta = wall(16, (T) => { // pedra húmida com gavetas de mortos
    T.blocks(0, 0, W, H3, 42.667, 28, { depth: 4 }); T.all((x, y, k) => { T.m[k] = fbm(x / 20, y / 30, 8, 3) > 0.58 ? 'black' : 'brown'; T.t[k] -= 0.35; });
    for (const y0 of [208, 292]) { archway(T, 64, 46, y0 + 26, y0 + 70, (x, y, k) => { T.H[k] = -12; T.m[k] = 'void'; T.t[k] = 0; }, 6, 'brown', 0.5); const b = y0 + 66; T.base = -4; T.line(26, b - 8, 100, b - 8, 7, 8, 'linen', -0.7); T.skull(30, b - 15, 7.5, 'bone', -0.2); for (let i = 0; i < 6; i++) T.line(44 + i * 6, b - 16, 46 + i * 6, b - 5, 1.6, 9, 'bone', -0.1); T.line(74, b - 11, 104, b - 9, 2.6, 7, 'bone', -0.3); T.base = 0; }
    T.moulding(192, 7, 6, 'brown', 0.2); T.drips(280, 5, 40); ruin(T);
  });

  G.carne = wall(17, (T) => { // a parede está viva
    T.all((x, y, k) => { const a = fbm((x / 128) * 5, y / 26, 3, 4, 5); const v = Math.abs(noise((x / 128) * 6, y / 21, 7, 6) - 0.5); T.H[k] = a * 26 - (v < 0.035 ? -4 : 0); T.m[k] = 'flesh'; T.t[k] = -0.9 + (v < 0.035 ? 0.9 : 0) + (a - 0.5) * 2; });
    for (const [x, y, s] of [[34, 300, 1], [92, 250, 0.8], [60, 190, 0.7], [100, 338, 0.7], [20, 214, 0.6]]) { T.base = 14; T.ellipse(x, y, 13 * s, 17 * s, 12 * s, 'flesh', -0.2); for (const q of [-1, 1]) T.ellipse(x + q * 5 * s, y - 3 * s, 3.4 * s, 2.6 * s, 6, 'void'); T.ellipse(x, y + 8 * s, 4 * s, 6 * s, 4, 'void'); T.ellipse(x, y + 2 * s, 2 * s, 4 * s, 13 * s, 'flesh', 0.3); }
    T.base = 0; for (let i = 0; i < 9; i++) { const x = T.r() * 128; const y = 180 + T.r() * 190; T.base = 14; T.ellipse(x, y, 5, 5, 6, 'pale', 0.6); T.ellipse(x + 1, y, 2.2, 2.2, 7, 'eye'); T.ellipse(x + 1, y, 1, 1.6, 7, 'void'); } T.drips(240, 8, 110);
  });

  G.muro = wall(18, (T) => { // muro do calvário: pedra queimada e espinhos
    T.blocks(0, 0, W, H3, 25.6, 19.2, { depth: 4, rough: 1.4 }); T.all((x, y, k) => { T.m[k] = 'brown'; T.t[k] -= 0.5; });
    for (let q = 0; q < 5; q++) { let y = 150 + q * 48; let px = 0; let py = y; for (let x = 4; x <= 128; x += 4) { const ny = y + Math.sin((x / 128) * 6.283 * (2 + (q % 2)) + q) * 15; T.base = 2; T.line(px, py, x, ny, 2.9, 7, 'black', 1.2); if ((x / 4) % 3 === q % 3) T.line(x, ny, x + 5, ny + ((x / 4) % 2 ? -9 : 9), 1.5, 5, 'bone', -0.2); px = x; py = ny; } }
    T.base = 0; for (const [x, y] of [[34, 226], [92, 300]]) { T.skull(x, y, 10, 'bone', -0.2); T.line(x, y - 10, x, y + 16, 1.4, 16, 'iron', 1.6); } T.drips(230, 8, 110); ruin(T, 1.3);
  });

  const door = (seed, gem) => wall(seed, (T) => {
    T.all((x, y, k) => { T.m[k] = 'wood'; T.H[k] = x % 21 < 2 ? -3 : 0; T.t[k] = -0.5 + (fbm(x / 3, y / 40, 2, 3) - 0.5) * 2 - (x % 21 < 2 ? 1 : 0); });
    for (const y of [204, 262, 322, 368]) { T.base = 0; T.rect(0, y, 128, y + 10, 5, 'iron', 0); for (let x = 8; x < 128; x += 16) T.ellipse(x, y + 5, 3, 3, 9, 'gold', 0); } T.rect(61, 190, 67, H3, 6, 'iron', -0.3);
    for (const s of [-1, 1]) { T.base = 5; T.skull(64 + s * 32, 292, 12, gem === 'gold' ? 'gold' : 'iron', 0.3); T.base = 7; for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; T.ellipse(64 + s * 32 + Math.cos(a) * 9, 312 + Math.sin(a) * 9, 2.4, 2.4, 5, 'gold', 0); } }
    if (gem) { T.base = 8; T.ellipse(64, 240, 15, 17, 8, gem === 'gold' ? 'gold' : 'iron', 0.8); T.each(52, 226, 77, 254, (x, y, k) => { if (((x - 64) / 9) ** 2 + ((y - 240) / 11) ** 2 < 1) { T.m[k] = gem === 'gold' ? 'gold' : 'glass'; T.glow[k] = 0.01; T.t[k] = 1.2; } }); }
    T.base = 0; T.drips(210, 5, 90); T.drips(290, 5, 70);
  });
  G.porta = door(21); G.portar = door(22, 'red'); G.portag = door(23, 'gold');
  G.selo = wall(24, (T) => { // selo de carne: fecha a arena
    T.all((x, y, k) => { const v = Math.abs(noise((x / 128) * 7, y / 30, 2, 7) - 0.5); const g = Math.abs(noise((x / 128) * 5, y / 18, 9, 5) - 0.5); T.m[k] = v < 0.05 ? 'blood' : 'flesh'; T.H[k] = v < 0.05 ? 14 : g < 0.06 ? 10 : 0; T.t[k] = -0.7 + (v < 0.05 ? 1.2 : 0) - (g > 0.2 ? 0.9 : 0); });
    T.base = 8; for (let i = 0; i < 7; i++) { const x = 14 + i * 17; const y = 214 + (i * 53) % 150; T.line(x, y, x + 6, y - 17, 4, 7, 'pale', -0.3); for (let q = 0; q < 4; q++) T.line(x + 6, y - 17, x + q * 4, y - 31 + Math.abs(q - 1.5) * 2, 1.5, 8, 'pale', 0); } T.drips(200, 9, 120);
  });
  G.coluna = wall(25, (T) => { T.all((x, y, k) => { T.m[k] = 'marble'; const f = Math.cos((x / 128) * 6.283 * 6); T.H[k] = f * 4; T.t[k] = -0.2 + (f < -0.6 ? -1.1 : 0) + (fbm(x / 10, y / 18, 4, 3) - 0.5) * 1.8; }); for (const [y, h] of [[0, 14], [104, 7], [H3 - 20, 20], [250, 6]]) T.moulding(y, h, 9, y === 104 ? 'gold' : 'marble', 0); T.base = 0; for (let i = 0; i < 8; i++) T.skull(8 + i * 16, 119, 6, 'bone', -0.4); T.drips(128, 9, 170); ruin(T); });

  // ---------------------------------------------------------------- chãos e tetos (128 x 128, encaixam dos quatro lados)
  const tile = (seed, fn) => () => { const T = new Relief(W, W, seed); fn(T); return T.bake(true); };
  const per = (x, y, s, f = 4) => { // ruído que encaixa: mistura quatro cópias
    const u = x / 128; const v = y / 128; const n = (a, b) => fbm((a / 128) * f, (b / 128) * f, s, 3);
    return (n(x, y) * (1 - u) + n(x - 128, y) * u) * (1 - v) + (n(x, y - 128) * (1 - u) + n(x - 128, y - 128) * u) * v;
  };
  G.f_marmore = tile(31, (T) => T.all((x, y, k) => { const cx = x % 64; const cy = y % 64; const chk = ((x >> 6) + (y >> 6)) % 2; const e = Math.min(cx, 63 - cx, cy, 63 - cy); const n = per(x, y, 5, 8); T.m[k] = chk ? 'marble' : 'crimson'; T.H[k] = e < 1.5 ? -2 : Math.abs(n - 0.5) < 0.012 ? -1.6 : 0; const dd = Math.abs(cx - 31.5) + Math.abs(cy - 31.5); if (dd < 15 && dd > 11) { T.m[k] = 'gold'; T.H[k] = 0.6; } T.t[k] = (chk ? -0.9 : -0.5) + (n - 0.5) * 3 - (e < 1.5 ? 1.2 : 0); if (per(x, y, 21, 3) > 0.62) { T.m[k] = 'blood'; T.t[k] -= 0.1; } }));
  G.f_campas = tile(32, (T) => { T.all((x, y, k) => { const e = Math.min(x % 64, 63 - (x % 64), (y + (x >> 6) * 40) % 128, 127 - ((y + (x >> 6) * 40) % 128)); T.m[k] = 'brown'; T.H[k] = e < 2 ? -4 : e < 6 && e > 3.5 ? 1.2 : 0; T.t[k] = -0.8 + (per(x, y, 7, 7) - 0.5) * 3.4 - (e < 2 ? 1.4 : 0); }); T.base = 0; T.skull(32, 40, 10, 'brown', 0); T.line(16, 66, 48, 82, 2.4, 3, 'brown', 0.4); T.line(48, 66, 16, 82, 2.4, 3, 'brown', 0.4); T.skull(96, 88, 10, 'brown', 0); T.all((x, y, k) => { if (per(x, y, 27, 3) > 0.6) { T.m[k] = 'blood'; T.t[k] -= 0.3; } }); });
  G.f_terra = tile(33, (T) => { T.all((x, y, k) => { T.m[k] = per(x, y, 9, 4) > 0.56 ? 'crimson' : 'brown'; T.H[k] = per(x, y, 3, 9) * 9; T.t[k] = -1.2 + (per(x, y, 4, 12) - 0.5) * 3; }); T.base = 3; for (let i = 0; i < 9; i++) { const x = 14 + T.r() * 100; const y = 14 + T.r() * 100; const a = T.r() * 6; T.line(x, y, x + Math.cos(a) * 11, y + Math.sin(a) * 11, 1.8, 3, 'bone', -0.6); } T.skull(38, 90, 7, 'bone', -0.5); T.all((x, y, k) => { if (per(x, y, 29, 3) > 0.6) { T.m[k] = 'blood'; T.t[k] -= 0.2; } }); });
  G.c_abobada = tile(34, (T) => T.all((x, y, k) => { const n = per(x, y, 6, 6); const row = y >> 4; const cx = (x + (row % 2) * 16) % 32; const e = Math.min(cx, 31 - cx, y % 16, 15 - (y % 16)); T.m[k] = 'marble'; T.H[k] = e < 1 ? -2 : 0; T.t[k] = -1.1 + (n - 0.5) * 3 - (e < 1 ? 0.8 : 0); }));
  G.c_nervura = tile(35, (T) => T.all((x, y, k) => { const f = Math.sin((x / 128) * Math.PI); T.m[k] = Math.abs(x - 64) < 14 ? 'gold' : 'marble'; T.H[k] = f * 12 + Math.sin(x * 0.4) * 2; T.t[k] = -0.5 + (per(x, y, 6, 6) - 0.5) * 2; }));
  G.c_carne = tile(36, (T) => T.all((x, y, k) => { const n = per(x, y, 3, 6); const v = Math.abs(per(x, y, 13, 5) - 0.5); T.m[k] = 'flesh'; T.H[k] = n * 22 + (v < 0.02 ? 4 : 0); T.t[k] = -1.5 + (v < 0.02 ? 1 : 0); }));
  G.c_osso = tile(37, (T) => T.all((x, y, k) => { T.m[k] = 'brown'; T.H[k] = per(x, y, 8, 8) * 14; T.t[k] = -1.6 + (per(x, y, 11, 10) - 0.5) * 2; }));

  R.GOTHIC_WALLS = ['nave', 'nicho', 'vitral', 'talha', 'ossos', 'cripta', 'carne', 'muro', 'porta', 'portar', 'portag', 'selo', 'coluna'];
  R.GOTHIC_FLATS = ['f_marmore', 'f_campas', 'f_terra', 'c_abobada', 'c_nervura', 'c_carne', 'c_osso'];
  R.paintGothic = (n) => G[n]();

  // ==================================================================== a realidade
  const X = {};
  const RW = 512; const RH = 768; // cada fachada ocupa duas casas de largura
  const speckle = (c, w, h, a) => { const im = c.getImageData(0, 0, w, h); const D = im.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; const n = ((fbm(x / 40, y / 40, 3, 3) - 0.5) * 1.4 + (R.hash(x, y, 1) - 0.5) * 0.5) * a; D[o] += n; D[o + 1] += n; D[o + 2] += n; } c.putImageData(im, 0, 0); };
  const box = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const windowAt = (c, x, y, w, h, o = {}) => {
    box(c, x - 8, y - 8, w + 16, h + 16, o.frame || '#e9e4d8'); box(c, x - 8, y + h + 6, w + 16, 7, '#cfc8b8'); box(c, x, y, w, h, '#3a4a58');
    const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#a9c6da'); g.addColorStop(0.45, '#64819a'); g.addColorStop(0.5, '#c4d9e6'); g.addColorStop(1, '#5d7488'); c.fillStyle = g; c.fillRect(x + 4, y + 4, w - 8, h - 8);
    if (o.curtain) { c.fillStyle = 'rgba(245,240,228,.75)'; c.fillRect(x + 4, y + 4, w * 0.3, h - 8); c.fillRect(x + w * 0.7 - 4, y + 4, w * 0.3, h - 8); }
    if (o.shutter) { box(c, x + 4, y + 4, w - 8, h * 0.42, '#d6d1c4'); c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < h * 0.42; i += 7) c.fillRect(x + 4, y + 4 + i, w - 8, 2); }
    box(c, x + w / 2 - 3, y, 6, h, o.frame || '#e9e4d8'); box(c, x, y + h * 0.4, w, 5, o.frame || '#e9e4d8');
    if (o.balcony) { box(c, x - 26, y + h + 10, w + 52, 12, '#b9b1a2'); c.strokeStyle = '#33383d'; c.lineWidth = 3; c.strokeRect(x - 24, y + h - 44, w + 48, 54); c.lineWidth = 2; for (let i = 0; i <= 14; i++) { const q = x - 24 + (i * (w + 48)) / 14; c.beginPath(); c.moveTo(q, y + h - 44); c.lineTo(q, y + h + 10); c.stroke(); } if (o.plant) for (let i = 0; i < 24; i++) { c.fillStyle = ['#4e7d3a', '#65963f', '#c84d58'][i % 3]; c.beginPath(); c.arc(x - 16 + i * (w + 32) / 24, y + h - 46 + (i * 7) % 9, 7, 0, 7); c.fill(); } }
  };
  const azulejo = (c, x0, y0, w, h, s) => { for (let y = y0; y < y0 + h; y += s) for (let x = x0; x < x0 + w; x += s) { box(c, x, y, s, s, '#e6ebee'); c.strokeStyle = '#3f6aa6'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, s * 0.42, 0, 7); c.moveTo(x + s, y + s * 0.42); c.arc(x + s, y, s * 0.42, 0, 7); c.stroke(); c.fillStyle = '#5d86bd'; c.beginPath(); c.arc(x + s / 2, y + s / 2, s * 0.14, 0, 7); c.fill(); c.strokeStyle = 'rgba(90,100,110,.35)'; c.lineWidth = 1; c.strokeRect(x, y, s, s); } };
  const plain = (o = {}) => (c) => { windowAt(c, 86, 60, 84, 190, o); windowAt(c, 78, 470, 100, 170, { shutter: 1 }); };
  const facade = (base, plinth, fn, side = plain({ balcony: 1, curtain: 1 })) => () => {
    const cv = R.canvas(RW, RH); const c = cv.getContext('2d', { willReadFrequently: true }); c.save(); c.rect(0, 0, RW, RH); c.clip(); box(c, 0, 0, RW, RH, base);
    if (plinth) box(c, 0, RH - 60, RW, 60, plinth); box(c, 0, 372, RW, 14, '#d9d2c2'); box(c, 0, 386, RW, 4, 'rgba(0,0,0,.18)'); if (side) side(c); c.translate(256, 0); fn(c); c.restore(); speckle(c, RW, RH, 22); return cv;
  };
  const sign = (c, txt, bg, fg, y = 414, h = 50) => { box(c, 14, y, 228, h, bg); c.fillStyle = fg; c.font = `700 ${h * 0.62}px Arial, Helvetica, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 128, y + h / 2 + 2, 212); };
  const shop = (c, o) => { box(c, 18, 474, 220, 294, '#2b3036'); const g = c.createLinearGradient(0, 480, 230, 760); g.addColorStop(0, '#9fb7c2'); g.addColorStop(0.5, '#5f7682'); g.addColorStop(1, '#8298a2'); c.fillStyle = g; c.fillRect(26, 482, 126, 230); c.fillRect(160, 482, 70, 280); box(c, 18, 716, 138, 52, o || '#7a6a58'); box(c, 166, 620, 6, 40, '#d8d8d8'); };
  X.predio = facade('#e8d9b4', '#8d8578', (c) => { windowAt(c, 86, 60, 84, 190, { balcony: 1, curtain: 1, plant: 1 }); windowAt(c, 78, 470, 100, 170, { shutter: 1 }); });
  X.azul = facade('#e6ebee', null, (c) => { azulejo(c, 0, 0, 256, 372, 32); azulejo(c, 0, 390, 256, 320, 32); box(c, 0, 706, 256, 62, '#a39a8c'); windowAt(c, 86, 60, 84, 190, { balcony: 1, curtain: 1 }); box(c, 76, 452, 104, 316, '#d8d0c0'); box(c, 86, 462, 84, 306, '#7d2f2a'); for (const [x, y] of [[94, 476], [132, 476], [94, 610], [132, 610]]) { c.strokeStyle = '#54201d'; c.lineWidth = 4; c.strokeRect(x, y, 30, 116); } box(c, 156, 600, 8, 12, '#d9b64a'); }, (c) => { azulejo(c, 0, 0, 256, 372, 32); azulejo(c, 0, 390, 256, 320, 32); box(c, 0, 706, 256, 62, '#a39a8c'); plain({ balcony: 1, curtain: 1 })(c); });
  X.cafe = facade('#d99c7c', '#7e5c4b', (c) => { windowAt(c, 86, 60, 84, 190, { balcony: 1, shutter: 1 }); shop(c); sign(c, 'CAFÉ CENTRAL', '#3c5a3e', '#f6ecd0'); c.fillStyle = '#c23b34'; for (let i = 0; i < 11; i++) { c.fillStyle = i % 2 ? '#f3efe6' : '#a8433b'; c.beginPath(); c.moveTo(10 + i * 21.5, 466); c.lineTo(31.5 + i * 21.5, 466); c.lineTo(31.5 + i * 21.5, 512); c.arc(20.7 + i * 21.5, 512, 10.7, 0, Math.PI); c.fill(); } });
  X.farmacia = facade('#f0eee8', '#9ba0a0', (c) => { windowAt(c, 86, 60, 84, 190, { curtain: 1 }); shop(c, '#d5dcd8'); sign(c, 'FARMÁCIA', '#1e8a56', '#ffffff'); box(c, 60, 560, 58, 18, '#2ba869'); box(c, 80, 540, 18, 58, '#2ba869'); });
  X.padaria = facade('#cfd9c6', '#8f8a7a', (c) => { windowAt(c, 86, 60, 84, 190, { balcony: 1, plant: 1 }); shop(c, '#a47a4c'); sign(c, 'PADARIA', '#8a5a2c', '#ffeccc'); for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#c98f4c' : '#dba863'; c.beginPath(); c.ellipse(42 + (i % 5) * 24, 690 - ((i / 5) | 0) * 30, 13, 8, 0, 0, 7); c.fill(); } });
  X.garagem = facade('#c9c4ba', '#8e8a84', (c) => { windowAt(c, 60, 90, 136, 120, { shutter: 1 }); box(c, 26, 470, 204, 298, '#8c9499'); for (let y = 476; y < 768; y += 24) box(c, 30, y, 196, 19, '#a6aeb3'); box(c, 112, 726, 32, 6, '#4a4f53'); });
  const azT = (c) => { for (let y = 390; y < 708; y += 26) for (let x = 0; x < 256; x += 52) box(c, x + ((y / 26) % 2 | 0) * 26 - 26, y, 50, 24, '#eef0ea'); };
  X.metro = facade('#e3e4de', '#50606a', (c) => { for (let y = 390; y < 708; y += 26) for (let x = 0; x < 256; x += 52) box(c, x + ((y / 26) % 2 | 0) * 26 - 26, y, 50, 24, '#eef0ea'); box(c, 0, 500, 256, 34, '#2f6db0'); c.fillStyle = '#fff'; c.font = '700 24px Arial, Helvetica, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ESTAÇÃO  →', 128, 518); }, (c) => { azT(c); box(c, 0, 500, 256, 34, '#2f6db0'); });
  X.cartaz = facade('#e3e4de', '#50606a', (c) => { for (let y = 390; y < 708; y += 26) for (let x = 0; x < 256; x += 52) box(c, x + ((y / 26) % 2 | 0) * 26 - 26, y, 50, 24, '#eef0ea'); box(c, 40, 470, 176, 226, '#474d52'); const g = c.createLinearGradient(0, 478, 0, 690); g.addColorStop(0, '#f2b04a'); g.addColorStop(1, '#d9584c'); c.fillStyle = g; c.fillRect(48, 478, 160, 210); c.fillStyle = '#fff6e0'; c.font = '700 27px Arial, Helvetica, sans-serif'; c.textAlign = 'center'; c.fillText('FESTAS', 128, 530); c.fillText('DA VILA', 128, 562); c.font = '700 17px Arial, Helvetica, sans-serif'; c.fillText('música · comes e bebes', 128, 610, 146); }, (c) => azT(c));
  X.muro = facade('#e9e4d6', '#c0b6a2', (c) => { for (let i = 0; i < 150; i++) { c.fillStyle = ['#4a7838', '#5c8d45', '#6fa052', '#3f6a31'][i % 4]; c.beginPath(); c.arc((i * 53) % 270 - 6, 392 + ((i * 29) % 130), 15, 0, 7); c.fill(); } }, (c) => { for (let i = 0; i < 150; i++) { c.fillStyle = ['#4a7838', '#5c8d45', '#6fa052', '#3f6a31'][i % 4]; c.beginPath(); c.arc((i * 53) % 270 - 6, 392 + ((i * 31) % 130), 15, 0, 7); c.fill(); } });
  X.porta = facade('#7c8a90', null, (c) => { c.translate(-256, 0); c.scale(2, 1); box(c, 0, 384, 256, 384, '#4d5a60'); for (const x of [10, 134]) { const g = c.createLinearGradient(x, 400, x + 112, 768); g.addColorStop(0, '#b5cbd6'); g.addColorStop(0.5, '#7b95a3'); g.addColorStop(1, '#a5bcc8'); c.fillStyle = g; c.fillRect(x, 396, 112, 360); } box(c, 112, 570, 8, 70, '#e4e6e6'); box(c, 136, 570, 8, 70, '#e4e6e6'); }, null);
  X.poste = facade('#c9c6bf', null, (c) => { box(c, 0, 0, 256, 768, '#c5c0b6'); for (let y = 0; y < 768; y += 128) box(c, 0, y, 256, 4, '#a9a498'); }, (c) => box(c, 0, 0, 256, 768, '#c5c0b6'));
  const flat = (fn) => () => { const cv = R.canvas(256, 256); const c = cv.getContext('2d', { willReadFrequently: true }); fn(c); return cv; };
  X.f_calcada = flat((c) => { for (let y = 0; y < 256; y += 9.143) for (let x = 0; x < 256; x += 9.143) { const w = Math.sin((x / 256) * 6.283) * 26; const b = ((((y + w) % 128) + 128) % 128) < 42; const n = (R.hash(x | 0, y | 0, 4) - 0.5) * 26; const v = b ? 74 : 214; box(c, x, y, 10, 10, '#8f8a80'); c.fillStyle = `rgb(${v + n},${v + n - 2},${v + n - 8})`; c.fillRect(x + 0.6, y + 0.6, 7.8, 7.8); } });
  X.f_asfalto = flat((c) => { box(c, 0, 0, 256, 256, '#74767a'); speckle(c, 256, 256, 34); });
  X.f_metro = flat((c) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const n = (R.hash(x, y, 6) - 0.5) * 12; c.fillStyle = `rgb(${178 + n},${176 + n},${170 + n})`; c.fillRect(x * 64, y * 64, 63, 63); } speckle(c, 256, 256, 14); });
  X.f_relva = flat((c) => { for (let i = 0; i < 9000; i++) { c.strokeStyle = ['#5f8f45', '#6fa052', '#4f7d3a', '#7dad5c'][i % 4]; const x = (i * 97.3) % 256; const y = (i * 57.7) % 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (i % 5) - 2, y - 5); c.stroke(); } });
  X.c_metro = flat((c) => { box(c, 0, 0, 256, 256, '#d9d9d4'); for (let i = 0; i < 4; i++) { box(c, i * 64, 0, 2, 256, '#b5b5b0'); box(c, 0, i * 64, 256, 2, '#b5b5b0'); } box(c, 100, 20, 56, 216, '#fffdf2'); });

  R.REAL_WALLS = ['predio', 'azul', 'cafe', 'farmacia', 'padaria', 'garagem', 'metro', 'cartaz', 'muro', 'porta', 'poste'];
  R.REAL_FLATS = ['f_calcada', 'f_asfalto', 'f_metro', 'f_relva', 'c_metro'];
  R.paintReal = (n) => X[n]();

  // ==================================================================== manchas de sangue (decalques), 4 x 2 de 64 px
  R.paintDecals = () => {
    const cv = R.canvas(256, 192); const c = cv.getContext('2d'); const im = c.createImageData(256, 192);
    for (let q = 0; q < 12; q++) {
      const r = seeded(q * 31 + 5); const ox = (q % 4) * 64; const oy = (q >> 2) * 64; const blobs = [];
      if (q < 8) { blobs.push([32, 32, q < 4 ? 15 : 9]); for (let i = 0; i < 26; i++) { const a = r() * 6.283; const d = 8 + r() ** 1.6 * 21; blobs.push([32 + Math.cos(a) * d, 32 + Math.sin(a) * d, (1 - d / 34) * 7 * r() + 0.9]); } } // salpicos
      else { blobs.push([32, 14, 11]); for (let i = 0; i < 9; i++) { const x = 14 + r() * 36; const L = 14 + r() * 34; const w = 1.2 + r() * 1.9; for (let y = 0; y < L; y += 1) blobs.push([x, 12 + y, w * (y > L - 3 ? 1.4 : 1 - y / L * 0.4)]); } } // escorridos nas paredes
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { let v = 0; for (const [bx, by, br] of blobs) { const d = Math.hypot(x + 0.5 - bx, y + 0.5 - by); if (d < br) v = Math.max(v, 1 - (d / br) ** 2); } if (v <= 0 || x < 1 || y < 1 || x > 62 || y > 62) continue; const k = ((oy + y) * 256 + ox + x) * 4; const cc = M.blood.ramp[clamp(Math.round(1.1 + v * 1.6 + (bayer(x, y) - 0.5) * 1.2), 0, 5)]; im.data.set([...cc, 255], k); }
    }
    c.putImageData(im, 0, 0); return cv;
  };
})(window.ROMARIA);
