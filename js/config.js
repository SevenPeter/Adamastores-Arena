// Constantes do jogo e pequenas funções utilitárias.

export const W = 1280;
export const H = 720;
export const GROUND = 640;
export const GRAV = 0.6;
export const LIVES = 3;

/** Plataformas atravessáveis por baixo (salta-se para cima delas, ↓ + A para descer). */
export const PLATFORMS = [
  { x: 150, y: 480, w: 280 },
  { x: 850, y: 480, w: 280 },
  { x: 500, y: 335, w: 280 },
];

export const SPAWN_X = [260, 1020];
export const SIDE_COLORS = ['#ff5252', '#4da3ff'];

export const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
export const IMPACT = 'Impact, "Arial Black", sans-serif';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
