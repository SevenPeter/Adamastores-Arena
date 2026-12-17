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
import { text, outlined, panel, wrapText, drawFighter, drawArena } from './render.js';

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
  const hover = isHover(b);
  const on = (focused || hover) && !b.disabled;
  const base = b.color || '#fde047';
  let fill = b.fill || 'rgba(15,18,35,.9)';
  if (b.primary && !b.disabled) fill = on ? base : 'rgba(253,224,71,.85)';
  else if (b.selected) fill = b.selFill || 'rgba(253,224,71,.25)';
  else if (on) fill = 'rgba(60,70,110,.95)';
  panel(ctx, b.x, b.y, b.w, b.h, b.disabled ? '#334155' : (on || b.selected ? base : (b.border || '#475569')), fill, 10);
  if (on) {
    ctx.strokeStyle = base;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8, 13); ctx.stroke();
  }
  const color = b.disabled ? '#475569' : (b.primary ? '#0b0b12' : (b.textColor || '#f1f5f9'));
  const size = b.size || Math.min(26, b.h * 0.42);
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + size * 0.36, size, color);
  if (b.sub) text(ctx, b.sub, b.x + b.w / 2, b.y + b.h / 2 + size * 0.36 + 18, 12, b.disabled ? '#475569' : '#94a3b8', 'center', '600');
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
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.fillRect(0, 0, W, H);
  outlined(ctx, 'ADAMASTORES', W / 2, 190, 120, '#fde047', IMPACT, 14);
  outlined(ctx, 'ARENA', W / 2, 290, 96, '#ff8a00', IMPACT, 14);

  // Duas personagens a rodar de cada lado (as secretas só depois de desbloqueadas)
  const pool = G.setup.secret ? showcase : showcase.slice(0, CHARACTERS.length);
  const n = pool.length;
  const turn = Math.floor(G.tick / 180);
  const left = pool[turn % n];
  const right = pool[(turn + 2) % n];
  for (const [f, x, facing] of [[left, 210, 1], [right, 1070, -1]]) {
    placePreview(f, x, 600, facing);
    ctx.save();
    ctx.translate(x, 600); ctx.scale(1.8, 1.8); ctx.translate(-x, -600);
    drawFighter(ctx, f);
    ctx.restore();
    text(ctx, f.def.name, x, 650, 22, f.def.color);
    text(ctx, f.def.title, x, 672, 13, '#cbd5e1', 'center', '600');
  }

  buttons.forEach((b, i) => drawButton(ctx, b, i === ui.focus));
  text(ctx, '↑ ↓ ou rato para escolher  ·  Enter (ou J) para entrar  ·  Esc para voltar  ·  M na luta = interagir com a arena', W / 2, 640, 15, '#e2e8f0', 'center', '600');
  const pads = connectedPads().length;
  text(ctx, pads ? `🎮 comando detetado: também funciona (A entra, B volta)` : 'Também dá para jogar com um comando Xbox (carrega num botão para o detetar)',
    W / 2, 700, 13, pads ? '#4ade80' : '#94a3b8', 'center', '600');
}

// ====================================================================== CONTROLOS
function controlsButtons() {
  return [button(W / 2 - 120, 636, 240, 56, 'Voltar', () => goTo('title'))];
}

function drawControls(ctx, buttons) {
  ctx.fillStyle = 'rgba(3,5,12,.8)';
  ctx.fillRect(0, 0, W, H);
  outlined(ctx, 'CONTROLOS', W / 2, 70, 56, '#fde047', IMPACT, 8);

  const x0 = 140;
  const cols = [x0 + 30, x0 + 380, x0 + 720];
  panel(ctx, x0, 104, 1000, 470, '#475569');
  text(ctx, 'Ação', cols[0], 142, 18, '#94a3b8', 'left');
  text(ctx, '⌨️ Teclado', cols[1], 142, 20, '#4da3ff', 'left');
  text(ctx, '🎮 Comando Xbox', cols[2], 142, 18, '#4ade80', 'left');
  CONTROLS_TABLE.forEach(([act, kb, pad], i) => {
    const y = 184 + i * 38;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fillRect(x0 + 10, y - 25, 980, 36); }
    text(ctx, act, cols[0], y, 17, '#e2e8f0', 'left', '600');
    text(ctx, kb, cols[1], y, 19, '#fde047', 'left');
    text(ctx, pad, cols[2], y, 16, '#cbd5e1', 'left', '600');
  });
  text(ctx, 'Menus: rato, setas/WASD + Enter, Esc para voltar. Duplo clique = ecrã inteiro.', W / 2, 604, 14, '#94a3b8', 'center', '500');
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
  ctx.fillStyle = 'rgba(3,5,12,.62)';
  ctx.fillRect(0, 0, W, H);
  const title = G.mode === '1p' ? 'ESCOLHE O TEU LUTADOR E O DO CPU' : 'TREINO · ESCOLHE QUEM QUERES EXPERIMENTAR';
  outlined(ctx, title, W / 2 + 20, 46, 28, '#fde047', IMPACT, 7);
  const act = activeSide();

  for (const b of buttons) {
    if (b.tag === 'back' || b.tag === 'secret' || b.tag === 'sexism') drawButton(ctx, b, false);
    if (b.card === undefined) continue;
    const i = b.card;
    const d = ALL[i];
    const pickedBy = [0, 1].filter((side) => !sideLocked(side) && sides()[side].ci === i);
    const hover = isHover(b);
    const border = hover || pickedBy.length ? d.color : (d.secret ? 'rgba(236,72,153,.55)' : '#334155');
    panel(ctx, b.x, b.y, b.w, b.h, border, pickedBy.length || hover ? 'rgba(24,28,52,.95)' : (d.secret ? 'rgba(40,10,32,.85)' : 'rgba(10,12,25,.85)'));
    if (hover) { ctx.strokeStyle = d.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6, 12); ctx.stroke(); }
    const f = previews[i];
    const small = b.h < 200;
    const feet = b.y + (small ? 108 : 164);
    placePreview(f, b.x + b.w / 2 + (f.pets ? 30 : 0) - (d.id === 'daniela' ? 30 : 0), feet);
    if (small) {
      ctx.save(); ctx.translate(f.x, feet); ctx.scale(0.85, 0.85); ctx.translate(-f.x, -feet); drawFighter(ctx, f); ctx.restore();
    } else drawFighter(ctx, f);
    text(ctx, d.name, b.x + b.w / 2, b.y + (small ? 130 : 192), small ? 18 : 22, d.color);
    text(ctx, d.title, b.x + b.w / 2, b.y + (small ? 145 : 208), small ? 11 : 12, '#cbd5e1', 'center', '600');
    if (d.secret) text(ctx, '💗', b.x + b.w - 16, b.y + b.h - 10, 13, PINK);
    pickedBy.forEach((side) => {
      const label = side === 1 ? 'CPU' : 'TU';
      const tx = side === 0 ? b.x + 8 : b.x + b.w - 54;
      ctx.fillStyle = SIDE_COLORS[side];
      ctx.beginPath(); ctx.roundRect(tx, b.y + 8, 46, 22, 6); ctx.fill();
      text(ctx, label, tx + 23, b.y + 24, 13, '#0b0b12');
    });
  }

  for (const side of [0, 1]) drawSidePanel(ctx, side, side === act, buttons, L);

  // Coluna do meio
  const M = midCol(L);
  outlined(ctx, 'VS', W / 2, M.vs, M.vsSize, '#fff', IMPACT, 8);
  if (G.mode === '1p') text(ctx, 'Dificuldade do CPU (↑ ↓)', W / 2, M.label, 13, '#cbd5e1');
  for (const b of buttons) if (b.tag === 'fight' || b.tag === 'level') drawButton(ctx, b, false);
  const hy = G.mode === '1p' ? M.hint : L.side.y + 120;
  if (!bothReady()) {
    text(ctx, '← → escolher · Enter confirmar', W / 2, hy, 12, '#94a3b8', 'center', '600');
    text(ctx, 'Esc voltar · K botão secreto', W / 2, hy + 16, 12, '#94a3b8', 'center', '600');
  } else if ((G.tick >> 4) % 2) text(ctx, 'Enter para lutar!', W / 2, hy + 8, 15, '#4ade80');
}

function drawSidePanel(ctx, side, isActive, buttons, L) {
  const x = sideX(side);
  const y = L.side.y;
  const w = L.side.w;
  const h = L.side.h;
  const compact = L.secret;
  const s = sides()[side];
  const locked = sideLocked(side);
  const d = locked ? DUMMY : ALL[s.ci];
  panel(ctx, x, y, w, h, SIDE_COLORS[side], 'rgba(10,12,25,.9)');
  if (isActive) {
    ctx.strokeStyle = SIDE_COLORS[side];
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(x - 3, y - 3, w + 6, h + 6, 12); ctx.stroke();
  }
  const who = side === 1 ? (locked ? 'BONECO' : `CPU · ${CPU_LEVELS[G.setup.cpuLevel].name}`) : 'TU';
  text(ctx, who, x + 16, y + 24, 13, SIDE_COLORS[side], 'left');
  if (isActive && !s.ready) text(ctx, 'a escolher…', x + w - 16, y + 24, 13, '#fde047', 'right');

  text(ctx, d.name, x + w / 2, y + 62, compact ? 28 : 32, d.color);
  text(ctx, d.title, x + w / 2, y + 84, 13, '#cbd5e1', 'center', '600');

  if (locked) {
    const f = dummyPreview;
    placePreview(f, x + w / 2, y + 220, -1);
    ctx.save(); ctx.translate(x + w / 2, y + 220); ctx.scale(1.3, 1.3); ctx.translate(-(x + w / 2), -(y + 220)); drawFighter(ctx, f); ctx.restore();
    wrapText(ctx, 'Não se mexe nem ataca e tem vidas infinitas. O teu ultimate carrega 3x mais rápido.', x + 30, y + 256, w - 60, 18, 14, '#94a3b8');
    return;
  }

  const keyColor = { X: '#3b82f6', Y: '#eab308', B: '#ef4444', RB: '#a3a3a3' };
  const keyLabel = { X: 'J', Y: 'K', B: 'L', RB: 'U' }; // teclas do teclado
  let yy = y + (compact ? 116 : 130);
  const step = compact ? 30 : 36;
  for (const [key, name, desc] of d.moves) {
    ctx.fillStyle = keyColor[key];
    ctx.beginPath(); ctx.roundRect(x + 16, yy - 15, 26, 21, 8); ctx.fill();
    text(ctx, keyLabel[key], x + 29, yy + 1, 13, '#0b0b12');
    text(ctx, name, x + 52, yy, 15, '#f1f5f9', 'left');
    const nw = ctx.measureText(name).width;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, yy - 20, w - 10, 30); ctx.clip();
    text(ctx, `· ${desc}`, x + 58 + nw, yy, 12, '#94a3b8', 'left', '500');
    ctx.restore();
    yy += step;
  }
  wrapText(ctx, d.passive, x + 16, yy + 2, w - 32, 16, 12.5, '#fcd34d');
  for (const b of buttons) if (b.x >= x && b.x < x + w && b.y >= y) drawButton(ctx, b, false);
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

function drawEnd(ctx, buttons) {
  ctx.fillStyle = 'rgba(0,0,0,.62)';
  ctx.fillRect(0, 0, W, H);
  const winner = G.winner;
  if (winner) {
    const vsCpu = G.mode === '1p';
    const headline = vsCpu ? (winner.side === 0 ? 'VITÓRIA!' : 'DERROTA...') : 'VITÓRIA!';
    outlined(ctx, headline, W / 2, 140, 90, '#fde047', IMPACT, 12);
    outlined(ctx, `${winner.def.name}, ${winner.def.title}`, W / 2, 200, 40, winner.def.color, IMPACT, 8);
    const f = winner;
    const saved = { x: f.x, y: f.y, facing: f.facing, anim: f.anim, animT: f.animT, animMax: f.animMax, vx: f.vx, onGround: f.onGround, inv: f.inv, stun: f.stun, dash: f.dash, blocking: f.blocking, fx: f.fx };
    if (f.pets) f._pets = f.pets.map((p) => ({ ...p }));
    placePreview(f, W / 2, 480);
    f.anim = f.def.id === 'filipe' ? 'wheelie' : 'shout'; f.animT = 20; f.animMax = 40;
    ctx.save(); ctx.translate(W / 2, 480); ctx.scale(1.8, 1.8); ctx.translate(-W / 2, -480); drawFighter(ctx, f); ctx.restore();
    Object.assign(f, saved);
    if (f._pets) { f.pets.forEach((p, i) => Object.assign(p, f._pets[i])); delete f._pets; }
  } else outlined(ctx, 'EMPATE!', W / 2, 200, 90, '#fde047', IMPACT, 12);

  let y = 540;
  for (const f of G.fighters) {
    const who = f.side === 1 ? (f.def.dummy ? '' : 'CPU') : 'TU';
    text(ctx, `${who} ${f.def.name} — ${f.kos} K.O.`, W / 2, y, 18, f.def.color);
    y += 26;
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
      ctx.fillStyle = 'rgba(0,0,0,.65)';
      ctx.fillRect(0, 0, W, H);
      outlined(ctx, 'PAUSA', W / 2, 240, 90, '#fde047');
      pauseButtons().forEach((b, i) => drawButton(ctx, b, i === ui.focus));
    }
    if (G.scene === 'end') drawEnd(ctx, endButtons());
  }
}
