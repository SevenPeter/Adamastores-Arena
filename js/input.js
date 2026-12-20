// Entrada: teclado, comandos Xbox (Gamepad API), rato e ecrã tátil. Só 1 jogador (por agora).
//
// Dispositivos: 'ks' = teclado (várias teclas para a mesma ação), 'tc' = controlos táteis
// (ver touch.js), 'p0'..'p3' = comandos.
// Qualquer um deles controla o jogador; manda o último que carregou num botão.

import { W, H } from './config.js';
import { ensureAudio } from './audio.js';
import { touch } from './touch.js';

export const DEVICES = ['ks', 'tc', 'p0', 'p1', 'p2', 'p3'];
export const ACTIONS = ['jump', 'atk', 'sp1', 'sp2', 'ult', 'interact'];

const KEYMAP = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  jump: ['KeyW', 'ArrowUp', 'Space'],
  atk: ['KeyJ', 'KeyF', 'KeyZ'],
  sp1: ['KeyK', 'KeyG', 'KeyX'],
  sp2: ['KeyL', 'KeyH', 'KeyC'],
  ult: ['KeyU', 'KeyT', 'KeyV'],
  block: ['ShiftLeft', 'ShiftRight', 'KeyR', 'KeyI'],
  interact: ['KeyM'], // interagir com a arena (Modo sexismo: comer, lavar, casa de banho)
  // menus
  confirm: ['Enter', 'NumpadEnter', 'Space', 'KeyJ', 'KeyF'],
  cancel: ['Escape', 'Backspace'],
  start: ['Escape', 'KeyP'],
  secret: ['KeyK', 'KeyG'],
};

/** Tabela mostrada no ecrã de Controlos: [ação, teclado, comando]. */
export const CONTROLS_TABLE = [
  ['Mover', 'A / D  ou  ← / →', 'Analógico / D-pad'],
  ['Saltar (2x = salto duplo)', 'W, ↑ ou Espaço', 'A'],
  ['Descer da plataforma', '↓ + saltar', '↓ + A'],
  ['Ataque', 'J  (ou F, Z)', 'X'],
  ['Especial 1', 'K  (ou G, X)', 'Y'],
  ['Especial 2', 'L  (ou H, C)', 'B'],
  ['Ultimate (barra cheia)', 'U  (ou T, V)', 'RB ou RT'],
  ['Defender', 'Shift  (ou R, I)', 'LB ou LT'],
  ['Interagir com a arena (comer, lavar…)', 'M', 'L3 / R3 (carregar no analógico)'],
  ['Pausa', 'Esc ou P', 'Menu (☰)'],
];

export const FIGHT_HINT = 'A/D mover · W/Espaço saltar · J ataque · K especial · L especial 2 · U ultimate · Shift defender · M interagir · Esc pausa'
  + '      Comando: X ataque · Y especial · B especial 2 · RB ultimate · LB defender';

const EMPTY = {
  x: 0, y: 0, left: false, right: false, up: false, down: false,
  jump: false, atk: false, sp1: false, sp2: false, ult: false, block: false,
  interact: false, confirm: false, cancel: false, start: false, secret: false,
};
export const NO_INPUT = Object.freeze({ ...EMPTY });

// ---------------------------------------------------------------- teclado
const keys = {};
// Teclas carregadas desde o último frame: um toque muito rápido conta na mesma.
let tapped = new Set();
let tappedNow = new Set();
const isDown = (code) => keys[code] || tappedNow.has(code);

addEventListener('keydown', (e) => {
  if (!e.repeat) tapped.add(e.code);
  keys[e.code] = true;
  ensureAudio();
  if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Backspace') e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// ---------------------------------------------------------------- rato
export const mouse = { x: -1, y: -1, inside: false, clicked: false, moved: false };
let pendingClick = false;
let pendingMove = false;

export function initMouse(canvas) {
  const toGame = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * W;
    mouse.y = ((e.clientY - r.top) / r.height) * H;
    mouse.inside = mouse.x >= 0 && mouse.x <= W && mouse.y >= 0 && mouse.y <= H;
  };
  canvas.addEventListener('pointermove', (e) => { toGame(e); pendingMove = true; });
  canvas.addEventListener('pointerdown', (e) => {
    toGame(e);
    ensureAudio();
    if (e.button === 0) pendingClick = true;
  });
  // Num toque o dedo "sai" logo a seguir a carregar: não esquecer onde tocou antes de o jogo ler o clique.
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') mouse.inside = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---------------------------------------------------------------- leitura
let pads = [];
let touchTapped = new Set();

function readDevice(dev) {
  const s = { ...EMPTY };

  if (dev === 'ks') {
    for (const k in KEYMAP) s[k] = KEYMAP[k].some(isDown);
    s.x = (s.right ? 1 : 0) - (s.left ? 1 : 0);
    s.y = (s.down ? 1 : 0) - (s.up ? 1 : 0);
    return s;
  }

  if (dev === 'tc') {
    for (const k of [...ACTIONS, 'block']) s[k] = touch.held.has(k) || touchTapped.has(k);
    s.x = touch.x;
    s.y = touch.y;
    s.left = s.x < -0.5;
    s.right = s.x > 0.5;
    s.up = s.y < -0.5;
    s.down = s.y > 0.6;
    return s;
  }

  const gp = pads[+dev[1]];
  if (!gp || !gp.connected) return s;
  const btn = (i) => { const b = gp.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };
  const ax = gp.axes[0] || 0;
  const ay = gp.axes[1] || 0;
  s.x = Math.abs(ax) > 0.25 ? ax : 0;
  s.y = Math.abs(ay) > 0.25 ? ay : 0;
  if (btn(14)) s.x = -1;
  if (btn(15)) s.x = 1;
  if (btn(12)) s.y = -1;
  if (btn(13)) s.y = 1;
  s.left = s.x < -0.5;
  s.right = s.x > 0.5;
  s.up = s.y < -0.5;
  s.down = s.y > 0.6;
  // Mapeamento "standard" do Xbox: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu
  s.jump = btn(0);
  s.sp2 = btn(1);
  s.atk = btn(2);
  s.sp1 = btn(3);
  s.block = btn(4) || btn(6);
  s.ult = btn(5) || btn(7);
  s.confirm = btn(0);
  s.cancel = btn(1) || btn(8);
  s.start = btn(9);
  s.secret = btn(3);
  s.interact = btn(10) || btn(11);
  if (s.confirm || s.start) ensureAudio();
  return s;
}

let cur = {};
let prev = {};
let lastActive = 'ks';

/** Chamar uma vez por frame lógico, antes de tudo o resto. */
export function poll() {
  pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
  tappedNow = tapped;
  tapped = new Set();
  touchTapped = new Set(touch.tapped);
  touch.tapped.clear();
  for (const d of DEVICES) {
    prev[d] = cur[d] || EMPTY;
    cur[d] = readDevice(d);
  }
  // Manda o último dispositivo que carregou num botão ou mexeu o analógico.
  // Assim um comando "fantasma" (driver virtual com botões presos) não bloqueia o teclado.
  for (const d of DEVICES) {
    const c = cur[d];
    const p = prev[d];
    const moved = (Math.abs(c.x) > 0.5 && Math.abs(p.x) <= 0.5) || (Math.abs(c.y) > 0.5 && Math.abs(p.y) <= 0.5);
    if (moved || [...ACTIONS, 'block'].some((k) => c[k] && !p[k])) lastActive = d;
  }
  mouse.clicked = pendingClick;
  mouse.moved = pendingMove;
  pendingClick = false;
  pendingMove = false;
}

const state = (dev) => cur[dev] || EMPTY;
export const pressed = (dev, k) => !!(cur[dev] && cur[dev][k] && !prev[dev][k]);
export const anyPressed = (...ks) => DEVICES.some((d) => ks.some((k) => pressed(d, k)));

/** Controlador do jogador: estado do último dispositivo ativo + toques de qualquer dispositivo. */
export const playerController = () => ({
  ...state(lastActive),
  tap: Object.fromEntries(ACTIONS.map((k) => [k, DEVICES.some((d) => pressed(d, k))])),
});

export const connectedPads = () => pads.filter((p) => p && p.connected).map((p) => 'p' + p.index);

export function rumble(fighter, magnitude, duration) {
  if (!fighter || fighter.dev !== 'player') return;
  for (const d of connectedPads()) {
    const gp = pads[+d[1]];
    try {
      gp?.vibrationActuator?.playEffect('dual-rumble', { duration, strongMagnitude: magnitude, weakMagnitude: magnitude });
    } catch (e) { /* comando sem vibração */ }
  }
}
