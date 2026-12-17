// Desenho da arena, dos lutadores, dos projéteis e do HUD.

import { G } from './state.js';
import { W, H, GROUND, PLATFORMS, SIDE_COLORS, FONT, IMPACT, clamp, lerp, rnd } from './config.js';
import { hurtbox, pendingDamage, has, STATUS_LABELS } from './combat.js';
import { FIGHT_HINT } from './input.js';
import { drawPet } from './npc.js';
import { drawFighter, drawPaper, drawHeart } from './draw-fighter.js';
import { drawArenaProps, sexismReasons } from './arena.js';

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

export function panel(ctx, x, y, w, h, border, fill = 'rgba(10,12,25,.82)', radius = 10) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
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

(function paintBackground() {
  const g = background.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 560);
  sky.addColorStop(0, '#070b1f');
  sky.addColorStop(0.55, '#2a1745');
  sky.addColorStop(1, '#d9673f');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  let seed = 7;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#fff';
  for (let i = 0; i < 120; i++) {
    g.globalAlpha = R() * 0.8 + 0.2;
    g.fillRect(R() * W, R() * 330, R() * 2 + 0.5, R() * 2 + 0.5);
  }
  g.globalAlpha = 1;

  // Lua
  g.fillStyle = '#fde9c8';
  g.beginPath(); g.arc(250, 140, 46, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2a1745';
  g.beginPath(); g.arc(268, 128, 42, 0, Math.PI * 2); g.fill();

  // O gigante Adamastor a erguer-se do mar
  g.fillStyle = '#160f2b';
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
  g.fillStyle = '#ff5a36';
  g.shadowColor = '#ff5a36';
  g.shadowBlur = 18;
  g.beginPath(); g.ellipse(985, 232, 10, 4, 0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(1050, 232, 10, 4, -0.15, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0;
  g.strokeStyle = '#241a40';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(990, 280); g.quadraticCurveTo(1020, 300, 1048, 280); g.stroke();

  // Mar
  const sea = g.createLinearGradient(0, 540, 0, GROUND);
  sea.addColorStop(0, '#1d3b6e');
  sea.addColorStop(1, '#0b1a36');
  g.fillStyle = sea;
  g.fillRect(0, 545, W, GROUND - 545);
  g.strokeStyle = 'rgba(255,200,150,.25)';
  g.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    const x = R() * W;
    const y = 550 + R() * 85;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20 + R() * 30, y); g.stroke();
  }

  // Chão e plataformas
  const ground = g.createLinearGradient(0, GROUND, 0, H);
  ground.addColorStop(0, '#4b3d5e');
  ground.addColorStop(1, '#1a1424');
  g.fillStyle = ground;
  g.fillRect(0, GROUND, W, H - GROUND);
  g.fillStyle = '#8b78a8';
  g.fillRect(0, GROUND, W, 4);
  g.fillStyle = 'rgba(0,0,0,.25)';
  for (let i = 0; i < 30; i++) g.fillRect(R() * W, GROUND + 12 + R() * 60, R() * 40 + 10, 3);
  for (const p of PLATFORMS) {
    g.fillStyle = '#3a2e4d';
    g.beginPath(); g.roundRect(p.x, p.y, p.w, 18, 6); g.fill();
    g.fillStyle = '#a28fc4';
    g.fillRect(p.x + 4, p.y, p.w - 8, 4);
  }
})();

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
  // ajuda de teclas no fundo do ecrã
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(0, H - 26, W, 26);
  text(ctx, FIGHT_HINT, W / 2, H - 8, 12, '#cbd5e1', 'center', '600');
}

function drawHud(ctx) {
  const w = 400;
  G.fighters.forEach((f, i) => {
    const x = i === 0 ? 16 : W - 16 - w;
    const y = 10;
    const d = f.def;
    const border = d.dummy ? '#6b7280' : SIDE_COLORS[f.side];
    panel(ctx, x, y, w, 74, border);

    const tag = d.dummy ? '' : (f.dev === 'cpu' ? 'CPU ' : 'TU ');
    text(ctx, `${tag}${d.name}`, x + 12, y + 22, 18, d.color, 'left');
    const nameW = ctx.measureText(`${tag}${d.name}`).width;
    text(ctx, d.title, x + 20 + nameW, y + 22, 12, '#94a3b8', 'left', '600');

    if (f.lives === Infinity) text(ctx, '∞', x + w - 14, y + 22, 18, '#cbd5e1', 'right');
    else {
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = k < f.lives ? d.color : '#334155';
        ctx.beginPath(); ctx.arc(x + w - 18 - k * 18, y + 16, 6, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Vida (com a parte "procrastinada" do Filipe a laranja)
    const bw = w - 24;
    const hp = Math.max(0, f.hp);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 12, y + 32, bw, 16);
    ctx.fillStyle = hp > 50 ? '#22c55e' : hp > 25 ? '#eab308' : '#ef4444';
    ctx.fillRect(x + 12, y + 32, (bw * hp) / 100, 16);
    const pend = Math.min(hp, pendingDamage(f));
    if (pend > 0) {
      ctx.fillStyle = (G.tick >> 3) % 2 ? '#ff8a00' : '#ffb347';
      ctx.fillRect(x + 12 + (bw * (hp - pend)) / 100, y + 32, (bw * pend) / 100, 16);
    }
    text(ctx, `${Math.ceil(hp)}`, x + 12 + bw - 4, y + 45, 12, '#fff', 'right');

    // Ultimate
    const full = f.ult >= 100;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 12, y + 54, bw, 8);
    ctx.fillStyle = full ? ((G.tick >> 3) % 2 ? '#fde047' : '#f59e0b') : '#a78bfa';
    ctx.fillRect(x + 12, y + 54, (bw * f.ult) / 100, 8);
    if (f.form === 'wrestler') text(ctx, '🤼 MODO LUCHADOR · sem ultimate até cair', x + 12, y + 71, 10, '#93c5fd', 'left');
    else if (!d.dummy) text(ctx, full ? 'ULTIMATE PRONTO · U / RB' : 'ULT', x + 12, y + 71, 10, full ? '#fde047' : '#64748b', 'left');
    if (f.buff.efficiency > 0) text(ctx, '⚡ EFICIÊNCIA', x + w - 12, y + 71, 10, '#3da5ff', 'right');

    if (f.combo >= 3 && f.comboT > 0) { // contador de combo por baixo do painel
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.comboT / 20);
      const pop = 1 + Math.max(0, f.comboT - 60) * 0.06;
      const cx = i === 0 ? x + 90 : x + w - 90;
      ctx.translate(cx, y + 112);
      ctx.scale(pop, pop);
      outlined(ctx, `${f.combo} HITS!`, 0, 0, 34, '#fde047', IMPACT, 7);
      ctx.restore();
    }
    if (f.out) {
      ctx.fillStyle = 'rgba(0,0,0,.65)';
      ctx.beginPath(); ctx.roundRect(x, y, w, 74, 10); ctx.fill();
      text(ctx, 'ELIMINADO', x + w / 2, y + 46, 24, '#ef4444', 'center', '', IMPACT);
    } else if (f.dead) {
      text(ctx, `volta em ${(f.respawnT / 60).toFixed(1)}s`, x + w / 2, y + 46, 14, '#fff');
    }
  });
}

function drawBanners(ctx) {
  G.banners.forEach((b, i) => {
    const age = b.max - b.t;
    const scale = Math.min(1, age / 8) * (1 + Math.max(0, 8 - age) * 0.04);
    ctx.save();
    ctx.globalAlpha = Math.min(1, b.t / 15);
    ctx.translate(W / 2, 200 + i * 105);
    ctx.scale(scale, scale);
    outlined(ctx, b.text, 0, 0, b.size, b.color, IMPACT, 10);
    if (b.sub) outlined(ctx, b.sub, 0, 34, 22, '#fff', FONT, 5);
    ctx.restore();
  });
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
  for (let i = -6; i < 30; i++) {
    const x = i * 60 + ((G.tick * 14) % 60);
    ctx.beginPath(); ctx.moveTo(x, top - 20); ctx.lineTo(x - 120, top + bandH + 20); ctx.stroke();
  }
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
