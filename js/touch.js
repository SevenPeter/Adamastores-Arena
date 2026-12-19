// Controlos táteis para telemóvel/tablet.
//
// Ligam-se sozinhos quando o aparelho tem ecrã tátil (ou ao primeiro toque no ecrã) e há um
// botão 🎮/📱 no canto para os ligar ou desligar à mão (a escolha fica guardada).
// Durante a luta aparece um analógico à esquerda e os botões de ação à direita;
// nos menus toca-se diretamente nos botões do jogo.

import { G } from './state.js';
import { ensureAudio } from './audio.js';

const KEY = 'adamastores.touch';
let saved = null;
try { saved = localStorage.getItem(KEY); } catch (e) { /* sem localStorage */ }

const coarse = matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
/** true = controlos táteis ligados. */
export let touchOn = saved === null ? coarse : saved === '1';
let userChose = saved !== null;

/** Estado lido pelo input.js (dispositivo 'tc'). */
export const touch = { x: 0, y: 0, held: new Set(), tapped: new Set() };

// [ação, rótulo, sub-rótulo, classe de posição]
const BUTTONS = [
  ['jump', 'A', 'Saltar', 'b-jump'],
  ['atk', 'X', 'Ataque', 'b-atk'],
  ['sp1', 'Y', 'Esp. 1', 'b-sp1'],
  ['sp2', 'B', 'Esp. 2', 'b-sp2'],
  ['ult', 'RB', 'Ultimate', 'b-ult'],
  ['block', 'LB', 'Defender', 'b-block'],
  ['interact', 'M', 'Interagir', 'b-int'],
];

let root, pad, stick, knob, toggleBtn, fsBtn, rotateMsg;

function el(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

function setOn(on, byUser) {
  touchOn = on;
  if (byUser) {
    userChose = true;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* ignora */ }
  }
  document.body.classList.toggle('touch-on', on);
  toggleBtn.textContent = on ? '🎮' : '📱';
  toggleBtn.title = on ? 'Desligar controlos táteis' : 'Ligar controlos táteis';
  if (!on) release();
}

function release() {
  touch.held.clear();
  touch.x = 0;
  touch.y = 0;
  stickId = null;
  if (knob) knob.style.transform = 'translate(-50%, -50%)';
  root?.querySelectorAll('.tbtn.down').forEach((b) => b.classList.remove('down'));
}

// ---------------------------------------------------------------- analógico
let stickId = null;
let cx = 0;
let cy = 0;
const R = 56; // raio útil em px CSS

function moveStick(e) {
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
  touch.x = Math.abs(dx) > R * 0.28 ? dx / R : 0;
  touch.y = Math.abs(dy) > R * 0.45 ? dy / R : 0;
  knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

function initStick() {
  pad.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    e.preventDefault();
    ensureAudio();
    stickId = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    // o analógico aparece onde o dedo tocou (dentro da zona esquerda)
    const r = pad.getBoundingClientRect();
    cx = e.clientX;
    cy = e.clientY;
    stick.style.left = `${cx - r.left}px`;
    stick.style.top = `${cy - r.top}px`;
    stick.classList.add('active');
    moveStick(e);
  });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
  const end = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    touch.x = 0;
    touch.y = 0;
    knob.style.transform = 'translate(-50%, -50%)';
    stick.classList.remove('active');
    stick.style.left = '';
    stick.style.top = '';
  };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
}

// ---------------------------------------------------------------- botões
function initButton(action, label, sub, cls, parent) {
  const b = el('div', `tbtn ${cls}`, parent, `<b>${label}</b><small>${sub}</small>`);
  const ids = new Set();
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    ensureAudio();
    b.setPointerCapture(e.pointerId);
    ids.add(e.pointerId);
    touch.held.add(action);
    touch.tapped.add(action); // um toque muito rápido conta na mesma
    b.classList.add('down');
    navigator.vibrate?.(8);
  });
  const up = (e) => {
    if (!ids.delete(e.pointerId) || ids.size) return;
    touch.held.delete(action);
    b.classList.remove('down');
  };
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
}

// ---------------------------------------------------------------- ecrã inteiro
function goFullscreen() {
  const d = document.documentElement;
  const req = d.requestFullscreen || d.webkitRequestFullscreen;
  if (!req || document.fullscreenElement || document.webkitFullscreenElement) return;
  try {
    const p = req.call(d, { navigationUI: 'hide' });
    p?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
  } catch (e) { /* iPhone não deixa */ }
}

function toggleFullscreen() {
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
  } else goFullscreen();
}

// ---------------------------------------------------------------- arranque
export function initTouch() {
  root = el('div', 'touch-ui', document.body);
  pad = el('div', 'tpad', root);
  stick = el('div', 'tstick', pad);
  knob = el('div', 'tknob', stick);
  initStick();
  const btns = el('div', 'tbtns', root);
  for (const [a, l, s, c] of BUTTONS) initButton(a, l, s, c, btns);

  const corner = el('div', 'tcorner', document.body);
  fsBtn = el('button', 'tsmall tfs', corner, '⛶');
  fsBtn.title = 'Ecrã inteiro';
  fsBtn.addEventListener('click', toggleFullscreen);
  toggleBtn = el('button', 'tsmall', corner);
  toggleBtn.addEventListener('click', () => setOn(!touchOn, true));

  rotateMsg = el('div', 'trotate', document.body, '<div>📱↻</div><p>Roda o telemóvel para jogar na horizontal</p>');

  // Primeiro toque num ecrã tátil: liga os controlos (se a pessoa ainda não escolheu) e
  // tenta pôr em ecrã inteiro na horizontal (Android; no iPhone o Safari não deixa).
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    if (!touchOn && !userChose) setOn(true, false);
    if (touchOn && !e.target.closest?.('.tcorner')) goFullscreen();
  }, { capture: true });

  // Impede o zoom com dois dedos / duplo toque no iOS
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => { if (touchOn) e.preventDefault(); });
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);

  setOn(touchOn, false);
}

/** Chamar a cada fotograma: mostra os controlos só durante a luta (sem pausa). */
export function syncTouch() {
  if (!root) return;
  const fighting = touchOn && G.scene === 'fight' && !G.paused;
  if (root.classList.contains('show') !== fighting) {
    root.classList.toggle('show', fighting);
    if (!fighting) release();
  }
}
