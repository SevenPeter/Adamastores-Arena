// Gruta HD: os heróis, os monstros e os chefes pintados (living.js tem o cenário).
//
// Cada figura é um esqueleto com volumes: membros (limb), bolas (ball) e recortes (poly) com luz de cima, em
// 7 tons e pontilhado, a mesma linguagem do cenário. Os detalhes finos (caras, armas) são pixels postos à mão.
// Cada fotograma é pintado uma vez, quando é preciso, e fica guardado. Só há desenho: tamanhos de acerto e
// posições das armas são os de game.js.
//
// Coordenadas: 1 = um pixel da arte, y para baixo, a olhar para a direita. A origem é o ponto de apoio (os pés de
// quem anda, o centro de quem voa).
window.GRUTA_ACTORS = (() => {
  'use strict';

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const TAU = Math.PI * 2;

  // tinta da figura que se está a pintar: [cor, força] conforme a vida, ou o clarão branco
  let dye = null;
  const dyed = (c, keep) => (dye && !keep ? lerp3(c, dye[0], dye[1]) : c);
  const rampCache = new Map();
  /** 7 tons a partir de uma cor: sombras a fugir para o violeta, luzes para o amarelo claro. */
  function ramp(hex) {
    const key = hex + (dye ? dye.join() : '');
    let r = rampCache.get(key);
    if (r) return r;
    const c = dyed(rgb(hex));
    const dark = [24, 12, 46];
    const hi = [255, 246, 214];
    r = [lerp3(c, dark, 0.8), lerp3(c, dark, 0.58), lerp3(c, dark, 0.32), lerp3(c, dark, 0.1), lerp3(c, hi, 0.12), lerp3(c, hi, 0.36), lerp3(c, hi, 0.64)];
    rampCache.set(key, r);
    return r;
  }

  /** Tela pequena com origem em (ox, oy). S = escala, para pintar a mesma figura maior sem a esticar. */
  class Pix {
    constructor(w, h, ox, oy, S = 1) {
      Object.assign(this, { w: Math.ceil(w * S), h: Math.ceil(h * S), ox: Math.round(ox * S), oy: Math.round(oy * S), S });
      this.d = new Uint8ClampedArray(this.w * this.h * 4);
    }
    raw(X, Y, c, a = 255) {
      if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return;
      const q = (Y * this.w + X) * 4;
      if (a < 255 && this.d[q + 3]) c = lerp3([this.d[q], this.d[q + 1], this.d[q + 2]], c, a / 255);
      this.d[q] = c[0]; this.d[q + 1] = c[1]; this.d[q + 2] = c[2];
      this.d[q + 3] = Math.max(this.d[q + 3], a);
    }
    tone(X, Y, r, v, a) {
      const b = (BAYER[((Y & 3) << 2) | (X & 3)] + 0.5) / 16 - 0.5;
      this.raw(X, Y, r[clamp(Math.round(v * 6 + b * 0.7), 0, 6)], a);
    }
    /** Um pixel à mão. keep = não muda de cor com a vida (olhos, dentes). */
    dot(x, y, hex, keep = true) {
      const c = dyed(rgb(hex), keep && !(dye && dye[2]));
      const s = Math.max(1, Math.round(this.S));
      const X = Math.round(x * this.S) + this.ox;
      const Y = Math.round(y * this.S) + this.oy;
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) this.raw(X + i, Y + j, c);
    }
    line(x0, y0, x1, y1, hex, keep) {
      const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.01) || 1;
      for (let i = 0; i <= n; i++) this.dot(Math.round((x0 + ((x1 - x0) * i) / n) * this.S) / this.S, Math.round((y0 + ((y1 - y0) * i) / n) * this.S) / this.S, hex, keep);
    }
    rows(x, y, rows, pal, keep = true) {
      rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) this.dot(x + i, y + j, pal[ch], keep); }));
    }
    each(x0, y0, x1, y1, f) {
      const S = this.S;
      for (let Y = Math.max(0, Math.floor(y0 * S) + this.oy); Y <= Math.min(this.h - 1, Math.ceil(y1 * S) + this.oy); Y++) {
        for (let X = Math.max(0, Math.floor(x0 * S) + this.ox); X <= Math.min(this.w - 1, Math.ceil(x1 * S) + this.ox); X++) f((X - this.ox) / S, (Y - this.oy) / S, X, Y);
      }
    }
    /** Membro: cadeia de pontos [x, y, raio] com volume. o: { b: brilho a mais, tex(x, y, k): variação, a: alfa } */
    limb(pts, hex, o = {}) {
      const r = ramp(hex);
      let x0 = 99; let y0 = 99; let x1 = -99; let y1 = -99;
      for (const [x, y, q] of pts) { x0 = Math.min(x0, x - q); x1 = Math.max(x1, x + q); y0 = Math.min(y0, y - q); y1 = Math.max(y1, y + q); }
      this.each(x0 - 1, y0 - 1, x1 + 1, y1 + 1, (x, y, X, Y) => {
        let best = 9;
        let nx = 0; let ny = 0; let along = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, ay, ar] = pts[i];
          const [bx, by, br] = pts[i + 1];
          const dx = bx - ax; const dy = by - ay;
          const k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
          const rad = ar + (br - ar) * k;
          const ex = x - ax - dx * k; const ey = y - ay - dy * k;
          const d = Math.hypot(ex, ey) / rad;
          if (d < best) { best = d; nx = ex / rad; ny = ey / rad; along = i + k; }
        }
        if (best > 1) return;
        const nz = Math.sqrt(1 - best * best);
        let v = 0.36 - ny * 0.42 + nx * 0.1 + nz * 0.2 + (o.b || 0);
        if (o.tex) v += o.tex(x, y, along, nx, ny);
        this.tone(X, Y, r, v, o.a);
      });
    }
    ball(cx, cy, rx, ry, hex, o = {}) {
      const r = ramp(hex);
      const c = Math.cos(o.rot || 0); const s = Math.sin(o.rot || 0);
      const m = Math.max(rx, ry);
      this.each(cx - m - 1, cy - m - 1, cx + m + 1, cy + m + 1, (x, y, X, Y) => {
        const u = ((x - cx) * c + (y - cy) * s) / rx;
        const w = (-(x - cx) * s + (y - cy) * c) / ry;
        const d = u * u + w * w;
        if (d > 1) return;
        const nx = u * c - w * s; const ny = u * s + w * c;
        let v = 0.36 - ny * 0.42 + nx * 0.1 + Math.sqrt(1 - d) * 0.2 + (o.b || 0);
        if (o.tex) v += o.tex(x, y, u, w);
        this.tone(X, Y, r, v, o.a);
      });
    }
    /** Recorte: polígono cheio. f(x, y) dá o tom (0..1). */
    poly(pts, hex, f, a) {
      const r = ramp(hex);
      const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
      this.each(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y, X, Y) => {
        let ins = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i]; const [xj, yj] = pts[j];
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
        }
        if (ins) this.tone(X, Y, r, typeof f === 'function' ? f(x, y) : f, a);
      });
    }
    /** Copia a metade direita para a esquerda (figuras vistas de frente). */
    mirror() {
      for (let Y = 0; Y < this.h; Y++) {
        for (let X = this.ox + 1; X < this.w; X++) {
          const t = 2 * this.ox - X;
          if (t < 0) continue;
          const q = (Y * this.w + X) * 4; const p = (Y * this.w + t) * 4;
          for (let c = 0; c < 4; c++) this.d[p + c] = this.d[q + c];
        }
      }
    }
    done() {
      const c = document.createElement('canvas');
      c.width = this.w;
      c.height = this.h;
      const g = c.getContext('2d');
      g.putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
      return { c, w: this.w, h: this.h, ox: this.ox, oy: this.oy };
    }
  }

  /** Cotovelo ou joelho entre a e b, com dois ossos de comprimento l. side = para que lado dobra. */
  function joint(ax, ay, bx, by, l, side) {
    const dx = bx - ax; const dy = by - ay;
    const d = Math.min(Math.hypot(dx, dy), l * 1.98) || 0.01;
    const h = Math.sqrt(Math.max(0, l * l - (d * d) / 4));
    return [ax + dx / 2 + (dy / d) * h * side, ay + dy / 2 - (dx / d) * h * side];
  }

  // ==================================================================== armas
  // Desenhadas para a direita; [0, 0] é a mão. O cano acaba onde game.js faz sair o tiro.
  const GUNS = {
    blaster: { at: [-2, -2], long: false, rows: ['..WcWWWc.', 'dMMMcMMCC', 'dDD.d....', '.D.......'], pal: { W: '#cbd5e1', M: '#64748b', d: '#1e293b', D: '#334155', c: '#38bdf8', C: '#a5f3fc' } },
    shotgun: { at: [-5, -2], long: true, rows: ['...dMWWWWWWWc', 'bBBdMMMMMMMMd', 'bBb.bBBBb....', 'bb...........'], pal: { W: '#cbd5e1', M: '#475569', d: '#0f172a', c: '#94a3b8', B: '#b45309', b: '#713f12' } },
    boomerang: { at: [-1, -4], long: false, rows: ['...yO', '..yOo', '.yOo.', 'yOo..', 'yOo..', '.yOo.', '..yOo', '...yo'], pal: { y: '#fde68a', O: '#f59e0b', o: '#92400e' } },
    laser: { at: [-3, -2], long: true, rows: ['..vVVVvp..', 'dvVpVVVVPw', 'dDvvvvvvp.', '.D..D.....'], pal: { V: '#a78bfa', v: '#6d28d9', p: '#f0abfc', P: '#f5d0fe', w: '#ffffff', d: '#2e1065', D: '#4c1d95' } },
    missile: { at: [-6, -3], long: true, rows: ['.gGGGGGGGGGgr', 'dgLGGGGGGGgRr', 'dDgggggggggDr', '....d..d.....', '....d..d.....'], pal: { G: '#65a30d', L: '#d9f99d', g: '#3f6212', D: '#1a2e05', d: '#1e293b', R: '#fca5a5', r: '#ef4444' } },
  };
  /** turn: 0 = para a direita, 1 = para cima, 2 = para trás, 3 = para baixo. */
  function gun(p, id, x, y, turn) {
    const g = GUNS[id];
    x = Math.round(x); y = Math.round(y);
    g.rows.forEach((r, j) => [...r].forEach((ch, i) => {
      if (!g.pal[ch]) return;
      const a = g.at[0] + i; const b = g.at[1] + j;
      const [dx, dy] = turn === 0 ? [a, b] : turn === 1 ? [b, -a] : turn === 2 ? [-a, b] : [-b, a];
      p.dot(x + dx, y + dy, g.pal[ch]);
    }));
  }

  // ==================================================================== heróis
  // Cabeças a olhar para a direita. s pele, S pele à luz, d pele à sombra, h cabelo, H cabelo à luz, k olho, w branco.
  const SKIN = { s: '#d99a6c', S: '#f3c396', d: '#9c5f45', k: '#1c1220', w: '#fdf6ec', m: '#8c3f3a' };
  const LOOKS = {
    pedro: { // camisa azul, gravata e óculos
      head: ['..HHHh..', '.hHHHHhh', '.hhhhhSh', '.hhsSSSS', '.hdkkskk', '.hskwkkw', '..dsSSSS', '..dbbmb.', '...bbb..'],
      pal: { ...SKIN, h: '#3b2417', H: '#6b4429', b: '#7a4a33', k: '#152238', w: '#bfe6ff' },
      top: '#3a86d8', sleeve: '#3a86d8', legs: '#39415f', shoe: '#5b3420', skin: '#d99a6c', id: 'pedro',
    },
    filipe: { // ciclista: capacete, óculos escuros, licra e pernas à mostra
      head: ['..OOOoo.', '.OYOkOOo', 'oOkOOkOO', '.oooooo.', '.hdsSSS.', '.hskkkkc', '..dsSSS.', '..dsssm.', '...dbb..'],
      pal: { ...SKIN, O: '#ff8a1c', o: '#b4480a', Y: '#ffd08a', h: '#2a1a12', c: '#67e8f9', k: '#10131f', b: '#6b4632' },
      top: '#f5821f', sleeve: '#f5821f', legs: '#20222e', shoe: '#e8edf2', skin: '#d6966a', shorts: true, id: 'filipe',
    },
    fabian: { // surfista: cabelo louro comprido, tronco nu, calções de praia, descalço
      head: ['..YHHy..', '.yHHHHy.', 'yyYHYsSy', 'yyysSSSS', 'yydskSk.', '.yysSSSS', 'yyydssm.', 'yy.dss..', 'y..dd...'],
      pal: { ...SKIN, s: '#c98350', S: '#eab07c', d: '#8a4c30', y: '#c98a2b', Y: '#f3c655', H: '#ffe9a3' },
      top: '#c98350', sleeve: '#c98350', legs: '#16b3cf', shoe: '#b87242', skin: '#c98350', shorts: true, bare: true, id: 'fabian',
    },
    pires: { // juiz: peruca de caracóis, toga e peitilho branco
      head: ['..WWWw..', '.wWWWWWw', 'WwWwWsSw', 'wWwsSSSS', 'WwdkkSkk', 'wWdsSSSS', 'WwwdsSs.', 'wWwdsm..', 'Ww.ddd..'],
      pal: { ...SKIN, W: '#f4f3ff', w: '#a9a6cf', k: '#2a1a2c' },
      top: '#5b3a94', sleeve: '#5b3a94', legs: '#2a2140', shoe: '#17121f', skin: '#dba27a', robe: true, id: 'pires',
    },
    tiago: { // treinador dos bichos: cabelo despenteado, barba farta, casaco verde e calças de ganga
      head: ['.H.HHh..', '.hHHHHHh', 'hhHhHhSh', '.hhsSSSS', '.hdskSk.', '.hbsSSSS', '.bbBBBBb', '.bBBmmB.', '.bbBBBBb', '..bBBBb.', '...bbb..'],
      pal: { ...SKIN, h: '#2b1a10', H: '#5c3a22', b: '#4a2816', B: '#8a5230', m: '#5e211d' },
      top: '#2f9e4e', sleeve: '#2f9e4e', legs: '#41639a', shoe: '#e7e5e4', skin: '#d39468', id: 'tiago',
    },
  };

  /**
   * Um herói. o: { act: 'idle'|'walk'|'jump'|'fall'|'dash', f: fotograma, aim: null|'side'|'up'|'down', gun, off, ready }
   */
  function person(look, o) {
    const p = new Pix(52, 48, 24, 40);
    const L = LOOKS[look];
    const a = (o.f / 8) * TAU;
    const walk = o.act === 'walk';
    const air = o.act === 'jump' || o.act === 'fall';
    const dash = o.act === 'dash';
    const breath = o.act === 'idle' && o.f > 3 ? 0.5 : 0;
    const lean = dash ? 4 : walk ? 1 : 0;
    const bob = walk ? Math.abs(Math.sin(a)) * 0.9 - 0.4 : 0;
    const hip = [dash ? -1 : 0, -11.6 - bob + (dash ? 2 : 0) + (air ? -1 : 0)];
    const chest = [hip[0] + lean * 0.7 + 0.4, hip[1] - 6.6 + breath + (dash ? 0.8 : 0)];
    const neck = [chest[0] + lean * 0.3 + 0.3, chest[1] - 2.2];

    const foot = (ph) => {
      if (walk) { const q = a + ph; return [Math.cos(q) * 4.8, -1.4 - Math.max(0, -Math.sin(q)) * 3.2, -Math.sin(q) > 0.2 ? 1 : 0]; }
      if (dash) return ph ? [-8.5, -4.4, 1] : [6.5, -3, 0];
      if (o.act === 'jump') return ph ? [-3.5, -3.6, 1] : [3, -6, 1];
      if (o.act === 'fall') return ph ? [-3, -3, 1] : [2.8, -2.4, 0];
      return ph ? [-2.4, -1.4, 0] : [2, -1.4, 0];
    };
    const leg = (ph, b) => {
      const [fx, fy, up] = foot(ph);
      const hx = hip[0] + (ph ? -0.7 : 0.6);
      const [kx, ky] = joint(hx, hip[1], fx, fy, 5.5, 1);
      if (L.shorts) {
        p.limb([[kx, ky, 1.35], [fx, fy, 1]], L.skin, { b });
        p.limb([[hx, hip[1], 2.1], [kx * 0.8 + hx * 0.2, ky * 0.8 + hip[1] * 0.2, 1.8]], L.legs, { b });
      } else p.limb([[hx, hip[1], 2.1], [kx, ky, 1.7], [fx, fy, 1.35]], L.legs, { b });
      p.limb([[fx - 0.6, fy + 0.7, 1], [fx + (up ? 1.4 : 2.2), fy + (up ? 1.6 : 0.8), 0.9]], L.shoe, { b: b + 0.05 });
    };

    // mãos: onde a arma está
    const sway = walk ? Math.sin(a) * 0.8 : 0;
    const aim = o.aim;
    const held = o.gun && o.ready !== false;
    const dx = chest[0] - 0.4; // a inclinação do corpo leva a arma atrás, menos a apontar
    let hand = aim === 'side' ? [6, -15] : aim === 'up' ? [6, -21] : aim === 'down' ? [3.5, -11] : [4.4 + dx + sway * 0.5, -13.2 + breath - bob + (dash ? 2 : 0)];
    if (air && !aim) hand = [5, -15.5];
    if (!held && !aim) hand = [2 + sway * 3 + dx, -11.4 - bob];
    const long = o.gun && GUNS[o.gun].long && held;
    let hand2 = long ? (aim === 'up' ? [6, -24] : aim === 'down' ? [3, -9] : [hand[0] + 3, hand[1]]) : [-2.2 - sway * 3 + dx, -11.4 - bob];
    if (air && !long) hand2 = [-4.5, -20];
    if (dash && !long) hand2 = [-5, -13];
    if (o.off) hand2 = aim ? [-5.4, -15] : [-3.4, -12.6];
    const arm = (sx, to, b, side) => {
      const s = [chest[0] + sx, chest[1] + 0.2];
      const [ex, ey] = joint(s[0], s[1], to[0], to[1], 4.3, side);
      if (L.robe) p.limb([[s[0], s[1], 1.9], [ex, ey, 2], [to[0] * 0.8 + ex * 0.2, to[1] * 0.8 + ey * 0.2, 2.1]], L.sleeve, { b });
      else if (L.bare || L.shorts) {
        p.limb([[ex, ey, 1.15], [to[0], to[1], 1]], L.skin, { b });
        p.limb([[s[0], s[1], 1.7], [ex, ey, 1.3]], L.sleeve, { b });
      } else p.limb([[s[0], s[1], 1.7], [ex, ey, 1.35], [to[0], to[1], 1.1]], L.sleeve, { b });
      p.ball(to[0], to[1], 1.15, 1.15, L.skin, { b: b + 0.12 });
    };

    // de trás para a frente
    if (o.off) gun(p, o.off, hand2[0], hand2[1], 2);
    if (!long) arm(-0.9, hand2, -0.16, o.off ? 1 : -1);
    leg(Math.PI, -0.17);
    if (!L.robe) leg(0, 0);
    if (L.robe) {
      leg(0, -0.05);
      const s1 = walk ? Math.cos(a) * 1.6 : dash ? -3 : 0;
      const hem = air ? -4.5 : -2.6;
      const back = dash ? -9 : -4.2 + Math.min(0, s1);
      p.poly([[chest[0] - 2.6, chest[1] - 1.5], [chest[0] + 2.8, chest[1] - 1.5], [hip[0] + 3, hip[1]], [4.4 + Math.max(0, s1), hem], [0.4, hem + 0.8], [back, hem - (dash ? 2 : 0)], [hip[0] - 2.8, hip[1]]], L.top,
        (x, y) => 0.5 - (x < hip[0] - 1 ? 0.2 : 0) + Math.sin(x * 1.7 + y * 0.12 + s1) * 0.17 - (y - chest[1]) * 0.012);
    } else {
      p.limb([[chest[0], chest[1], 3], [hip[0] + 0.1, hip[1] - 2.4, 2.35], [hip[0], hip[1], 2.3]], L.top, L.bare ? { tex: (x, y) => (Math.abs(y - chest[1] - 1.8) < 0.5 ? -0.13 : 0) + (Math.abs(x - chest[0] - 0.8) < 0.5 && y > chest[1] ? -0.1 : 0) } : {});
      p.limb([[hip[0] - 0.2, hip[1] + 0.1, 2.3], [hip[0] + 0.2, hip[1] + 0.5, 2.3]], L.legs, {});
    }
    // roupa
    const cx = Math.round(chest[0]); const cy = Math.round(chest[1]); const hx = Math.round(hip[0]); const hy = Math.round(hip[1]);
    if (L.id === 'pedro') {
      for (let i = -2; i <= 2; i++) p.dot(hx + i, hy - 1, i === 1 ? '#fcd34d' : '#2b1a12');
      p.dot(cx + 1, cy - 2, '#e8f2ff'); p.dot(cx + 3, cy - 2, '#e8f2ff');
      const fl = walk || dash || air ? 1 : 0;
      [[2, -2, '#ffe14d'], [2, -1, '#f2b417'], [2, 0, '#ffe14d'], [2 - fl, 1, '#f2b417'], [2 - fl, 2, '#ffe14d'], [1 - fl, 3, '#f2b417']].forEach(([x, y, c]) => p.dot(cx + x, cy + y, c));
    } else if (L.id === 'filipe') {
      for (let i = -3; i <= 3; i++) p.dot(cx + i, cy + 1, i & 1 ? '#fff7ed' : '#fde7cf');
      for (let i = -2; i <= 2; i++) p.dot(cx + i, cy + 2, '#1f2433');
      p.dot(cx + 1, cy - 1, '#ffd9a8'); p.dot(cx + 1, cy, '#7c2d12');
    } else if (L.id === 'fabian') {
      p.dot(cx + 1, cy - 2, '#fef3c7'); p.dot(cx + 2, cy - 1, '#fef3c7'); p.dot(cx + 2, cy, '#e05252');
      for (let i = -2; i <= 2; i++) p.dot(hx + i, hy - 1, '#d9fbff');
      p.dot(hx + 1, hy + 2, '#fef08a'); p.dot(hx - 1, hy + 1, '#fef08a');
    } else if (L.id === 'pires') {
      [[1, -2, '#ffffff'], [2, -2, '#ffffff'], [1, -1, '#d8d6ef'], [2, -1, '#ffffff'], [2, 0, '#d8d6ef'], [1, 1, '#ffffff'], [2, 1, '#ffffff'], [2, 2, '#c3c0e2']].forEach(([x, y, c]) => p.dot(cx + x, cy + y, c));
      for (let y = 3; y < 13; y += 1) p.dot(Math.round(cx + 2 + y * 0.12), cy + y, y & 1 ? '#c9a227' : '#8a6a14');
    } else if (L.id === 'tiago') {
      for (let y = -2; y < 6; y++) p.dot(cx + 2, cy + y, y & 1 ? '#d6d3d1' : '#a8a29e');
      p.dot(cx + 1, cy + 1, '#facc15'); p.dot(cx, cy - 1, '#dcfce7'); p.dot(cx - 1, cy, '#dcfce7');
      for (let i = -2; i <= 2; i++) p.dot(hx + i, hy, '#14532d');
    }
    // cabeça
    p.limb([[neck[0], neck[1] + 1, 1.3], [neck[0] + 0.4, neck[1] - 0.6, 1.2]], L.skin, { b: -0.2 });
    p.rows(Math.round(neck[0]) - 4, Math.round(neck[1]) - 9, L.head, L.pal);
    if (L.id === 'fabian' && (walk || dash || air)) { // o cabelo voa
      const y = Math.round(neck[1]) - 4;
      p.dot(Math.round(neck[0]) - 5, y, '#f3c655'); p.dot(Math.round(neck[0]) - 6, y + (o.f & 1), '#c98a2b');
      if (dash) { p.dot(Math.round(neck[0]) - 7, y, '#f3c655'); p.dot(Math.round(neck[0]) - 8, y - 1, '#c98a2b'); }
    }
    // arma e braço da frente
    if (long) arm(-0.5, hand2, -0.14, -1);
    if (held) gun(p, o.gun, hand[0], hand[1], aim === 'up' ? 1 : aim === 'down' ? 3 : 0);
    arm(0.1, hand, 0.05, aim === 'up' ? 1 : -1);
    return p.done();
  }

  // ==================================================================== monstros
  const EYE = (p, x, y, c = '#ffe45c') => { p.dot(x, y, c); };

  /** Asa de membrana, à direita (depois espelha-se): ombro s, abertura w (-1 em baixo, 1 em cima), envergadura n. */
  function wing(p, s, w, n, skin, bone, edge) {
    const at = (o, ang, l) => [o[0] + Math.cos(ang) * l, o[1] - Math.sin(ang) * l];
    const wrist = at(s, 0.75 + w * 0.5, n * 0.42);
    const t1 = at(wrist, 0.1 + w * 0.75, n * 0.68);
    const t2 = at(wrist, -0.55 + w * 0.6, n * 0.6);
    const t3 = at(wrist, -1.25 + w * 0.4, n * 0.5);
    const root = [s[0] - 1, s[1] + n * 0.3];
    const dip = (a, b, k) => [(a[0] + b[0]) / 2 + (wrist[0] - (a[0] + b[0]) / 2) * k, (a[1] + b[1]) / 2 + (wrist[1] - (a[1] + b[1]) / 2) * k];
    const pts = [s, wrist, t1, dip(t1, t2, 0.28), t2, dip(t2, t3, 0.28), t3, dip(t3, root, 0.2), root];
    p.poly(pts, skin, (x, y) => {
      const d = Math.hypot(x - wrist[0], y - wrist[1]) / n;
      return 0.2 + d * 0.55 + Math.sin(Math.atan2(y - wrist[1], x - wrist[0]) * 9) * 0.07;
    });
    for (const t of [t3, t2, t1]) p.line(wrist[0], wrist[1], t[0], t[1], bone, false);
    p.limb([[s[0], s[1], n * 0.06 + 0.4], [wrist[0], wrist[1], n * 0.035 + 0.4]], bone);
    p.dot(wrist[0], wrist[1] - 1, '#f8e7c0', false); // garra
    if (edge) for (const t of [t1, t2, t3]) p.dot(t[0], t[1], edge, false);
  }

  const F8 = (f) => Math.sin((f / 8) * TAU);

  const MOBS = {
    /** Trovejante: morcego de tempestade, com faíscas nas pontas das asas. */
    big(f, S) {
      const p = new Pix(45, 38, 22, 20, S);
      const w = F8(f);
      const y = -w * 1.2;
      wing(p, [2.5, y - 1], w, 15, '#6d3fd4', '#a68cf5', f & 1 ? '#a5f3fc' : '#38bdf8');
      p.limb([[1.6, y + 5, 0.9], [2.2, y + 7.5, 0.6]], '#3b2370');
      p.ball(0, y + 2, 4.3, 5.4, '#5a3aa8', { tex: (x, q) => (Math.sin(x * 2.4 + q * 3.1) > 0.35 ? 0.12 : -0.04) });
      p.ball(0, y - 2.6, 4.4, 3.8, '#6b48c2', { tex: (x, q) => (Math.sin(x * 3 + q * 2) > 0.5 ? 0.1 : 0) });
      p.poly([[1.4, y - 5], [4.6, y - 11], [4.8, y - 3]], '#8460de', (x) => 0.3 + x * 0.09);
      p.dot(3, y - 6, '#f0a6c8', false); p.dot(3, y - 7, '#f0a6c8', false);
      p.mirror();
      for (const s of [-1, 1]) {
        EYE(p, s * 2, Math.round(y - 3)); EYE(p, s * 2, Math.round(y - 4), '#fff7c2'); p.dot(s * 1, Math.round(y - 3), '#7a2d10');
        p.dot(s * 1, Math.round(y + 1), '#ffffff'); p.dot(s * 1, Math.round(y), '#2a0f2e');
      }
      p.dot(0, Math.round(y), '#2a0f2e'); p.dot(0, Math.round(y - 1), '#f0a6c8');
      return p.done();
    },
    /** Faísca: vespa elétrica de olhos grandes. */
    small(f, S) {
      const p = new Pix(25, 23, 12, 10, S);
      const w = f & 1 ? 1 : -1;
      for (const [a, l] of [[0.45 + w * 0.35, 8.5], [-0.15 + w * 0.3, 6.5]]) {
        const tx = 1.6 + Math.cos(a) * l; const ty = -1.5 - Math.sin(a) * l;
        p.limb([[1.6, -1.5, 0.6], [(tx + 1.6) / 2, (ty - 1.5) / 2 - 0.5, 1.7], [tx, ty, 1.1]], '#f0b8ff', { b: 0.16, a: 205 });
      }
      p.mirror();
      p.limb([[0, 2.5, 2.7], [0, 5.5, 2.2], [0, 8.6, 0.7]], '#ffc928', { tex: (x, y) => (Math.floor(y + 0.5) % 3 === 0 ? -0.5 : 0.04) });
      p.ball(0, 0, 2.9, 2.6, '#c98316', { tex: (x, y) => (Math.sin(x * 4 + y * 3) > 0.3 ? 0.14 : 0) });
      p.ball(0, -3.4, 3, 2.3, '#ffd23f');
      for (const s of [-1, 1]) {
        p.ball(s * 2, -3.6, 1.35, 1.6, '#7a1fa8', { b: 0.02 });
        p.dot(s * 2, -5, '#fbe4ff');
        p.dot(s * 1, -6, '#5a3208'); p.dot(s * 2, -7, '#5a3208'); p.dot(s * 3, -8, f & 2 ? '#ffffff' : '#ffe45c');
      }
      p.dot(0, 10, f & 1 ? '#ffffff' : '#67e8f9');
      return p.done();
    },
    /** Medusa: sino translúcido com o miolo aceso. f 8 = a carregar. */
    medusa(f, S) {
      const p = new Pix(31, 33, 15, 11, S);
      const lit = f >= 8;
      const k = F8(f % 8);
      const rx = 8.2 + k * 0.7; const ry = 7.6 - k * 0.8;
      for (let i = 0; i < 6; i++) { // tentáculos
        const x0 = (i - 2.5) * 2.5;
        const n = 11 + (i % 3) * 3;
        for (let j = 0; j < n; j++) {
          const x = x0 * (1 - j * 0.012) + Math.sin(j * 0.5 - (f % 8) * 0.785 + i * 1.3) * (0.4 + j * 0.13);
          p.dot(x, 2 + j, j > n - 3 ? (lit ? '#ffffff' : '#a7f3d0') : i % 2 ? '#1f9d7a' : '#46d6a4', false);
        }
      }
      for (const x of [-3, 0, 3]) p.limb([[x, 2, 1.3], [x + k, 6, 1.2], [x - k, 9, 0.6]], '#8df0cf', { a: 210, b: lit ? 0.3 : 0 });
      p.each(-rx - 1, -ry - 1, rx + 1, 3, (x, y, X, Y) => {
        const u = x / rx; const w = y / ry; const d = u * u + (y < 0 ? w * w : (y / 2.6) ** 2);
        if (d > 1) return;
        const rim = d > 0.72 ? 0.26 : 0;
        const rib = Math.abs(Math.sin(u * 7)) < 0.25 ? 0.1 : 0;
        p.tone(X, Y, ramp(lit ? '#9dffe0' : '#27b98d'), 0.3 + rim + rib - w * 0.24 + (lit ? 0.25 : 0) - (y > 0 ? 0.12 : 0), 236);
      });
      p.ball(0, -2, 3.4, 2.6, lit ? '#ffffff' : '#d8ffe9', { a: 150, b: 0.1 });
      for (const s of [-1, 1]) { p.dot(s * 3, -1, '#04231b'); p.dot(s * 3, 0, '#04231b'); p.dot(s * 4, -1, '#04231b'); p.dot(s * 4, 0, lit ? '#ffffff' : '#c6ffe6'); }
      p.dot(-4, -5, '#f0fff9'); p.dot(-3, -6, '#f0fff9'); p.dot(-5, -4, '#c9ffec');
      return p.done();
    },
    /** Banana Voadora: 0-7 com a banana, 8-15 só a casca. */
    banana(f, S) {
      const p = new Pix(43, 31, 21, 15, S);
      const w = F8(f % 8);
      const feather = (o) => { // asas de ave, com três filas de penas
        for (let i = 0; i < 7; i++) {
          const a = 0.15 + w * 0.75 - i * 0.2 + 0.35;
          const l = 13 - i * 1.25;
          p.limb([[3 + o, -2, 1.4], [3 + o + Math.cos(a) * l * 0.6, -2 - Math.sin(a) * l * 0.6 - 1, 1.5], [3 + o + Math.cos(a) * l, -2 - Math.sin(a) * l, 0.7]], i < 3 ? '#eef2f8' : '#c4d0e0', { b: 0.08 - i * 0.03 });
        }
      };
      feather(0);
      p.mirror();
      if (f < 8) {
        p.limb([[-2.5, -9, 1], [-1.6, -7, 2.2], [0, -2, 3.7], [2, 3, 3.6], [5.5, 7, 2.2], [7.5, 8.4, 0.9]], '#ffd42e', { tex: (x, y, k, nx) => (Math.abs(nx - 0.35) < 0.14 ? -0.16 : 0) + (nx < -0.5 ? 0.1 : 0) });
        p.dot(-3, -10, '#6b4a16', false); p.dot(-3, -11, '#6b4a16', false); p.dot(-2, -10, '#8d6620', false);
        p.dot(8, 9, '#4a2f10', false); p.dot(7, 9, '#4a2f10', false);
        p.dot(3, 5, '#a9751a', false); p.dot(1, -5, '#a9751a', false);
        for (const x of [-2, 1]) { p.dot(x, -3, '#fffdf0'); p.dot(x + 1, -3, '#1c1220'); p.dot(x, -4, '#5c3a0c'); p.dot(x + 1, -4, '#5c3a0c'); }
        for (let i = 0; i < 4; i++) p.dot(-1 + i, 0, i & 1 ? '#ffffff' : '#5c1a12');
        p.dot(0, 1, '#5c1a12'); p.dot(1, 1, '#5c1a12');
      } else {
        for (const [x, y, q] of [[-7.5, 6, -1], [7.5, 6, 1], [1, 9, 0]]) {
          p.limb([[q * 1, -3, 2.2], [q * 5, -1 + (q ? 0 : 4), 2.1], [x, y, 0.8]], '#f0bf24', { b: -0.04 });
          p.limb([[q * 1, -1, 1], [q * 4.6, 0.4 + (q ? 0 : 4), 1.1]], '#fff3c4', { b: 0.1 });
        }
        p.ball(0, -4, 3.6, 3.4, '#ffd42e');
        p.dot(0, -8, '#6b4a16', false); p.dot(0, -9, '#6b4a16', false);
        for (const s of [-1, 1]) { p.dot(s * 2, -4, '#1c1220'); p.dot(s * 2, -5, '#fffdf0'); p.dot(s * 1, -6, '#5c3a0c'); }
        p.dot(-1, -2, '#5c1a12'); p.dot(0, -2, '#5c1a12'); p.dot(1, -2, '#5c1a12');
      }
      return p.done();
    },
    /** Coco Martelo: um gorila feito de coco. 0-7 anda, 8 levanta os punhos, 9 bate no chão. */
    coco(f, S) {
      const p = new Pix(45, 38, 22, 34, S);
      const w = f < 8 ? F8(f) : 0;
      const up = f === 8; const slam = f === 9;
      const y = up ? -13 : slam ? -9.5 : -11.5 + Math.abs(w) * 0.6;
      const husk = { tex: (x, q) => (Math.sin(x * 2.6 + q * 0.9) + Math.sin(q * 2.2 - x * 1.1) > 0.8 ? 0.15 : -0.03) };
      for (const s of [-1, 1]) p.limb([[s * 3.5, y + 5, 2.6], [s * 4.5, -3 - Math.max(0, w * s) * 1.6, 1.9], [s * 5.6, -1.2 - Math.max(0, w * s) * 1.6, 1.4]], '#5d3517', { b: -0.08 });
      const armOf = (s, b) => {
        const h = up ? [s * 9.5, -27] : slam ? [s * 6 + 5, -3] : [s * 10.5 + w * 2.2 * s, -3.4 - Math.max(0, -w * s) * 2.4];
        const e = up ? [s * 13, -18] : slam ? [s * 10 + 2, -10] : [s * 12, -10.5];
        p.limb([[s * 6, y - 2, 3], [e[0], e[1], 2.5], [h[0], h[1], 2.4]], '#7a4720', { b, ...husk });
        p.ball(h[0], h[1], 3.7, 3.2, '#c99a62', { b });
        for (let i = -1; i < 2; i++) p.dot(h[0] + i * 2, h[1] + (up ? -2 : 1), '#7a5228', false);
      };
      if (!slam) armOf(-1, -0.05);
      p.ball(0, y, 9, 8.4, '#8a5226', husk);
      p.ball(0.5, y + 1.6, 6, 4.6, '#b98450', { b: -0.02 }); // cara
      const Y = Math.round(y);
      for (const s of [-1, 1]) {
        p.line(s * 1.4, Y - 1, s * 5, Y - 3, '#2c1508', false); p.line(s * 1.4, Y - 2, s * 5, Y - 4, '#4a260f', false);
        p.dot(s * 3, Y, '#ff4d3d'); p.dot(s * 2, Y, '#ffd0a0'); p.dot(s * 3, Y - 1, '#ff8a5c');
      }
      p.dot(-1, Y + 1, '#2c1508', false); p.dot(1, Y + 1, '#2c1508', false);
      const mouth = up || slam ? 3 : 2;
      for (let j = 0; j < mouth; j++) for (let x = -4; x <= 4; x++) p.dot(x, Y + 3 + j, '#2a0b0a');
      for (let x = -4; x <= 4; x += 2) p.dot(x, Y + 3, '#fff7e0');
      for (let x = -3; x <= 3; x += 2) p.dot(x, Y + 2 + mouth, '#fff7e0');
      for (let i = -3; i <= 3; i++) p.line(i * 1.2, y - 8, i * 2, y - 11 + Math.abs(i) * 0.6, i & 1 ? '#6b3d18' : '#a8703a', false); // tufo
      if (slam) armOf(-1, -0.02);
      armOf(1, 0.04);
      return p.done();
    },
    /** Gopher: toupeira de garras. 0-3 a escavar, 4-7 de boca aberta. */
    gopher(f, S = 1) {
      const p = new Pix(37, 31, 18, 15, S);
      const open = f > 3;
      const w = Math.sin((f % 4) * (TAU / 4));
      const fur = { tex: (x, y) => (Math.sin(x * 2.1 + y * 1.3) * Math.sin(y * 2.7 - x) > 0.25 ? 0.13 : -0.02) };
      const hx = 10.5; const hy = (open ? -6 : -1) + w;
      p.limb([[5, 5, 3], [9.5, 3, 2.6], [hx, hy, 2.4]], '#8a5a30', fur);
      for (let i = 0; i < 4; i++) { // garras
        const a = 0.55 + i * 0.42 + (open ? 0.1 : 0);
        p.limb([[hx + Math.cos(a) * 2, hy - Math.sin(a) * 2, 1.05], [hx + Math.cos(a) * 4.4, hy - Math.sin(a) * 4.6, 0.85], [hx + Math.cos(a + 0.25) * 6.6, hy - Math.sin(a + 0.25) * 6.8, 0.45]], '#e9e2d0', { b: 0.08 });
      }
      p.ball(5.6, -6.6, 2, 2.2, '#8a5a30'); p.ball(5.6, -6.3, 1, 1.2, '#e79aa0');
      p.mirror();
      p.ball(0, 0.5, 8.6, 8.2, '#a56e3a', fur);
      p.ball(0, 3.4, 5.6, 4.2, '#d9b083', { b: 0.04 });
      for (const s of [-1, 1]) {
        p.ball(s * 3.7, -2, 1.7, 1.5, '#2a1216', { b: -0.2 });
        p.dot(s * 4, -2, '#ff4637'); p.dot(s * 3, -2, '#ffb29a');
        p.line(s * 2, -3, s * 6, -5, '#4a2a12', false);
        for (let i = 0; i < 2; i++) p.line(s * 4, 2 + i, s * 9, 1 + i * 2, '#f3dfc0', false); // bigodes
      }
      p.ball(0, 0.6, 1.9, 1.3, '#ef7f94', { b: 0.08 });
      if (open) { p.ball(0, 5.6, 4.2, 3, '#4a0d18', { b: -0.24 }); p.ball(0, 7, 2.4, 1.3, '#d9546a'); }
      for (const s of [-1, 0]) { p.limb([[s * 1.6 + 0.8, 3.4, 0.8], [s * 1.6 + 0.8, 5.8, 0.7]], '#fff6dc', { b: 0.14 }); }
      return p.done();
    },
    /** Ptero-Cria: um pterodáctilo de penugem. */
    mini(f, S) {
      const p = new Pix(29, 21, 14, 9, S);
      const w = F8(f);
      wing(p, [1.6, -1], w, 9.5, '#7a45d8', '#b79cf7');
      p.mirror();
      p.ball(0, 1, 2.7, 3.2, '#ef7a24', { tex: (x, y) => (Math.sin(x * 3 + y * 4) > 0.2 ? 0.12 : 0) });
      p.ball(0, -2.6, 2.6, 2, '#ff9238');
      p.poly([[-0.9, -4], [0.9, -4], [0, -8.4]], '#e5484d', 0.6);
      p.limb([[0, -1.6, 1], [0, 2.4, 0.4]], '#ffd95a', { b: 0.05 });
      for (const s of [-1, 1]) { p.dot(s * 2, -3, '#a5f3fc'); p.dot(s * 1, 5, '#b45309', false); }
      return p.done();
    },
    /** Rastejante: cão de gruta a galope. */
    runner(f, S) {
      const p = new Pix(43, 26, 21, 23, S);
      const a = (f / 8) * TAU;
      const hop = Math.sin(a) * 1.1;
      const st = Math.cos(a); // esticado / encolhido
      const y = -9.4 - hop;
      const c = '#d9601e';
      const leg = (x, ph, front, b) => {
        const q = a + ph;
        const fx = x + Math.cos(q) * 5.2; const fy = -0.9 - Math.max(0, -Math.sin(q)) * 3.4;
        const [kx, ky] = joint(x, y + 1, fx, fy, 5, front ? -1 : 1);
        p.limb([[x, y + 1, front ? 2 : 2.7], [kx, ky, 1.25], [fx, fy, 0.8]], c, { b });
        p.limb([[fx, fy + 0.2, 0.75], [fx + 1.7, fy + 0.4, 0.65]], '#5c2410', { b });
      };
      p.limb([[-8, y - 0.5, 1.3], [-12, y - 3 - st, 0.9], [-15.5, y - 2 + st * 1.6, 0.5]], c, { b: -0.05 });
      leg(-5.6, 0.7, false, -0.17); leg(5.4, 3.6, true, -0.17);
      p.limb([[-6, y, 3.4], [0, y - 0.6 - st * 0.7, 2.9], [5.4, y - 0.2, 3.7]], c, { tex: (x, q, k, nx, ny) => (Math.sin(x * 1.5 + q * 0.5) > 0.72 && ny < 0.2 ? -0.24 : 0) + (ny > 0.55 ? 0.12 : 0) });
      for (let i = 0; i < 6; i++) { const x = -6 + i * 2.5; p.limb([[x, y - 2.6 - (i > 3 ? 1 : 0), 0.9], [x - 1.4, y - 5.6 - (i > 3 ? 1 : 0), 0.35]], '#5c2410'); } // crista
      p.limb([[6, y - 1.2, 3], [10, y - 4, 2.2]], c);
      const hy = y - 5;
      p.ball(11, hy, 3.3, 2.7, c);
      p.limb([[12, hy + 0.2, 1.8], [16.6, hy + 0.9, 1.15]], c, { b: 0.03 });
      p.limb([[11.6, hy + 2.2, 1], [15.6, hy + 3.6 + st * 0.4, 0.75]], '#a8431a'); // queixo
      p.poly([[8.4, hy - 1.4], [8, hy - 6.4], [11.4, hy - 2]], '#a8431a', 0.55);
      const Y = Math.round(hy);
      for (const x of [13, 15, 17]) p.dot(x, Y + 2, '#fff6dc');
      p.dot(14, Y + 3, '#8f1220'); p.dot(18, Y, '#2a0f0c'); p.dot(12, Y - 1, '#ffe45c'); p.dot(13, Y - 1, '#fff9d0'); p.dot(12, Y - 2, '#5c2410');
      leg(-5, 0, false, 0.02); leg(6, 2.9, true, 0.02);
      return p.done();
    },
    /** Lamborghini das Ptero-Crias, virado para a direita. f: 0-3 rodas a girar. Origem no chão, a meio. */
    lambo(f, S) {
      const p = new Pix(58, 20, 28, 18, S);
      const c = '#ffc414';
      // cabine em cunha, com as crias lá dentro
      p.poly([[-15, -10], [-7, -16.4], [3, -16.4], [15, -9]], '#c98a06', (x) => 0.5 + x * 0.008);
      p.poly([[-5.6, -10], [-5.6, -15], [2.4, -15], [11.6, -9.4]], '#24506e', (x, y) => ((x - y) % 9 < 2 ? 0.85 : 0.4));
      for (const x of [-3, 3]) { p.ball(x, -11, 1.9, 1.9, '#ff9238'); p.dot(x + 1, -12, '#a5f3fc'); p.dot(x + 2, -11, '#ffd95a'); }
      p.line(0, -15, 1, -10, '#8a5a04');
      // carroçaria: bico baixo à frente, traseira alta e cortada
      p.poly([[-26, -10.6], [-14, -11.4], [13, -10], [28, -4.6], [28, -2], [-25, -2]], c, (x, y) => 0.92 + (y + 11) * -0.06);
      p.line(-24, -6, 24, -6, '#a86a00');
      p.poly([[-16, -9.4], [-9, -9], [-12, -6], [-17, -6]], '#241608', 0.3); // entrada de ar
      p.line(-8, -9, -6, -3, '#a86a00'); p.line(7, -9, 6, -3, '#a86a00'); // porta
      p.line(-25, -2, 27, -2, '#241608');
      // aileron, farolins e farol
      p.line(-28, -15, -18, -15, '#241608'); p.line(-28, -14, -18, -14, '#8a5a04'); p.line(-22, -13, -21, -11, '#241608');
      p.line(-26, -9, -26, -7, '#ff2e4d'); p.dot(-27, -3, '#94a3b8');
      p.line(21, -7, 24, -6, '#fffbe0'); p.dot(25, -5, '#ffffff');
      for (const x of [-16, 16]) {
        p.ball(x, -4, 4.7, 4.7, '#1c1a24');
        p.ball(x, -4, 2.8, 2.8, '#cbd5e1');
        const a = (f / 4) * (TAU / 4);
        for (let i = 0; i < 4; i++) p.dot(x + Math.cos(a + (i * TAU) / 4) * 1.9, -4 + Math.sin(a + (i * TAU) / 4) * 1.9, '#334155');
        p.dot(x, -4, '#f8fafc');
      }
      return p.done();
    },
    /** A banana que cai. */
    drop(f, S) {
      const p = new Pix(13, 17, 6, 8, S);
      p.limb([[1.8, -5.6, 1], [-0.6, -2, 2], [-0.8, 2, 2.1], [1.8, 5.6, 0.9]], '#ffeaa0', { b: 0.06 });
      p.dot(2, -7, '#7a5418');
      return p.done();
    },

    // ================================================================== chefes
    /** Rex Laser. 0-7 anda, 8-15 anda de boca aberta. Origem nos pés; a lente fica em (25, -41,5). */
    rex(f) {
      const p = new Pix(74, 54, 36, 50);
      const open = f > 7;
      const a = ((f % 8) / 8) * TAU;
      const bob = Math.abs(Math.sin(a)) * 0.8;
      const G1 = '#3f8f3a'; const DK = '#2c6430';
      const hide = (x, y, k, nx, ny) => (Math.sin(x * 0.62 + Math.sin(y * 0.4) * 1.6) > 0.55 && ny < 0.25 ? -0.2 : 0) + (Math.sin(x * 2.3) * Math.sin(y * 2.1 + x) > 0.55 ? 0.09 : 0);
      const leg = (ph, b) => {
        const q = a + ph;
        const fx = -1 + Math.cos(q) * 7; const fy = -2 - Math.max(0, -Math.sin(q)) * 4.5;
        const hx = -4 + (ph ? 1.5 : 0); const hy = -21 - bob;
        const ax = fx - 3.4; const ay = fy - 6; // tornozelo alto, como nas aves
        const [kx, ky] = joint(hx, hy, ax, ay, 8.6, 1);
        p.limb([[hx, hy, 7], [kx, ky, 4]], G1, { b, tex: hide });
        p.limb([[kx, ky, 3.7], [ax, ay, 2.3], [fx - 0.5, fy, 2]], G1, { b: b - 0.02 });
        p.limb([[fx - 1, fy + 0.6, 1.8], [fx + 5, fy + 0.9, 1.3]], DK, { b });
        for (const i of [2, 4, 6]) p.dot(fx + i, fy + 1, '#f2ead0');
      };
      const y = -24 - bob;
      const tail = Math.sin(a) * 2;
      leg(Math.PI, -0.17);
      p.limb([[-6, y + 1, 7.6], [-15, y - 1, 4.6], [-24, y - 3 + tail * 0.5, 2.4], [-33, y - 6 + tail, 0.7]], G1, { tex: hide });
      p.limb([[11, y + 3, 1.8], [14.5, y + 6, 1.3], [17.5, y + 4.5, 1]], G1, { b: -0.15 });
      p.limb([[-5, y + 0.6, 9], [5, y - 0.6, 8.6], [10, y - 5, 6.6], [12, y - 10, 5.8]], G1, { tex: hide });
      p.limb([[1, y + 5.6, 3], [8, y + 4, 3.4], [12.6, y - 2, 2.4]], '#cdbf83', { b: -0.02, tex: (x, q) => (Math.floor(q * 0.9 + x * 0.35) % 2 ? -0.12 : 0.02) }); // barriga
      for (let i = 0; i < 13; i++) { // placas do dorso
        const k = i / 12;
        const x = 7 - k * 34; const top = y - 8.4 + (k < 0.45 ? k * 1.5 : (k - 0.45) * 15 - Math.max(0, k - 0.7) * 26) - (k < 0.12 ? 3.6 : 0) + (k > 0.6 ? tail * (k - 0.5) : 0);
        p.poly([[x - 1.8, top + 2.2], [x + 1.4, top + 2], [x - 1.6, top - 3.2 * (1 - k * 0.6)]], '#c2582c', 0.6);
      }
      // cabeça
      const jaw = open ? 4.2 : 0.6;
      const hy = -36; // a cabeça não baloiça: a lente tem de estar sempre no mesmo sítio
      if (open) p.poly([[11, hy + 3], [23, hy + 3], [21, hy + 8], [11, hy + 6]], '#6a1020', 0.35);
      p.limb([[10.5, hy + 4.4, 3], [16, hy + 4.4 + jaw * 0.6, 2.5], [22.4, hy + 3.7 + jaw, 1.7]], G1, { b: -0.08 });
      p.limb([[10, hy, 5.6], [16, hy + 0.2, 4.6], [23, hy + 0.9, 3.3]], G1, { tex: hide, b: 0.02 });
      const Y = Math.round(hy); const J = Math.round(jaw);
      for (let x = 13; x <= 25; x += 2) { p.dot(x, Y + 4, '#fff6dc'); if (open || x % 4 === 1) p.dot(x, Y + 5, '#fff6dc'); }
      if (open) for (let x = 14; x <= 22; x += 2) p.dot(x, Y + 2 + J, '#fff6dc');
      else for (let x = 13; x <= 24; x += 2) p.dot(x + 1, Y + 4, '#3a0d14');
      p.limb([[12.6, hy - 3.2, 1.3], [17.4, hy - 2, 0.9]], DK, { b: 0.1 }); // sobrolho
      p.dot(15, Y - 1, '#ffcf3a'); p.dot(16, Y - 1, '#ff3b2f'); p.dot(14, Y - 1, '#2a0d08'); p.dot(15, Y, '#a81e12');
      p.dot(24, Y - 1, '#143018');
      // canhão laser preso à testa
      const top = Math.round(-41.5);
      p.limb([[9, hy - 5, 0.9], [11, hy + 3, 0.7]], '#30343f'); // correia
      p.limb([[7, top + 1.4, 2.5], [18, top + 1.2, 2.2], [23, top + 1, 1.8]], '#8a97ab', { tex: (x) => (Math.floor(x) % 5 === 0 ? -0.24 : 0) });
      p.ball(8, top - 1.2, 2.6, 1.6, '#5c687c');
      p.ball(24.4, top + 0.9, 1.7, 1.9, '#ff3b4d', { b: 0.1 });
      p.dot(25, top, '#ffe0e0');
      p.limb([[9, y + 4, 2], [13.4, y + 8, 1.5], [17, y + 6.4, 1.1]], G1, { b: 0.05 });
      p.dot(18, y + 6, '#f2ead0'); p.dot(18, y + 8, '#f2ead0');
      leg(0, 0.02);
      return p.done();
    },
    /** Ptero Rainha, de frente. Coroa de osso, bico comprido, asas de membrana. */
    ptero(f) {
      const p = new Pix(83, 68, 41, 38);
      const w = F8(f);
      const y = -w * 1.6;
      wing(p, [4, y - 3], w * 0.9, 29, '#6a35c9', '#f0cf86', '#ffe9a8');
      p.limb([[2.4, y + 10, 1.6], [3.4, y + 14, 1.1], [2.8, y + 16, 0.8]], '#c9551c');
      for (const i of [1, 3, 5]) p.dot(i, Math.round(y + 17), '#ffe9a8');
      p.mirror();
      p.limb([[0, y + 10, 2], [0, y + 18, 0.6]], '#a83c18');
      p.ball(0, y + 3, 5.6, 9, '#e0691f', { tex: (x, q) => (Math.sin(x * 2 + q * 3) > 0.3 ? 0.12 : -0.03) });
      p.ball(0, y + 4.6, 3.4, 6.4, '#ffc07a', { tex: (x, q) => (Math.floor(q) % 2 ? -0.1 : 0.04) });
      p.ball(0, y - 7, 4.8, 4.2, '#f07a26');
      p.poly([[-2.4, y - 10], [2.4, y - 10], [1, y - 20], [-1, y - 20]], '#d9363e', (x) => 0.55 - Math.abs(x) * 0.12);
      for (const s of [-1, 1]) { p.limb([[s * 3, y - 9.6, 1], [s * 5.4, y - 14.4, 0.5]], '#f6dc9a'); }
      p.poly([[-2.6, y - 6], [2.6, y - 6], [0.5, y + 4.6], [-0.5, y + 4.6]], '#ffd24a', (x) => 0.72 - (x + 2.6) * 0.09);
      p.line(0, y - 4, 0, y + 3, '#a86a10', false);
      const Y = Math.round(y);
      for (const s of [-1, 1]) {
        p.line(s * 2, Y - 8, s * 5, Y - 10, '#7a2408', false);
        p.dot(s * 3, Y - 8, '#67e8f9'); p.dot(s * 4, Y - 8, '#e6fdff'); p.dot(s * 3, Y - 7, '#0e4a5c');
      }
      return p.done();
    },
    /** Mestre das Luzes: vestido de gala, luvas compridas e uma lâmpada no lugar da cabeça. */
    lights(f) {
      const p = new Pix(63, 81, 31, 38);
      const w = F8(f); const w2 = Math.cos((f / 8) * TAU);
      const R = '#b3184f';
      for (const s of [-1, 1]) { // pernas e sapatos
        p.limb([[s * 3.6, 27, 1.9], [s * 3.4 + w * s * 0.8, 33, 1.3]], '#eab48c');
        p.limb([[s * 3.4 + w * s * 0.8, 34, 1.4], [s * 5.4 + w * s * 0.8, 36, 1.1]], '#5a1030');
      }
      // saia, com pregas a balançar
      const hem = 28.5;
      p.poly([[-5, 9], [5, 9], [9, 15], [14 + w, 23], [19 + w * 1.6, hem], [9, hem + 2], [0, hem + 1], [-9, hem + 2], [-19 + w * 1.6, hem], [-14 + w, 23], [-9, 15]], R,
        (x, y) => { const u = (x - w * (y - 9) * 0.07) / (5 + (y - 9) * 0.72); return 0.42 + Math.sin(u * 11) * 0.2 - Math.abs(u) * 0.12 - (y - 9) * 0.003; });
      for (let x = -18; x <= 18; x++) { const e = Math.abs(x) > 9 ? hem - 0.2 + (Math.abs(x) - 18) * -0.1 : hem + 1; p.dot(x + Math.round(w * 1.4 * (Math.abs(x) / 18)), e, x & 1 ? '#ffd76a' : '#b8791a'); }
      // tronco
      p.limb([[0, -4, 6.2], [0, 3, 5], [0, 9, 4.6]], R, { tex: (x) => (Math.abs(Math.abs(x) - 2.6) < 0.5 ? -0.12 : 0) });
      p.poly([[-6.4, -10], [6.4, -10], [6, -6.4], [0, -3.4], [-6, -6.4]], '#efbf98', (x, y) => 0.62 - (y + 10) * 0.03);
      p.limb([[-6.4, -8.4, 2.1], [0, -9.6, 2.2], [6.4, -8.4, 2.1]], '#efbf98');
      p.limb([[0, -14, 2], [0, -10, 2.2]], '#dba57e');
      for (let x = -5; x <= 5; x++) p.dot(x, 9, x & 1 ? '#ffd76a' : '#b8791a');
      p.dot(0, 9, '#fff6c8'); p.dot(0, 10, '#fff6c8');
      for (let i = -3; i <= 3; i++) p.dot(i, -9 + (3 - Math.abs(i)) * 0.7, '#ffe9a8'); // colar
      // braços: pele até ao cotovelo, luva dourada daí para baixo
      for (const s of [-1, 1]) {
        const e = [s * 12.5, 0 + w2 * s * 0.8]; const h = [s * (15 + w * 0.8), 9 + w2 * 1.4];
        p.limb([[s * 7.4, -8, 2], [e[0], e[1], 1.6]], '#efbf98');
        p.limb([[e[0] * 0.98, e[1] - 1, 1.9], [h[0], h[1], 1.3]], '#e2a526');
        p.ball(h[0] + s * 0.3, h[1] + 1.4, 1.7, 1.9, '#f3bd3e');
        p.dot(h[0] + s * 2, h[1] + 3, '#f3bd3e'); p.dot(h[0], h[1] + 4, '#e2a526');
      }
      // casquilho e lâmpada
      p.limb([[-2.6, -15.4, 2], [2.6, -15.4, 2]], '#8d99ab', { tex: (x, y) => (Math.floor(y) % 2 ? -0.24 : 0.08) });
      p.limb([[-2.4, -18, 1.8], [2.4, -18, 1.8]], '#a9b4c4', { tex: (x, y) => (Math.floor(y) % 2 ? -0.2 : 0.1) });
      p.limb([[0, -20, 3.6], [0, -22.5, 5.4]], '#fff0a8', { b: 0.14, a: 235 });
      p.ball(0, -28, 9, 8.6, '#fff0a8', { a: 235, tex: (x, y, u, v) => 0.2 - (u * u + v * v) * 0.16 });
      p.ball(0, -26.4, 5, 4.4, '#ffffff', { a: 130, b: 0.3 });
      for (const s of [-1, 1]) { // o filamento faz os olhos
        p.line(s * 1, -20, s * 2, -24, '#c47a12', false);
        for (const [x, y] of [[2, -27], [3, -28], [4, -28], [5, -27], [4, -26], [3, -26], [2, -25]]) p.dot(s * x, y, f & 1 ? '#ff9a1f' : '#e87a0c');
        p.dot(s * 3, -27, '#ffffff'); p.dot(s * 4, -27, '#ffffff');
      }
      p.dot(-1, -23, '#e87a0c'); p.dot(0, -22, '#e87a0c'); p.dot(1, -23, '#e87a0c');
      p.dot(-6, -32, '#ffffff'); p.dot(-5, -33, '#ffffff'); p.dot(-6, -31, '#ffffff'); p.dot(-7, -30, '#ffffff');
      return p.done();
    },
  };

  // ==================================================================== guardados
  const cache = new Map();
  const WHITE = [[255, 255, 255], 0.85, true];
  /** tint: null, 'white' (acabou de levar um tiro) ou [cor, força] conforme a vida. */
  function mob(kind, f, tint = null, S = 1) {
    const key = `${kind}|${f}|${tint || ''}|${S}`;
    let s = cache.get(key);
    if (!s) {
      dye = tint === 'white' ? WHITE : tint ? [rgb(tint[0]), tint[1]] : null;
      s = MOBS[kind](f, S);
      dye = null;
      cache.set(key, s);
    }
    return s;
  }
  function hero(id, o) {
    const key = `h|${id}|${o.act}|${o.f}|${o.aim || ''}|${o.gun || ''}|${o.off || ''}|${o.ready === false ? 0 : 1}`;
    let s = cache.get(key);
    if (!s) { s = person(id, o); cache.set(key, s); }
    return s;
  }

  return { mob, hero, kinds: Object.keys(MOBS), heroes: Object.keys(LOOKS) };
})();
