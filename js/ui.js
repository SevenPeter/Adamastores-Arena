// Menus: título, controlos, seleção de personagens, pausa e fim de luta. Só 1 jogador (por agora).
// Tudo funciona com rato (clicar), teclado (setas/WASD + Enter/Esc) e comando (D-pad + A/B).

import { G, setSecret, setSexism } from './state.js';
import { W, H, SIDE_COLORS, FONT, IMPACT } from './config.js';
import { sfx } from './audio.js';
import { mouse, anyPressed, connectedPads, CONTROLS_TABLE } from './input.js';
import { CHARACTERS, ALL, DUMMY } from './characters.js';
import { Fighter } from './fighter.js';
import { CPU_LEVELS } from './ai.js';
import { startFight } from './world.js';
import { text, outlined, panel, wrapText, drawFighter, drawArena, glowText, background, fightBackground } from './render.js';
import { sprite, blit, blitRing, glowOnly } from './sprites.js';

const ui = { focus: 0, activeSide: 0 };
const PINK = '#ec4899';
const SEX_COLOR = '#f59e0b';

function toggleSexism() {
  setSexism(!G.setup.sexism);
  sfx(G.setup.sexism ? 'oops' : 'select');
}

/** Botão ON/OFF do Modo sexismo (está no menu inicial e na seleção). */
const sexismButton = (x, y, w, h, size, short) => button(x, y, w, h,
  `${short ? '🧺 Sexismo' : '🧺 Modo sexismo'}: ${G.setup.sexism ? 'ON' : 'OFF'}`, toggleSexism, {
    size, color: SEX_COLOR, border: G.setup.sexism ? SEX_COLOR : '#475569',
    fill: G.setup.sexism ? 'rgba(245,158,11,.35)' : 'rgba(15,18,35,.9)', textColor: G.setup.sexism ? '#fde68a' : '#cbd5e1', tag: 'sexism',
    sub: short ? null : (G.setup.sexism ? 'ligado · M para comer, lavar e WC' : 'desligado · clica para ligar'),
  });

export function goTo(scene) {
  G.scene = scene;
  G.paused = false;
  ui.focus = 0;
  if (scene === 'select') {
    G.setup.sides.forEach((s) => { s.ready = false; });
    if (G.mode === 'training') G.setup.sides[1].ready = true;
    ui.activeSide = 0;
  }
}

// ====================================================================== botões
const button = (x, y, w, h, label, onClick, opts = {}) => ({ x, y, w, h, label, onClick, ...opts });
const isHover = (b) => mouse.inside && mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h;

function drawButton(ctx, b, focused) {
  const on = (focused || isHover(b)) && !b.disabled;
  const lift = on && !b.card ? -2 : 0; // o botão "sobe" um bocadinho quando está escolhido
  const key = `btn|${b.w}|${b.h}|${b.label}|${b.sub}|${b.size}|${b.color}|${b.fill}|${b.border}|${b.textColor}|${b.selFill}`
    + `|${b.primary ? 1 : 0}${b.selected ? 1 : 0}${b.disabled ? 1 : 0}${on ? 1 : 0}`;
  blit(ctx, sprite(key, b.w, b.h, 28, (g) => { g.translate(-b.x, -b.y); paintButton(g, b, on); }), b.x, b.y + lift);
}

function paintButton(ctx, b, on) {
  const base = b.color || '#fde047';
  const x = b.x;
  const y = b.y;
  const { w, h } = b;
  const r = Math.min(12, h / 2);

  ctx.save();
  ctx.shadowColor = on ? base : 'rgba(0,0,0,.55)';
  ctx.shadowBlur = on ? 20 : 10;
  ctx.shadowOffsetY = on ? 0 : 4;
  let fill;
  if (b.primary && !b.disabled) {
    fill = ctx.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, on ? '#fef08a' : '#fde047');
    fill.addColorStop(1, on ? '#f59e0b' : '#d97706');
  } else if (b.selected) fill = b.selFill || 'rgba(253,224,71,.25)';
  else if (b.fill && !on) fill = b.fill;
  else {
    fill = ctx.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, on ? 'rgba(78,88,140,.98)' : 'rgba(36,42,74,.95)');
    fill.addColorStop(1, on ? 'rgba(36,42,84,.98)' : 'rgba(12,15,30,.95)');
  }
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.restore();

  // brilho de vidro na metade de cima
  const shine = ctx.createLinearGradient(0, y, 0, y + h * 0.55);
  shine.addColorStop(0, b.disabled ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.16)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.beginPath(); ctx.roundRect(x + 2, y + 2, w - 4, h * 0.55, r - 2); ctx.fill();

  ctx.strokeStyle = b.disabled ? '#334155' : (on || b.selected ? base : (b.border || 'rgba(148,163,184,.45)'));
  ctx.lineWidth = on ? 2.5 : 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.stroke();
  if (on) {
    ctx.strokeStyle = `${base}66`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x - 5, y - 5, w + 10, h + 10, r + 4); ctx.stroke();
  }

  const color = b.disabled ? '#475569' : (b.primary ? '#1c1206' : (b.textColor || '#f1f5f9'));
  const size = b.size || Math.min(26, b.h * 0.42);
  const ty = y + h / 2 + size * 0.36 - (b.sub ? 6 : 0);
  if (!b.primary && !b.disabled) { // sombra do texto
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
    text(ctx, b.label, x + w / 2, ty, size, color);
    ctx.restore();
  } else text(ctx, b.label, x + w / 2, ty, size, color);
  if (b.sub) text(ctx, b.sub, x + w / 2, ty + 18, 12, b.disabled ? '#475569' : (on ? '#e2e8f0' : '#94a3b8'), 'center', '600');
}

const MEAS = document.createElement('canvas').getContext('2d');

/** Título grande com relevo, contorno, brilho a pulsar e gradiente (guardado como imagem; só o brilho pulsa). */
function bigTitle(ctx, s, x, y, size, c1, c2, lw) {
  MEAS.font = `${size}px ${IMPACT}`;
  const tw = Math.ceil(MEAS.measureText(s).width) + lw * 2 + 4;
  const depth = Math.max(2, Math.round(size / 16));
  const th = Math.ceil(size * 1.05) + lw + depth;
  const ox = tw / 2;
  const oy = Math.ceil(size * 0.85) + lw / 2;
  const setup = (g) => { g.font = `${size}px ${IMPACT}`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = lw; };
  const glow = sprite(`tglow|${s}|${size}|${c2}|${lw}`, tw, th, 44, (g) => glowOnly(g, c2, 30, (c) => {
    setup(c); c.strokeStyle = '#000'; c.strokeText(s, ox, oy);
  }));
  const body = sprite(`tbody|${s}|${size}|${c1}|${c2}|${lw}`, tw, th, 4, (g) => {
    setup(g);
    g.strokeStyle = '#000';
    for (let k = 1; k <= depth; k++) g.strokeText(s, ox, oy + k); // relevo para baixo
    g.strokeText(s, ox, oy);
    const grad = g.createLinearGradient(0, oy - size * 0.78, 0, oy);
    grad.addColorStop(0, '#fffbe6');
    grad.addColorStop(0.35, c1);
    grad.addColorStop(1, c2);
    g.fillStyle = grad;
    g.fillText(s, ox, oy);
  });
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * (0.72 + 0.28 * Math.sin(G.tick * 0.05));
  blit(ctx, glow, x - ox, y - oy);
  ctx.globalAlpha = a;
  blit(ctx, body, x - ox, y - oy);
}

/** Escurece as margens do ecrã (fica tudo mais "cinema"). */
function shade(ctx, center = 0.25, edge = 0.75) {
  const g = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.2, W / 2, H * 0.5, W * 0.75);
  g.addColorStop(0, `rgba(3,5,14,${center})`);
  g.addColorStop(1, `rgba(3,5,14,${edge})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** Fundo dos menus: cenário + sombreado já juntos numa só imagem (1 cópia por frame em vez de 3 camadas). */
const BACKDROPS = { title: [0.2, 0.7, 560], select: [0.5, 0.8, 0], controls: [0.55, 0.85, 0] };
export function drawBackdrop(ctx) {
  const k = BACKDROPS[G.scene];
  if (!k) { ctx.drawImage(G.scene === 'fight' || G.scene === 'end' ? fightBackground() : background, 0, 0); return 1; }
  ctx.drawImage(sprite(`backdrop|${G.scene}`, W, H, 0, (g) => {
    g.drawImage(background, 0, 0);
    shade(g, k[0], k[1]);
    if (k[2]) bottomBar(g, k[2]);
  }, true), 0, 0);
  return 1 - (k[0] + k[1]) / 2; // estrelas e faúlhas ficam tão escuras como o sombreado
}

/** Camada escura por cima da luta (pausa e fim), guardada como imagem. */
function overlay(ctx, alpha, center, edge) {
  ctx.drawImage(sprite(`overlay|${alpha}|${center}|${edge}`, W, H, 0, (g) => {
    g.fillStyle = `rgba(3,5,14,${alpha})`;
    g.fillRect(0, 0, W, H);
    shade(g, center, edge);
  }), 0, 0);
}

/** Luz de palco por baixo de uma personagem. */
function spotlight(ctx, x, y, color, rx = 70) {
  blit(ctx, sprite(`spot|${color}|${rx}`, 320, 262, 4, (g) => { g.translate(160 - x, 240 - y); paintSpotlight(g, x, y, color, rx); }), x - 160, y - 240);
}

function paintSpotlight(ctx, x, y, color, rx) {
  const g = ctx.createRadialGradient(x, y - 90, 10, x, y - 60, 150);
  g.addColorStop(0, `${color}38`);
  g.addColorStop(1, `${color}00`);
  ctx.fillStyle = g;
  ctx.fillRect(x - 160, y - 240, 320, 260);
  ctx.fillStyle = `${color}40`;
  ctx.beginPath(); ctx.ellipse(x, y + 2, rx, rx * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `${color}aa`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y + 2, rx, rx * 0.16, 0, 0, Math.PI * 2); ctx.stroke();
}

/** Escreve à esquerda e encolhe a letra (ou corta com "…") para caber na largura. */
function fitText(ctx, s, x, y, maxW, size, color, weight = '500', min = 9.5) {
  let sz = size;
  ctx.font = `${weight} ${sz}px ${FONT}`;
  while (ctx.measureText(s).width > maxW && sz > min) { sz -= 0.5; ctx.font = `${weight} ${sz}px ${FONT}`; }
  let t = s;
  while (ctx.measureText(t).width > maxW && t.length > 3) t = `${t.slice(0, -2)}…`;
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  ctx.fillText(t, x, y);
}

/** Barra escura em baixo para as dicas ficarem legíveis. */
function bottomBar(ctx, top = 610) {
  const g = ctx.createLinearGradient(0, top, 0, H);
  g.addColorStop(0, 'rgba(3,5,14,0)');
  g.addColorStop(0.45, 'rgba(3,5,14,.7)');
  g.addColorStop(1, 'rgba(3,5,14,.9)');
  ctx.fillStyle = g;
  ctx.fillRect(0, top, W, H - top);
}

/** Menu simples: setas mudam o foco, Enter/A ativa, clique ativa. */
function runMenu(buttons, onBack) {
  const enabled = buttons.map((b, i) => (b.disabled ? -1 : i)).filter((i) => i >= 0);
  if (!enabled.includes(ui.focus)) ui.focus = enabled[0] ?? 0;
  const k = enabled.indexOf(ui.focus);
  if (anyPressed('up', 'left')) { ui.focus = enabled[(k - 1 + enabled.length) % enabled.length]; sfx('select'); }
  if (anyPressed('down', 'right')) { ui.focus = enabled[(k + 1) % enabled.length]; sfx('select'); }

  if (mouse.moved) buttons.forEach((b, i) => { if (!b.disabled && isHover(b)) ui.focus = i; });
  const clicked = mouse.clicked && buttons.find((b) => !b.disabled && isHover(b));
  if (clicked) { sfx('jump'); clicked.onClick(); return; }
  if (anyPressed('confirm') && buttons[ui.focus] && !buttons[ui.focus].disabled) { sfx('jump'); buttons[ui.focus].onClick(); return; }
  if (onBack && anyPressed('cancel')) { sfx('select'); onBack(); }
}

function setCursor(buttons) {
  const hover = buttons.some((b) => !b.disabled && isHover(b));
  document.body.style.cursor = hover ? 'pointer' : 'default';
}

// ====================================================================== TÍTULO
function titleButtons() {
  const x = W / 2 - 210;
  const mk = (i, label, sub, fn) => button(x, 370 + i * 78, 420, 64, label, fn, { sub, size: 24 });
  return [
    mk(0, '1 Jogador', 'contra o CPU', () => { G.mode = '1p'; goTo('select'); }),
    mk(1, 'Treino', 'experimenta os golpes num boneco', () => { G.mode = 'training'; goTo('select'); }),
    mk(2, 'Controlos', 'teclado e comando', () => goTo('controls')),
    sexismButton(W - 16 - 300, 14, 300, 58, 18, false),
  ];
}

const showcase = ALL.map((d) => new Fighter(d, 0, null, null));

export function placePreview(f, x, y, facing = 1) {
  Object.assign(f, { x, y, facing, vx: 0, onGround: true, inv: 0, walk: 0, animT: 0, dead: false, out: false, stun: 0, dash: null, blocking: false, fx: {} });
  if (f.pets) f.pets.forEach((p, j) => { p.x = x - facing * (30 + j * 15); p.y = y; p.phase = G.tick * 0.05 + j; p.away = false; });
}

function drawTitle(ctx, buttons) {
  const bob = Math.sin(G.tick * 0.04) * 4;
  bigTitle(ctx, 'ADAMASTORES', W / 2, 190 + bob, 120, '#fde047', '#f59e0b', 14);
  bigTitle(ctx, 'ARENA', W / 2, 290 + bob, 96, '#ffb347', '#ea580c', 14);
  // risca decorativa por baixo do título
  const lg = ctx.createLinearGradient(W / 2 - 260, 0, W / 2 + 260, 0);
  lg.addColorStop(0, 'rgba(253,224,71,0)');
  lg.addColorStop(0.5, 'rgba(253,224,71,.9)');
  lg.addColorStop(1, 'rgba(253,224,71,0)');
  ctx.fillStyle = lg;
  ctx.fillRect(W / 2 - 260, 318 + bob, 520, 2);

  // Duas personagens a rodar de cada lado (as secretas só depois de desbloqueadas)
  const pool = G.setup.secret ? showcase : showcase.slice(0, CHARACTERS.length);
  const n = pool.length;
  const turn = Math.floor(G.tick / 180);
  const left = pool[turn % n];
  const right = pool[(turn + 2) % n];
  const fade = Math.min(1, (G.tick % 180) / 20, (180 - (G.tick % 180)) / 20);
  for (const [f, x, facing] of [[left, 168, 1], [right, 1112, -1]]) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.15, fade);
    spotlight(ctx, x, 600, f.def.color, 80);
    placePreview(f, x, 600, facing);
    ctx.save();
    ctx.translate(x, 600); ctx.scale(1.8, 1.8); ctx.translate(-x, -600);
    drawFighter(ctx, f);
    ctx.restore();
    ctx.font = `bold 22px ${FONT}`;
    const nw = Math.max(ctx.measureText(f.def.name).width, 120) + 30;
    ctx.fillStyle = 'rgba(5,7,18,.8)';
    ctx.beginPath(); ctx.roundRect(x - nw / 2, 628, nw, 52, 12); ctx.fill();
    ctx.strokeStyle = `${f.def.color}99`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, f.def.name, x, 652, 22, f.def.color);
    text(ctx, f.def.title, x, 671, 13, '#cbd5e1', 'center', '600');
    ctx.restore();
  }

  buttons.forEach((b, i) => drawButton(ctx, b, i === ui.focus));
  text(ctx, '↑ ↓ ou rato para escolher  ·  Enter (ou J) para entrar  ·  Esc para voltar  ·  M na luta = interagir com a arena', W / 2, 648, 14, '#e2e8f0', 'center', '600');
  const pads = connectedPads().length;
  text(ctx, pads ? `🎮 comando detetado: também funciona (A entra, B volta)` : 'Também dá para jogar com um comando Xbox (carrega num botão para o detetar)',
    W / 2, 700, 13, pads ? '#4ade80' : '#94a3b8', 'center', '600');
}

// ====================================================================== CONTROLOS
function controlsButtons() {
  return [button(W / 2 - 120, 636, 240, 56, 'Voltar', () => goTo('title'))];
}

/** Desenha "A / D  ou  ← / →" como teclas. Devolve a largura usada. */
function keycaps(ctx, s, x, y) {
  const parts = s.split(/(\s*\bou\b\s*|\s*\/\s*|,\s*|\s+\+\s+|\s*\(|\))/).filter((p) => p && p.trim() !== '');
  let cx = x;
  let paren = false;
  for (const raw of parts) {
    const p = raw.trim();
    if (p === '(') { paren = true; continue; }
    if (p === ')') { paren = false; continue; }
    const sep = p === 'ou' || p === '/' || p === ',' || p === '+';
    if (sep || p.startsWith('(')) {
      const t = p.replace('(', '');
      if (p.startsWith('(')) paren = true;
      if (!t) continue;
      ctx.font = `600 13px ${FONT}`;
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'left';
      ctx.fillText(t, cx + 2, y);
      cx += ctx.measureText(t).width + 8;
      continue;
    }
    ctx.font = `bold ${paren ? 13 : 16}px ${FONT}`;
    const kw = Math.max(paren ? 22 : 28, ctx.measureText(p).width + 16);
    const kh = paren ? 22 : 28;
    const ky = y - kh + (paren ? 6 : 8);
    ctx.fillStyle = paren ? 'rgba(148,163,184,.15)' : '#e2e8f0';
    ctx.beginPath(); ctx.roundRect(cx, ky, kw, kh, 6); ctx.fill();
    if (!paren) {
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath(); ctx.roundRect(cx, ky + kh - 4, kw, 4, [0, 0, 6, 6]); ctx.fill();
    }
    ctx.fillStyle = paren ? '#cbd5e1' : '#0f172a';
    ctx.textAlign = 'center';
    ctx.fillText(p, cx + kw / 2, ky + kh / 2 + (paren ? 5 : 4));
    cx += kw + 6;
  }
  return cx - x;
}

function drawControls(ctx, buttons) {
  bigTitle(ctx, 'CONTROLOS', W / 2, 74, 56, '#fde047', '#f59e0b', 8);

  const x0 = 140;
  const cols = [x0 + 30, x0 + 380, x0 + 720];
  panel(ctx, x0, 104, 1000, 470, 'rgba(148,163,184,.35)', 'rgba(10,12,26,.88)', 16);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0, 104, 1000, 52, [16, 16, 0, 0]); ctx.clip();
  const hg = ctx.createLinearGradient(x0, 0, x0 + 1000, 0);
  hg.addColorStop(0, 'rgba(148,163,184,.12)');
  hg.addColorStop(0.5, 'rgba(77,163,255,.18)');
  hg.addColorStop(1, 'rgba(74,222,128,.15)');
  ctx.fillStyle = hg;
  ctx.fillRect(x0, 104, 1000, 52);
  ctx.restore();
  text(ctx, 'Ação', cols[0], 138, 18, '#94a3b8', 'left');
  text(ctx, '⌨️ Teclado', cols[1], 138, 20, '#4da3ff', 'left');
  text(ctx, '🎮 Comando Xbox', cols[2], 138, 18, '#4ade80', 'left');
  CONTROLS_TABLE.forEach(([act, kb, pad], i) => {
    const y = 188 + i * 38;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.beginPath(); ctx.roundRect(x0 + 10, y - 25, 980, 36, 8); ctx.fill(); }
    text(ctx, act, cols[0], y, 17, '#e2e8f0', 'left', '600');
    keycaps(ctx, kb, cols[1], y);
    text(ctx, pad, cols[2], y, 16, '#cbd5e1', 'left', '600');
  });
  text(ctx, 'Menus: rato, setas/WASD + Enter, Esc para voltar. Duplo clique = ecrã inteiro.', W / 2, 606, 14, '#94a3b8', 'center', '500');
  buttons.forEach((b, i) => drawButton(ctx, b, i === ui.focus));
}

// ====================================================================== SELEÇÃO
const previews = ALL.map((d) => new Fighter(d, 0, null, null));
const dummyPreview = new Fighter(DUMMY, 1, null, null);

/** Layout: 5 cartas grandes, ou 10 cartas mais pequenas em 2 filas com as secretas desbloqueadas. */
function layout() {
  const secret = G.setup.secret;
  const card = secret ? { w: 200, h: 150, gap: 22, rows: [64, 224] } : { w: 200, h: 214, gap: 22, rows: [70] };
  card.x0 = (W - (5 * card.w + 4 * card.gap)) / 2;
  const side = secret ? { w: 500, y: 388, h: 316 } : { w: 500, y: 300, h: 404 };
  return { secret, card, side, count: secret ? ALL.length : CHARACTERS.length };
}
const sideX = (side) => (side === 0 ? 16 : W - 16 - 500);

const sides = () => G.setup.sides;
const bothReady = () => sides().every((s) => s.ready);
const sideLocked = (i) => i === 1 && G.mode === 'training';

function activeSide() {
  const s = sides();
  if (!s[ui.activeSide].ready && !sideLocked(ui.activeSide)) return ui.activeSide;
  return s.findIndex((x, i) => !x.ready && !sideLocked(i));
}

function choose(side, ci) {
  if (sideLocked(side)) return;
  const n = layout().count;
  const s = sides()[side];
  s.ready = false;
  s.ci = ((ci % n) + n) % n;
  ui.activeSide = side;
  sfx('select');
}

function confirmSide(side) {
  const s = sides()[side];
  if (sideLocked(side)) return;
  s.ready = !s.ready;
  sfx(s.ready ? 'jump' : 'select');
  if (s.ready) ui.activeSide = activeSide() === -1 ? side : activeSide();
  else ui.activeSide = side;
}

function toggleSecret() {
  const on = !G.setup.secret;
  setSecret(on);
  if (!on) sides().forEach((s, i) => { if (s.ci >= CHARACTERS.length) { s.ci = i; s.ready = false; } });
  sfx(on ? 'heart' : 'select');
}

function selectButtons() {
  const L = layout();
  const list = [];
  list.push(button(16, 14, 130, 40, '◀ Voltar', () => goTo('title'), { size: 16, tag: 'back' }));
  list.push(sexismButton(156, 14, 196, 40, 15, true));
  list.push(button(W - 16 - 210, 14, 210, 40, L.secret ? '💗 Esconder secretas' : '💗 Botão secreto', toggleSecret, {
    size: 16, color: PINK, fill: L.secret ? 'rgba(236,72,153,.35)' : 'rgba(236,72,153,.85)', border: PINK, textColor: '#fff', tag: 'secret',
  }));

  // Cartas das personagens
  for (let i = 0; i < L.count; i++) {
    const row = Math.floor(i / 5);
    const x = L.card.x0 + (i % 5) * (L.card.w + L.card.gap);
    list.push({
      x, y: L.card.rows[row], w: L.card.w, h: L.card.h, card: i,
      onClick: () => {
        const side = activeSide();
        if (side < 0) return;
        if (sides()[side].ci === i) confirmSide(side); // segundo clique na mesma carta confirma
        else choose(side, i);
      },
    });
  }

  // Painéis: jogador (esquerda) e CPU (direita)
  for (const side of [0, 1]) {
    if (sideLocked(side)) continue;
    const x = sideX(side);
    const y = L.side.y;
    const s = sides()[side];
    list.push(button(x + 16, y + 36, 44, 44, '◀', () => choose(side, s.ci - 1), { size: 20 }));
    list.push(button(x + L.side.w - 60, y + 36, 44, 44, '▶', () => choose(side, s.ci + 1), { size: 20 }));
    list.push(button(x + 16, y + L.side.h - 52, L.side.w - 32, 40, s.ready ? 'PRONTO ✓  (clica para mudar)' : 'CONFIRMAR', () => confirmSide(side),
      { size: 17, color: s.ready ? '#4ade80' : SIDE_COLORS[side], selected: s.ready, tag: 'side' }));
  }

  // Coluna do meio
  const cx = W / 2 - 108;
  const M = midCol(L);
  if (G.mode === '1p') {
    CPU_LEVELS.forEach((lv, i) => {
      list.push(button(cx + 8, M.levels + i * M.levelStep, 200, M.levelH, lv.name, () => { G.setup.cpuLevel = i; sfx('select'); },
        { size: 16, selected: G.setup.cpuLevel === i, tag: 'level' }));
    });
  }
  list.push(button(cx, M.fight, 216, H - 10 - M.fight, 'LUTAR!', () => startFight(), { primary: true, disabled: !bothReady(), size: 30, tag: 'fight' }));
  return list;
}

/** Posições da coluna do meio (VS, dificuldade, ajuda e botão LUTAR!). */
function midCol(L) {
  const top = L.side.y;
  return L.secret
    ? { vs: top + 40, vsSize: 44, label: top + 64, levels: top + 74, levelStep: 40, levelH: 34, hint: top + 210, fight: H - 78 }
    : { vs: top + 50, vsSize: 56, label: top + 84, levels: top + 96, levelStep: 46, levelH: 40, hint: top + 260, fight: H - 96 };
}

function updateSelect(buttons) {
  const s = sides();
  if (anyPressed('secret')) toggleSecret();

  const side = activeSide();
  if (side >= 0) {
    if (anyPressed('left')) choose(side, s[side].ci - 1);
    if (anyPressed('right')) choose(side, s[side].ci + 1);
  }
  if (G.mode === '1p' && anyPressed('up')) { G.setup.cpuLevel = Math.max(0, G.setup.cpuLevel - 1); sfx('select'); }
  if (G.mode === '1p' && anyPressed('down')) { G.setup.cpuLevel = Math.min(2, G.setup.cpuLevel + 1); sfx('select'); }

  if (anyPressed('confirm')) {
    if (bothReady()) { startFight(); return; }
    if (side >= 0) confirmSide(side);
  } else if (anyPressed('cancel')) {
    const last = [1, 0].find((i) => s[i].ready && !sideLocked(i));
    if (last !== undefined) confirmSide(last); else { goTo('title'); return; }
  }

  const clicked = mouse.clicked && buttons.find((b) => !b.disabled && isHover(b));
  if (clicked) clicked.onClick();
}

function drawSelect(ctx, buttons) {
  const L = layout();
  const title = G.mode === '1p' ? 'ESCOLHE O TEU LUTADOR E O DO CPU' : 'TREINO · ESCOLHE QUEM QUERES EXPERIMENTAR';
  bigTitle(ctx, title, W / 2 + 20, 46, 28, '#fde047', '#f59e0b', 7);
  const act = activeSide();

  for (const b of buttons) {
    if (b.tag === 'back' || b.tag === 'secret' || b.tag === 'sexism') drawButton(ctx, b, false);
    if (b.card === undefined) continue;
    const i = b.card;
    const d = ALL[i];
    const pickedBy = [0, 1].filter((side) => !sideLocked(side) && sides()[side].ci === i);
    const hover = isHover(b);
    const lit = hover || pickedBy.length > 0;
    const by = b.y - (hover ? 3 : 0);
    const small = b.h < 200;
    blit(ctx, sprite(`card|${i}|${b.w}|${b.h}|${lit ? 1 : 0}`, b.w, b.h, lit ? 30 : 16, (g) => { g.translate(-b.x, -by); paintCard(g, b, d, by, lit, small); }), b.x, by);
    ctx.save();
    ctx.translate(0, by - b.y);
    const f = previews[i];
    const feet = b.y + (small ? 108 : 164);
    placePreview(f, b.x + b.w / 2 + (f.pets ? 30 : 0) - (d.id === 'daniela' ? 30 : 0), feet);
    if (small) {
      ctx.save(); ctx.translate(f.x, feet); ctx.scale(0.85, 0.85); ctx.translate(-f.x, -feet); drawFighter(ctx, f); ctx.restore();
    } else drawFighter(ctx, f);
    pickedBy.forEach((side) => {
      const tx = side === 0 ? b.x + 8 : b.x + b.w - 54;
      blit(ctx, sprite(`badge|${side}`, 46, 22, 16, (g) => {
        g.save();
        g.shadowColor = SIDE_COLORS[side];
        g.shadowBlur = 10;
        g.fillStyle = SIDE_COLORS[side];
        g.beginPath(); g.roundRect(0, 0, 46, 22, 11); g.fill();
        g.restore();
        text(g, side === 1 ? 'CPU' : 'TU', 23, 16, 13, '#0b0b12');
      }), tx, b.y + 8);
    });
    ctx.restore();
  }

  for (const side of [0, 1]) drawSidePanel(ctx, side, side === act, buttons, L);

  // Coluna do meio
  const M = midCol(L);
  bigTitle(ctx, 'VS', W / 2, M.vs, M.vsSize, '#ffffff', '#94a3b8', 8);
  if (G.mode === '1p') text(ctx, 'Dificuldade do CPU (↑ ↓)', W / 2, M.label, 13, '#cbd5e1');
  for (const b of buttons) if (b.tag === 'fight' || b.tag === 'level') drawButton(ctx, b, false);
  const hy = G.mode === '1p' ? M.hint : L.side.y + 120;
  if (!bothReady()) {
    text(ctx, '← → escolher · Enter confirmar', W / 2, hy, 12, '#94a3b8', 'center', '600');
    text(ctx, 'Esc voltar · K botão secreto', W / 2, hy + 16, 12, '#94a3b8', 'center', '600');
  } else if ((G.tick >> 4) % 2) text(ctx, 'Enter para lutar!', W / 2, hy + 8, 15, '#4ade80');
}

/** Moldura de uma carta da seleção (com brilho, nome e título), em coordenadas do ecrã. */
function paintCard(ctx, b, d, by, lit, small) {
  ctx.save();
  ctx.shadowColor = lit ? d.color : 'rgba(0,0,0,.5)';
  ctx.shadowBlur = lit ? 22 : 10;
  ctx.shadowOffsetY = lit ? 0 : 4;
  const cg = ctx.createLinearGradient(0, by, 0, by + b.h);
  cg.addColorStop(0, d.secret ? 'rgba(52,14,42,.95)' : 'rgba(26,30,56,.95)');
  cg.addColorStop(1, d.secret ? 'rgba(22,6,20,.95)' : 'rgba(8,10,22,.95)');
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.roundRect(b.x, by, b.w, b.h, 12); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(b.x, by, b.w, b.h, 12); ctx.clip();
  const glow = ctx.createRadialGradient(b.x + b.w / 2, by + b.h * 0.62, 6, b.x + b.w / 2, by + b.h * 0.62, b.w * 0.62);
  glow.addColorStop(0, `${d.color}${lit ? '55' : '26'}`);
  glow.addColorStop(1, `${d.color}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(b.x, by, b.w, b.h);
  ctx.fillStyle = `${d.color}${lit ? 'ff' : '88'}`;
  ctx.fillRect(b.x, by + b.h - 4, b.w, 4); // faixa de cor em baixo
  const shine = ctx.createLinearGradient(0, by, 0, by + 40);
  shine.addColorStop(0, 'rgba(255,255,255,.08)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.fillRect(b.x, by, b.w, 40);
  ctx.restore();
  ctx.strokeStyle = lit ? d.color : (d.secret ? 'rgba(236,72,153,.5)' : 'rgba(148,163,184,.28)');
  ctx.lineWidth = lit ? 2.5 : 1.5;
  ctx.beginPath(); ctx.roundRect(b.x, by, b.w, b.h, 12); ctx.stroke();
  text(ctx, d.name, b.x + b.w / 2, by + (small ? 130 : 192), small ? 18 : 22, d.color);
  text(ctx, d.title, b.x + b.w / 2, by + (small ? 145 : 208), small ? 11 : 12, '#cbd5e1', 'center', '600');
  if (d.secret) text(ctx, '💗', b.x + b.w - 16, by + b.h - 12, 13, PINK);
}

function drawSidePanel(ctx, side, isActive, buttons, L) {
  const x = sideX(side);
  const y = L.side.y;
  const w = L.side.w;
  const h = L.side.h;
  const s = sides()[side];
  const locked = sideLocked(side);
  const d = locked ? DUMMY : ALL[s.ci];
  const sc = SIDE_COLORS[side];
  const who = side === 1 ? (locked ? 'BONECO' : `CPU · ${CPU_LEVELS[G.setup.cpuLevel].name}`) : 'TU';
  const choosing = isActive && !s.ready;

  // brilho/sombra à volta (só a opacidade pulsa) + painel guardado como imagem
  const glow = sprite(`sglow|${w}|${h}|${isActive ? sc : 'shadow'}`, w, h, 40, (g) => glowOnly(g, isActive ? sc : 'rgba(0,0,0,.5)', isActive ? 26 : 12, (c) => {
    c.fillStyle = '#000';
    c.beginPath(); c.roundRect(0, 0, w, h, 14); c.fill();
  }));
  const a = ctx.globalAlpha;
  if (isActive) ctx.globalAlpha = a * (0.8 + 0.2 * Math.sin(G.tick * 0.08));
  blitRing(ctx, glow, x, y, 16); // o meio fica tapado pelo painel
  ctx.globalAlpha = a;
  const key = `side|${side}|${d.id}|${isActive ? 1 : 0}|${choosing ? 1 : 0}|${L.secret ? 1 : 0}|${who}|${w}|${h}`;
  blit(ctx, sprite(key, w, h, 4, (g) => { g.translate(-x, -y); paintSidePanel(g, x, y, w, h, sc, d, who, isActive, choosing, L.secret, locked); }), x, y);

  if (locked) {
    const f = dummyPreview;
    placePreview(f, x + w / 2, y + 220, -1);
    ctx.save(); ctx.translate(x + w / 2, y + 220); ctx.scale(1.3, 1.3); ctx.translate(-(x + w / 2), -(y + 220)); drawFighter(ctx, f); ctx.restore();
    return;
  }
  for (const b of buttons) if (b.x >= x && b.x < x + w && b.y >= y) drawButton(ctx, b, false);
}

/** Parte fixa do painel lateral: fundo, nome, golpes e passiva. */
function paintSidePanel(ctx, x, y, w, h, sc, d, who, isActive, choosing, compact, locked) {
  const pg = ctx.createLinearGradient(0, y, 0, y + h);
  pg.addColorStop(0, 'rgba(22,26,50,.95)');
  pg.addColorStop(1, 'rgba(7,9,20,.95)');
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.clip();
  const hg = ctx.createLinearGradient(0, y, 0, y + 100);
  hg.addColorStop(0, `${d.color}40`);
  hg.addColorStop(1, `${d.color}00`);
  ctx.fillStyle = hg;
  ctx.fillRect(x, y, w, 100);
  ctx.fillStyle = sc;
  ctx.fillRect(x, y, w, 4);
  ctx.restore();
  ctx.strokeStyle = isActive ? sc : `${sc}88`;
  ctx.lineWidth = isActive ? 3 : 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.stroke();
  text(ctx, who, x + 16, y + 24, 13, sc, 'left');
  if (choosing) text(ctx, 'a escolher…', x + w - 16, y + 24, 13, '#fde047', 'right');

  ctx.save(); ctx.shadowColor = d.color; ctx.shadowBlur = 14;
  text(ctx, d.name, x + w / 2, y + 62, compact ? 28 : 32, d.color);
  ctx.restore();
  text(ctx, d.title, x + w / 2, y + 84, 13, '#cbd5e1', 'center', '600');

  if (locked) {
    wrapText(ctx, 'Não se mexe nem ataca e tem vidas infinitas. O teu ultimate carrega 3x mais rápido.', x + 30, y + 256, w - 60, 18, 14, '#94a3b8');
    return;
  }
  const keyColor = { X: '#3b82f6', Y: '#eab308', B: '#ef4444', RB: '#a3a3a3' };
  const keyLabel = { X: 'J', Y: 'K', B: 'L', RB: 'U' }; // teclas do teclado
  let yy = y + (compact ? 116 : 130);
  const step = compact ? 30 : 36;
  for (const [key, name, desc] of d.moves) {
    if (key === 'RB') { // linha do ultimate com fundo dourado
      const ug = ctx.createLinearGradient(x + 10, 0, x + w - 10, 0);
      ug.addColorStop(0, 'rgba(250,204,21,.16)');
      ug.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = ug;
      ctx.beginPath(); ctx.roundRect(x + 10, yy - 20, w - 20, 30, 8); ctx.fill();
    }
    ctx.fillStyle = keyColor[key];
    ctx.beginPath(); ctx.roundRect(x + 16, yy - 15, 26, 21, 8); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.roundRect(x + 16, yy + 2, 26, 4, [0, 0, 8, 8]); ctx.fill();
    text(ctx, keyLabel[key], x + 29, yy + 1, 13, '#0b0b12');
    text(ctx, name, x + 52, yy, 15, key === 'RB' ? '#fde68a' : '#f1f5f9', 'left');
    const nw = ctx.measureText(name).width;
    fitText(ctx, `· ${desc}`, x + 58 + nw, yy, w - 74 - nw, 12, '#94a3b8');
    yy += step;
  }
  wrapText(ctx, d.passive, x + 16, yy + 2, w - 32, 16, 12.5, '#fcd34d');
}

// ====================================================================== PAUSA e FIM
function pauseButtons() {
  const x = W / 2 - 170;
  const mk = (i, label, fn) => button(x, 290 + i * 70, 340, 56, label, fn, { size: 22 });
  return [
    mk(0, 'Continuar', () => { G.paused = false; }),
    mk(1, 'Recomeçar', () => startFight()),
    mk(2, 'Escolher personagens', () => goTo('select')),
    mk(3, 'Menu principal', () => goTo('title')),
  ];
}

export const PAUSE_BUTTON = button(W / 2 - 24, 14, 48, 44, 'II', () => { G.paused = true; ui.focus = 0; }, { size: 18 });

function endButtons() {
  const w = 270;
  const x0 = W / 2 - (3 * w + 40) / 2;
  const mk = (i, label, fn, primary) => button(x0 + i * (w + 20), 630, w, 58, label, fn, { size: 21, primary });
  return [
    mk(0, 'Revanche', () => startFight(), true),
    mk(1, 'Escolher personagens', () => goTo('select')),
    mk(2, 'Menu principal', () => goTo('title')),
  ];
}

const confetti = Array.from({ length: 70 }, (_, i) => ({
  x: (i * 97) % W, s: 0.6 + ((i * 37) % 10) / 10, ph: i * 1.7, c: ['#fde047', '#f472b6', '#4ade80', '#60a5fa', '#fb923c'][i % 5],
}));

function drawEnd(ctx, buttons) {
  overlay(ctx, 0.5, 0.15, 0.8);
  const winner = G.winner;
  const won = winner && (G.mode !== '1p' || winner.side === 0);
  if (winner) {
    // holofote do vencedor (guardado como imagem por cor)
    const wc = winner.def.color;
    blit(ctx, sprite(`endspot|${wc}`, 400, 510, 2, (g) => {
      g.translate(200 - W / 2, 0);
      const sg = g.createLinearGradient(0, 0, 0, 520);
      sg.addColorStop(0, `${wc}00`);
      sg.addColorStop(1, `${wc}30`);
      g.fillStyle = sg;
      g.beginPath(); g.moveTo(W / 2 - 60, 0); g.lineTo(W / 2 + 60, 0); g.lineTo(W / 2 + 200, 500); g.lineTo(W / 2 - 200, 500); g.fill();
      g.fillStyle = `${wc}44`;
      g.beginPath(); g.ellipse(W / 2, 484, 150, 22, 0, 0, Math.PI * 2); g.fill();
    }), W / 2 - 200, 0);
    if (won) { // confetis
      for (const c of confetti) {
        const y = ((G.tick * 1.6 * c.s + c.ph * 90) % (H + 40)) - 20;
        const x = c.x + Math.sin(G.tick * 0.03 + c.ph) * 24;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(G.tick * 0.05 * c.s + c.ph);
        ctx.fillStyle = c.c;
        ctx.fillRect(-5, -3, 10, 6 * Math.abs(Math.sin(G.tick * 0.1 + c.ph)) + 1);
        ctx.restore();
      }
    }
    const vsCpu = G.mode === '1p';
    const headline = vsCpu ? (winner.side === 0 ? 'VITÓRIA!' : 'DERROTA...') : 'VITÓRIA!';
    if (won) bigTitle(ctx, headline, W / 2, 140, 90, '#fde047', '#f59e0b', 12);
    else bigTitle(ctx, headline, W / 2, 140, 90, '#fca5a5', '#b91c1c', 12);
    glowText(ctx, `${winner.def.name}, ${winner.def.title}`, W / 2, 200, 40, winner.def.color, IMPACT, 8, 18);
    const f = winner;
    const saved = { x: f.x, y: f.y, facing: f.facing, anim: f.anim, animT: f.animT, animMax: f.animMax, vx: f.vx, onGround: f.onGround, inv: f.inv, stun: f.stun, dash: f.dash, blocking: f.blocking, fx: f.fx };
    if (f.pets) f._pets = f.pets.map((p) => ({ ...p }));
    placePreview(f, W / 2, 480);
    f.anim = f.def.id === 'filipe' ? 'wheelie' : 'shout'; f.animT = 20; f.animMax = 40;
    ctx.save(); ctx.translate(W / 2, 480); ctx.scale(1.8, 1.8); ctx.translate(-W / 2, -480); drawFighter(ctx, f); ctx.restore();
    Object.assign(f, saved);
    if (f._pets) { f.pets.forEach((p, i) => Object.assign(p, f._pets[i])); delete f._pets; }
  } else bigTitle(ctx, 'EMPATE!', W / 2, 200, 90, '#fde047', '#f59e0b', 12);

  // Resultado de cada lutador num cartão
  panel(ctx, W / 2 - 260, 512, 520, 76, 'rgba(148,163,184,.3)', 'rgba(8,10,22,.85)', 14);
  let y = 542;
  for (const f of G.fighters) {
    const who = f.side === 1 ? (f.def.dummy ? '' : 'CPU') : 'TU';
    text(ctx, `${who} ${f.def.name}`, W / 2 - 236, y, 18, f.def.color, 'left');
    text(ctx, `${f.kos} K.O.`, W / 2 + 236, y, 18, '#f1f5f9', 'right');
    y += 28;
  }
  buttons.forEach((b, i) => drawButton(ctx, b, i === ui.focus));
}

// ====================================================================== entrada pública
let current = [];
let lastScene = null;
let lockT = 0;

/** Atualiza o menu da cena atual (ou da pausa). */
export function updateMenus() {
  // Ao chegar ao ecrã final, ignora botões durante um bocado (os jogadores ainda estão a martelar)
  if (G.scene !== lastScene) { if (G.scene === 'end') { lockT = 45; ui.focus = 0; } lastScene = G.scene; }
  if (lockT > 0) { lockT--; current = []; return; }

  if (G.scene === 'title') { current = titleButtons(); runMenu(current, null); }
  else if (G.scene === 'controls') { current = controlsButtons(); runMenu(current, () => goTo('title')); }
  else if (G.scene === 'select') { current = selectButtons(); updateSelect(current); current = selectButtons(); }
  else if (G.scene === 'end') { current = endButtons(); runMenu(current, null); }
  else if (G.scene === 'fight' && G.paused) { current = pauseButtons(); runMenu(current, () => { G.paused = false; }); }
  else {
    current = [PAUSE_BUTTON];
    if (mouse.clicked && isHover(PAUSE_BUTTON)) PAUSE_BUTTON.onClick();
  }
  setCursor(current);
}

export function drawMenus(ctx) {
  if (G.scene === 'title') drawTitle(ctx, current.length ? current : titleButtons());
  else if (G.scene === 'controls') drawControls(ctx, controlsButtons());
  else if (G.scene === 'select') drawSelect(ctx, selectButtons());
  else if (G.scene === 'fight' || G.scene === 'end') {
    drawArena(ctx);
    if (G.scene === 'fight' && !G.paused) drawButton(ctx, PAUSE_BUTTON, false);
    if (G.paused) {
      overlay(ctx, 0.55, 0.1, 0.7);
      panel(ctx, W / 2 - 220, 150, 440, 450, 'rgba(253,224,71,.35)', 'rgba(10,12,26,.9)', 22);
      bigTitle(ctx, 'PAUSA', W / 2, 250, 90, '#fde047', '#f59e0b', 12);
      pauseButtons().forEach((b, i) => drawButton(ctx, b, i === ui.focus));
    }
    if (G.scene === 'end') drawEnd(ctx, endButtons());
  }
}
