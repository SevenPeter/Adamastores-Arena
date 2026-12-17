// Ponto de entrada: ciclo do jogo a 60 passos lógicos por segundo.

import { G } from './state.js';
import { W, H } from './config.js';
import { poll, anyPressed, initMouse } from './input.js';
import { updateFx } from './fx.js';
import { updateWorld } from './world.js';
import { readController } from './fighter.js';
import { background } from './render.js';
import { updateMenus, drawMenus } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function resize() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
}
addEventListener('resize', resize);
resize();

canvas.addEventListener('dblclick', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
});
initMouse(canvas);

function step() {
  G.tick++;
  poll();

  if (G.scene === 'fight') {
    if (anyPressed('start') && !G.endTimer) {
      G.paused = !G.paused;
      return; // não deixar a mesma tecla ativar também um botão da pausa
    }
    updateMenus();
    if (G.paused || G.scene !== 'fight') return;
    G.fighters.forEach(readController);
    if (G.hitstop > 0) { G.hitstop--; updateFx(); return; }
    if (G.cutIn && G.tick % 2) { updateFx(); return; } // câmara lenta durante a apresentação do ultimate
    updateWorld();
    return;
  }

  if (G.scene === 'end') {
    updateFx();
    G.effects = G.effects.filter((e) => --e.t > 0 && !e.done);
  }
  updateMenus();
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(background, 0, 0);
  drawMenus(ctx);
}

const STEP_MS = 1000 / 60;
let last = performance.now();
let acc = 0;
function frame(now) {
  acc += Math.min(200, now - last);
  last = now;
  while (acc >= STEP_MS) {
    step();
    acc -= STEP_MS;
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Acesso para depuração na consola do browser (ex.: __AA.G.fighters)
window.__AA = { G };
