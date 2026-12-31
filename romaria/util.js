// Romaria: pequenas funções usadas por todos os outros ficheiros (contas, ruído, cores).
// Scripts normais, sem módulos, para o jogo também abrir com duplo clique.

window.ROMARIA = {};

((R) => {
  'use strict';

  R.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  R.lerp = (a, b, t) => a + (b - a) * t;
  R.rnd = (a, b) => a + Math.random() * (b - a);
  R.pick = (a) => a[(Math.random() * a.length) | 0];
  R.smooth = (a, b, v) => { const t = R.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  R.angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

  /** Gerador com semente: a mesma textura sai sempre igual. */
  R.seeded = (s) => () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const hash = (x, y, z) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  R.hash = hash;
  /** Ruído de valor 3D, 0..1. Com px > 0 repete-se de px em px (texturas que encaixam). */
  R.noise = (x, y, z = 0, px = 0) => {
    let xi = Math.floor(x); const yi = Math.floor(y); const zi = Math.floor(z);
    let fx = x - xi; let fy = y - yi; let fz = z - zi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    let x1 = xi + 1;
    if (px) { xi = ((xi % px) + px) % px; x1 = ((x1 % px) + px) % px; }
    const l = R.lerp;
    const a = l(l(hash(xi, yi, zi), hash(x1, yi, zi), fx), l(hash(xi, yi + 1, zi), hash(x1, yi + 1, zi), fx), fy);
    if (!fz) return a;
    const b = l(l(hash(xi, yi, zi + 1), hash(x1, yi, zi + 1), fx), l(hash(xi, yi + 1, zi + 1), hash(x1, yi + 1, zi + 1), fx), fy);
    return l(a, b, fz);
  };
  R.fbm = (x, y, z = 0, oct = 4, px = 0) => {
    let s = 0; let a = 0.5; let n = 0;
    for (let i = 0; i < oct; i++) { s += a * R.noise(x, y, z, px); n += a; a /= 2; x *= 2; y *= 2; z *= 2; px *= 2; }
    return s / n;
  };

  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  R.bayer = (x, y) => (B[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

  R.hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  R.canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // vetores
  R.add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  R.sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  R.mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  R.dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  R.cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  R.len = (a) => Math.hypot(a[0], a[1], a[2]);
  R.norm = (a) => { const l = R.len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  R.mix = (a, b, t) => [R.lerp(a[0], b[0], t), R.lerp(a[1], b[1], t), R.lerp(a[2], b[2], t)];
})(window.ROMARIA);
