// Desenho da arena, dos lutadores, dos projéteis e do HUD.

import { G } from './state.js';
import { W, H, GROUND, PLATFORMS, SIDE_COLORS, FONT, IMPACT, clamp, lerp, rnd } from './config.js';
import { hurtbox, pendingDamage, has, STATUS_LABELS } from './combat.js';
import { FIGHT_HINT } from './input.js';
import { touchOn } from './touch.js';
import { drawPet } from './npc.js';
import { drawFighter, drawPaper, drawHeart } from './draw-fighter.js';
import { drawArenaProps, sexismReasons } from './arena.js';
import { sprite, blit, glowOnly } from './sprites.js';

export { drawFighter };

// ====================================================================== texto
export function text(ctx, s, x, y, size, color, align = 'center', weight = 'bold', font = FONT) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

export function outlined(ctx, s, x, y, size, color, font = IMPACT, lw = 8) {
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#000';
  ctx.lineWidth = lw;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

const MEAS = document.createElement('canvas').getContext('2d');

/** Texto com contorno e brilho à volta, guardado como imagem (o brilho desfocado é caro). */
export function glowText(ctx, s, x, y, size, color, font = IMPACT, lw = 8, blur = 18, glow = color) {
  MEAS.font = `${size}px ${font}`;
  const tw = Math.ceil(MEAS.measureText(s).width) + lw * 2 + 4;
  const th = Math.ceil(size * 1.25) + lw * 2;
  const by = Math.ceil(size * 0.95) + lw; // linha de base dentro da imagem
  blit(ctx, sprite(`gtext|${s}|${size}|${color}|${font}|${lw}|${blur}|${glow}`, tw, th, blur + 10, (g) => {
    g.shadowColor = glow;
    g.shadowBlur = blur;
    outlined(g, s, tw / 2, by, size, color, font, lw);
  }), x - tw / 2, y - by);
}

export function panel(ctx, x, y, w, h, border, fill = 'rgba(10,12,25,.82)', radius = 10) {
  blit(ctx, sprite(`panel|${w}|${h}|${border}|${fill}|${radius}`, w, h, 22, (g) => {
    g.save();
    g.shadowColor = 'rgba(0,0,0,.45)';
    g.shadowBlur = 14;
    g.shadowOffsetY = 4;
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(0, 0, w, h, radius);
    g.fill();
    g.restore();
    // brilho suave em cima
    const shine = g.createLinearGradient(0, 0, 0, Math.min(h, 60));
    shine.addColorStop(0, 'rgba(255,255,255,.07)');
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = shine;
    g.beginPath();
    g.roundRect(0, 0, w, h, radius);
    g.fill();
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = 2;
      g.stroke();
    }
  }), x, y);
}

export function wrapText(ctx, s, x, y, maxW, lineH, size, color) {
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  let line = '';
  for (const word of s.split(' ')) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y);
      y += lineH;
      line = word;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y);
}

// ====================================================================== cenário (pintado uma vez)
export const background = document.createElement('canvas');
background.width = W;
background.height = H;

const HORIZON = 545;

(function paintBackground() {
  const g = background.getContext('2d', { alpha: false }); // opaco: copia-se mais depressa
  let seed = 7;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // Céu ao pôr do sol
  const sky = g.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, '#050817');
  sky.addColorStop(0.35, '#1b1240');
  sky.addColorStop(0.68, '#4a1d52');
  sky.addColorStop(0.88, '#b2414f');
  sky.addColorStop(1, '#f08a4b');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, HORIZON);

  // Brilho do sol a pôr-se atrás do gigante
  const sun = g.createRadialGradient(990, HORIZON, 10, 990, HORIZON, 520);
  sun.addColorStop(0, 'rgba(255,196,120,.85)');
  sun.addColorStop(0.25, 'rgba(255,120,80,.35)');
  sun.addColorStop(1, 'rgba(255,90,60,0)');
  g.fillStyle = sun;
  g.fillRect(0, 0, W, HORIZON);

  // Estrelas fixas (as que piscam são desenhadas à parte)
  g.fillStyle = '#fff';
  for (let i = 0; i < 140; i++) {
    const y = R() * 320;
    g.globalAlpha = (R() * 0.6 + 0.2) * (1 - y / 360);
    g.fillRect(R() * W, y, R() * 1.8 + 0.4, R() * 1.8 + 0.4);
  }
  g.globalAlpha = 1;

  // Nuvens finas
  for (let i = 0; i < 9; i++) {
    const cx = R() * W;
    const cy = 250 + R() * 220;
    const w = 120 + R() * 220;
    const cl = g.createLinearGradient(0, cy - 8, 0, cy + 8);
    cl.addColorStop(0, `rgba(255,170,140,${0.08 + R() * 0.1})`);
    cl.addColorStop(1, 'rgba(120,50,110,0)');
    g.fillStyle = cl;
    g.beginPath(); g.ellipse(cx, cy, w, 7 + R() * 6, 0, 0, Math.PI * 2); g.fill();
  }

  // Lua em quarto crescente com halo
  const halo = g.createRadialGradient(250, 140, 30, 250, 140, 130);
  halo.addColorStop(0, 'rgba(253,233,200,.28)');
  halo.addColorStop(1, 'rgba(253,233,200,0)');
  g.fillStyle = halo;
  g.beginPath(); g.arc(250, 140, 130, 0, Math.PI * 2); g.fill();
  const moon = document.createElement('canvas');
  moon.width = moon.height = 120;
  const m = moon.getContext('2d');
  const mg = m.createRadialGradient(50, 50, 5, 60, 60, 50);
  mg.addColorStop(0, '#fff7e6');
  mg.addColorStop(1, '#f5d9a8');
  m.fillStyle = mg;
  m.beginPath(); m.arc(60, 60, 46, 0, Math.PI * 2); m.fill();
  m.fillStyle = 'rgba(200,170,130,.35)';
  for (const [x, y, r] of [[42, 70, 7], [55, 88, 4], [30, 52, 4]]) { m.beginPath(); m.arc(x, y, r, 0, Math.PI * 2); m.fill(); }
  m.globalCompositeOperation = 'destination-out';
  m.beginPath(); m.arc(80, 48, 42, 0, Math.PI * 2); m.fill();
  g.drawImage(moon, 190, 80);

  // Falésias ao longe (à esquerda)
  g.fillStyle = '#2a1840';
  g.beginPath();
  g.moveTo(0, HORIZON);
  g.lineTo(0, 430);
  g.bezierCurveTo(60, 410, 110, 440, 170, 455);
  g.bezierCurveTo(230, 470, 300, 500, 380, 520);
  g.lineTo(460, HORIZON);
  g.closePath();
  g.fill();
  g.fillStyle = '#1d1131';
  g.beginPath();
  g.moveTo(0, HORIZON);
  g.lineTo(0, 470);
  g.bezierCurveTo(80, 465, 150, 490, 260, 530);
  g.lineTo(300, HORIZON);
  g.closePath();
  g.fill();

  // O gigante Adamastor a erguer-se do mar
  const body = g.createLinearGradient(700, 0, 1280, 0);
  body.addColorStop(0, '#1a1030');
  body.addColorStop(1, '#120a22');
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(700, 560);
  g.bezierCurveTo(720, 430, 800, 380, 880, 360);
  g.bezierCurveTo(900, 300, 880, 230, 930, 180);
  g.bezierCurveTo(970, 130, 1060, 130, 1095, 185);
  g.bezierCurveTo(1130, 240, 1110, 300, 1130, 355);
  g.bezierCurveTo(1210, 380, 1270, 430, 1280, 470);
  g.lineTo(1280, 560);
  g.closePath();
  g.fill();
  g.save(); // contorno iluminado pelo sol
  g.clip();
  g.strokeStyle = 'rgba(255,140,90,.35)';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(880, 360);
  g.bezierCurveTo(900, 300, 880, 230, 930, 180);
  g.bezierCurveTo(970, 130, 1060, 130, 1095, 185);
  g.stroke();
  g.restore();
  g.fillStyle = '#ff5a36';
  g.shadowColor = '#ff5a36';
  g.shadowBlur = 22;
  g.beginPath(); g.ellipse(985, 232, 10, 4, 0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(1050, 232, 10, 4, -0.15, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0;
  g.strokeStyle = '#2b1f4a';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(990, 280); g.quadraticCurveTo(1020, 300, 1048, 280); g.stroke();

  // Mar com o reflexo do sol
  const sea = g.createLinearGradient(0, HORIZON, 0, GROUND);
  sea.addColorStop(0, '#3b3a78');
  sea.addColorStop(0.3, '#1f2f63');
  sea.addColorStop(1, '#0a1633');
  g.fillStyle = sea;
  g.fillRect(0, HORIZON, W, GROUND - HORIZON);
  const refl = g.createLinearGradient(0, HORIZON, 0, GROUND);
  refl.addColorStop(0, 'rgba(255,170,110,.55)');
  refl.addColorStop(1, 'rgba(255,170,110,0)');
  g.fillStyle = refl;
  for (let i = 0; i < 26; i++) {
    const y = HORIZON + 3 + i * 3.6;
    const w = 150 - i * 4 + R() * 40;
    g.fillRect(990 - w / 2 + (R() - 0.5) * 30, y, w, 1.6);
  }
  g.fillStyle = 'rgba(255,210,170,.5)';
  g.fillRect(0, HORIZON, W, 1.5);

  // Chão de pedra
  const ground = g.createLinearGradient(0, GROUND, 0, H);
  ground.addColorStop(0, '#4d3f63');
  ground.addColorStop(1, '#16111f');
  g.fillStyle = ground;
  g.fillRect(0, GROUND, W, H - GROUND);
  for (let row = 0; row < 3; row++) {
    const y = GROUND + 10 + row * 24;
    const off = row % 2 ? 35 : 0;
    for (let x = -off; x < W; x += 70) {
      g.fillStyle = `rgba(255,255,255,${0.05 - row * 0.012})`;
      g.beginPath(); g.roundRect(x + 3, y, 64, 20, 5); g.fill();
      g.fillStyle = 'rgba(0,0,0,.22)';
      g.fillRect(x + 3, y + 18, 64, 2);
    }
  }
  const edge = g.createLinearGradient(0, GROUND - 2, 0, GROUND + 6);
  edge.addColorStop(0, '#c7b5e8');
  edge.addColorStop(1, '#6d5a8f');
  g.fillStyle = edge;
  g.fillRect(0, GROUND, W, 5);

  // Plataformas flutuantes de pedra
  for (const p of PLATFORMS) {
    const sh = g.createLinearGradient(0, p.y + 18, 0, p.y + 48);
    sh.addColorStop(0, 'rgba(0,0,0,.35)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh;
    g.beginPath(); g.ellipse(p.x + p.w / 2, p.y + 26, p.w / 2 - 10, 16, 0, 0, Math.PI * 2); g.fill();
    // rocha por baixo
    g.fillStyle = '#2b2140';
    g.beginPath();
    g.moveTo(p.x + 6, p.y + 14);
    g.lineTo(p.x + p.w - 6, p.y + 14);
    g.lineTo(p.x + p.w - 40, p.y + 30);
    g.lineTo(p.x + p.w / 2 + 20, p.y + 40);
    g.lineTo(p.x + p.w / 2 - 30, p.y + 36);
    g.lineTo(p.x + 36, p.y + 28);
    g.closePath();
    g.fill();
    const top = g.createLinearGradient(0, p.y, 0, p.y + 18);
    top.addColorStop(0, '#6b5a8c');
    top.addColorStop(1, '#3a2e4d');
    g.fillStyle = top;
    g.beginPath(); g.roundRect(p.x, p.y, p.w, 18, 7); g.fill();
    g.fillStyle = '#d4c6f0';
    g.beginPath(); g.roundRect(p.x + 4, p.y, p.w - 8, 3.5, 2); g.fill();
    g.fillStyle = 'rgba(0,0,0,.2)';
    for (let x = p.x + 40; x < p.x + p.w - 20; x += 46) g.fillRect(x, p.y + 6, 2, 10);
  }
})();

/** Vinheta (cantos escuros) desenhada por cima da luta. */
const vignette = document.createElement('canvas');
vignette.width = W;
vignette.height = H;
(function paintVignette() {
  const g = vignette.getContext('2d');
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,.45)');
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
})();
/** Cenário da luta já com a vinheta por cima, numa só imagem opaca (1 cópia por frame em vez de 2). */
let fightBg = null;
export function fightBackground() {
  if (!fightBg) {
    fightBg = document.createElement('canvas');
    fightBg.width = W;
    fightBg.height = H;
    const g = fightBg.getContext('2d', { alpha: false });
    g.drawImage(background, 0, 0);
    g.drawImage(vignette, 0, 0);
  }
  return fightBg;
}

// Estrelas que piscam, ondas e faúlhas: desenhadas em todos os ecrãs, por cima do cenário
let rs = 99;
const RR = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
const TWINKLE = Array.from({ length: 36 }, () => ({ x: RR() * W, y: RR() * 300, s: RR() * 1.6 + 1, p: RR() * 6.28, v: RR() * 2 + 1 }));
const WAVES = Array.from({ length: 34 }, () => ({ x: RR() * W, y: HORIZON + 8 + RR() * 85, w: 18 + RR() * 34, v: RR() * 12 + 6 }));
const EMBERS = Array.from({ length: 22 }, () => ({ x: RR() * W, y: RR() * H, v: RR() * 18 + 10, s: RR() * 2 + 1, p: RR() * 6.28 }));

export function drawAmbient(ctx, dim = 1) {
  const t = performance.now() / 1000;
  ctx.save();
  ctx.fillStyle = '#fff';
  for (const s of TWINKLE) {
    ctx.globalAlpha = dim * (0.25 + 0.75 * Math.max(0, Math.sin(t * s.v + s.p)));
    ctx.fillRect(s.x, s.y, s.s, s.s);
  }
  ctx.strokeStyle = 'rgba(255,200,160,.28)';
  ctx.lineWidth = 2;
  for (const wv of WAVES) {
    const x = ((wv.x + t * wv.v) % (W + 60)) - 30;
    ctx.globalAlpha = dim * (0.5 + 0.5 * Math.sin(t * 1.5 + wv.x));
    ctx.beginPath(); ctx.moveTo(x, wv.y); ctx.lineTo(x + wv.w, wv.y); ctx.stroke();
  }
  for (const e of EMBERS) {
    const y = ((e.y - t * e.v) % H + H) % H;
    const x = e.x + Math.sin(t * 0.8 + e.p) * 14;
    ctx.globalAlpha = dim * (0.35 * (1 - Math.abs(y - H / 2) / (H / 2)) + 0.1);
    ctx.fillStyle = '#ffb27a';
    ctx.beginPath(); ctx.arc(x, y, e.s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ====================================================================== estados por cima dos lutadores
function drawStatus(ctx, f) {
  if (f.dead || f.out) return;
  const top = f.y - (f.def.id === 'filipe' ? 124 : 112);
  const label = f.def.dummy ? 'TREINO' : (f.dev === 'cpu' ? 'CPU' : 'TU');
  if (!has(f, 'vanish')) text(ctx, label, f.x, top, 14, f.def.dummy ? '#9ca3af' : SIDE_COLORS[f.side]);
  let ly = top - 16;
  const line = (s, col, size = 11) => { text(ctx, s, f.x, ly, size, col); ly -= size + 3; };

  if (f.blocking) {
    ctx.strokeStyle = 'rgba(255,255,255,.6)';
    ctx.fillStyle = 'rgba(200,220,255,.1)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(f.x, f.y - 46, 52, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (f.marked > 0) { // cantos de "scanner" do Pedro
    ctx.strokeStyle = '#3da5ff';
    ctx.lineWidth = 2;
    const h = hurtbox(f);
    const L = 10;
    for (const [x, y, dx, dy] of [[h.x - 6, h.y - 6, 1, 1], [h.x + h.w + 6, h.y - 6, -1, 1], [h.x - 6, h.y + h.h + 4, 1, -1], [h.x + h.w + 6, h.y + h.h + 4, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(x + dx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * L); ctx.stroke();
    }
    line('ANALISADO', '#3da5ff');
  }
  if (f.research > 0) line(`🔍x${f.research}`, '#93c5fd');
  if (f.pending.length) {
    const next = Math.min(...f.pending.map((p) => p.t));
    const blink = next < 60 && (G.tick >> 2) % 2;
    line(`amanhã: −${pendingDamage(f)} (${(next / 60).toFixed(1)}s)`, blink ? '#fff' : '#ffb347', 14);
  }
  // Estados temporários (lento, fraco, ressaca, incenso...)
  for (const k in STATUS_LABELS) {
    if (!has(f, k)) continue;
    const [name, col] = STATUS_LABELS[k];
    line(k === 'incense' ? name : `${name} ${(f.fx[k] / 60).toFixed(1)}s`, col); // o incenso dura enquanto ela estiver perto
  }
  if (has(f, 'polymorph')) line(`🐱 GATO ${(f.fx.polymorph / 60).toFixed(1)}s`, '#fbcfe8', 13);
  if (has(f, 'hurricane')) line('🌪️ FURACÃO · IMUNE', '#c4b5fd');
  if (f.fate) line(`${f.fate.icon} ${f.fate.card}`, '#c4b5fd', 12);
  if (f.form === 'wrestler') line('🤼 LUCHADOR', '#93c5fd');
  const chores = sexismReasons(f);
  if (chores.length) line(`🧽 −50% DANO: ${chores.join(' + ')}`, (G.tick >> 4) % 2 ? '#fca5a5' : '#f9a8d4', 12);
  if (f.coupleDebuff && !has(f, 'vanish')) { // aviso por cima do namorado
    const l1 = 'Debuff: −75% dano dos homens';
    const l2 = 'AS MULHERES (pensam elas) TÊM SEMPRE RAZÃO';
    ctx.font = `bold 10px ${FONT}`;
    const bw = ctx.measureText(l2).width + 18;
    const bx = Math.max(6, Math.min(W - 6 - bw, f.x - bw / 2));
    const by = ly - 36;
    ctx.fillStyle = 'rgba(80,7,36,.88)';
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 34, 7); ctx.fill(); ctx.stroke();
    text(ctx, `💔 ${l1}`, bx + bw / 2, by + 14, 12, '#fbcfe8');
    text(ctx, l2, bx + bw / 2, by + 28, 10, '#f9a8d4');
    ly -= 40;
  }
  if (has(f, 'charmed')) {
    for (let i = 0; i < 4; i++) {
      const a = G.tick * 0.1 + i * 1.57;
      drawHeart(ctx, f.x + Math.cos(a) * 26, f.y - 100 + Math.sin(a) * 6, 14);
    }
  }
  if (f.stun > 0 && !has(f, 'arrested')) {
    for (let i = 0; i < 3; i++) {
      const a = G.tick * 0.15 + i * 2.1;
      text(ctx, '★', f.x + Math.cos(a) * 18, f.y - 96 + Math.sin(a) * 5, 14, '#fde047', 'center', '');
    }
  }
}

// ====================================================================== muralhas de livros (Daniela)
function drawWall(ctx, w) {
  const rise = Math.min(1, (w.max - w.t) / 8);
  const fade = Math.min(1, w.t / 20);
  ctx.save();
  ctx.globalAlpha = fade;
  const cols = ['#dc2626', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed', '#0891b2'];
  const n = Math.round((w.h / 14) * rise);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = cols[(i * 7 + (w.x | 0)) % cols.length];
    const off = ((i * 5) % 7) - 3;
    ctx.fillRect(w.x - w.half + off, w.y - (i + 1) * 14, w.half * 2, 13);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.fillRect(w.x - w.half + off + 3, w.y - (i + 1) * 14 + 5, w.half * 2 - 6, 2);
  }
  ctx.restore();
}


function drawProjectile(ctx, p) {
  if (p.delay > 0) return;
  if (p.draw) { ctx.save(); p.draw(ctx, p); ctx.restore(); return; }
  const s = Math.sign(p.vx) || 1;
  if (p.type === 'chart') {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(15,23,42,.9)';
    ctx.strokeStyle = '#3da5ff';
    ctx.lineWidth = 2;
    ctx.fillRect(-16, -14, 32, 28);
    ctx.strokeRect(-16, -14, 32, 28);
    ctx.fillStyle = '#3da5ff';
    [8, 14, 20].forEach((h, i) => ctx.fillRect(-11 + i * 8, 10 - h, 6, h));
    ctx.strokeStyle = '#4ade80';
    ctx.beginPath(); ctx.moveTo(-12, 6); ctx.lineTo(0, -2); ctx.lineTo(12, -10); ctx.stroke();
    ctx.restore();
  } else if (p.type === 'water') {
    ctx.fillStyle = 'rgba(34,211,238,.85)';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath(); ctx.arc(p.x - 4, p.y - 4, 4, 0, Math.PI * 2); ctx.fill();
  } else if (p.type === 'paper') {
    drawPaper(ctx, p.x, p.y, p.rot, p.label);
  } else if (p.type === 'cat' || p.type === 'dog') {
    const y = p.cy ? p.y : p.y + 10;
    drawPet(ctx, p.x, y, p.type, s, G.tick * 0.4, p.petColor || '#f59e0b', p.type === 'dog' ? 1.1 : 1);
  }
}

// ====================================================================== arena completa
export function drawArena(ctx) {
  ctx.save();
  if (G.shake > 0.5) ctx.translate(rnd(-G.shake, G.shake), rnd(-G.shake, G.shake));
  drawArenaProps(ctx);
  drawShadows(ctx);
  G.walls.forEach((w) => drawWall(ctx, w));
  G.fighters.forEach((f) => drawFighter(ctx, f));
  G.projectiles.forEach((p) => drawProjectile(ctx, p));
  for (const e of G.effects) {
    if (!e.draw) continue;
    ctx.save();
    e.draw(ctx, e);
    ctx.restore();
  }
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    if (p.streak) { // linha de velocidade
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - Math.sign(p.vx) * p.streak, p.y);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }
  ctx.globalAlpha = 1;
  G.fighters.forEach((f) => drawStatus(ctx, f));
  for (const t of G.texts) {
    ctx.globalAlpha = Math.min(1, t.t / 15);
    outlined(ctx, t.text, t.x, t.y, t.size, t.color, FONT, 4);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (G.flash) {
    ctx.fillStyle = G.flash.color;
    ctx.globalAlpha = Math.max(0, G.flash.alpha);
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  drawHud(ctx);
  drawCutIn(ctx);
  drawBanners(ctx);
  // ajuda de teclas no fundo do ecrã (imagem fixa); no telemóvel os botões já dizem o que fazem
  if (!touchOn) ctx.drawImage(sprite('fighthint', W, 26, 0, (g) => {
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.fillRect(0, 0, W, 26);
    text(g, FIGHT_HINT, W / 2, 18, 12, '#cbd5e1', 'center', '600');
  }), 0, H - 26);
}

function hpColors(hp) {
  if (hp > 50) return ['#86efac', '#16a34a'];
  if (hp > 25) return ['#fde047', '#ca8a04'];
  return ['#fca5a5', '#dc2626'];
}

/** Barra arredondada que enche da esquerda (ou da direita, no painel do CPU). */
function bar(ctx, x, y, w, h, frac, fill, rtl) {
  frac = clamp(frac, 0, 1);
  if (frac <= 0) return;
  const fw = w * frac;
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(rtl ? x + w - fw : x, y, fw, h, h / 2); ctx.fill();
}

/** Retrato redondo no HUD: a personagem parada, sem animais nem efeitos (guardado como imagem). */
function drawPortrait(ctx, f, cx, cy, r, rtl) {
  const id = f.def.id;
  const look = id === 'unknown' ? Math.floor(G.tick / 30) % 48 : 0; // a La Mysteria muda de visual
  const key = `portrait|${id}|${rtl}|${f.form}|${f.dead ? 1 : 0}|${f.out ? 1 : 0}|${look}`;
  blit(ctx, sprite(key, r * 2, r * 2, 4, (g) => paintPortrait(g, f, r, r, r, rtl)), cx - r, cy - r);
}

function paintPortrait(ctx, f, cx, cy, r, rtl) {
  const c = f.def.color;
  ctx.save();
  const bg = ctx.createRadialGradient(cx, cy - 6, 4, cx, cy, r);
  bg.addColorStop(0, 'rgba(255,255,255,.18)');
  bg.addColorStop(1, 'rgba(10,12,25,.95)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.clip();
  const base = ctx.getTransform();
  if (!f.out) {
    const face = Object.create(f);
    Object.assign(face, {
      x: 0, y: 0, facing: f.def.id === 'daniela' ? 1 : (rtl ? -1 : 1), walk: 0, vx: 0, vy: 0, onGround: true,
      pets: null, dash: 0, blocking: false, anim: null, animT: 0, animMax: 0, stun: 0, inv: 0,
      buff: { efficiency: 0 }, fx: {}, offside: 0, dead: false, out: false, chorePose: null,
    });
    const id = f.def.id;
    const head = id === 'filipe' ? [9 * face.facing, -91] : id === 'daniela' ? [28, -72] : [0, -80];
    const k = 1.15;
    ctx.translate(cx, cy - 1);
    ctx.scale(k, k);
    ctx.translate(-head[0], -head[1]);
    drawFighter(ctx, face);
  }
  if (f.dead || f.out) {
    ctx.setTransform(base);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.font = `20px ${IMPACT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ef4444';
    ctx.fillText('K.O.', cx, cy + 7);
  }
  ctx.restore();
  ctx.strokeStyle = c;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
}

/** Parte fixa do painel do HUD (fundo, faixa de cor, nome, título e corações), em coordenadas locais. */
function paintHudPanel(ctx, f, rtl, w, h) {
  const x = 0;
  const y = 0;
  const d = f.def;
  const accent = d.dummy ? '#6b7280' : SIDE_COLORS[f.side];
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.5)';
  ctx.shadowBlur = 12;
  const bg = ctx.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, 'rgba(30,27,58,.92)');
  bg.addColorStop(1, 'rgba(8,10,22,.92)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.clip();
  ctx.fillStyle = d.color;
  ctx.fillRect(rtl ? x + w - 5 : x, y, 5, h);
  const glow = ctx.createLinearGradient(rtl ? x + w : x, 0, rtl ? x + w - 160 : x + 160, 0);
  glow.addColorStop(0, `${d.color}33`);
  glow.addColorStop(1, `${d.color}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = `${accent}aa`;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.stroke();

  const bx = rtl ? x + 14 : x + 84;
  const bw = w - 98;
  const tag = d.dummy ? '' : (f.dev === 'cpu' ? 'CPU · ' : 'TU · ');
  const align = rtl ? 'right' : 'left';
  const nx = rtl ? bx + bw : bx;
  text(ctx, `${tag}${d.name}`, nx, y + 22, 18, d.color, align);
  const nameW = ctx.measureText(`${tag}${d.name}`).width;
  text(ctx, d.title, rtl ? nx - nameW - 8 : nx + nameW + 8, y + 22, 11, '#94a3b8', align, '600');
  const lx = rtl ? bx + 8 : bx + bw - 8;
  if (f.lives === Infinity) text(ctx, '∞', lx, y + 22, 18, '#cbd5e1', 'center');
  else {
    for (let k = 0; k < 3; k++) {
      const hx = rtl ? lx + k * 17 : lx - k * 17;
      drawHeart(ctx, hx, y + 16, 15, k < f.lives ? d.color : '#334155');
    }
  }
  // fundo das barras
  const by = y + 32;
  ctx.fillStyle = 'rgba(2,6,23,.85)';
  ctx.beginPath(); ctx.roundRect(bx, by, bw, 17, 8.5); ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx, by + 23, bw, 8, 4); ctx.fill();
}

/** Brilho dourado da barra de ultimate cheia (pulsa com globalAlpha em vez de recalcular a sombra). */
function ultGlow(bw, uh) {
  return sprite(`ultglow|${bw}|${uh}`, bw, uh, 24, (g) => glowOnly(g, '#fde047', 14, (c) => {
    c.fillStyle = '#fde047';
    c.beginPath(); c.roundRect(0, 0, bw, uh, 4); c.fill();
  }));
}

function drawHud(ctx) {
  const w = 420;
  const h = 80;
  G.fighters.forEach((f, i) => {
    const rtl = i === 1;
    const x = rtl ? W - 16 - w : 16;
    const y = 10;
    const d = f.def;
    const lives = f.lives === Infinity ? 'inf' : f.lives;
    blit(ctx, sprite(`hud|${d.id}|${f.side}|${rtl}|${f.dev}|${lives}|${w}`, w, h, 16, (g) => paintHudPanel(g, f, rtl, w, h)), x, y);
    drawPortrait(ctx, f, rtl ? x + w - 44 : x + 44, y + h / 2, 28, rtl);

    const bx = rtl ? x + 14 : x + 84;
    const bw = w - 98;
    const align = rtl ? 'right' : 'left';

    // Vida: rasto branco do dano recente + parte "procrastinada" do Filipe a laranja
    const hp = Math.max(0, f.hp);
    if (f._ghost === undefined || hp > f._ghost) f._ghost = hp;
    else f._ghost += (hp - f._ghost) * 0.05;
    const by = y + 32;
    const bh = 17;
    bar(ctx, bx, by, bw, bh, f._ghost / 100, 'rgba(254,226,226,.85)', rtl);
    const [c1, c2] = hpColors(hp);
    const hg = ctx.createLinearGradient(0, by, 0, by + bh);
    hg.addColorStop(0, c1);
    hg.addColorStop(1, c2);
    bar(ctx, bx, by, bw, bh, hp / 100, hg, rtl);
    const pend = Math.min(hp, pendingDamage(f));
    if (pend > 0) {
      ctx.fillStyle = (G.tick >> 3) % 2 ? '#ff8a00' : '#ffb347';
      const pw = (bw * pend) / 100;
      const px = rtl ? bx + bw - (bw * hp) / 100 : bx + (bw * (hp - pend)) / 100;
      ctx.fillRect(px, by + 2, pw, bh - 4);
    }
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.beginPath(); ctx.roundRect(bx + 4, by + 2, bw - 8, 5, 3); ctx.fill();
    text(ctx, `${Math.ceil(hp)}`, rtl ? bx + 10 : bx + bw - 10, by + 13, 12, '#fff', rtl ? 'left' : 'right');

    // Ultimate
    const full = f.ult >= 100;
    const uy = by + bh + 6;
    const uh = 8;
    const ug = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    if (full) { ug.addColorStop(0, '#f59e0b'); ug.addColorStop(0.5, '#fde047'); ug.addColorStop(1, '#f59e0b'); }
    else { ug.addColorStop(0, '#7c3aed'); ug.addColorStop(1, '#ec4899'); }
    if (full) {
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(G.tick * 0.2);
      blit(ctx, ultGlow(bw, uh), bx, uy);
      ctx.globalAlpha = 1;
    }
    bar(ctx, bx, uy, bw, uh, f.ult / 100, ug, rtl);
    if (full) {
      const sx = bx + ((G.tick * 6) % (bw + 60)) - 30; // brilho a passar
      ctx.save();
      ctx.beginPath(); ctx.roundRect(bx, uy, bw, uh, 4); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.fillRect(sx, uy, 14, uh);
      ctx.restore();
    }
    const ultLabel = f.form === 'wrestler' ? '🤼 MODO LUCHADOR · sem ultimate até cair'
      : d.dummy ? '' : (full ? '★ ULTIMATE PRONTO · U / RB' : 'ULT');
    const ux = rtl ? bx + bw : bx;
    if (ultLabel) text(ctx, ultLabel, ux, uy + 19, 10, f.form === 'wrestler' ? '#93c5fd' : full ? '#fde047' : '#64748b', align);
    if (f.buff.efficiency > 0) text(ctx, '⚡ EFICIÊNCIA', rtl ? bx : bx + bw, uy + 19, 10, '#3da5ff', rtl ? 'left' : 'right');

    if (f.combo >= 3 && f.comboT > 0) { // contador de combo por baixo do painel
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.comboT / 20);
      const pop = 1 + Math.max(0, f.comboT - 60) * 0.06;
      const cx = rtl ? x + w - 100 : x + 100;
      ctx.translate(cx, y + h + 38);
      ctx.rotate(rtl ? 0.06 : -0.06);
      ctx.scale(pop, pop);
      outlined(ctx, `${f.combo} HITS!`, 0, 0, 34, '#fde047', IMPACT, 7);
      ctx.restore();
    }
    if (f.out) {
      ctx.fillStyle = 'rgba(0,0,0,.65)';
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
      text(ctx, 'ELIMINADO', x + w / 2, y + 50, 26, '#ef4444', 'center', '', IMPACT);
    } else if (f.dead) {
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.beginPath(); ctx.roundRect(bx - 4, by - 3, bw + 8, bh + 6, 10); ctx.fill();
      text(ctx, `volta em ${(f.respawnT / 60).toFixed(1)}s`, bx + bw / 2, by + 13, 13, '#fff');
    }
  });
}

function drawBanners(ctx) {
  G.banners.forEach((b, i) => {
    const age = b.max - b.t;
    const scale = Math.min(1, age / 8) * (1 + Math.max(0, 8 - age) * 0.04);
    const a = Math.min(1, b.t / 15);
    const cy = 200 + i * 105;
    // faixa escura por trás, que abre do centro
    ctx.save();
    ctx.globalAlpha = a * 0.85;
    const open = Math.min(1, age / 10);
    const bandW = W * open;
    const top = cy - b.size * 0.85;
    const bandH = b.size * 0.95 + (b.sub ? 40 : 10);
    const band = ctx.createLinearGradient(W / 2 - bandW / 2, 0, W / 2 + bandW / 2, 0);
    band.addColorStop(0, 'rgba(5,6,15,0)');
    band.addColorStop(0.2, 'rgba(5,6,15,.75)');
    band.addColorStop(0.8, 'rgba(5,6,15,.75)');
    band.addColorStop(1, 'rgba(5,6,15,0)');
    ctx.fillStyle = band;
    ctx.fillRect(W / 2 - bandW / 2, top, bandW, bandH);
    const line = ctx.createLinearGradient(W / 2 - bandW / 2, 0, W / 2 + bandW / 2, 0);
    line.addColorStop(0, `${b.color}00`);
    line.addColorStop(0.5, b.color);
    line.addColorStop(1, `${b.color}00`);
    ctx.fillStyle = line;
    ctx.fillRect(W / 2 - bandW / 2, top, bandW, 2);
    ctx.fillRect(W / 2 - bandW / 2, top + bandH - 2, bandW, 2);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(W / 2, cy);
    ctx.scale(scale, scale);
    glowText(ctx, b.text, 0, 0, b.size, b.color, IMPACT, 10, 18);
    if (b.sub) glowText(ctx, b.sub, 0, 34, 22, '#fff', FONT, 5, 0);
    ctx.restore();
  });
}

/** Sombras no chão (ou na plataforma) por baixo de cada lutador. */
function drawShadows(ctx) {
  for (const f of G.fighters) {
    if (f.dead || f.out || has(f, 'vanish')) continue;
    let sy = GROUND;
    for (const p of PLATFORMS) if (f.x > p.x - 6 && f.x < p.x + p.w + 6 && p.y >= f.y - 1 && p.y < sy) sy = p.y;
    const k = clamp(1 - (sy - f.y) / 320, 0.25, 1);
    const id = f.def.id;
    const rx = (id === 'filipe' || id === 'fabian' || id === 'daniela' || has(f, 'polymorph') ? 44 : 24) * k;
    ctx.fillStyle = `rgba(0,0,0,${0.38 * k})`;
    ctx.beginPath(); ctx.ellipse(f.x + (id === 'daniela' ? f.facing * 26 : 0), sy + 1, rx, 6 * k, 0, 0, Math.PI * 2); ctx.fill();
  }
}

/** Faixa do ultimate: escurece o ecrã, a personagem entra em grande e aparece o nome do golpe. */
function drawCutIn(ctx) {
  const c = G.cutIn;
  if (!c) return;
  const f = c.f;
  const age = c.max - c.t;
  const slide = Math.min(1, age / 6);
  const fade = Math.min(1, c.t / 6);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(0, 0, W, H);

  // Faixa inclinada com riscas
  const top = 250;
  const bandH = 190;
  ctx.beginPath();
  ctx.moveTo(0, top + 30); ctx.lineTo(W, top - 10); ctx.lineTo(W, top + bandH - 30); ctx.lineTo(0, top + bandH + 10);
  ctx.closePath();
  ctx.fillStyle = '#0b0b12';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = f.def.color;
  ctx.globalAlpha = 0.35 * fade;
  ctx.lineWidth = 14;
  ctx.beginPath(); // todas as riscas num só traço (muito mais barato do que 36)
  for (let i = -6; i < 30; i++) {
    const x = i * 60 + ((G.tick * 14) % 60);
    ctx.moveTo(x, top - 20); ctx.lineTo(x - 120, top + bandH + 20);
  }
  ctx.stroke();
  ctx.globalAlpha = fade;
  // Personagem em grande
  const px = lerp(-200, 260, slide);
  const py = top + bandH + 80;
  ctx.translate(px, py);
  ctx.scale(2.6, 2.6);
  ctx.translate(-f.x, -f.y);
  const inv = f.inv;
  f.inv = 0;
  drawFighter(ctx, f);
  f.inv = inv;
  ctx.restore();

  ctx.strokeStyle = f.def.color;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(0, top + 30); ctx.lineTo(W, top - 10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, top + bandH + 10); ctx.lineTo(W, top + bandH - 30); ctx.stroke();

  const tx = lerp(W + 300, 800, slide);
  outlined(ctx, c.title, tx, top + 105, 76, f.def.color, IMPACT, 10);
  if (c.sub) outlined(ctx, c.sub, tx, top + 145, 22, '#fff', FONT, 5);
  ctx.restore();
}
