// Ponto de entrada: ciclo do jogo a 60 passos lógicos por segundo.

import { G } from './state.js';
import { W, H, GAME_SPEED } from './config.js';
import { poll, anyPressed, initMouse } from './input.js';
import { initTouch, syncTouch } from './touch.js';
import { updateFx } from './fx.js';
import { updateWorld } from './world.js';
import { readController } from './fighter.js';
import { drawAmbient } from './render.js';
import { updateMenus, drawMenus, drawBackdrop } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false }); // o ecrã é sempre opaco: o browser compõe mais depressa

function resize() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
}
addEventListener('resize', resize);
resize();

canvas.addEventListener('dblclick', (e) => {
  if (e.pointerType === 'touch' || document.body.classList.contains('touch-on')) return; // no telemóvel há o botão ⛶
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
});
initMouse(canvas);
initTouch();

/** Guarda as posições antes de cada passo, para o desenho poder interpolar (movimento suave a 60 fps). */
function snapshot() {
  const keep = (o) => { o._px = o.x; o._py = o.y; };
  for (const f of G.fighters) { keep(f); if (f.pets) f.pets.forEach(keep); }
  G.projectiles.forEach(keep);
  G.particles.forEach(keep);
}

function step() {
  G.tick++;
  poll();

  if (G.scene === 'fight') {
    snapshot();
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

/** Durante a luta o jogo anda a GAME_SPEED (30% mais lento); os menus andam a 60 passos/s. */
const stepMs = () => (G.scene === 'fight' ? 1000 / (60 * GAME_SPEED) : 1000 / 60);

function render(alpha) {
  // Interpola entre o passo anterior e o atual (os passos são menos que os fotogramas)
  const moved = [];
  if (G.scene === 'fight' && !G.paused && alpha < 1) {
    const lerpPos = (o) => {
      if (o._px === undefined) return;
      const dx = o.x - o._px;
      const dy = o.y - o._py;
      if (Math.abs(dx) > 120 || Math.abs(dy) > 120 || (!dx && !dy)) return; // teletransportes não se interpolam
      moved.push([o, o.x, o.y]);
      o.x = o._px + dx * alpha;
      o.y = o._py + dy * alpha;
    };
    for (const f of G.fighters) { lerpPos(f); if (f.pets) f.pets.forEach(lerpPos); }
    G.projectiles.forEach(lerpPos);
    G.particles.forEach(lerpPos);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  drawAmbient(ctx, drawBackdrop(ctx));
  drawMenus(ctx);
  for (const [o, x, y] of moved) { o.x = x; o.y = y; }
}

// Contador de fps opcional: abre o jogo com ?fps no fim do endereço (ex.: .../index.html?fps)
const SHOW_FPS = new URLSearchParams(location.search).has('fps');
const fps = { n: 0, t: performance.now(), value: 0 };
function drawFps(now) {
  fps.n++;
  if (now - fps.t >= 500) { fps.value = Math.round((fps.n * 1000) / (now - fps.t)); fps.n = 0; fps.t = now; }
  ctx.fillStyle = 'rgba(0,0,0,.6)';
  ctx.fillRect(6, H - 52, 74, 22);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = fps.value >= 58 ? '#4ade80' : fps.value >= 45 ? '#fde047' : '#f87171';
  ctx.fillText(`${fps.value} fps`, 12, H - 36);
}

let last = performance.now();
let acc = 0;
function frame(now) {
  acc += Math.min(200, now - last);
  last = now;
  let ms = stepMs();
  let steps = 0;
  while (acc >= ms) {
    step();
    acc -= ms;
    ms = stepMs();
    if (++steps >= 4) { acc = Math.min(acc, ms); break; } // num PC lento não fica a "correr atrás" para sempre
  }
  render(acc / ms);
  syncTouch();
  if (SHOW_FPS) drawFps(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Acesso para depuração na consola do browser (ex.: __AA.G.fighters)
window.__AA = { G };
