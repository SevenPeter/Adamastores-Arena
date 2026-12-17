// Começar uma luta e avançar o mundo um frame.

import { G, resetWorld } from './state.js';
import { W, GROUND, PLATFORMS } from './config.js';
import { playerController } from './input.js';
import { burst, banner, updateFx } from './fx.js';
import { ALL, DUMMY } from './characters.js';
import { Fighter, updateFighter } from './fighter.js';
import { makeCpuController, CPU_LEVELS } from './ai.js';
import { damage, enemiesOf, hurtbox, overlap, circleHitsRect } from './combat.js';
import { setupArena, updateArena } from './arena.js';

export function startFight() {
  resetWorld();
  const [s1, s2] = G.setup.sides;
  const p1 = new Fighter(ALL[s1.ci] || ALL[0], 0, playerController, 'player');
  G.fighters = G.mode === 'training'
    ? [p1, new Fighter(DUMMY, 1, null, null)]
    : [p1, new Fighter(ALL[s2.ci] || ALL[1], 1, makeCpuController(G.setup.cpuLevel), 'cpu')];

  G.scene = 'fight';
  const sub = G.mode === 'training'
    ? 'Treino livre · o ultimate carrega 3x mais rápido · Esc para sair'
    : `Contra o CPU (${CPU_LEVELS[G.setup.cpuLevel].name}) · 3 vidas cada`;
  banner('LUTEM!', '#fde047', sub, 90);

  // Namorado contra a namorada: ele fica com o debuff de casal (−75% de dano contra ela)
  // (no Modo sexismo os homens não têm este debuff)
  const [a, b] = G.fighters;
  for (const [her, him] of G.setup.sexism ? [] : [[a, b], [b, a]]) {
    if (her.def.partner && her.def.partner === him.def.id) {
      him.coupleDebuff = her;
      banner('DEBUFF DE CASAL 💔', '#f472b6', `${him.def.name}: −75% de dano · AS MULHERES (pensam elas) TÊM SEMPRE RAZÃO`, 170, 52);
    }
  }
  setupArena();
}

export function updateWorld() {
  G.fightTime++;
  G.fighters.forEach(updateFighter);
  updateArena();
  G.walls = G.walls.filter((w) => --w.t > 0);
  updateHitboxes();
  updateProjectiles();
  G.effects = G.effects.filter((e) => {
    e.t--;
    if (e.upd) e.upd(e);
    return e.t > 0 && !e.done;
  });
  updateFx();
  if (G.endTimer > 0 && --G.endTimer === 0) G.scene = 'end';
}

function updateHitboxes() {
  G.hitboxes = G.hitboxes.filter((h) => {
    const o = h.owner;
    if (o.dead || o.out) return false;
    if (h.delay > 0) { h.delay--; return true; }
    const box = { x: o.facing > 0 ? o.x + h.ox : o.x - h.ox - h.w, y: o.y + h.oy, w: h.w, h: h.h };
    for (const e of enemiesOf(o)) {
      if (h.hit.has(e) || !overlap(box, hurtbox(e))) continue;
      h.hit.add(e);
      if (damage(e, h.dmg, o, o.facing, h.kbx, h.kby, { stun: h.stun }) && h.onHit) h.onHit(e);
    }
    return --h.dur > 0;
  });
}

function updateProjectiles() {
  G.projectiles = G.projectiles.filter((p) => {
    // À espera de sair (ex.: gatos do Tiago, um de cada vez)
    if (p.delay > 0) {
      p.delay--;
      p.x = p.owner.x;
      p.y = p.owner.y - 30;
      return true;
    }

    if (p.homing) steer(p);

    const prevY = p.y;
    p.vy += p.g;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.spin;
    p.life--;
    if (p.trail && G.tick % 2 === 0) p.trail(p);

    if (p.ground) {
      // Corre pelo chão e pelas plataformas (cão do Tiago)
      if (p.y >= GROUND) { p.y = GROUND; p.vy = 0; }
      else if (p.vy >= 0) {
        for (const pl of PLATFORMS) {
          if (prevY <= pl.y && p.y >= pl.y && p.x > pl.x && p.x < pl.x + pl.w) { p.y = pl.y; p.vy = 0; }
        }
      }
    } else if (p.y > GROUND) {
      p.life = 0;
      if (p.type === 'water') burst(p.x, GROUND, '#67e8f9', 14, 5);
    }
    if (p.x < -60 || p.x > W + 60) p.life = 0;

    const cy = p.y + (p.cy || 0);
    // Muralha de sebentas da Daniela trava os projéteis dos rivais
    for (const w of G.walls) {
      if (p.life > 0 && w.owner !== p.owner && Math.abs(p.x - w.x) < w.half + p.r && cy > w.y - w.h && cy < w.y + 4) {
        p.life = 0;
        burst(p.x, cy, '#fde68a', 10, 4);
      }
    }
    if (p.life > 0) {
      for (const e of enemiesOf(p.owner)) {
        if (p.hit.has(e) || !circleHitsRect(p.x, cy, p.r, hurtbox(e))) continue;
        p.hit.add(e);
        const landed = damage(e, p.dmg, p.owner, Math.sign(p.vx) || p.owner.facing, p.kbx, p.kby, { isUlt: p.isUlt, unblockable: p.isUlt });
        if (landed && p.onHit) p.onHit(p, e);
        if (p.type === 'water') burst(p.x, cy, '#67e8f9', 16, 6);
        if (!p.pierce) { p.life = 0; break; }
      }
    }

    if (p.life <= 0) {
      if (p.onEnd) p.onEnd(p);
      return false;
    }
    return true;
  });
}

function steer(p) {
  let target = p.target && !p.target.dead && !p.target.out ? p.target : null;
  if (!target) {
    let best = Infinity;
    for (const e of enemiesOf(p.owner)) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < best) { best = d; target = e; }
    }
    p.target = target;
  }
  if (!target) return;
  const dx = target.x - p.x;
  const dy = target.y - 46 - p.y;
  const m = Math.hypot(dx, dy) || 1;
  p.vx += (dx / m) * 0.8;
  p.vy += (dy / m) * 0.8;
  const s = Math.hypot(p.vx, p.vy);
  if (s > 10) { p.vx *= 10 / s; p.vy *= 10 / s; }
}
