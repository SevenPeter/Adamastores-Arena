// Desenho dos lutadores (stickmen com acessórios de cada personagem, bicicleta do Filipe,
// secretária da Daniela, formas especiais: gato, furacão, luchador...).

import { G } from './state.js';
import { FONT, clamp, lerp } from './config.js';
import { has } from './combat.js';
import { drawPet, drawMeeple, drawBook, drawBat, drawJoint, drawDesk, drawPhone, drawHeart } from './npc.js';

function seg(ctx, a, b) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

function drawHead(ctx, h, color, r = 11) {
  ctx.fillStyle = '#0d0f1a';
  ctx.beginPath(); ctx.arc(h[0], h[1], r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = color;
  ctx.stroke();
}

function drawGavel(ctx, hand, angle) {
  ctx.save();
  ctx.translate(hand[0], hand[1]);
  ctx.rotate(angle);
  ctx.fillStyle = '#78350f'; ctx.fillRect(-3, -3, 26, 6);
  ctx.fillStyle = '#a16207'; ctx.fillRect(20, -14, 16, 28);
  ctx.fillStyle = '#fbbf24'; ctx.fillRect(23, -14, 3, 28); ctx.fillRect(30, -14, 3, 28);
  ctx.restore();
}

/** Folha de lei (também usada pelos projéteis do Pires). */
export function drawPaper(ctx, x, y, rot, label, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-10, -13, 20, 26);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-7, -7 + i * 5); ctx.lineTo(7, -7 + i * 5); ctx.stroke(); }
  if (label) {
    ctx.rotate(-rot);
    ctx.font = `bold 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e9d5ff';
    ctx.fillText(label, 0, -18);
  }
  ctx.restore();
}

/** Cabelo comprido / apanhado / rabo-de-cavalo / afro / curto. */
function drawHair(ctx, head, s, type, color) {
  const [hx, hy] = head;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (type === 'long') {
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) seg(ctx, [hx - s * (2 + i * 3), hy - 10], [hx - s * (7 + i * 3), hy + 22 + (i % 2) * 4]);
    ctx.beginPath(); ctx.arc(hx, hy - 1, 12, Math.PI * 1.05, Math.PI * 1.95); ctx.lineWidth = 5; ctx.stroke();
  } else if (type === 'bun') {
    ctx.beginPath(); ctx.arc(hx - s * 5, hy - 14, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(hx, hy - 1, 12, Math.PI * 1.05, Math.PI * 1.95); ctx.lineWidth = 4; ctx.stroke();
  } else if (type === 'pony') {
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(hx - s * 9, hy - 8); ctx.quadraticCurveTo(hx - s * 26, hy - 4, hx - s * 20, hy + 16); ctx.stroke();
    ctx.beginPath(); ctx.arc(hx, hy - 1, 12, Math.PI * 1.05, Math.PI * 1.95); ctx.lineWidth = 4; ctx.stroke();
  } else if (type === 'afro') {
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * (0.85 + i * 0.19);
      ctx.beginPath(); ctx.arc(hx + Math.cos(a) * 13, hy - 2 + Math.sin(a) * 13, 6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (type === 'short') {
    ctx.beginPath(); ctx.arc(hx, hy - 1, 12, Math.PI * 1.0, Math.PI * 2.0); ctx.lineWidth = 5; ctx.stroke();
  }
  ctx.restore();
}

/** Vestido (triângulo do ombro até abaixo da anca). */
function drawDress(ctx, neck, hip, color, s, flare = 22) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(neck[0] - 6, neck[1] + 6);
  ctx.lineTo(neck[0] + 6, neck[1] + 6);
  ctx.lineTo(hip[0] + flare + s * 2, hip[1] + 20);
  ctx.lineTo(hip[0] - flare + s * 2, hip[1] + 20);
  ctx.closePath();
  ctx.fill();
}

function drawFlowerCrown(ctx, head) {
  ['#f472b6', '#fde047', '#f8fafc', '#fb7185', '#a3e635', '#f9a8d4', '#fde047'].forEach((col, i) => {
    const ang = Math.PI * (1.0 + i * 0.167);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(head[0] + Math.cos(ang) * 12, head[1] + Math.sin(ang) * 12, 3.4, 0, Math.PI * 2); ctx.fill();
  });
}

// ---------------------------------------------------------------- La Mysteria: aspeto aleatório
const UNK_COLORS = ['#f472b6', '#f87171', '#fbbf24', '#34d399', '#60a5fa', '#a78bfa', '#fb923c', '#e879f9', '#2dd4bf'];
const UNK_HAIR = ['long', 'bun', 'short', 'afro', 'pony'];
const UNK_ACC = ['shades', 'hat', 'earrings', 'bow', 'mask', 'none'];
const UNK_HAIRCOL = ['#78350f', '#fde68a', '#1f2937', '#b91c1c', '#f472b6', '#e5e7eb', '#22d3ee'];

/** Muda a cada meio segundo (e cada lutador tem a sua sequência). */
export function unknownLook(f) {
  const k = Math.floor(G.tick / 30) + f.side * 13;
  const r = (n) => Math.abs(Math.sin(k * 12.9898 + n * 78.233) * 43758.5453) % 1;
  return {
    color: UNK_COLORS[(r(1) * UNK_COLORS.length) | 0],
    hair: UNK_HAIR[(r(2) * UNK_HAIR.length) | 0],
    acc: UNK_ACC[(r(3) * UNK_ACC.length) | 0],
    dress: r(4) < 0.6 ? UNK_COLORS[(r(5) * UNK_COLORS.length) | 0] : null,
    hairColor: UNK_HAIRCOL[(r(6) * UNK_HAIRCOL.length) | 0],
    bag: UNK_COLORS[(r(7) * UNK_COLORS.length) | 0],
  };
}

// ====================================================================== entrada
export function drawFighter(ctx, f) {
  if (f.dead || f.out) return;
  const s = f.facing;
  const c = f.def.color;

  if (has(f, 'vanish')) { // invisível: só uns "?" no ar
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbcfe8';
    ctx.fillText('?', f.x + Math.sin(G.tick * 0.3) * 10, f.y - 50 + Math.cos(G.tick * 0.2) * 8);
    ctx.restore();
    return;
  }

  const cat = has(f, 'polymorph');
  if (f.pets && !cat) f.pets.forEach((p) => { if (!p.away) drawPet(ctx, p.x, p.y, p.kind, s, p.phase, p.color); });

  ctx.save();
  ctx.translate(f.x, f.y);
  if (f.inv > 0 && !f.dash && (G.tick >> 2) % 2) ctx.globalAlpha = 0.35;
  if (f.buff.efficiency > 0) {
    ctx.fillStyle = `rgba(61,165,255,${0.15 + 0.1 * Math.sin(G.tick * 0.3)})`;
    ctx.beginPath(); ctx.ellipse(0, -48, 42, 60, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (has(f, 'incense')) {
    ctx.fillStyle = `rgba(139,92,246,${0.18 + 0.08 * Math.sin(G.tick * 0.2)})`;
    ctx.beginPath(); ctx.ellipse(0, -48, 40, 62, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (has(f, 'high')) {
    ctx.fillStyle = `rgba(134,239,172,${0.14 + 0.08 * Math.sin(G.tick * 0.15)})`;
    ctx.beginPath(); ctx.ellipse(0, -48, 46, 64, 0, 0, Math.PI * 2); ctx.fill();
  }

  if (cat) { // Polimorfia da Patricia: um gato grande com a cor da personagem
    drawPet(ctx, 0, 0, 'cat', s, f.walk, c, 2.3);
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbcfe8';
    ctx.fillText(f.def.name, 0, -72);
    ctx.restore();
    return;
  }
  if (has(f, 'hurricane')) {
    drawHurricane(ctx);
    ctx.restore();
    return;
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = c;
  const anim = f.animT > 0 ? f.anim : null;
  const progress = f.animMax ? 1 - f.animT / f.animMax : 0;
  const pose = has(f, 'setback') ? f.def.setback.pose : has(f, 'chore') ? f.chorePose : null;
  if (f.def.id === 'filipe') drawBiker(ctx, f, anim, progress, s, c, pose);
  else if (f.def.id === 'daniela') drawDaniela(ctx, f, anim, progress, s, c, pose);
  else drawStickman(ctx, f, anim, progress, s, c, pose);
  ctx.restore();
}

function drawHurricane(ctx) {
  const t = G.tick;
  for (let i = 0; i < 7; i++) {
    const y = -8 - i * 16;
    const r = 12 + i * 7;
    ctx.strokeStyle = i % 2 ? 'rgba(139,92,246,.75)' : 'rgba(196,181,253,.5)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(Math.sin(t * 0.25 + i) * 7, y, r, r * 0.28, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const cols = ['#dc2626', '#2563eb', '#16a34a', '#f59e0b'];
  for (let i = 0; i < 10; i++) {
    const a = t * 0.22 + i * 0.63;
    const y = -12 - ((i * 11) % 100);
    const r = 16 + (-y) * 0.42;
    const x = Math.cos(a) * r;
    if (Math.sin(a) < -0.2) ctx.globalAlpha = 0.6;
    if (i % 2) drawBook(ctx, x, y, a, cols[i % 4], null, 0.6);
    else drawBat(ctx, x, y, 9, t * 0.6 + i);
    ctx.globalAlpha = 1;
  }
}

// ====================================================================== stickman genérico
function drawStickman(ctx, f, anim, pr, s, c, pose) {
  const id = f.def.id;
  const wrestler = f.form === 'wrestler';
  let oy = 0;

  // Rotações de corpo inteiro (pirueta, carrinho, cotovelada)
  if (anim === 'spin') ctx.scale(Math.cos(pr * Math.PI * 4) || 0.05, 1);
  if (anim === 'elbow' && !f.onGround) { ctx.translate(0, -30); ctx.rotate(s * (f.vy > 0 ? 1.2 : 0.3)); ctx.translate(0, 30); }

  // Lara: tudo em preto com brilho violeta
  const dark = id === 'lara';
  const look = id === 'unknown' ? unknownLook(f) : null;
  const limb = dark ? '#1a1025' : look ? look.color : c;
  if (dark) { ctx.shadowColor = '#8b5cf6'; ctx.shadowBlur = 10; }
  ctx.strokeStyle = limb;

  const surfing = id === 'fabian' || anim === 'slide'; // Petra Slide da La Mysteria também é de prancha
  if (surfing) {
    if (f.dash) {
      ctx.fillStyle = 'rgba(34,211,238,.75)';
      ctx.beginPath();
      ctx.moveTo(-s * 70, 4);
      ctx.quadraticCurveTo(-s * 40, -50, s * 10, -30);
      ctx.quadraticCurveTo(s * 40, -10, s * 50, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = id === 'fabian' ? '#fde047' : '#f9a8d4';
    ctx.beginPath(); ctx.ellipse(0, -5, 46, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = id === 'fabian' ? c : '#be185d';
    ctx.fillRect(-40, -6, 80, 2.5);
    if (pose === 'repair') { // dentada do tubarão na prancha
      ctx.fillStyle = '#2a1745';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(s * (38 + i * 2), -10 + i * 5, 7, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.strokeStyle = limb;
    oy = -9;
  }

  const crouch = pose === 'crouch' || pose === 'repair' || anim === 'crouch';
  if (crouch) oy += 16;
  const still = !!pose || anim === 'grab';
  const lean = still ? 0 : clamp(f.vx, -8, 8) * 0.9;
  const hip = [lean * 0.2, -36 + oy];
  const neck = [lean + (crouch ? s * 8 : 0), -66 + oy];
  const head = [lean * 1.2 + (crouch ? s * 12 : 0), -80 + oy];
  const moving = f.onGround && Math.abs(f.vx) > 0.6 && !pose;

  // Pernas (ângulos a partir da vertical, positivo = para a frente)
  let a1;
  let a2;
  if (surfing) { a1 = 0.45; a2 = -0.45; }
  else if (crouch) { a1 = 1.3; a2 = -0.5; }
  else if (!f.onGround) { a1 = 0.8; a2 = -0.25; }
  else if (moving) { a1 = Math.sin(f.walk) * 0.7; a2 = -a1; }
  else { a1 = 0.2; a2 = -0.2; }
  if (f.blocking) { a1 = 0.35; a2 = -0.35; }

  // Vestidos por baixo das pernas e do tronco
  const dressCol = id === 'diana' ? '#f8fafc' : dark ? '#140a22' : look ? look.dress : null;
  for (const a of [a1, a2]) {
    const knee = [hip[0] + Math.sin(a) * s * 18, hip[1] + Math.cos(a) * 18];
    const b = a - (crouch ? 2.2 : f.onGround ? 0.15 : -0.6);
    seg(ctx, hip, knee);
    seg(ctx, knee, [knee[0] + Math.sin(b) * s * 18, knee[1] + Math.cos(b) * 18]);
  }
  if (dressCol) {
    drawDress(ctx, neck, hip, dressCol, s, id === 'diana' ? 26 : 20);
    if (id === 'diana') { // folhos do vestido de noiva
      ctx.fillStyle = '#e2e8f0';
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.arc(hip[0] + i * 10 + s * 2, hip[1] + 20, 5, 0, Math.PI); ctx.fill(); }
    }
    if (dark) { ctx.strokeStyle = '#7c3aed'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = limb; }
  }
  if (wrestler) { // calções de luchador
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(hip[0] - 10, hip[1] - 6, 20, 12);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(hip[0] - 10, hip[1] - 7, 20, 3);
  }
  if (!dressCol) seg(ctx, hip, neck);
  else seg(ctx, [neck[0], neck[1] + 2], [neck[0], neck[1] + 8]);

  // Braços
  let af;
  let ab;
  if (!f.onGround) { af = 2.3; ab = -2.1; }
  else if (moving) { af = 0.3 - Math.sin(f.walk) * 0.6; ab = -0.3 + Math.sin(f.walk) * 0.6; }
  else { af = 0.35 + Math.sin(G.tick * 0.05) * 0.06; ab = -0.3; }
  if (f.blocking) { af = 1.9; ab = 1.5; }
  if (anim === 'jab') af = 1.57;
  else if (anim === 'throw') af = pr < 0.4 ? -1.1 : 2.0;
  else if (anim === 'smash') af = lerp(3.5, 0.9, Math.min(1, pr * 1.8));
  else if (anim === 'swipe') af = lerp(-0.9, 2.4, pr);
  else if (anim === 'shout') { af = 2.8; ab = -2.8; }
  else if (anim === 'paper') { af = 1.35; ab = 1.0; }
  else if (anim === 'grab') { af = pr < 0.4 ? 1.5 : lerp(1.5, 3.4, (pr - 0.4) / 0.6); ab = af - 0.2; }
  else if (anim === 'spin') { af = 1.6; ab = -1.6; }
  else if (anim === 'slide') { af = 1.7; ab = -1.5; }
  else if (anim === 'elbow') { af = 1.9; ab = -2.4; }
  else if (anim === 'crouch') { af = 0.9; ab = -0.2; }
  if (pose === 'talk') { af = 1.2 + Math.sin(G.tick * 0.25) * 0.4; ab = -0.2; }
  else if (pose === 'phone' || pose === 'eat') { af = 2.75; ab = 0.9; }
  else if (pose === 'crouch') { af = 0.7 + Math.sin(G.tick * 0.2) * 0.3; ab = 0.3; }
  else if (pose === 'repair') { af = 1.1 + Math.sin(G.tick * 0.5) * 0.6; ab = 0.6; }
  else if (pose === 'still') { af = 0.15; ab = -0.15; }
  if (f.stun > 0 && f.offside > 0) { af = 0.2; ab = -0.2; }
  if (has(f, 'arrested')) { af = -0.6; ab = -0.9; } // mãos atrás das costas

  const shoulder = [neck[0], neck[1] + 6];
  const arm = (a) => {
    const elbow = [shoulder[0] + Math.sin(a) * s * 14, shoulder[1] + Math.cos(a) * 14];
    const hand = [elbow[0] + Math.sin(a + 0.35) * s * 14, elbow[1] + Math.cos(a + 0.35) * 14];
    seg(ctx, shoulder, elbow);
    seg(ctx, elbow, hand);
    return hand;
  };
  const backHand = arm(ab);
  const frontHand = arm(af);
  ctx.shadowBlur = 0;
  drawHead(ctx, head, dark ? '#8b5cf6' : look ? look.color : c);
  const [hx, hy] = head;

  // Acessórios de cada personagem
  if (id === 'pedro') { // óculos e gravata
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#e0f2fe';
    ctx.beginPath(); ctx.arc(hx + s * 4, hy - 1, 3.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(hx + s * 11, hy - 1, 3, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    seg(ctx, [neck[0], neck[1] + 2], [neck[0] + s, neck[1] + 14]);
  }
  if (id === 'fabian') { // cabelo de surfista
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = -2.3 + i * 0.35;
      const p = [hx + Math.cos(a) * s * 10, hy + Math.sin(a) * 10];
      seg(ctx, p, [p[0] - s * 9, p[1] - 5]);
    }
    if (pose === 'repair') { // martelo
      ctx.save();
      ctx.translate(frontHand[0], frontHand[1]);
      ctx.rotate(s * (0.6 + Math.sin(G.tick * 0.5) * 0.6));
      ctx.fillStyle = '#a16207'; ctx.fillRect(-2, -14, 4, 16);
      ctx.fillStyle = '#9ca3af'; ctx.fillRect(-7, -18, 14, 6);
      ctx.restore();
    }
  }
  if (id === 'pires') { // peruca de juiz, martelo e folhas
    ctx.fillStyle = '#f1f5f9';
    for (const yy of [-4, 3, 10]) { ctx.beginPath(); ctx.arc(hx - s * 11, hy + yy, 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.arc(hx - s * 3, hy - 11, 5, 0, Math.PI * 2); ctx.fill();
    drawGavel(ctx, frontHand, Math.atan2(Math.cos(af + 0.35), Math.sin(af + 0.35) * s));
    drawPaper(ctx, backHand[0], backHand[1] + 4, 0.2 * s, null, 0.7);
  }
  if (id === 'tiago') {
    if (wrestler) { // máscara de luchador
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath(); ctx.arc(hx, hy, 11.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.ellipse(hx + s * 5, hy - 2, 4.5, 3, s * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(hx - s * 2, hy - 2, 3.5, 2.6, -s * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx - s * 4, hy - 11); ctx.lineTo(hx + s * 2, hy - 5); ctx.lineTo(hx + s * 8, hy - 11); ctx.stroke();
      ctx.fillStyle = '#0d0f1a';
      ctx.beginPath(); ctx.arc(hx + s * 5, hy - 2, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ef4444'; // capa
      ctx.lineWidth = 3;
      seg(ctx, [neck[0], neck[1] + 2], [neck[0] - s * 14, neck[1] + 30 + Math.sin(G.tick * 0.2) * 3]);
    } else { // boné e folha de estatísticas
      ctx.fillStyle = '#166534';
      ctx.beginPath(); ctx.arc(hx, hy - 2, 11.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(s > 0 ? hx : hx - 17, hy - 4, 17, 4);
      if (anim === 'paper') drawPaper(ctx, frontHand[0] + s * 6, frontHand[1] - 4, 0, null, 1.2);
    }
  }
  if (id === 'patricia') { // rabo-de-cavalo e meeple na mão
    drawHair(ctx, head, s, 'pony', '#b45309');
    drawMeeple(ctx, frontHand[0] + s * 4, frontHand[1] - 6, anim === 'swipe' ? 16 : 12, '#facc15', s * 0.2);
  }
  if (id === 'lara') { // cabelo preto comprido, colar com cristal
    drawHair(ctx, head, s, 'long', '#0b0614');
    ctx.fillStyle = '#a78bfa';
    ctx.beginPath(); ctx.arc(neck[0] + s * 2, neck[1] + 10, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c4b5fd';
    ctx.beginPath(); ctx.arc(hx + s * 5, hy - 2, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  if (id === 'diana') { // véu, coroa de flores e bouquet
    ctx.fillStyle = 'rgba(248,250,252,.45)';
    ctx.beginPath();
    ctx.moveTo(hx - s * 4, hy - 10);
    ctx.quadraticCurveTo(hx - s * 30, hy + 6 + Math.sin(G.tick * 0.12) * 4, hx - s * 22, hy + 46);
    ctx.lineTo(hx - s * 8, hy + 10);
    ctx.closePath();
    ctx.fill();
    drawHair(ctx, head, s, 'bun', '#78350f');
    drawFlowerCrown(ctx, head);
    if (anim !== 'grab') {
      ['#f472b6', '#fde047', '#f8fafc', '#fb7185'].forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(backHand[0] + (i % 2) * 5 * s, backHand[1] - 4 - (i >> 1) * 5, 3.5, 0, Math.PI * 2); ctx.fill();
      });
    }
  }
  if (id === 'unknown') {
    drawHair(ctx, head, s, look.hair, look.hairColor);
    if (look.acc === 'shades') { ctx.fillStyle = '#0b0b12'; ctx.fillRect(hx + s * 1 - (s < 0 ? 12 : 0), hy - 4, 12, 5); }
    else if (look.acc === 'hat') { ctx.fillStyle = look.color; ctx.fillRect(hx - 16, hy - 12, 32, 4); ctx.fillRect(hx - 9, hy - 22, 18, 11); }
    else if (look.acc === 'earrings') { ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(hx - s * 2, hy + 10, 3, 0, Math.PI * 2); ctx.fill(); }
    else if (look.acc === 'bow') { ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.moveTo(hx, hy - 12); ctx.lineTo(hx - 8, hy - 18); ctx.lineTo(hx - 8, hy - 6); ctx.lineTo(hx + 8, hy - 18); ctx.lineTo(hx + 8, hy - 6); ctx.closePath(); ctx.fill(); }
    else if (look.acc === 'mask') { ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = look.color; ctx.fillText('?', hx + s * 3, hy + 5); }
    // carteira (Milf Strike!)
    ctx.save();
    ctx.translate(frontHand[0], frontHand[1]);
    ctx.rotate(anim === 'swipe' ? s * pr * 3 : 0);
    ctx.strokeStyle = '#0b0b12';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 2, 6, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = look.bag;
    ctx.fillRect(-9, 2, 18, 13);
    ctx.restore();
    if (G.tick % 30 < 3) { // "flash" quando o aspeto muda
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.ellipse(0, -48, 34, 56, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (id === 'dummy') { // alvo no peito
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(neck[0], -50, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(neck[0], -50, 3, 0, Math.PI * 2); ctx.stroke();
  }
  if (pose === 'phone') drawPhone(ctx, frontHand[0] + s * 2, frontHand[1] + 2, true);
  if (has(f, 'arrested')) { // algemas
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(backHand[0], backHand[1], 4, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(frontHand[0], frontHand[1], 4, 0, Math.PI * 2); ctx.stroke();
  }
}

// ====================================================================== Filipe de bicicleta
function drawBiker(ctx, f, anim, pr, s, c, pose) {
  if (anim === 'wheelie') { // empina à volta da roda de trás
    ctx.translate(-26 * s, -17);
    ctx.rotate(-0.45 * s);
    ctx.translate(26 * s, 17);
  }
  const spin = pose ? 0 : f.walk * 0.9;
  const smoking = pose === 'smoke' || has(f, 'high') || anim === 'smoke';

  // Rodas
  ctx.strokeStyle = '#cbd5e1';
  for (const wx of [-26, 26]) {
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(wx * s, -17, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const a = spin + (i * Math.PI) / 3;
      seg(ctx, [wx * s + Math.cos(a) * 15, -17 + Math.sin(a) * 15], [wx * s - Math.cos(a) * 15, -17 - Math.sin(a) * 15]);
    }
  }

  // Quadro
  ctx.strokeStyle = c;
  ctx.lineWidth = 4;
  seg(ctx, [-26 * s, -17], [0, -17]);
  seg(ctx, [0, -17], [-8 * s, -44]);
  seg(ctx, [-8 * s, -44], [-26 * s, -17]);
  seg(ctx, [0, -17], [20 * s, -46]);
  seg(ctx, [26 * s, -17], [20 * s, -46]);
  seg(ctx, [20 * s, -46], [14 * s, -52]);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(s > 0 ? -16 : 0, -48, 16, 4);

  // Ciclista a pedalar
  const hip = [-8 * s, -50];
  const neck = [3 * s, -78];
  const head = [9 * s, -91];
  ctx.lineWidth = 5;
  for (const off of [0, Math.PI]) {
    const pa = spin + off;
    const pedal = [Math.cos(pa) * 9, -17 + Math.sin(pa) * 9];
    const knee = [(hip[0] + pedal[0]) / 2 + 9 * s, (hip[1] + pedal[1]) / 2 - 5];
    seg(ctx, hip, knee);
    seg(ctx, knee, pedal);
  }
  seg(ctx, hip, neck);
  const sh = [neck[0] - s, neck[1] + 6];
  if (anim === 'bell') {
    const t = Math.sin(pr * Math.PI);
    const elbow = [sh[0] + s * (14 + 16 * t), sh[1] + 8 - 6 * t];
    seg(ctx, sh, elbow);
    seg(ctx, elbow, [sh[0] + s * (26 + 18 * t), sh[1] + 12 - 10 * t]);
  } else if (smoking && (pose === 'smoke' || anim === 'smoke' || (G.tick % 120) < 50)) { // mão ao charro
    const elbow = [sh[0] + s * 12, sh[1] + 10];
    seg(ctx, sh, elbow);
    seg(ctx, elbow, [head[0] + s * 6, head[1] + 6]);
  } else {
    const elbow = [sh[0] + s * 7, sh[1] + 12];
    seg(ctx, sh, elbow);
    seg(ctx, elbow, [14 * s, -52]);
  }
  drawHead(ctx, head, c);
  ctx.fillStyle = '#ff8a00'; // capacete
  ctx.beginPath(); ctx.arc(head[0], head[1] - 2, 12.5, Math.PI, 0); ctx.fill();
  if (smoking) drawJoint(ctx, head[0] + s * 8, head[1] + 4, s > 0 ? 0.2 : Math.PI - 0.2);
  if (has(f, 'hangover')) { // cara verde da ressaca
    ctx.fillStyle = 'rgba(163,230,53,.45)';
    ctx.beginPath(); ctx.arc(head[0], head[1], 10, 0, Math.PI * 2); ctx.fill();
  }
}

// ====================================================================== Daniela atrás da secretária
function drawDaniela(ctx, f, anim, pr, s, c, pose) {
  const sleepy = pose === 'sleep';
  const studying = has(f, 'study');
  drawDesk(ctx, s, sleepy);

  // Cadeira de escritório com rodinhas
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  seg(ctx, [-s * 4, -30], [-s * 4, -8]);
  seg(ctx, [-s * 16, -4], [s * 10, -4]);
  ctx.fillStyle = '#334155';
  ctx.fillRect(-14, -34, 26, 5);
  ctx.fillRect(-s * 16 - 2, -62, 4, 30);
  for (const wx of [-14, 8]) { ctx.beginPath(); ctx.arc(wx * s, -2, 3, 0, Math.PI * 2); ctx.fill(); }

  ctx.strokeStyle = c;
  ctx.lineWidth = 5;
  const hip = [0, -38];
  const bob = studying ? Math.sin(G.tick * 0.3) * 2 : 0;
  const neck = sleepy ? [s * 26, -58] : [s * 16, -64 + bob];
  const head = sleepy ? [s * 40, -60] : [s * 28, -72 + bob]; // debruçada sobre a secretária
  // pernas por baixo da mesa
  seg(ctx, hip, [s * 20, -36]);
  seg(ctx, [s * 20, -36], [s * 22, -4]);
  seg(ctx, hip, neck);

  const sh = [neck[0] - s * 2, neck[1] + 6];
  let hand;
  let hand2;
  if (anim === 'smash') { // levanta o Código Civil e bate
    const k = Math.min(1, pr * 1.8);
    hand = [sh[0] + s * lerp(2, 30, k), sh[1] + lerp(-34, 4, k)];
    hand2 = [sh[0] + s * 22, sh[1] + 12];
  } else if (anim === 'throw') {
    hand = [sh[0] + s * 34, sh[1] - 10];
    hand2 = [sh[0] + s * 22, sh[1] + 12];
  } else if (sleepy) {
    hand = [sh[0] + s * 30, -52];
    hand2 = [sh[0] + s * 22, -52];
  } else {
    const flip = studying ? Math.sin(G.tick * 0.4) * 6 : 0;
    hand = [sh[0] + s * (26 + flip), -54];
    hand2 = [sh[0] + s * 18, -53];
  }
  for (const h of [hand2, hand]) {
    const el = [(sh[0] + h[0]) / 2 - s * 2, (sh[1] + h[1]) / 2 + 6];
    seg(ctx, sh, el);
    seg(ctx, el, h);
  }
  if (anim === 'smash') drawBook(ctx, hand[0] + s * 4, hand[1] - 4, s * 0.3, '#b91c1c', 'CC', 1);
  else if (anim === 'throw') drawPaper(ctx, hand[0] + s * 4, hand[1] - 4, s * 0.4, null, 0.8);
  drawHead(ctx, head, c);
  drawHair(ctx, head, s, 'bun', '#3f2a14');
  // óculos de estudante
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(head[0] + s * 5, head[1] + 1, 3.3, 0, Math.PI * 2); ctx.stroke();
  if (studying) {
    ctx.font = '14px system-ui, "Segoe UI Emoji"';
    ctx.textAlign = 'center';
    ctx.fillText('📖', s * 48, -64);
  }
  if (has(f, 'arrested')) {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(hand[0], hand[1], 4, 0, Math.PI * 2); ctx.stroke();
  }
}

export { drawHeart };
