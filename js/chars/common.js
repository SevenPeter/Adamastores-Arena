// Ajudas partilhadas pelas personagens: textos de "sabor" e cenas de contratempo.

import { G } from '../state.js';
import { W, rnd, pick } from '../config.js';
import { popText, bubble } from '../fx.js';

/** Texto de "sabor" com alguma probabilidade, para não encher o ecrã. */
export function flavor(x, y, lines, color, chance = 0.4) {
  if (Math.random() < chance) popText(x + rnd(-20, 20), y, pick(lines), color, 17);
}

/**
 * Cena de contratempo (3 segundos): desenha figurantes/adereços e mostra falas.
 *  lines: [[frame, 'me' | 'npc', texto, cor?], ...]
 *  draw(ctx, age, scene) e upd(age, scene): scene = { x, y, s, npcX, npcS }
 *  O lutador vira-se para o figurante, que fica à frente dele (ou atrás, se estiver encostado à parede).
 */
export function setbackScene(f, { lines = [], draw, upd, npcOffset = 70 }) {
  const x = f.x;
  const y = f.y;
  let npcX = x + f.facing * npcOffset;
  if (npcX < 30 || npcX > W - 30) npcX = x - f.facing * npcOffset;
  const npcS = Math.sign(x - npcX) || 1; // o figurante olha para o lutador
  f.facing = -npcS;
  const scene = { x, y, s: f.facing, npcX, npcS };
  const said = new Set();
  G.effects.push({
    t: 180, max: 180,
    upd(e) {
      const age = 180 - e.t;
      lines.forEach(([at, who, txt, col], i) => {
        if (age >= at && !said.has(i)) {
          said.add(i);
          const bx = who === 'npc' ? npcX : f.x;
          bubble(bx, (who === 'npc' ? y : f.y) - 122, txt, col || '#0b0b12', 62);
        }
      });
      if (upd) upd(age, scene, e);
    },
    draw(ctx, e) { if (draw) draw(ctx, 180 - e.t, scene, e); },
  });
  return scene;
}
