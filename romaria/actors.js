// Os monstros da Romaria e, com as mesmas poses, as pessoas que eles são na realidade.
//
// Cada ator tem duas funções de desenho: gothic(S, J, fr) e real(S, J, fr). As poses são partilhadas:
// quando a imagem falha, a pessoa está exatamente no sítio e no passo em que estava o monstro.

((R) => {
  'use strict';
  const { add, sub, mul, mix, ik, rotX, rotY, rotZ, stain, wrinkle, noise } = R;

  // ==================================================================== esqueleto
  const seq = (...fs) => (p) => { for (let i = fs.length - 1; i >= 0; i--) p = fs[i](p); return p; };

  /** Pose -> juntas. Medidas para uma pessoa de altura 1; b = largura dos ombros e das ancas. */
  function bones(p, b = 1) {
    const turn = seq(rotY(p.twist || 0), rotX(p.lean || 0), rotZ(p.side || 0));
    const hip = add([0, 0.5, 0], p.hip || [0, 0, 0]);
    const chest = add(hip, turn([0, 0.23, 0]));
    const neck = add(hip, turn([0, 0.335, 0]));
    const look = seq(turn, rotY(p.hy || 0), rotX(p.hx || 0), rotZ(p.hz || 0));
    const head = add(neck, look([0, 0.075, 0.012]));
    const J = { hip, chest, neck, head, look, turn, p };
    for (const [s, k] of [[-1, 'R'], [1, 'L']]) { // R fica à esquerda de quem vê
      const sh = add(hip, turn([0.112 * b * s, 0.285, 0]));
      const hp = add(hip, rotY((p.twist || 0) * 0.4)([0.05 * b * s, -0.01, 0]));
      const hand = p['h' + k] || [0.15 * s, 0.42, 0.04];
      const foot = p['f' + k] || [0.06 * s, 0.03, 0];
      const [el, wr] = ik(sh, hand, 0.165, 0.165, p.elbow ? [p.elbow[0] * -s, p.elbow[1], p.elbow[2]] : [s * 0.6, -0.5, -0.8]);
      const [kn, an] = ik(hp, foot, 0.245, 0.24, p.knee || [s * 0.15, 0, 1]);
      J['sh' + k] = sh; J['el' + k] = el; J['wr' + k] = wr; J['hp' + k] = hp; J['kn' + k] = kn; J['an' + k] = an;
    }
    return J;
  }

  const walk = (i, stride = 0.15, o = {}) => {
    const a = (i / 4) * Math.PI * 2; const s = Math.sin(a + 0.6); const c = Math.cos(a + 0.6);
    return {
      hip: [0.012 * s, -0.02 - 0.012 * Math.abs(s), 0], lean: o.lean ?? 0.08, twist: 0.14 * s,
      fL: [0.055, 0.03 + Math.max(0, c) * 0.07, s * stride], fR: [-0.055, 0.03 + Math.max(0, -c) * 0.07, -s * stride],
      hL: o.hL ? o.hL(s) : [0.17, 0.45, 0.05 - s * 0.11], hR: o.hR ? o.hR(s) : [-0.17, 0.45, 0.05 + s * 0.11],
      hx: o.hx ?? 0.05, hz: (o.hz || 0) + 0.05 * s, phase: a, elbow: o.elbow,
    };
  };

  /** Queda: k de 0 (atingido) a 4 (estendido no chão). */
  const dying = (k, o = {}) => {
    const t = [0.06, 0.3, 0.62, 0.92, 1][k];
    const drop = [0, 0.1, 0.2, 0.1, 0][k];
    return {
      hip: [0, -drop, 0], lean: [-0.35, 0.25, 0.15, 0.05, 0.02][k], side: [0.1, 0.1, 0, 0, 0][k], twist: 0.4,
      hx: [-0.6, 0.5, 0.35, 0.2, 0.15][k], hz: [0.2, 0.3, 0.3, 0.25, 0.3][k],
      hL: [[0.3, 0.72, 0.1], [0.24, 0.45, 0.16], [0.26, 0.6, 0.1], [0.22, 0.98, 0.1], [0.2, 1.02, 0.08]][k],
      hR: [[-0.28, 0.7, 0.12], [-0.08, 0.5, 0.18], [-0.06, 0.52, 0.17], [-0.2, 0.52, 0.14], [-0.17, 0.45, 0.1]][k],
      fL: [0.075, 0.03, 0.05], fR: k > 1 ? [-0.05, 0.13, -0.04] : [-0.07, 0.03, -0.05],
      fall: [0, 0.08, 0.62, 1.32, 1.5][k], sink: [0, 0, 0.02, 0.05, 0.055][k], t, elbow: o.elbow,
    };
  };

  // ==================================================================== peças comuns
  const limb = (S, a, b, c, r1, r2, r3, m1, m2, tone) => { S.cap(a, b, r1, r2, m1, tone); S.cap(b, c, r2, r3, m2 || m1, tone); };
  const hand = (S, w, e, m, r = 0.022) => {
    const d = mul(sub(w, e), 0.2); const q = add(w, d);
    S.ell(add(w, mul(d, 0.6)), [r, r * 1.25, r * 0.8], m);
    for (const x of [-0.012, 0, 0.012]) S.cap(add(q, [x, 0, 0.004]), add(q, add([x * 1.4, 0, 0.006], mul(d, 0.8))), r * 0.3, r * 0.22, m);
  };
  const foot = (S, a, m, l = 0.075, r = 0.028) => S.cap(add(a, [0, -0.008, -0.02]), add(a, [0, -0.014, l]), r, r * 0.85, m);
  const inHead = (S, J, fn) => S.with((p) => add(J.head, J.look(p)), fn);

  const skull = (S, r = 0.07, mat = 'bone', jaw = 0) => {
    S.ell([0, 0.012, -0.004], [r * 0.92, r, r * 1.02], mat);
    S.ell([0, -r * 0.62 - jaw * 0.5, r * 0.36], [r * 0.52, r * 0.42, r * 0.5], mat);
    for (const s of [-1, 1]) {
      S.ell([s * r * 0.4, -0.002, r * 0.86], [r * 0.27, r * 0.29, r * 0.2], 'void');
      S.ell([s * r * 0.62, -r * 0.3, r * 0.62], [r * 0.2, r * 0.14, r * 0.25], mat);
    }
    S.ell([0, -r * 0.3, r * 0.98], [r * 0.12, r * 0.16, r * 0.1], 'void');
    S.box([0, -r * 0.62 - jaw * 0.3, r * 0.84], [r * 0.72, r * 0.1 + jaw, 0.012], 'void');
  };

  const gorePool = (S, fr, J) => {
    if (fr.name !== 'die' || fr.i < 2) return;
    const g = fr.i - 1;
    // tripas que ficam de fora
    const c = add(J.hip, [0, 0.12, 0.05]); const pts = [];
    for (let i = 0; i < 9; i++) pts.push(add(c, [Math.sin(i * 1.9) * 0.05, -0.02 * i + 0.05, 0.05 + 0.035 * Math.sin(i * 1.1 + 1) + i * 0.012 * g]));
    S.rope(pts, 0.017, 'flesh');
    S.ell(add(J.hip, [0, 0.16, 0.045]), [0.05, 0.07, 0.035], 'blood');
    for (let i = 0; i < 3; i++) S.cap(add(J.hip, [0.05 - i * 0.012, 0.12 + i * 0.04, 0.05]), add(J.hip, [0, 0.13 + i * 0.045, 0.088]), 0.009, 0.007, 'bone');
  };
  /** Poça por baixo do corpo (desenhada fora da rotação da queda). */
  const pool = (S, fr, m = 'blood') => {
    if (fr.name !== 'die' || fr.i < 3) return;
    const r = fr.i === 3 ? 0.36 : 0.52;
    S.surf(6, 28, (u, v) => { const a = v * Math.PI * 2; const q = r * u * (0.8 + 0.35 * noise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5)); return [Math.cos(a) * q - 0.05, 0.004 + 0.012 * (1 - u), Math.sin(a) * q * 0.7 + 0.02]; }, m, () => 0.6);
  };

  // ==================================================================== MONSTROS
  const G = {};

  // ---------------------------------------------------------------- Flagelante: magro, coroa de pregos, açoite
  G.flagelante = (S, J, fr) => {
    const sk = stain('pale', 0.36, 1); const sk2 = stain('skin', 0.4, 2);
    const ribs = (p, u, v) => (u > 0.35 && u < 0.85 ? Math.sin(u * 44) * 0.9 : 0) - (Math.abs(v - 0.25) < 0.02 ? 0.9 : 0);
    // tronco: caixa das costelas larga e barriga chupada
    const up = J.turn([0, 1, 0]);
    S.with((p) => add(J.hip, J.turn(p)), () => {
      S.robe([[[0, 0.33, 0], 0.03, 0.03], [[0, 0.3, 0], 0.115, 0.05], [[0, 0.22, 0.008], 0.108, 0.068], [[0, 0.13, 0.002], 0.09, 0.06], [[0, 0.06, -0.012], 0.06, 0.04], [[0, -0.02, 0], 0.078, 0.052]], sk, { folds: 0, amp: 0, tone: ribs, nu: 26 });
      // golpes do açoite no peito
      for (const [x, y, dx] of [[-0.07, 0.25, 0.12], [-0.05, 0.19, 0.12], [-0.08, 0.14, 0.1]]) S.cap([x, y, 0.066], [x + dx, y - 0.05, 0.062], 0.007, 0.004, 'blood', () => 1);
      // cilício (cinto de ferro com picos)
      S.robe([[[0, 0.045, 0], 0.07, 0.05], [[0, 0.02, 0], 0.08, 0.056]], 'iron', { folds: 0, amp: 0, nu: 3 });
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; S.cap([Math.cos(a) * 0.075, 0.032, Math.sin(a) * 0.053], [Math.cos(a) * 0.105, 0.03, Math.sin(a) * 0.08], 0.006, 0.001, 'iron', () => 1); }
      // pano rasgado
      S.robe([[[0, 0.02, 0], 0.08, 0.058], [[0, -0.1, 0.005], 0.105, 0.08], [[0, -0.24, 0.0], 0.12, 0.1]], (p, u, v) => (u > 0.72 && noise(v * 26, 3) > 1.55 - u ? null : R.fbm(p[0] * 9, p[1] * 7, p[2] * 9) < 0.36 ? 'blood' : 'linen'), { folds: 9, amp: 0.2, phase: J.p.phase || 0 });
    });
    for (const k of ['L', 'R']) {
      limb(S, J['hp' + k], J['kn' + k], J['an' + k], 0.045, 0.028, 0.02, sk);
      foot(S, J['an' + k], sk, 0.07, 0.022);
      S.cap(mix(J['kn' + k], J['an' + k], 0.6), mix(J['kn' + k], J['an' + k], 0.8), 0.028, 0.026, 'linen');
      limb(S, J['sh' + k], J['el' + k], J['wr' + k], 0.034, 0.022, 0.016, sk);
      S.ell(J['sh' + k], [0.036, 0.036, 0.036], sk);
      S.cap(mix(J['el' + k], J['wr' + k], 0.55), mix(J['el' + k], J['wr' + k], 0.95), 0.024, 0.022, 'linen', wrinkle(1.2, 60));
      hand(S, J['wr' + k], J['el' + k], sk2);
    }
    S.cap(J.neck, J.head, 0.026, 0.026, sk);
    inHead(S, J, () => {
      // cara tapada por uma venda ensanguentada, boca a gritar
      S.ell([0, 0.01, 0], [0.056, 0.068, 0.062], sk2);
      S.ell([0, -0.045, 0.026], [0.034, 0.03, 0.032], sk2);
      S.robe([[[0, 0.038, 0.002], 0.058, 0.064], [[0, -0.004, 0.004], 0.06, 0.067]], stain('linen', 0.5, 4), { folds: 0, amp: 0, nu: 4 });
      for (const s of [-1, 1]) S.cap([s * 0.024, 0.0, 0.066], [s * 0.026, -0.055, 0.05], 0.008, 0.004, 'blood', () => 1);
      S.ell([0, -0.042, 0.055], [0.017, fr.name === 'atk' ? 0.024 : 0.014, 0.012], 'void');
      // coroa de pregos
      S.robe([[[0, 0.062, 0], 0.054, 0.056], [[0, 0.04, 0], 0.063, 0.067]], 'gold', { folds: 0, amp: 0, nu: 3 });
      for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.28 + 0.2; const l = i % 2 ? 0.075 : 0.12; S.cap([Math.cos(a) * 0.056, 0.055, Math.sin(a) * 0.058], [Math.cos(a) * (0.06 + l * 0.75), 0.06 + l * 0.8, Math.sin(a) * (0.06 + l * 0.7)], 0.0075, 0.0015, i % 3 ? 'iron' : 'gold', () => 0.8); }
    });
    // açoite: cabo e três correntes com picos
    const w = J.wrR; const dir = fr.name === 'atk' ? (fr.i ? [0.2, -0.5, 0.8] : [-0.3, 0.9, -0.4]) : [-0.15, 0.55, 0.7];
    const tip = add(w, mul(R.norm(dir), 0.16));
    S.cap(add(w, mul(R.norm(dir), -0.05)), tip, 0.011, 0.012, 'wood');
    if (fr.name !== 'die') {
      for (let q = -1; q <= 1; q++) {
        const pts = [tip];
        const hang = fr.name === 'atk' && fr.i ? [0.1 * q + 0.05, -0.03, 0.07] : fr.name === 'atk' ? [q * 0.03 - 0.02, 0.035, -0.05] : [q * 0.018, -0.045, 0.006];
        for (let i = 1; i < 5; i++) pts.push(add(pts[i - 1], add(hang, [Math.sin(i * 1.4 + q + (J.p.phase || 0)) * 0.012, 0, 0])));
        S.rope(pts, 0.006, 'iron', () => 0.6);
        S.ell(pts[4], [0.019, 0.019, 0.019], 'blood');
        for (const s of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]) S.cap(pts[4], add(pts[4], mul(s, 0.032)), 0.006, 0.001, 'iron', () => 1.2);
      }
    }
    void up;
  };

  // ---------------------------------------------------------------- Carpideira: véu preto, sete espadas no coração
  G.carpideira = (S, J, fr) => {
    const ph = J.p.phase || 0; const dead = fr.name === 'die';
    const lace = (p, u, v) => (u > 0.8 && noise(v * 40, u * 9, 2) > 1.62 - u * 0.78 ? null : u > 0.9 || (u > 0.55 && Math.sin(v * 100) * Math.sin(u * 60) > 0.75) ? 'crimson' : 'black');
    S.with((p) => add(J.hip, J.turn(p)), () => {
      S.robe([[[0, 0.31, 0], 0.05, 0.04], [[0, 0.27, 0], 0.125, 0.075], [[0, 0.13, 0.012], 0.09, 0.075], [[0, 0.03, 0], 0.085, 0.075], [[0, -0.2, -0.01], 0.17, 0.15], [[Math.sin(ph) * 0.02, -0.47, -0.03], 0.24, 0.22]], lace, { folds: 11, amp: 0.13, phase: ph, nu: 26, nv: 64 });
      // faixa dourada ao meio do manto
      S.surf(12, 2, (u, v) => { const y = 0.12 - u * 0.52; return [(v - 0.5) * (0.035 + u * 0.05), y, 0.082 + u * 0.125]; }, (p, u, v) => (Math.sin(u * 50) > 0.6 || Math.abs(v - 0.5) > 0.35 ? 'gold' : 'crimson'));
      // coração à mostra e espadas
      S.ell([0, 0.205, 0.085], [0.036, 0.042, 0.026], 'glass', () => 0.9);
      S.cap([0, 0.24, 0.085], [0, 0.262, 0.085], 0.012, 0.008, 'ember');
      if (!dead || fr.i < 3) {
        for (let i = 0; i < 7; i++) {
          const a = Math.PI * (0.06 + 0.88 * (i / 6)); const d = [Math.cos(a), Math.sin(a), 0.18]; const o = [0, 0.205, 0.075];
          const far = i === 3 ? 0.0 : 1; if (!far) continue; // a do meio taparia a cara
          S.cap(add(o, mul(d, 0.03)), add(o, mul(d, 0.225)), 0.0085, 0.0085, 'iron', () => 1.2);
          const g = add(o, mul(d, 0.225)); const n = [-Math.sin(a), Math.cos(a), 0];
          S.cap(add(g, mul(n, -0.034)), add(g, mul(n, 0.034)), 0.009, 0.009, 'gold', () => 0.6);
          S.cap(g, add(o, mul(d, 0.285)), 0.008, 0.011, 'gold', () => 0.6);
        }
      }
    });
    for (const k of ['L', 'R']) {
      S.cap(J['sh' + k], J['el' + k], 0.045, 0.045, 'black'); S.cap(J['el' + k], mix(J['el' + k], J['wr' + k], 0.8), 0.045, 0.06, 'black');
      S.cap(mix(J['el' + k], J['wr' + k], 0.75), J['wr' + k], 0.016, 0.013, 'pale'); hand(S, J['wr' + k], J['el' + k], 'pale', 0.02);
    }
    inHead(S, J, () => {
      S.ell([0, 0.0, 0.012], [0.05, 0.066, 0.05], 'pale', () => 0.7);
      for (const s of [-1, 1]) {
        S.ell([s * 0.021, 0.006, 0.056], [0.013, 0.014, 0.01], 'void');
        S.cap([s * 0.021, -0.004, 0.064], [s * 0.026, -0.064, 0.046], 0.007, 0.005, 'blood', () => 1.2);
      }
      S.ell([0, -0.036, 0.056], [0.012, fr.name === 'atk' ? 0.03 : 0.01, 0.01], 'void');
      // véu
      S.robe([[[0, 0.088, -0.005], 0.008, 0.008], [[0, 0.07, -0.008], 0.058, 0.058], [[0, 0.0, -0.016], 0.074, 0.066], [[0, -0.1, -0.02], 0.1, 0.07], [[0, -0.23, -0.05], 0.15, 0.08]], (p, u, v) => (u > 0.93 && noise(v * 40, 1) > 0.5 ? null : u > 0.9 ? 'crimson' : 'black'), { folds: 9, amp: 0.12, phase: 1, open: 0.62, nu: 18 });
      // resplendor
      if (!dead || fr.i < 2) {
        S.with((p) => add(p, [0, 0.04, -0.05]), () => {
          S.surf(2, 40, (u, v) => { const a = v * 6.283; const r = 0.096 + u * 0.016; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }, 'gold', () => 1.4);
          for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; const l = i % 2 ? 0.145 : 0.185; S.cap([Math.cos(a) * 0.108, Math.sin(a) * 0.108, 0], [Math.cos(a) * l, Math.sin(a) * l, 0], 0.0075, 0.002, 'gold', () => 1.2); }
        });
      }
    });
  };

  // ---------------------------------------------------------------- Círio: monge sem cara, velas onde devia estar a cabeça
  G.cirio = (S, J, fr) => {
    const ph = J.p.phase || 0; const cloth = (p, u, v) => (u > 0.82 && noise(v * 30, u * 6, 5) > 1.65 - u * 0.8 ? null : R.fbm(p[0] * 8, p[1] * 5, p[2] * 8 + 4) < 0.33 ? 'blood' : 'brown');
    const wax = (p) => 0.3 + Math.sin(p[1] * 90) * 0.25;
    S.with((p) => add(J.hip, J.turn(p)), () => {
      S.robe([[[0, 0.32, -0.01], 0.05, 0.05], [[0, 0.28, 0], 0.135, 0.085], [[0, 0.12, 0.012], 0.115, 0.09], [[0, 0.0, 0.005], 0.108, 0.088], [[0, -0.22, 0], 0.15, 0.125], [[0, -0.47, 0], 0.18, 0.16]], cloth, { folds: 8, amp: 0.17, phase: ph * 0.5, nu: 24, nv: 56 });
      S.robe([[[0, 0.04, 0], 0.115, 0.095], [[0, 0.015, 0], 0.118, 0.098]], 'linen', { folds: 0, amp: 0, nu: 3 });
      S.rope([[0.04, 0.02, 0.1], [0.05, -0.08, 0.125], [0.045, -0.2, 0.15]], 0.009, 'linen'); S.ell([0.045, -0.21, 0.155], [0.015, 0.02, 0.012], 'linen');
      // rosário de caveiras
      for (let i = 0; i < 9; i++) { const a = Math.PI * (0.05 + 0.9 * i / 8); S.ell([Math.cos(a) * 0.075, 0.29 - Math.sin(a) * 0.13, 0.084 + Math.sin(a) * 0.012], [0.014, 0.015, 0.012], 'bone', () => 0.7); }
      // cera derramada nos ombros
      for (let i = 0; i < 10; i++) { const x = -0.12 + i * 0.027; const y = 0.3 - Math.abs(x) * 0.35; S.cap([x, y, 0.03], [x * 1.12, y - 0.06 - (i * 7 % 5) * 0.015, 0.075], 0.016, 0.009, 'wax', wax); }
      for (const [x, h] of [[-0.115, 0.07], [0.12, 0.09]]) { S.cap([x, 0.27, 0], [x, 0.29 + h, 0], 0.017, 0.015, 'wax', wax); S.ell([x, 0.33 + h, 0], [0.011, 0.024, 0.011], 'fire'); }
    });
    for (const k of ['L', 'R']) {
      S.cap(J['sh' + k], J['el' + k], 0.05, 0.052, cloth); S.cap(J['el' + k], mix(J['el' + k], J['wr' + k], 0.85), 0.05, 0.068, cloth);
      S.cap(mix(J['el' + k], J['wr' + k], 0.8), J['wr' + k], 0.014, 0.012, 'skin'); hand(S, J['wr' + k], J['el' + k], 'skin', 0.02);
      if (fr.name === 'atk') { S.ell(add(J['wr' + k], [0, 0.06, 0.02]), [0.03, 0.042, 0.03], 'fire'); S.ell(add(J['wr' + k], [0, 0.05, 0.045]), [0.017, 0.024, 0.017], 'firecore'); }
    }
    inHead(S, J, () => {
      // capuz caído nas costas e gola aberta com o coto de cera
      S.robe([[[0, -0.01, -0.02], 0.085, 0.075], [[0, -0.06, -0.01], 0.1, 0.088], [[0, -0.1, 0], 0.11, 0.09]], cloth, { folds: 7, amp: 0.15, nu: 8 });
      S.ell([0, 0.0, 0.002], [0.058, 0.05, 0.056], 'wax', wax);
      const lit = fr.name !== 'die' || fr.i < 2;
      for (const [x, z, h, r] of [[0, 0.01, 0.15, 0.019], [-0.034, 0.02, 0.09, 0.016], [0.036, 0.014, 0.11, 0.016], [-0.02, -0.03, 0.12, 0.015], [0.022, 0.038, 0.06, 0.013], [-0.05, -0.012, 0.055, 0.013], [0.054, -0.018, 0.065, 0.013]]) {
        S.cap([x, 0.02, z], [x * 1.1, 0.03 + h, z], r * 1.15, r * 0.9, 'wax', wax);
        if (lit) { S.ell([x * 1.1, 0.03 + h + 0.032, z], [0.011, 0.026, 0.011], 'fire'); S.ell([x * 1.1, 0.03 + h + 0.024, z + 0.008], [0.006, 0.013, 0.006], 'firecore'); }
        S.cap([x * 1.1, 0.03 + h * 0.7, z + r * 0.8], [x * 1.2, 0.03 + h * 0.2, z + r * 1.1], 0.006, 0.008, 'wax', () => 1);
      }
    });
  };

  // ---------------------------------------------------------------- Carrasco: enorme, saco na cabeça, cutelo
  G.carrasco = (S, J, fr) => {
    const sk = stain('skin', 0.38, 9);
    S.with((p) => add(J.hip, J.turn(p)), () => {
      S.robe([[[0, 0.36, -0.01], 0.06, 0.06], [[0, 0.31, 0], 0.19, 0.1], [[0, 0.22, 0.02], 0.18, 0.125], [[0, 0.08, 0.05], 0.165, 0.155], [[0, -0.02, 0.035], 0.16, 0.145], [[0, -0.09, 0], 0.13, 0.1]], sk, { folds: 0, amp: 0, nu: 24, tone: (p, u, v) => (Math.abs(v - 0.25) < 0.012 && u > 0.2 ? -0.8 : 0) });
      // avental de couro com sangue
      S.surf(16, 14, (u, v) => { const y = 0.2 - u * 0.52; const a = (v - 0.5) * (1.7 - u * 0.1) + Math.PI / 2; const bulge = u < 0.5 ? 0.135 + 0.05 * Math.sin(u * 2 * Math.PI * 0.8) : 0.165 - (u - 0.5) * 0.04; return [Math.cos(a) * (0.15 + u * 0.04), y + (Math.abs(v - 0.5) > 0.4 ? 0.02 : 0), Math.sin(a) * bulge + 0.012 + Math.sin(v * 20) * 0.006 * u]; }, (p, u, v) => (u > 0.92 && noise(v * 20, 7) > 0.5 ? null : R.fbm(p[0] * 7 + 3, p[1] * 5, 1) < 0.47 ? 'blood' : 'brown'), (p, u, v) => (v < 0.06 || v > 0.94 || u < 0.04 ? -1.2 : 0.2));
      S.rope([[-0.1, 0.2, 0.11], [-0.07, 0.33, 0.04]], 0.013, 'brown'); S.rope([[0.1, 0.2, 0.11], [0.07, 0.33, 0.04]], 0.013, 'brown');
      // corrente com mãos penduradas à cinta
      S.robe([[[0, 0.0, 0.035], 0.17, 0.158], [[0, -0.028, 0.03], 0.172, 0.158]], 'iron', { folds: 20, amp: 0.07, nu: 3, nv: 80 });
      for (const x of [-0.11, 0.1]) { S.cap([x, -0.02, 0.16], [x, -0.1, 0.18], 0.017, 0.014, 'pale'); for (const q of [-0.012, 0, 0.012]) S.cap([x + q, -0.1, 0.18], [x + q * 1.8, -0.145, 0.185], 0.007, 0.005, 'pale'); S.ell([x, -0.02, 0.165], [0.02, 0.014, 0.018], 'blood'); }
    });
    for (const k of ['L', 'R']) {
      limb(S, J['hp' + k], J['kn' + k], J['an' + k], 0.085, 0.055, 0.04, stain('brown', 0.35, 5), stain('linen', 0.45, 3), wrinkle(0.6, 24));
      foot(S, J['an' + k], 'black', 0.08, 0.04);
      limb(S, J['sh' + k], J['el' + k], J['wr' + k], 0.072, 0.052, 0.036, sk);
      S.ell(J['sh' + k], [0.08, 0.075, 0.075], sk);
      S.cap(mix(J['el' + k], J['wr' + k], 0.45), mix(J['el' + k], J['wr' + k], 0.95), 0.05, 0.044, 'iron');
      hand(S, J['wr' + k], J['el' + k], sk, 0.034);
    }
    inHead(S, J, () => {
      S.ell([0, 0.0, 0], [0.066, 0.08, 0.066], stain('linen', 0.42, 6), wrinkle(1.3, 40));
      S.robe([[[0, -0.045, 0], 0.062, 0.062], [[0, -0.1, 0.005], 0.085, 0.075]], 'linen', { folds: 9, amp: 0.25, nu: 5 });
      S.robe([[[0, -0.055, 0], 0.066, 0.066], [[0, -0.07, 0], 0.068, 0.068]], 'brown', { folds: 0, amp: 0, nu: 2 });
      S.ell([-0.024, 0.012, 0.062], [0.013, 0.01, 0.01], 'void'); S.ell([0.026, 0.008, 0.062], [0.012, 0.013, 0.01], 'void');
      S.ell([-0.024, 0.011, 0.071], [0.005, 0.005, 0.004], 'eye'); S.ell([0.026, 0.007, 0.071], [0.005, 0.005, 0.004], 'eye');
      for (let i = 0; i < 6; i++) S.cap([-0.03 + i * 0.012, -0.024, 0.066], [-0.03 + i * 0.012, -0.042, 0.063], 0.0035, 0.0035, 'void');
    });
    // cutelo
    const d = R.norm(fr.name === 'atk' ? (fr.i ? [0.45, -0.55, 0.7] : [0.1, 0.95, -0.25]) : fr.name === 'die' ? [-0.9, 0.2, 0.3] : [-0.1, 0.8, 0.45]);
    const w = J.wrR; const side = R.norm(R.cross(d, [0, 0, 1]));
    S.cap(add(w, mul(d, -0.08)), add(w, mul(d, 0.12)), 0.016, 0.016, 'wood');
    S.surf(6, 4, (u, v) => add(add(w, mul(d, 0.1 + u * 0.34)), mul(side, -0.02 + v * (0.15 + u * 0.05))), (p, u, v) => ((u - 0.88) ** 2 * 3 + (v - 0.22) ** 2 < 0.006 ? null : v > 0.72 && noise(u * 9, v * 5) > 0.25 ? 'blood' : 'iron'), (p, u, v) => (v > 0.86 ? 1.6 : 0.4));
  };

  // ---------------------------------------------------------------- Mártir: cravado de flechas, corre e rebenta
  G.martir = (S, J, fr) => {
    const sk = stain('pale', 0.3, 12, 'blood', 13);
    S.with((p) => add(J.hip, J.turn(p)), () => {
      S.robe([[[0, 0.33, 0], 0.03, 0.03], [[0, 0.3, 0], 0.11, 0.052], [[0, 0.2, 0.01], 0.106, 0.07], [[0, 0.09, 0.003], 0.076, 0.05], [[0, -0.03, 0], 0.085, 0.058]], sk, { folds: 0, amp: 0, nu: 22, tone: (p, u) => (u > 0.3 && u < 0.7 ? Math.sin(u * 40) * 0.7 : 0) });
      // peito aberto com a brasa lá dentro
      S.ell([0, 0.2, 0.062], [0.05, 0.062, 0.022], 'blood'); S.ell([0, 0.2, 0.076], [0.03, 0.042, 0.018], 'fire'); S.ell([0, 0.2, 0.088], [0.014, 0.022, 0.01], 'firecore');
      for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) S.cap([s * 0.06, 0.2 + i * 0.036, 0.062], [s * 0.022, 0.195 + i * 0.036, 0.092], 0.009, 0.005, 'bone', () => 0.6);
      S.robe([[[0, 0.0, 0], 0.088, 0.062], [[0, -0.06, 0.005], 0.1, 0.075], [[0, -0.15, 0.0], 0.095, 0.08]], stain('linen', 0.42, 8), { folds: 7, amp: 0.2, nu: 8 });
      // flechas
      for (const [x, y, dx, dy, dz] of [[-0.07, 0.25, -0.12, 0.13, 0.12], [0.075, 0.15, 0.17, 0.05, 0.1], [-0.05, 0.06, -0.15, -0.03, 0.12], [0.05, 0.28, 0.06, 0.18, 0.1], [0.0, -0.01, 0.04, -0.05, 0.2]]) {
        const a = [x, y, 0.05]; const b = add(a, [dx, dy, dz]);
        S.cap(a, b, 0.0065, 0.0065, 'wood', () => 1.4); S.ell(a, [0.015, 0.015, 0.01], 'blood');
        const e = mix(a, b, 0.82); S.cap(e, add(b, [0.012, 0.014, 0]), 0.004, 0.013, 'crimson', () => 1); S.cap(e, add(b, [-0.012, -0.012, 0]), 0.004, 0.012, 'crimson', () => 0.6);
      }
    });
    for (const k of ['L', 'R']) {
      limb(S, J['hp' + k], J['kn' + k], J['an' + k], 0.046, 0.03, 0.021, sk); foot(S, J['an' + k], sk, 0.07, 0.022);
      limb(S, J['sh' + k], J['el' + k], J['wr' + k], 0.034, 0.023, 0.017, sk); hand(S, J['wr' + k], J['el' + k], sk);
      S.ell(J['wr' + k], [0.023, 0.018, 0.02], 'iron'); S.rope([J['wr' + k], add(J['wr' + k], [0.01, -0.06, 0]), add(J['wr' + k], [0.02, -0.11, 0.02])], 0.008, 'iron');
    }
    S.cap(J.neck, J.head, 0.027, 0.026, sk);
    inHead(S, J, () => {
      S.ell([0, 0.01, 0], [0.054, 0.066, 0.06], sk); S.ell([0, -0.05, 0.022], [0.034, 0.034, 0.032], sk);
      for (const s of [-1, 1]) { S.ell([s * 0.022, 0.008, 0.055], [0.014, 0.013, 0.01], 'void'); S.ell([s * 0.022, 0.008, 0.063], [0.006, 0.006, 0.005], 'ember'); S.cap([s * 0.022, -0.004, 0.062], [s * 0.024, -0.05, 0.05], 0.005, 0.004, 'blood', () => 1); }
      S.ell([0, -0.044, 0.05], [0.02, 0.026, 0.013], 'void');
      S.robe([[[0, 0.075, -0.004], 0.03, 0.03], [[0, 0.055, -0.006], 0.058, 0.062], [[0, -0.02, -0.02], 0.062, 0.058], [[0, -0.12, -0.035], 0.07, 0.04]], 'black', { folds: 13, amp: 0.25, open: 0.75, nu: 10 });
      // espinhos
      for (let q = 0; q < 2; q++) { const pts = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * 6.283; pts.push([Math.cos(a) * 0.063, 0.046 + 0.014 * Math.sin(a * 3 + q * 3), Math.sin(a) * 0.067]); } S.rope(pts, 0.007, 'brown'); }
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; S.cap([Math.cos(a) * 0.065, 0.048, Math.sin(a) * 0.069], [Math.cos(a) * 0.09, 0.066 + (i % 2) * 0.02, Math.sin(a) * 0.094], 0.005, 0.001, 'bone'); }
    });
  };

  // ---------------------------------------------------------------- O Prior Esfolado: chefe
  G.prior = (S, J, fr) => {
    const ph = J.p.phase || 0; const mus = (p) => Math.sin(p[1] * 130 + p[0] * 60) * 0.8;
    const dead = fr.name === 'die' && fr.i > 2;
    const brocade = (p, u, v) => {
      if (u > 0.93 && noise(v * 60, 2) > 0.6) return null;
      if (u > 0.86 || Math.abs(v - 0.25) < 0.012) return 'gold';
      const a = Math.sin(v * 75) * Math.sin(u * 42); return a > 0.72 ? 'gold' : R.fbm(p[0] * 6, p[1] * 4, p[2] * 6) < 0.36 ? 'blood' : 'crimson';
    };
    S.with((p) => add(J.hip, J.turn(p)), () => {
      // corpo esfolado e túnica
      S.robe([[[0, 0.34, 0], 0.045, 0.045], [[0, 0.3, 0], 0.14, 0.075], [[0, 0.18, 0.02], 0.13, 0.09], [[0, 0.05, 0.01], 0.1, 0.08]], 'flesh', { folds: 0, amp: 0, tone: mus, nu: 16 });
      S.robe([[[0, 0.07, 0.01], 0.108, 0.088], [[0, -0.15, 0.01], 0.15, 0.13], [[0, -0.49, 0], 0.22, 0.2]], stain('linen', 0.42, 21), { folds: 12, amp: 0.13, nu: 16, nv: 64 });
      // capa enorme aberta à frente
      S.robe([[[0, 0.35, -0.02], 0.07, 0.06], [[0, 0.3, -0.015], 0.19, 0.11], [[0, 0.08, -0.03], 0.23, 0.15], [[0, -0.2, -0.05], 0.3, 0.2], [[Math.sin(ph) * 0.02, -0.49, -0.07], 0.4, 0.27]], brocade, { folds: 10, amp: 0.12, phase: ph * 0.4, open: 0.42, nu: 34, nv: 90 });
      // caveiras nos ombros e no peito
      for (const x of [-1, 1]) S.with((p) => add([x * 0.175, 0.315, 0.05], mul(rotY(x * 0.35)(p), 0.62)), () => skull(S, 0.07, 'bone', 0.01));
      S.with((p) => add([0, 0.2, 0.115], mul(p, 0.55)), () => skull(S, 0.07, 'gold'));
      for (let i = 0; i < 13; i++) { const a = Math.PI * (0.02 + 0.96 * i / 12); if (Math.abs(i - 6) > 1) S.ell([Math.cos(a) * 0.105, 0.31 - Math.sin(a) * 0.1, 0.09 + Math.sin(a) * 0.02], [0.013, 0.013, 0.012], 'gold', () => 0.8); }
      // braços secos que saem da capa
      for (const [x, y, d] of [[-0.2, 0.12, -1], [0.2, 0.1, 1], [-0.25, -0.08, -1], [0.24, -0.1, 1]]) {
        const a = [x * 0.8, y, 0.1]; const e = [x + d * 0.08, y - 0.03 + Math.sin(ph + y * 20) * 0.02, 0.2]; const f = [x + d * 0.03, y + 0.08, 0.3];
        limb(S, a, e, f, 0.022, 0.016, 0.012, 'skin'); hand(S, f, e, 'skin', 0.018);
      }
    });
    for (const k of ['L', 'R']) {
      S.cap(J['sh' + k], J['el' + k], 0.065, 0.06, brocade); S.cap(J['el' + k], mix(J['el' + k], J['wr' + k], 0.6), 0.058, 0.068, (p, u) => (u > 0.86 ? 'void' : u > 0.68 ? 'gold' : 'crimson'));
      S.cap(mix(J['el' + k], J['wr' + k], 0.5), J['wr' + k], 0.026, 0.02, 'flesh', mus); hand(S, J['wr' + k], J['el' + k], 'flesh', 0.026);
    }
    S.cap(J.neck, J.head, 0.04, 0.036, 'flesh', mus);
    inHead(S, J, () => {
      S.ell([0, 0.0, 0], [0.056, 0.066, 0.06], 'flesh', mus); S.ell([0, -0.05, 0.024], [0.037, 0.034, 0.036], 'flesh', mus);
      for (const s of [-1, 1]) { S.ell([s * 0.023, 0.004, 0.052], [0.016, 0.015, 0.012], 'void'); S.ell([s * 0.023, 0.004, 0.062], [0.008, 0.008, 0.006], 'holy'); }
      S.ell([0, -0.022, 0.06], [0.007, 0.01, 0.008], 'void');
      const op = fr.name === 'atk' || fr.name === 'pain' ? 0.02 : 0.006;
      S.box([0, -0.048, 0.056], [0.05, 0.014 + op, 0.014], 'void');
      for (let i = 0; i < 6; i++) { S.box([-0.02 + i * 0.008, -0.041 + op / 2, 0.064], [0.006, 0.009, 0.004], 'bone'); S.box([-0.02 + i * 0.008, -0.056 - op / 2, 0.063], [0.006, 0.009, 0.004], 'bone'); }
      // mitra
      const mitre = (p, u, v) => { const x = Math.abs(v - 0.5); return u > 0.94 || x < 0.07 || Math.abs(u - 0.12) < 0.1 ? 'gold' : R.fbm(p[0] * 9, p[1] * 7, 3) < 0.4 ? 'blood' : 'linen'; };
      for (const z of [0.05, -0.045]) {
        S.surf(12, 10, (u, v) => { const x = (v - 0.5) * 2; const hgt = 0.05 + (0.27 - Math.abs(x) ** 1.4 * 0.13) * u; return [x * (0.06 + 0.032 * Math.sin(u * Math.PI * 0.75)), hgt, z * Math.cos(x * 1.25) * (1 - u * 0.65) + 0.004]; }, mitre, (p, u) => (u > 0.94 ? 0.8 : 0.2));
      }
      S.ell([0, 0.17, 0.042], [0.016, 0.022, 0.01], 'glass', () => 1.2);
    });
    if (!dead) {
      // resplendor de lanças atrás da cabeça
      inHead(S, J, () => S.with((p) => add(p, [0, 0.03, -0.09]), () => {
        S.surf(2, 44, (u, v) => { const a = v * 6.283; const r = 0.165 + u * 0.018; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }, 'gold', () => 0.8);
        for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; const l = i % 2 ? 0.235 : 0.29; S.cap([Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0], [Math.cos(a) * l, Math.sin(a) * l, 0], 0.01, 0.002, 'gold', () => 0.7); }
      }));
      // báculo
      const w = J.wrR; const d = R.norm(fr.name === 'atk' && fr.i ? [0.12, 0.85, 0.5] : [0, 1, 0.08]);
      S.cap(add(w, mul(d, -0.5 + (0.5 - w[1]) * 0.4)), add(w, mul(d, 0.42)), 0.012, 0.012, 'gold', () => 0.3);
      const c = add(w, mul(d, 0.5)); const pts = [];
      for (let i = 0; i < 15; i++) { const a = -Math.PI / 2 - i * 0.42; const r = 0.085 * (1 - i / 19); pts.push(add(c, [Math.cos(a) * r, Math.sin(a) * r, 0])); }
      S.rope(pts, 0.012, 'gold', () => 0.8); S.ell(c, [0.018, 0.018, 0.018], fr.name === 'atk' ? 'firecore' : 'eye');
    }
  };

  // ==================================================================== PESSOAS
  const P = {};
  const face = (S, o) => {
    const sk = o.skin || 'hskin'; const h = o.hair || 'hair';
    S.ell([0, 0.012, -0.002], [0.05, 0.062, 0.058], sk);
    S.ell([0, -0.035, 0.014], [0.036, 0.036, 0.04], sk);
    S.ell([0, -0.012, 0.058], [0.0085, 0.013, 0.013], sk, () => 0.35);
    for (const s of [-1, 1]) {
      S.ell([s * 0.05, -0.002, 0], [0.008, 0.015, 0.01], sk);
      S.ell([s * 0.019, 0.007, 0.052], [0.009, 0.0055, 0.004], 'shirt'); S.ell([s * 0.019, 0.007, 0.0555], [0.004, 0.005, 0.003], 'hair');
      S.cap([s * 0.01, 0.02, 0.057], [s * 0.028, 0.0205, 0.05], 0.0028, 0.002, h);
      if (o.glasses) { S.surf(2, 14, (u, v) => [s * 0.019 + Math.cos(v * 6.283) * (0.013 + u * 0.003), 0.006 + Math.sin(v * 6.283) * (0.011 + u * 0.003), 0.062], 'dark'); }
    }
    if (o.scared) S.ell([0, -0.04, 0.051], [0.009, 0.011, 0.005], 'hair'); else S.cap([-0.012, -0.036, 0.053], [0.012, -0.036, 0.053], 0.0026, 0.0026, 'coat');
    if (o.beard) S.ell([0, -0.038, 0.012], [0.039, 0.037, 0.042], (p) => (p[1] < -0.03 && !(Math.abs(p[0]) < 0.012 && p[1] > -0.043) ? h : null), wrinkle(0.8, 90));
    if (!o.bald) {
      const long = o.long || 0;
      S.ell([0, 0.022, -0.008], [0.056, 0.06, 0.062], (p) => (p[2] > 0.018 && p[1] < 0.046 + (o.fringe || 0) * -0.012 ? null : p[1] < -0.012 && p[2] > -0.012 ? null : h), wrinkle(0.9, 70));
      if (long) S.robe([[[0, 0.055, -0.014], 0.046, 0.04], [[0, 0.0, -0.014], 0.061, 0.052], [[0, -long, -0.022], 0.066, 0.04]], h, { folds: 14, amp: 0.1, open: 0.8, nu: 10, tone: wrinkle(0.7, 60) });
    } else S.ell([0, 0.004, -0.012], [0.054, 0.05, 0.056], (p) => (p[1] < 0.018 && p[1] > -0.02 && p[2] < 0.012 ? h : null));
  };
  /** Corpo vestido: camisola + calças + sapatos. */
  const dressed = (S, J, o) => {
    const top = o.top; const w = o.w || 1; const fold = wrinkle(0.55, 20, 3);
    S.with((p) => add(J.hip, J.turn(p)), () => {
      const belly = o.belly || 0;
      S.robe([[[0, 0.335, 0], 0.036, 0.036], [[0, 0.305, 0], 0.105 * w, 0.05], [[0, 0.22, 0.005], 0.108 * w, 0.068], [[0, 0.08, 0.004 + belly * 0.5], 0.092 * w, 0.06 + belly], [[0, o.hem ?? -0.075, 0.002], 0.108 * w * (o.flare || 1), 0.075 * (o.flare || 1) + belly * 0.6]], top, { folds: 6, amp: 0.035, tone: fold, nu: 20 });
      if (o.extra) o.extra();
    });
    for (const k of ['L', 'R']) {
      const T = o.legs; const sk = o.skin || 'hskin';
      if (o.shorts) { S.cap(J['hp' + k], mix(J['hp' + k], J['kn' + k], 0.65), 0.056, 0.05, T, fold); S.cap(mix(J['hp' + k], J['kn' + k], 0.5), J['kn' + k], 0.036, 0.029, sk); S.cap(J['kn' + k], J['an' + k], 0.031, 0.02, sk); S.cap(mix(J['kn' + k], J['an' + k], 0.85), J['an' + k], 0.022, 0.022, 'shirt'); }
      else limb(S, J['hp' + k], J['kn' + k], J['an' + k], 0.056 * (o.legw || 1), 0.04 * (o.legw || 1), 0.032 * (o.legw || 1), T, T, fold);
      foot(S, J['an' + k], o.shoes || 'dark', 0.07, 0.026);
      const sl = o.sleeve ?? 1; const e = J['el' + k]; const wr = J['wr' + k];
      S.ell(J['sh' + k], [0.042 * w, 0.04, 0.04], top);
      if (sl < 0.6) { S.cap(J['sh' + k], mix(J['sh' + k], e, 0.75), 0.041, 0.038, top, fold); limb(S, J['sh' + k], e, wr, 0.03, 0.024, 0.017, sk); }
      else { limb(S, J['sh' + k], e, mix(e, wr, 0.94), 0.04 * w, 0.034 * w, 0.026, top, top, fold); }
      hand(S, wr, e, sk, 0.019);
    }
    S.cap(J.neck, J.head, 0.026, 0.026, o.skin || 'hskin');
  };
  const scared = (fr) => fr.name !== 'walk';

  P.flagelante = (S, J, fr) => { // rapaz de t-shirt e mochila
    dressed(S, J, { top: 'tee', legs: 'jeans', shoes: 'shirt', sleeve: 0.4, extra: () => { S.box([0, 0.2, -0.1], [0.15, 0.22, 0.08], 'suit'); for (const s of [-1, 1]) S.rope([[s * 0.07, 0.31, 0.02], [s * 0.075, 0.2, 0.072], [s * 0.08, 0.1, 0.03]], 0.01, 'suit'); } });
    inHead(S, J, () => face(S, { hair: 'hair', scared: scared(fr), fringe: 1 }));
  };
  P.carpideira = (S, J, fr) => { // senhora de casaco e mala
    dressed(S, J, { top: 'coat', legs: 'dark', shoes: 'dark', hem: -0.2, flare: 1.18, extra: () => { for (let i = 0; i < 4; i++) S.ell([0.012, 0.22 - i * 0.08, 0.075], [0.006, 0.006, 0.004], 'dark'); S.robe([[[0, 0.345, 0], 0.045, 0.045], [[0, 0.3, 0.006], 0.062, 0.056]], 'beige', { folds: 5, amp: 0.1, nu: 4 }); S.rope([[0.09, 0.31, 0], [-0.03, 0.12, 0.085], [-0.1, -0.02, 0.05]], 0.006, 'dark'); S.box([-0.125, -0.06, 0.03], [0.05, 0.09, 0.11], 'dark'); } });
    inHead(S, J, () => face(S, { hair: 'blond', long: 0.09, scared: scared(fr) }));
  };
  P.cirio = (S, J, fr) => { // homem de fato, com o telemóvel na mão
    dressed(S, J, { top: 'suit', legs: 'suit', extra: () => { S.surf(8, 2, (u, v) => [(v - 0.5) * 0.055 * (1 - u), 0.3 - u * 0.17, 0.06 + u * 0.017], 'shirt'); S.cap([0, 0.29, 0.068], [0, 0.16, 0.08], 0.006, 0.01, 'red'); } });
    S.box(add(J.wrL, [0, 0.045, 0.02]), [0.034, 0.066, 0.008], 'dark');
    inHead(S, J, () => face(S, { hair: 'grey', glasses: 1, scared: scared(fr), beard: 1 }));
  };
  P.carrasco = (S, J, fr) => { // padeiro
    dressed(S, J, { top: 'grey', legs: 'jeans', w: 1.32, belly: 0.05, sleeve: 0.4, legw: 1.25, extra: () => S.surf(14, 10, (u, v) => { const a = (v - 0.5) * (1 + u * 0.7) + Math.PI / 2; return [Math.cos(a) * (0.135 + u * 0.012), 0.24 - u * 0.44, Math.sin(a) * (0.09 + 0.045 * Math.sin(Math.min(1, u * 1.35) * Math.PI)) + 0.006]; }, 'shirt', wrinkle(0.5, 18)) });
    if (fr.name === 'walk') S.cap(add(J.wrR, [-0.02, -0.02, -0.02]), add(J.wrR, [0.03, 0.22, 0.08]), 0.024, 0.02, 'beige', wrinkle(0.8, 40)); // um cacete debaixo do braço
    inHead(S, J, () => { face(S, { hair: 'hair', beard: 1, scared: scared(fr), bald: 1 }); S.robe([[[0, 0.1, -0.005], 0.05, 0.05], [[0, 0.07, -0.004], 0.062, 0.062], [[0, 0.045, 0], 0.056, 0.06]], 'shirt', { folds: 8, amp: 0.05, nu: 6 }); S.ell([0, 0.098, -0.005], [0.05, 0.012, 0.05], 'shirt'); });
  };
  P.martir = (S, J, fr) => { // alguém que andava a correr
    dressed(S, J, { top: 'sport', legs: 'dark', shorts: 1, sleeve: 0.4, skin: 'hskin2', shoes: 'shirt', extra: () => S.box([0, 0.21, 0.07], [0.07, 0.008, 0.004], 'shirt') });
    inHead(S, J, () => { face(S, { hair: 'hair', skin: 'hskin2', scared: scared(fr) }); S.robe([[[0, 0.05, -0.002], 0.057, 0.063], [[0, 0.034, 0], 0.057, 0.063]], 'red', { folds: 0, amp: 0, nu: 2 }); for (const s of [-1, 1]) S.ell([s * 0.057, -0.004, 0.004], [0.006, 0.008, 0.008], 'shirt'); });
  };
  P.prior = (S, J, fr) => { // um senhor de idade, de boina e bengala
    dressed(S, J, { top: 'olive', legs: 'beige', shoes: 'hair', extra: () => { S.surf(8, 2, (u, v) => [(v - 0.5) * 0.06 * (1 - u), 0.3 - u * 0.14, 0.06 + u * 0.015], 'shirt'); } });
    if (fr.name !== 'die') { S.cap(add(J.wrR, [0, 0.01, 0.02]), add([J.wrR[0], 0.02, J.wrR[2] + 0.05], [0, 0, 0]), 0.008, 0.007, 'hair'); S.cap(add(J.wrR, [0, 0.012, -0.01]), add(J.wrR, [0, 0.012, 0.05]), 0.01, 0.01, 'hair'); }
    inHead(S, J, () => { face(S, { hair: 'grey', bald: 1, glasses: 1, scared: scared(fr) }); S.ell([0, 0.055, 0.004], [0.062, 0.026, 0.068], 'suit'); S.ell([0, 0.045, 0.045], [0.045, 0.008, 0.032], 'suit'); });
  };

  // ==================================================================== poses de cada um
  const up = [-1, -1, 0];
  /** As pessoas não atacam: recuam, levantam as mãos, encolhem-se. */
  const humanPose = (name, i, o) => {
    if (name === 'walk') return walk(i, o.run ? 0.2 : 0.12, { lean: o.run ? 0.16 : 0.03, ...(o.run ? { hL: (s) => [0.15, 0.62, 0.12 - s * 0.14], hR: (s) => [-0.15, 0.62, 0.12 + s * 0.14] } : {}), ...(o.cane ? { hR: (s) => [-0.15, 0.44, 0.13 + s * 0.02], lean: 0.2 } : {}), ...(o.phone ? { hL: () => [0.1, 0.66, 0.2], hx: 0.25 } : {}) });
    if (name === 'atk') return i ? { hip: [0, -0.05, 0], lean: -0.16, hL: [0.13, 0.86, 0.16], hR: [-0.13, 0.84, 0.18], fL: [0.08, 0.03, -0.1], fR: [-0.07, 0.03, 0.06], hx: 0.1, elbow: up } : { hip: [0, -0.02, 0], lean: -0.06, hL: [0.16, 0.9, 0.1], hR: [-0.16, 0.92, 0.1], fL: [0.07, 0.03, 0], fR: [-0.07, 0.03, 0.02], elbow: up };
    if (name === 'pain') return { hip: [0.02, -0.11, -0.03], lean: 0.42, side: 0.15, hL: [0.05, 0.8, 0.22], hR: [-0.06, 0.62, 0.22], hx: 0.35, hz: -0.2, fL: [0.09, 0.03, -0.06], fR: [-0.07, 0.03, 0.05] };
    return dying(i);
  };

  const mpose = {
    flagelante: (n, i) => (n === 'walk' ? walk(i, 0.16, { lean: 0.34, hx: -0.2, hR: (s) => [-0.22, 0.55, 0.2 + s * 0.04], hL: (s) => [0.16, 0.44, 0.2 - s * 0.1] })
      : n === 'atk' ? (i ? { hip: [0, -0.06, 0.06], lean: 0.5, twist: 0.5, hR: [0.08, 0.5, 0.36], hL: [0.2, 0.5, -0.05], fL: [0.09, 0.03, -0.12], fR: [-0.07, 0.03, 0.16], hx: -0.3 } : { hip: [0, -0.02, -0.02], lean: -0.12, twist: -0.4, hR: [-0.26, 1.0, -0.02], hL: [0.18, 0.62, 0.22], fL: [0.09, 0.03, 0.08], fR: [-0.08, 0.03, -0.08], hx: -0.15 })
        : n === 'pain' ? { hip: [0, -0.04, -0.03], lean: -0.3, twist: 0.4, hL: [0.28, 0.74, 0.08], hR: [-0.28, 0.66, 0.1], hx: -0.4, hz: 0.3, fL: [0.09, 0.03, 0.03], fR: [-0.09, 0.03, -0.05] } : dying(i)),
    carpideira: (n, i) => (n === 'walk' ? { ...walk(i, 0.05, { lean: 0.02 }), hip: [0, 0.06 + Math.sin((i / 4) * 6.283) * 0.012, 0], hL: [0.05, 0.6, 0.17], hR: [-0.05, 0.6, 0.17], hx: 0.12 }
      : n === 'atk' ? { hip: [0, 0.08, 0], lean: i ? 0.12 : -0.12, hL: i ? [0.2, 0.86, 0.26] : [0.3, 0.95, 0.02], hR: i ? [-0.2, 0.86, 0.26] : [-0.3, 0.95, 0.02], hx: i ? -0.1 : -0.35, elbow: up, phase: i }
        : n === 'pain' ? { hip: [0, 0.04, -0.03], lean: -0.22, hL: [0.24, 0.6, 0.12], hR: [-0.2, 0.74, 0.14], hx: -0.3, hz: 0.35, phase: 2 } : dying(i)),
    cirio: (n, i) => (n === 'walk' ? walk(i, 0.1, { lean: 0.1, hL: () => [0.05, 0.62, 0.18], hR: () => [-0.05, 0.6, 0.18] })
      : n === 'atk' ? { hip: [0, -0.02, 0], lean: i ? 0.2 : -0.1, hL: i ? [0.12, 0.76, 0.32] : [0.26, 0.98, 0.05], hR: i ? [-0.12, 0.76, 0.32] : [-0.26, 0.98, 0.05], elbow: up }
        : n === 'pain' ? { hip: [0, -0.04, -0.03], lean: -0.25, twist: -0.3, hL: [0.25, 0.66, 0.1], hR: [-0.25, 0.7, 0.1], hx: -0.3 } : dying(i)),
    carrasco: (n, i) => (n === 'walk' ? walk(i, 0.12, { lean: 0.12, hR: (s) => [-0.28, 0.5, 0.12 + s * 0.05], hL: (s) => [0.29, 0.45, 0.06 - s * 0.08] })
      : n === 'atk' ? (i ? { hip: [0, -0.07, 0.05], lean: 0.42, twist: 0.45, hR: [0.02, 0.52, 0.34], hL: [0.26, 0.5, 0], fL: [0.12, 0.03, -0.1], fR: [-0.1, 0.03, 0.14] } : { hip: [0, 0, -0.02], lean: -0.14, twist: -0.3, hR: [-0.24, 0.98, 0.02], hL: [0.28, 0.6, 0.18], fL: [0.11, 0.03, 0.05], fR: [-0.11, 0.03, -0.05] })
        : n === 'pain' ? { hip: [0, -0.02, -0.02], lean: -0.16, twist: 0.25, hR: [-0.33, 0.5, 0.1], hL: [0.33, 0.62, 0.1], hz: 0.2, fL: [0.11, 0.03, 0], fR: [-0.11, 0.03, 0] } : dying(i)),
    martir: (n, i) => (n === 'walk' ? walk(i, 0.22, { lean: 0.22, hx: -0.35, hL: (s) => [0.34, 0.86 + s * 0.05, 0.02], hR: (s) => [-0.34, 0.86 - s * 0.05, 0.02], elbow: [0, -1, -0.4] })
      : n === 'atk' ? { hip: [0, -0.02, 0], lean: -0.3, hx: -0.5, hL: [0.33, 0.95, 0.05], hR: [-0.33, 0.95, 0.05], fL: [0.09, 0.03, 0.05], fR: [-0.09, 0.03, -0.05] }
        : n === 'pain' ? { hip: [0, -0.04, -0.02], lean: 0.1, twist: 0.5, hL: [0.3, 0.7, 0.1], hR: [-0.3, 0.9, 0], hx: -0.5, hz: 0.4 } : dying(i)),
    prior: (n, i) => (n === 'walk' ? walk(i, 0.08, { lean: 0.05, hR: (s) => [-0.31, 0.6, 0.12 + s * 0.02], hL: (s) => [0.28, 0.72, 0.2 - s * 0.03] })
      : n === 'atk' ? (i ? { hip: [0, -0.02, 0], lean: 0.2, hR: [-0.26, 0.72, 0.3], hL: [0.2, 0.86, 0.32], elbow: up } : { hip: [0, 0.02, 0], lean: -0.1, hR: [-0.32, 0.8, 0.06], hL: [0.34, 1.06, 0.02], hx: -0.2, elbow: up })
        : n === 'pain' ? { hip: [0, 0, -0.02], lean: -0.15, twist: 0.2, hR: [-0.32, 0.62, 0.1], hL: [0.26, 0.86, 0.16], hz: 0.25, hx: -0.2 } : dying(i)),
  };

  // ==================================================================== folhas de sprites
  // scale = altura no mundo de quem mede 1 na escultura (a pessoa mede sempre ~0.86)
  R.ACTORS = {
    flagelante: { b: 1, scale: 0.92, human: {}, humanScale: 0.88 },
    carpideira: { b: 0.95, scale: 0.98, human: {}, humanScale: 0.82, floats: 1 },
    cirio: { b: 1.05, scale: 0.98, human: { phone: 1 }, humanScale: 0.88 },
    carrasco: { b: 1.55, scale: 1.24, human: {}, humanScale: 0.92, wide: 1 },
    martir: { b: 1, scale: 0.9, human: { run: 1 }, humanScale: 0.87 },
    prior: { b: 1.35, scale: 2.25, human: { cane: 1 }, humanScale: 0.78, big: 1 },
  };
  const FRAMES = [];
  for (let y = 0; y < 5; y++) for (let i = 0; i < 4; i++) FRAMES.push({ name: 'walk', i, yaw: y * Math.PI / 4 });
  for (let i = 0; i < 2; i++) FRAMES.push({ name: 'atk', i, yaw: 0 });
  FRAMES.push({ name: 'pain', i: 0, yaw: 0 });
  for (let i = 0; i < 5; i++) FRAMES.push({ name: 'die', i, yaw: 0 });
  R.FRAMES = FRAMES;
  R.SHEET_COLS = 7;
  R.SHEET_ROWS = 4;
  R.frameOf = { walk: (i, dir) => dir * 4 + (i & 3), atk: (i) => 20 + i, pain: () => 22, die: (i) => 23 + i };

  /** Tamanho de cada fotograma: [largura, altura, pixels por unidade]. */
  const dims = (id, real) => { const a = R.ACTORS[id]; return real ? [236, 232, 190] : a.big ? [208, 216, 150] : a.wide ? [144, 128, 96] : [136, 134, 98]; };
  R.actorDims = dims;

  R.drawActor = (id, k, real) => {
    const A = R.ACTORS[id]; const fr = FRAMES[k];
    const [w, h, ppu] = dims(id, real);
    const S = new R.Sculpt(w, h, ppu, { yaw: fr.yaw, real, oy: h - (real ? 10 : 7), pitch: 0.06 });
    const p = real ? humanPose(fr.name, fr.i, A.human) : mpose[id](fr.name, fr.i);
    const J = bones(p, real ? 1 : A.b);
    const draw = () => (real ? P : G)[id](S, J, fr);
    if (p.fall) {
      const c = Math.min(1, p.fall / 1.5);
      S.with((q) => { const r = rotZ(-p.fall)([q[0], q[1], q[2]]); return [r[0] - (A.wide && !real ? 0.52 : 0.42) * c, r[1] + (0.07 + (id === 'carpideira' || id === 'cirio' ? 0.06 : 0) * (real ? 0 : 1)) * c + p.sink * 0.5, r[2]]; }, () => { draw(); if (!real) gorePool(S, fr, J); });
      if (!real) pool(S, fr);
    } else draw();
    return S.done();
  };
})(window.ROMARIA);
