// Desenhos de figurantes (noivo, damas de honor, polícia, velhote...) e de adereços
// (meeple, livros, cristais, cadeira, tubarão, cocós...). Tudo em coordenadas do mundo.

import { sprite, blit } from './sprites.js';
import { G } from './state.js';

function seg(ctx, a, b) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

/**
 * Figurante stickman. Opções:
 *  color, scale, walk (fase), moving, hunch (curvado), armFront/armBack (ângulos),
 *  dress (cor do vestido), tux (smoking), uniform (cor da farda), hat ('police' | 'cap'), capColor,
 *  hair ('grey' | 'bun' | 'long'), hairColor, cane, phone, bouquet, handcuffs, crown (coroa de flores)
 */
export function drawNpc(ctx, x, y, s, o = {}) {
  const c = o.color || '#e2e8f0';
  const sc = o.scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = c;
  const ph = o.walk || 0;
  const a = o.moving ? Math.sin(ph) * 0.7 : 0.2;
  const lean = o.hunch ? 10 * s : 0;
  const hip = [0, -36];
  const neck = [lean, -64];
  const head = [lean * 1.4, -78];

  if (o.dress) {
    ctx.fillStyle = o.dress;
    ctx.beginPath();
    ctx.moveTo(neck[0] - 5, -56);
    ctx.lineTo(-20, -8);
    ctx.lineTo(20, -8);
    ctx.lineTo(neck[0] + 5, -56);
    ctx.closePath();
    ctx.fill();
  }
  for (const aa of [a, -a]) {
    const knee = [hip[0] + Math.sin(aa) * s * 18, hip[1] + Math.cos(aa) * 18];
    seg(ctx, hip, knee);
    seg(ctx, knee, [knee[0] + Math.sin(aa - 0.15) * s * 18, knee[1] + Math.cos(aa - 0.15) * 18]);
  }
  if (o.tux) {
    ctx.fillStyle = '#111827';
    ctx.fillRect(neck[0] - 10, -66, 20, 34);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(neck[0] - 5, -66); ctx.lineTo(neck[0] + 5, -66); ctx.lineTo(neck[0], -50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.moveTo(neck[0], -63); ctx.lineTo(neck[0] - 6, -66); ctx.lineTo(neck[0] - 6, -60); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(neck[0], -63); ctx.lineTo(neck[0] + 6, -66); ctx.lineTo(neck[0] + 6, -60); ctx.closePath(); ctx.fill();
  } else if (o.uniform) {
    ctx.fillStyle = o.uniform;
    ctx.fillRect(neck[0] - 10, -66, 20, 32);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(neck[0] + s * 2, -60, 5, 5);
  } else if (!o.dress) {
    seg(ctx, hip, neck);
  }

  const shoulder = [neck[0], neck[1] + 4];
  const arm = (ang) => {
    const e = [shoulder[0] + Math.sin(ang) * s * 14, shoulder[1] + Math.cos(ang) * 14];
    const h = [e[0] + Math.sin(ang + 0.35) * s * 14, e[1] + Math.cos(ang + 0.35) * 14];
    seg(ctx, shoulder, e);
    seg(ctx, e, h);
    return h;
  };
  const af = o.armFront ?? (o.moving ? 0.3 - Math.sin(ph) * 0.6 : 0.4);
  const ab = o.armBack ?? (o.moving ? -0.3 + Math.sin(ph) * 0.6 : -0.3);
  arm(ab);
  const hand = arm(af);

  // Cabeça
  ctx.fillStyle = '#0d0f1a';
  ctx.beginPath(); ctx.arc(head[0], head[1], 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  if (o.hair === 'grey') {
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(head[0], head[1], 13, Math.PI * 0.9, Math.PI * 1.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(head[0], head[1], 13, Math.PI * 1.7, Math.PI * 2.1); ctx.stroke();
  } else if (o.hair === 'bun') {
    ctx.fillStyle = o.hairColor || '#78350f';
    ctx.beginPath(); ctx.arc(head[0] - s * 6, head[1] - 12, 6, 0, Math.PI * 2); ctx.fill();
  } else if (o.hair === 'long') {
    ctx.strokeStyle = o.hairColor || '#78350f';
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) seg(ctx, [head[0] - s * (4 + i * 3), head[1] - 9], [head[0] - s * (8 + i * 3), head[1] + 22]);
  }
  if (o.crown) {
    ['#f472b6', '#fde047', '#f8fafc', '#fb7185', '#a3e635'].forEach((col, i) => {
      ctx.fillStyle = col;
      const ang = Math.PI * (1.1 + i * 0.2);
      ctx.beginPath(); ctx.arc(head[0] + Math.cos(ang) * 12, head[1] + Math.sin(ang) * 12, 3.2, 0, Math.PI * 2); ctx.fill();
    });
  }
  if (o.hat === 'police') {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(head[0] - 13, head[1] - 17, 26, 8);
    ctx.fillRect(head[0] - (s > 0 ? 2 : 16), head[1] - 10, 18, 3);
    ctx.fillStyle = (G.tick >> 3) % 2 ? '#ef4444' : '#3b82f6'; // sirene no boné
    ctx.beginPath(); ctx.arc(head[0], head[1] - 20, 4, 0, Math.PI * 2); ctx.fill();
  } else if (o.hat === 'cap') {
    ctx.fillStyle = o.capColor || '#166534';
    ctx.beginPath(); ctx.arc(head[0], head[1] - 2, 11.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(s > 0 ? head[0] : head[0] - 17, head[1] - 4, 17, 4);
  }

  // Adereços na mão da frente
  if (o.cane) {
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 3;
    seg(ctx, hand, [hand[0] + s * 4, 0]);
  }
  if (o.phone) drawPhone(ctx, hand[0] + s * 4, hand[1] - 6, true);
  if (o.bouquet) {
    ['#f472b6', '#fde047', '#f8fafc', '#fb7185'].forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(hand[0] + (i % 2) * 5 * s, hand[1] - 4 - (i >> 1) * 5, 3.5, 0, Math.PI * 2); ctx.fill();
    });
  }
  if (o.handcuffs) {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(hand[0] + s * 4, hand[1], 4, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(hand[0] + s * 11, hand[1], 4, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

export function drawPhone(ctx, x, y, glow = true) {
  ctx.fillStyle = '#111827';
  ctx.fillRect(x - 5, y - 9, 10, 17);
  ctx.fillStyle = glow ? '#60a5fa' : '#334155';
  ctx.fillRect(x - 4, y - 7, 8, 12);
}

/** Meeple (peça de jogo de tabuleiro). */
export function drawMeeple(ctx, x, y, size = 14, color = '#facc15', rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const k = size / 14;
  ctx.scale(k, k);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#0b0b12';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, -10, 4.5, 0, Math.PI * 2);
  ctx.moveTo(-3, -6);
  ctx.lineTo(-11, -3); ctx.lineTo(-10, 1); ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 10); ctx.lineTo(-2, 10); ctx.lineTo(0, 5); ctx.lineTo(2, 10); ctx.lineTo(8, 10);
  ctx.lineTo(4, 0); ctx.lineTo(10, 1); ctx.lineTo(11, -3); ctx.lineTo(3, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Livro (manual de regras, sebentas, livros do furacão). */
export function drawBook(ctx, x, y, rot = 0, color = '#dc2626', label = null, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.fillRect(-13, -9, 26, 18);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-13, 6, 26, 3);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.fillRect(-13, -9, 4, 18);
  if (label) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 7px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 2, 2);
  }
  ctx.restore();
}

export function drawCrystal(ctx, x, y, rot, color = '#a78bfa') {
  // brilho à volta já pronto (imagem guardada) em vez de uma sombra desfocada em cada frame
  blit(ctx, sprite(`crystalglow|${color}`, 44, 44, 0, (g) => {
    const rg = g.createRadialGradient(22, 22, 2, 22, 22, 22);
    rg.addColorStop(0, `${color}cc`);
    rg.addColorStop(0.45, `${color}55`);
    rg.addColorStop(1, `${color}00`);
    g.fillStyle = rg;
    g.fillRect(0, 0, 44, 44);
  }), x - 22, y - 22);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(7, -2); ctx.lineTo(4, 11); ctx.lineTo(-4, 11); ctx.lineTo(-7, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.6)';
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(3, -2); ctx.lineTo(0, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** Cadeira de luta livre (desdobrável). */
export function drawChair(ctx, x, y, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 3;
  ctx.strokeRect(-10, -18, 20, 16);
  ctx.beginPath();
  ctx.moveTo(-10, -2); ctx.lineTo(-12, 16);
  ctx.moveTo(10, -2); ctx.lineTo(12, 16);
  ctx.moveTo(-12, 4); ctx.lineTo(12, 4);
  ctx.stroke();
  ctx.fillStyle = '#6b7280';
  ctx.fillRect(-10, -18, 20, 6);
  ctx.restore();
}

export function drawHeart(ctx, x, y, size, color = '#f472b6') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-14, -4, -8, -16, 0, -8);
  ctx.bezierCurveTo(8, -16, 14, -4, 0, 6);
  ctx.fill();
  ctx.restore();
}

export function drawBat(ctx, x, y, size, flap) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#1e1b2e';
  ctx.strokeStyle = '#a78bfa';
  ctx.lineWidth = 1;
  const f = Math.sin(flap) * 0.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-size * 0.6, -size * (0.6 + f), -size, -size * f * 0.5);
  ctx.quadraticCurveTo(-size * 0.5, 0, 0, size * 0.3);
  ctx.quadraticCurveTo(size * 0.5, 0, size, -size * f * 0.5);
  ctx.quadraticCurveTo(size * 0.6, -size * (0.6 + f), 0, 0);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Charro com ponta acesa. */
export function drawJoint(ctx, x, y, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#f5f5f4';
  ctx.fillRect(0, -1.5, 14, 3);
  ctx.fillStyle = (G.tick >> 2) % 2 ? '#f97316' : '#ef4444';
  ctx.fillRect(13, -1.5, 3, 3);
  ctx.restore();
}

export function drawShark(ctx, x, y, s, open) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, 1);
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(-50, 0);
  ctx.quadraticCurveTo(-10, -30, 40, -6);
  ctx.lineTo(50, -2 - open * 10);
  ctx.lineTo(42, 2);
  ctx.lineTo(50, 6 + open * 10);
  ctx.quadraticCurveTo(0, 22, -50, 0);
  ctx.lineTo(-66, -14);
  ctx.lineTo(-60, 2);
  ctx.lineTo(-66, 16);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath(); ctx.moveTo(-6, -20); ctx.lineTo(4, -42); ctx.lineTo(14, -16); ctx.fill(); // barbatana
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(20, 16, 42, 4); ctx.lineTo(30, 4); ctx.fill();
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(30 + i * 5, -4); ctx.lineTo(32 + i * 5, 2); ctx.lineTo(34 + i * 5, -4); ctx.fill(); }
  ctx.fillStyle = '#0b0b12';
  ctx.beginPath(); ctx.arc(26, -10, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawPoop(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#78350f';
  ctx.beginPath(); ctx.ellipse(0, -4, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -10, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(1, -15, 4, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // moscas
  for (let i = 0; i < 2; i++) {
    const a = G.tick * 0.2 + i * 3;
    ctx.fillStyle = '#0b0b12';
    ctx.fillRect(x + Math.cos(a) * 12, y - 22 + Math.sin(a * 1.3) * 5, 2, 2);
  }
}

/** Secretária da Daniela (vista de lado), com livros e candeeiro. s = para onde ela olha. */
export function drawDesk(ctx, s, sleepy = false) {
  ctx.save();
  ctx.scale(s, 1);
  ctx.fillStyle = '#7c4a1e';
  ctx.fillRect(8, -50, 70, 8);           // tampo
  ctx.fillStyle = '#5b3412';
  ctx.fillRect(60, -42, 16, 42);         // gaveta / frente
  ctx.fillRect(12, -42, 5, 42);          // perna
  ctx.fillStyle = '#a16207';
  ctx.fillRect(62, -36, 12, 3);
  ctx.fillRect(62, -22, 12, 3);
  // pilha de livros
  ['#dc2626', '#2563eb', '#16a34a', '#f59e0b'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(50 - (i % 2) * 3, -58 - i * 7, 26, 7);
  });
  // candeeiro
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(20, -50); ctx.lineTo(24, -76); ctx.lineTo(36, -82); ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.beginPath(); ctx.moveTo(32, -86); ctx.lineTo(44, -86); ctx.lineTo(40, -76); ctx.closePath(); ctx.fill();
  ctx.fillStyle = sleepy ? 'rgba(253,230,138,.08)' : 'rgba(253,230,138,.18)';
  ctx.beginPath(); ctx.moveTo(36, -78); ctx.lineTo(60, -50); ctx.lineTo(16, -50); ctx.closePath(); ctx.fill();
  // livro aberto em cima da mesa
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(24, -54, 22, 4);
  ctx.restore();
}

/** Gato ou cão (animais do Tiago, gato preto da Lara, polimorfia da Patricia). */
export function drawPet(ctx, x, y, kind, facing, phase, color, scale = 1) {
  ctx.save();
  ctx.translate(x, y - Math.abs(Math.sin(phase)) * 4);
  ctx.scale(facing * scale, scale);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#0b0b12';
  ctx.lineWidth = 1.5;
  if (kind === 'cat') {
    ctx.beginPath(); ctx.ellipse(0, -9, 12, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(11, -16, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(7, -20); ctx.lineTo(8, -27); ctx.lineTo(11, -21);
    ctx.moveTo(12, -21); ctx.lineTo(15, -27); ctx.lineTo(16, -19);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = color === '#111827' ? '#4b5563' : color;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-11, -10); ctx.quadraticCurveTo(-20, -14, -17, -24 + Math.sin(phase * 2) * 3); ctx.stroke();
    ctx.lineWidth = 2.5;
    for (const lx of [-7, 6]) { ctx.beginPath(); ctx.moveTo(lx, -5); ctx.lineTo(lx + Math.sin(phase * 2) * 2, 0); ctx.stroke(); }
    ctx.fillStyle = color === '#111827' ? '#fde047' : '#22c55e';
    ctx.fillRect(12, -18, 2, 2);
  } else {
    ctx.beginPath(); ctx.ellipse(0, -13, 17, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(16, -22, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(23, -19, 5, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0b0b12';
    ctx.beginPath(); ctx.arc(27, -20, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(17, -25, 2, 2);
    ctx.fillStyle = '#57381a';
    ctx.beginPath(); ctx.ellipse(11, -21, 3.5, 7, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-16, -15); ctx.lineTo(-23, -24 + Math.sin(phase * 3) * 3); ctx.stroke();
    ctx.lineWidth = 3.5;
    for (const lx of [-11, -5, 6, 12]) { ctx.beginPath(); ctx.moveTo(lx, -7); ctx.lineTo(lx + Math.sin(phase * 2 + lx) * 3, 0); ctx.stroke(); }
  }
  ctx.restore();
}
