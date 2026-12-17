// Efeitos visuais simples: partículas, textos flutuantes, faixas grandes e anéis.

import { G } from './state.js';
import { rnd } from './config.js';

/** Texto que sobe e desaparece (números de dano, "TOC!", etc.). */
export function popText(x, y, text, color, size = 20) {
  G.texts.push({ x, y, text, color, size, t: 55 });
}

/** Faixa grande a meio do ecrã (ultimates, dano procrastinado...). */
export function banner(text, color, sub = '', duration = 110, size = 78) {
  G.banners.push({ text, color, sub, t: duration, max: duration, size });
  if (G.banners.length > 3) G.banners.shift();
}

export function burst(x, y, color, n = 12, speed = 5, gravity = 0.15) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = Math.random() * speed;
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, color, life: rnd(20, 40), max: 40, size: rnd(2, 5), g: gravity });
  }
}

export function particle(p) {
  G.particles.push({ g: 0, size: 4, max: p.life, ...p });
}

/** Onda de choque elíptica que cresce até ao raio R. */
export function ring(x, y, color, R, duration = 24, width = 6) {
  G.effects.push({
    t: duration, max: duration,
    draw(ctx, e) {
      const p = 1 - e.t / e.max;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 1 - p;
      ctx.lineWidth = width * (1 - p) + 1;
      ctx.beginPath();
      ctx.ellipse(x, y, R * p, R * p * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    },
  });
}

export function screenFlash(color, alpha) {
  G.flash = { color, alpha };
}

export function addShake(amount) {
  G.shake = Math.max(G.shake, amount);
}

export function updateFx() {
  G.particles = G.particles.filter((p) => {
    p.x += p.vx; p.y += p.vy; p.vy += p.g;
    return --p.life > 0;
  });
  G.texts = G.texts.filter((t) => { t.y -= 0.8; return --t.t > 0; });
  G.banners = G.banners.filter((b) => --b.t > 0);
  if (G.flash) {
    G.flash.alpha -= 0.025;
    if (G.flash.alpha <= 0) G.flash = null;
  }
  G.shake *= 0.86;
  if (G.cutIn && --G.cutIn.t <= 0) G.cutIn = null;
}

// ====================================================================== "fluff" dos golpes

/**
 * Rasto em arco de um golpe, preso ao lutador. Ângulos em radianos para quem olha para a direita
 * (0 = frente, -π/2 = cima); vira sozinho quando o lutador olha para a esquerda.
 */
export function slash(f, { ox = 20, oy = -60, r = 44, a0 = -1.4, a1 = 1.0, color, width = 10, dur = 12 } = {}) {
  const c = color || f.def.color;
  const s = f.facing;
  G.effects.push({
    t: dur, max: dur,
    draw(ctx, e) {
      const p = 1 - e.t / e.max;
      const sweep = Math.min(1, p * 2.5);
      const tail = Math.max(0, p * 1.6 - 0.6);
      const cx = f.x + ox * s;
      const cy = f.y + oy;
      const map = (a) => (s > 0 ? a : Math.PI - a);
      const from = a0 + (a1 - a0) * tail;
      const to = a0 + (a1 - a0) * sweep;
      if (to <= from) return;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85 * (1 - p * 0.6);
      ctx.strokeStyle = c;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cx, cy, r, map(from), map(to), s < 0);
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = width * 0.35;
      ctx.beginPath();
      ctx.arc(cx, cy, r, map(from), map(to), s < 0);
      ctx.stroke();
    },
  });
}

/** Estrela de impacto no ponto do golpe. */
export function impact(x, y, color, size = 26, dur = 10) {
  const rot = Math.random() * Math.PI;
  G.effects.push({
    t: dur, max: dur,
    draw(ctx, e) {
      const p = 1 - e.t / e.max;
      const R = size * (0.6 + p * 0.8);
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = 1 - p;
      for (const [rr, col] of [[R, color], [R * 0.55, '#fff']]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const k = i % 2 ? 0.42 : 1;
          ctx.lineTo(Math.cos(a) * rr * k, Math.sin(a) * rr * k);
        }
        ctx.closePath();
        ctx.fill();
      }
    },
  });
}

/** Balão de fala de banda desenhada. */
export function bubble(x, y, text, color = '#0b0b12', dur = 60) {
  G.effects.push({
    t: dur, max: dur,
    draw(ctx, e) {
      const age = e.max - e.t;
      const sc = age < 6 ? 0.5 + age / 12 : 1;
      ctx.translate(x, y - age * 0.3);
      ctx.scale(sc, sc);
      ctx.globalAlpha = Math.min(1, e.t / 12);
      ctx.font = 'bold 17px system-ui, "Segoe UI", sans-serif';
      const w = ctx.measureText(text).width + 22;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#0b0b12';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -34, w, 30, 12);
      ctx.moveTo(-8, -5); ctx.lineTo(-2, 8); ctx.lineTo(6, -5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillRect(-7, -7, 12, 4);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.fillText(text, 0, -13);
    },
  });
}

/** Carimbo grande que "cai" no ecrã (CULPADO!, FORA DE JOGO...). */
export function stamp(x, y, text, color = '#ef4444', dur = 70, size = 44) {
  G.effects.push({
    t: dur, max: dur,
    draw(ctx, e) {
      const age = e.max - e.t;
      const sc = age < 8 ? 2.2 - (age / 8) * 1.2 : 1;
      ctx.translate(x, y);
      ctx.rotate(-0.18);
      ctx.scale(sc, sc);
      ctx.globalAlpha = Math.min(1, e.t / 15);
      ctx.font = `${size}px Impact, "Arial Black", sans-serif`;
      const w = ctx.measureText(text).width + 30;
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.strokeRect(-w / 2, -size * 0.75, w, size * 1.1);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.fillText(text, 0, size * 0.22);
    },
  });
}

/** Emojis/ícones que saltam do ponto de impacto (📈, 🐾, 💧, §...). */
export function iconBurst(x, y, icons, n = 4, size = 18) {
  for (let i = 0; i < n; i++) {
    const icon = icons[(Math.random() * icons.length) | 0];
    const vx = rnd(-3, 3);
    let vy = rnd(-6, -3);
    let px = x;
    let py = y;
    const dur = 40;
    G.effects.push({
      t: dur, max: dur,
      upd() { px += vx; py += vy; vy += 0.25; },
      draw(ctx, e) {
        ctx.globalAlpha = Math.min(1, e.t / 12);
        ctx.font = `${size}px system-ui, "Segoe UI Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText(icon, px, py);
      },
    });
  }
}

/** Linhas de velocidade atrás de quem corre muito. */
export function speedLines(f, color = '#fff') {
  const s = Math.sign(f.vx) || f.facing;
  for (let i = 0; i < 2; i++) {
    G.particles.push({
      x: f.x - s * rnd(20, 40), y: f.y - rnd(10, 85), vx: -s * rnd(6, 10), vy: 0,
      color, life: 10, max: 10, size: 2, g: 0, streak: rnd(18, 34),
    });
  }
}

/** Apresentação do ultimate: faixa com a personagem, ecrã escurece e câmara lenta. */
export function cutIn(f, title, sub) {
  G.cutIn = { f, title, sub, t: 34, max: 34 }; // dura ~1s (o mundo anda a meia velocidade)
}

/** Pó a levantar do chão. */
export function dust(x, y, n = 8, spread = 2.5) {
  for (let i = 0; i < n; i++) {
    G.particles.push({ x: x + rnd(-10, 10), y, vx: rnd(-spread, spread), vy: -rnd(0.3, 1.8), color: '#c4b5a5', life: rnd(18, 30), max: 30, size: rnd(3, 6), g: -0.02 });
  }
}
