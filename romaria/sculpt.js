// Escultor: um desenhador 3D em software que transforma formas simples (cápsulas, elipsoides, mantos)
// em sprites de pixel art, com paleta curta por material, dithering e contorno preto.
//
// Eixos: x para a direita, y para cima, z para quem vê. 1 unidade = a altura de uma pessoa.
// Todos os monstros, pessoas, armas e objetos do jogo passam por aqui (actors.js, things.js).

((R) => {
  'use strict';
  const { clamp, add, sub, mul, dot, cross, norm, mix, len, noise, bayer, hex } = R;

  // ---------------------------------------------------------------- materiais: do mais escuro ao mais claro
  const ramps = {
    // mundo gótico
    skin: ['#180b12', '#3a1a20', '#6b332f', '#9c5c45', '#c9906a', '#ecc79c'],
    pale: ['#14101a', '#352a38', '#64525c', '#978183', '#c9b6a8', '#f3e8d2'],
    flesh: ['#1c0408', '#480a10', '#7d1417', '#ad2a21', '#d4553a', '#f39a6e'],
    blood: ['#160205', '#300308', '#52060c', '#780a10', '#a01416', '#e0523a'],
    bone: ['#1b130f', '#44311f', '#7b5c38', '#b18f5c', '#dcc48c', '#fbf0c8'],
    black: ['#050408', '#0e0b14', '#1a1522', '#2b2433', '#443a4c', '#73677a'],
    crimson: ['#12030a', '#330812', '#5c0f1a', '#8a1a20', '#b83328', '#e36a3e'],
    brown: ['#0f0807', '#26150f', '#432619', '#663e26', '#8f5d37', '#bd8a55'],
    linen: ['#17110f', '#3a2c24', '#66513f', '#94795a', '#c0a67c', '#e8d6ac'],
    iron: ['#08080c', '#1a1b23', '#31333e', '#51545f', '#80848c', '#c8ccc8'],
    gold: ['#1a0c04', '#4a2608', '#83500e', '#bf841c', '#eabc3c', '#fff3a8'],
    wood: ['#0d0705', '#23130b', '#3e2412', '#5e3a1c', '#84562b', '#ab7a42'],
    wax: ['#2a1a10', '#5e4426', '#98764a', '#c8a970', '#ecd9a4', '#fffbe0'],
    void: ['#000000', '#020103', '#050307', '#09060c', '#0f0a12', '#160f18'],
    marble: ['#121019', '#2c2835', '#514b58', '#7e7781', '#aca5a6', '#dcd7cc'],
    glass: ['#17020a', '#4c0716', '#8e0f26', '#cc2433', '#ff6048', '#ffd59a'],
    // o mundo real (cores normais)
    hskin: ['#4a2f26', '#7a4e3c', '#a87052', '#cf9674', '#e8b795', '#f8d5b8'],
    hskin2: ['#2a1a14', '#4a2e20', '#6e4630', '#8f6044', '#ad7c5c', '#c99a7a'],
    hair: ['#120c0a', '#231813', '#38271d', '#513a2b', '#6e523e', '#8e7058'],
    grey: ['#4a4a4c', '#6e6e70', '#929293', '#b4b4b4', '#d2d2d1', '#eeeeec'],
    blond: ['#4c3418', '#7b5a2c', '#a98247', '#cfa766', '#e8c88a', '#f8e4b8'],
    jeans: ['#141d30', '#22314f', '#34496f', '#4b648d', '#6b85ab', '#93aac8'],
    tee: ['#24403a', '#345a52', '#48766c', '#629187', '#86ada4', '#b0cbc4'],
    coat: ['#432631', '#613a48', '#805262', '#9c6e7e', '#b8929f', '#d4b8c0'],
    suit: ['#14161d', '#22252f', '#343845', '#4a4f5e', '#666c7c', '#8a90a0'],
    shirt: ['#7a8088', '#a0a6ae', '#c3c8ce', '#dde1e5', '#eff1f3', '#ffffff'],
    sport: ['#6a3420', '#8f4a2c', '#b2653e', '#cc8157', '#dfa27e', '#efc6ac'],
    beige: ['#54452f', '#786546', '#9c8661', '#bda780', '#d8c6a3', '#ede0c6'],
    olive: ['#2c3020', '#454b32', '#626a48', '#808962', '#a0a982', '#c2c9a8'],
    plastic: ['#0b0c0e', '#17191c', '#26292d', '#3a3e43', '#565b61', '#7d8389'],
    red: ['#4e0c10', '#7a141a', '#a81f26', '#cf3239', '#e65f62', '#f59a9a'],
    leaf: ['#12280f', '#1f4218', '#315f24', '#497f33', '#6aa04a', '#96c06e'],
    pot: ['#4a2214', '#70351f', '#984b2d', '#bb6640', '#d48a62', '#e8b392'],
    steel: ['#30343a', '#4c5259', '#6d747c', '#929aa2', '#b8bfc6', '#e2e6ea'],
    car: ['#0f2038', '#183456', '#244c7c', '#3568a2', '#5c8cc2', '#a4c4e6'],
    dark: ['#0c0d10', '#16181c', '#22252a', '#30343a', '#464b52', '#6a7078'],
  };
  const emis = { ember: '#ffd27a', fire: '#ffb030', firecore: '#fff6c0', eye: '#ff3a20', holy: '#ffe9a0', lamp: '#fff4d8', redlamp: '#e03028' };
  const MATS = {};
  const LIST = [];
  for (const k in ramps) { MATS[k] = { id: LIST.length, ramp: ramps[k].map(hex) }; LIST.push(MATS[k]); }
  for (const k in emis) { MATS[k] = { id: LIST.length, ramp: [hex(emis[k])], emi: true }; LIST.push(MATS[k]); }
  for (const k of ['iron', 'gold', 'blood', 'steel', 'car', 'plastic', 'flesh', 'glass']) MATS[k].gloss = k === 'flesh' ? 0.35 : k === 'blood' ? 0.5 : 0.75;
  R.MATS = MATS;

  // ---------------------------------------------------------------- matrizes 3x3 + translação
  const rotY = (a) => { const c = Math.cos(a); const s = Math.sin(a); return (p) => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
  const rotX = (a) => { const c = Math.cos(a); const s = Math.sin(a); return (p) => [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
  const rotZ = (a) => { const c = Math.cos(a); const s = Math.sin(a); return (p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };
  Object.assign(R, { rotX, rotY, rotZ });

  class Sculpt {
    /** ppu = pixels por unidade; (ox, oy) = onde fica a origem; persp = distância do olho (0 = sem perspetiva). */
    constructor(w, h, ppu, o = {}) {
      this.w = w; this.h = h; this.ppu = ppu;
      this.ox = o.ox ?? w / 2; this.oy = o.oy ?? h - 3;
      this.persp = o.persp || 0;
      this.real = !!o.real; // o mundo real não tem dithering nem contorno
      this.lamp = norm(o.light || (this.real ? [-0.45, 0.75, 0.55] : [-0.55, 0.62, 0.55]));
      this.rim = norm([0.85, 0.35, -0.25]);
      const n = w * h;
      this.z = new Float32Array(n).fill(-1e9);
      this.nx = new Float32Array(n); this.ny = new Float32Array(n); this.nz = new Float32Array(n);
      this.m = new Uint8Array(n).fill(255);
      this.t = new Float32Array(n);
      this.xf = [];
      if (o.pitch) this.xf.push(rotX(o.pitch));
      if (o.yaw) this.xf.push(rotY(o.yaw));
    }

    /** Aplica uma transformação a tudo o que se desenhar dentro de fn. */
    with(f, fn) { this.xf.push(f); fn(); this.xf.pop(); }
    at(p) { for (let i = this.xf.length - 1; i >= 0; i--) p = this.xf[i](p); return p; }

    /**
     * Superfície paramétrica: f(u, v) -> ponto, u e v de 0 a 1.
     * mat: nome do material ou função (p, u, v) -> nome. tone: função (p, u, v) -> tons a somar.
     */
    surf(nu, nv, f, mat, tone, seed = 0) {
      const { w, h, ppu, ox, oy, persp } = this;
      const cols = nv + 1;
      const P = []; const L = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = f(i / nu, j / nv); L.push(p); P.push(this.at(p)); }
      const N = P.map((_, k) => {
        const i = (k / cols) | 0; const j = k % cols;
        const a = P[Math.min(nu, i + 1) * cols + j]; const b = P[Math.max(0, i - 1) * cols + j];
        const wrap = nv > 4;
        const c = P[i * cols + (j < nv ? j + 1 : wrap ? 1 : nv)]; const d = P[i * cols + (j > 0 ? j - 1 : wrap ? nv - 1 : 0)];
        let q = cross(sub(a, b), sub(c, d));
        if (len(q) < 1e-9) q = sub(P[k], P[Math.min(P.length - 1, (i ? i - 1 : 1) * cols)]);
        q = norm(q);
        return q;
      });
      const S = P.map((p) => { const k = persp ? persp / Math.max(0.1, persp - p[2]) : 1; return [ox + p[0] * ppu * k, oy - p[1] * ppu * k, p[2]]; });
      const fixed = typeof mat === 'string' ? MATS[mat].id : -1;
      const tri = (a, b, c, ua, va, ub, vb, uc, vc) => {
        const A = S[a]; const B = S[b]; const C = S[c];
        const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
        if (Math.abs(area) < 1e-6) return;
        const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - 0.5)); const x1 = Math.min(w - 1, Math.floor(Math.max(A[0], B[0], C[0]) - 0.5 + 1e-3));
        const y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - 0.5)); const y1 = Math.min(h - 1, Math.floor(Math.max(A[1], B[1], C[1]) - 0.5 + 1e-3));
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const px = x + 0.5; const py = y + 0.5;
            const wc = ((B[0] - A[0]) * (py - A[1]) - (B[1] - A[1]) * (px - A[0])) / area;
            const wb = ((px - A[0]) * (C[1] - A[1]) - (py - A[1]) * (C[0] - A[0])) / area;
            const wa = 1 - wb - wc;
            if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue;
            const z = A[2] * wa + B[2] * wb + C[2] * wc;
            const k = y * w + x;
            if (z <= this.z[k]) continue;
            const u = ua * wa + ub * wb + uc * wc; const v = va * wa + vb * wb + vc * wc;
            let id = fixed;
            let p = null;
            if (id < 0 || tone) p = [L[a][0] * wa + L[b][0] * wb + L[c][0] * wc, L[a][1] * wa + L[b][1] * wb + L[c][1] * wc, L[a][2] * wa + L[b][2] * wb + L[c][2] * wc];
            if (id < 0) { const nm = mat(p, u, v, seed); if (!nm) continue; id = MATS[nm].id; } // sem material = buraco (rasgões)
            let nx = N[a][0] * wa + N[b][0] * wb + N[c][0] * wc; let ny = N[a][1] * wa + N[b][1] * wb + N[c][1] * wc; let nz = N[a][2] * wa + N[b][2] * wb + N[c][2] * wc;
            if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
            this.z[k] = z; this.nx[k] = nx; this.ny[k] = ny; this.nz[k] = nz; this.m[k] = id;
            this.t[k] = tone ? tone(p, u, v, seed) : 0;
          }
        }
      };
      for (let i = 0; i < nu; i++) {
        for (let j = 0; j < nv; j++) {
          const a = i * cols + j; const b = a + 1; const c = a + cols; const d = c + 1;
          const u0 = i / nu; const u1 = (i + 1) / nu; const v0 = j / nv; const v1 = (j + 1) / nv;
          tri(a, b, c, u0, v0, u0, v1, u1, v0);
          tri(b, d, c, u0, v1, u1, v1, u1, v0);
        }
      }
      return this;
    }

    /** Cápsula de a até b, com raios diferentes nas pontas. */
    cap(a, b, ra, rb, mat, tone, sq = 1) {
      const d = norm(sub(b, a));
      const s = norm(cross(d, Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])); const t = cross(d, s);
      const L = len(sub(b, a));
      const small = Math.max(ra, rb) * this.ppu < 2;
      const nv = small ? 6 : 12; const nu = small ? 4 : 10;
      // comprimento percorrido: meia esfera, cilindro, meia esfera
      return this.surf(nu, nv, (u, v) => {
        let r; let q; const e = 0.22;
        if (u < e) { const k = (1 - u / e) * Math.PI / 2; r = ra * Math.cos(k); q = -ra * Math.sin(k); }
        else if (u > 1 - e) { const k = ((u - 1 + e) / e) * Math.PI / 2; r = rb * Math.cos(k); q = L + rb * Math.sin(k); }
        else { const k = (u - e) / (1 - 2 * e); r = ra + (rb - ra) * k; q = L * k; }
        const c = Math.cos(v * Math.PI * 2) * r * sq; const g = Math.sin(v * Math.PI * 2) * r;
        return [a[0] + d[0] * q + s[0] * c + t[0] * g, a[1] + d[1] * q + s[1] * c + t[1] * g, a[2] + d[2] * q + s[2] * c + t[2] * g];
      }, mat, tone);
    }

    ell(c, r, mat, tone, rot) {
      const n = Math.max(...r) * this.ppu < 4 ? 6 : 14;
      return this.surf(n, n + 2, (u, v) => {
        const a = (u - 0.5) * Math.PI; const b = v * Math.PI * 2;
        let p = [Math.cos(a) * Math.cos(b) * r[0], Math.sin(a) * r[1], Math.cos(a) * Math.sin(b) * r[2]];
        if (rot) p = rot(p);
        return add(c, p);
      }, mat, tone);
    }

    /**
     * Manto: secções [centro, rx, rz] de cima para baixo, com pregas.
     * folds = nº de pregas, amp = profundidade (cresce para baixo), phase = roda-as.
     */
    robe(sec, mat, o = {}) {
      const { folds = 9, amp = 0.12, phase = 0, tone, nu = 14, nv = 48, open = 0 } = o;
      return this.surf(nu, nv, (u, v) => {
        const k = u * (sec.length - 1); const i = Math.min(sec.length - 2, k | 0); let f = k - i;
        f = f * f * (3 - 2 * f) * 0.5 + f * 0.5;
        const [a, ax, az] = sec[i]; const [b, bx, bz] = sec[i + 1];
        const c = mix(a, b, f);
        const th = open ? Math.PI * (0.5 + open / 2) + v * Math.PI * (2 - open) : v * Math.PI * 2;
        const w = 1 + amp * u * (Math.sin(th * folds + phase + u * 1.6) * 0.65 + Math.sin(th * (folds * 1.7) + phase * 2.1) * 0.35);
        return [c[0] + Math.cos(th) * (ax + (bx - ax) * f) * w, c[1], c[2] + Math.sin(th) * (az + (bz - az) * f) * w];
      }, mat, tone);
    }

    box(c, s, mat, rot, tone) {
      const q = (p) => add(c, rot ? rot(p) : p);
      const [x, y, z] = [s[0] / 2, s[1] / 2, s[2] / 2];
      const face = (o, a, b) => this.surf(1, 1, (u, v) => q([o[0] + a[0] * (u * 2 - 1) + b[0] * (v * 2 - 1), o[1] + a[1] * (u * 2 - 1) + b[1] * (v * 2 - 1), o[2] + a[2] * (u * 2 - 1) + b[2] * (v * 2 - 1)]), mat, tone);
      face([0, 0, z], [x, 0, 0], [0, y, 0]); face([0, 0, -z], [x, 0, 0], [0, y, 0]);
      face([x, 0, 0], [0, y, 0], [0, 0, z]); face([-x, 0, 0], [0, y, 0], [0, 0, z]);
      face([0, y, 0], [x, 0, 0], [0, 0, z]); face([0, -y, 0], [x, 0, 0], [0, 0, z]);
      return this;
    }

    /** Linha quebrada grossa (cordas, tripas, pingos). */
    rope(pts, r, mat, tone) { for (let i = 1; i < pts.length; i++) this.cap(pts[i - 1], pts[i], r, r, mat, tone); return this; }

    /** Ilumina e devolve um canvas. */
    done() {
      const { w, h, z, m, real } = this;
      const cv = R.canvas(w, h); const cx = cv.getContext('2d'); const im = cx.createImageData(w, h); const D = im.data;
      const [lx, ly, lz] = this.lamp; const [rx, ry, rz] = this.rim;
      const hv = norm([lx, ly, lz + 1]);
      const e = 5 / this.ppu; // salto de profundidade que conta como contorno interior
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const k = y * w + x; const o = k * 4;
          if (m[k] === 255) {
            if (real) continue;
            // contorno de 1 pixel por fora
            if ((x > 0 && m[k - 1] !== 255) || (x < w - 1 && m[k + 1] !== 255) || (y > 0 && m[k - w] !== 255) || (y < h - 1 && m[k + w] !== 255)) {
              const nb = [k - 1, k + 1, k - w, k + w].some((q) => m[q] !== undefined && m[q] !== 255 && LIST[m[q]].emi);
              if (!nb) { D[o] = 6; D[o + 1] = 3; D[o + 2] = 8; D[o + 3] = 255; }
            }
            continue;
          }
          const M = LIST[m[k]];
          let c;
          if (M.emi) c = M.ramp[0];
          else {
            const nx = this.nx[k]; const ny = this.ny[k]; const nz = this.nz[k];
            const dif = Math.max(0, nx * lx + ny * ly + nz * lz);
            const sp = M.gloss ? Math.max(0, nx * hv[0] + ny * hv[1] + nz * hv[2]) ** 22 * M.gloss : 0;
            // oclusão: vizinhos que estão bem à frente fazem sombra
            let occ = 0;
            for (const [dx, dy, g] of [[-2, -3, 1], [0, -4, 1], [3, -2, 0.7], [-4, 0, 0.6], [2, 3, 0.4], [-1, -7, 0.7]]) {
              const s = real ? Math.round(this.ppu / 90) || 1 : 1;
              const X = x + dx * s; const Y = y + dy * s;
              if (X >= 0 && Y >= 0 && X < w && Y < h) { const dz = z[Y * w + X] - z[k]; if (dz > e * 0.4) occ += g * clamp(dz / (e * 3), 0, 1); }
            }
            if (real) {
              let v = 1.4 + dif * 2.9 + (ny * 0.5 + 0.5) * 0.8 + sp * 1.5 - occ * 0.4 + this.t[k];
              v = clamp(v, 0, 4.99);
              const i = v | 0; const f = v - i;
              c = mix(M.ramp[i], M.ramp[Math.min(5, i + 1)], f);
            } else {
              const rim = Math.max(0, nx * rx + ny * ry + nz * rz) ** 2.2 * 2.6;
              let v = 0.45 + dif * 3.7 + rim * 0.75 + sp * 3 - occ * 0.75 + this.t[k];
              // linha escura onde uma forma passa à frente de outra
              const back = Math.max(x > 0 && m[k - 1] !== 255 ? z[k - 1] : -9, x < w - 1 && m[k + 1] !== 255 ? z[k + 1] : -9, y > 0 && m[k - w] !== 255 ? z[k - w] : -9);
              if (back - z[k] > e) v -= 1.7;
              v = clamp(v + (bayer(x, y) - 0.5) * 0.8, 0, 5);
              c = M.ramp[Math.round(v)];
              if (rim > 0.9 && dif < 0.45 && v < 4) c = mix(c, [150, 28, 30], 0.35); // recorte avermelhado
            }
          }
          D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255;
        }
      }
      if (real) this.soften(D);
      cx.putImageData(im, 0, 0);
      return cv;
    }

    /** Mundo real: contornos suaves (antialias) e cor estendida para fora da silhueta. */
    soften(D) {
      const { w, h, m } = this;
      const src = new Uint8ClampedArray(D);
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const k = y * w + x; let r = 0; let g = 0; let b = 0; let n = 0;
          for (const q of [k - 1, k + 1, k - w, k + w, k]) if (m[q] !== 255) { const f = q === k ? 4 : 1; r += src[q * 4] * f; g += src[q * 4 + 1] * f; b += src[q * 4 + 2] * f; n += f; }
          if (!n) continue;
          D[k * 4] = r / n; D[k * 4 + 1] = g / n; D[k * 4 + 2] = b / n;
          let cov = 0;
          for (const q of [k - 1, k + 1, k - w, k + w]) if (m[q] !== 255) cov++;
          D[k * 4 + 3] = m[k] !== 255 ? 135 + cov * 30 : cov * 34;
        }
      }
    }
  }
  R.Sculpt = Sculpt;

  /** Joelho ou cotovelo: ponto intermédio de dois ossos entre a e b, dobrado para o lado de pole. */
  R.ik = (a, b, l1, l2, pole) => {
    let d = sub(b, a); let L = len(d);
    const max = (l1 + l2) * 0.999;
    if (L > max) { d = mul(d, max / L); L = max; b = add(a, d); }
    const q = clamp((l1 * l1 - l2 * l2 + L * L) / (2 * L), -l1, l1);
    const hgt = Math.sqrt(Math.max(0, l1 * l1 - q * q));
    const dn = norm(d); const p = norm(sub(pole, mul(dn, dot(pole, dn))));
    return [add(a, add(mul(dn, q), mul(p, hgt))), b];
  };

  /** Mancha de sangue: troca o material onde o ruído passa do limite. */
  R.stain = (base, amt, seed = 0, stainMat = 'blood', f = 11) => (p, u, v) => (R.fbm(p[0] * f + seed * 7.3, p[1] * f * 0.55 + seed, p[2] * f, 3) < amt ? stainMat : typeof base === 'function' ? base(p, u, v) : base);
  R.wrinkle = (amt = 0.8, f = 22, seed = 0) => (p) => (noise(p[0] * f + seed, p[1] * f * 0.5, p[2] * f) - 0.5) * 2 * amt;
})(window.ROMARIA);
