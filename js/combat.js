// Regras de combate: caixas de golpe, projéteis, estados (lento, imune, gato...), dano e K.O.

import { G } from './state.js';
import { clamp, rnd } from './config.js';
import { sfx } from './audio.js';
import { rumble } from './input.js';
import { popText, banner, burst, ring, screenFlash, addShake, impact, iconBurst, particle } from './fx.js';

// ---------------------------------------------------------------- geometria
export const hurtbox = (f) => ({ x: f.x - 18, y: f.y - 92, w: 36, h: 92 });

export const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export function circleHitsRect(cx, cy, r, b) {
  const nx = clamp(cx, b.x, b.x + b.w);
  const ny = clamp(cy, b.y, b.y + b.h);
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}

export const isAlive = (f) => f && !f.dead && !f.out;
export const enemiesOf = (f) => G.fighters.filter((e) => e !== f && isAlive(e));
export const opponentOf = (f) => G.fighters.find((e) => e !== f);

// ---------------------------------------------------------------- estados temporários
// Cada lutador tem f.fx = { nome: frames que faltam }. Nomes usados:
//  slow, weak, silence, fragile, confused   → maldições (Lara, Patricia)
//  confusedTalk  → balões "Uh? não entendi essa regra" (Patricia)
//  polymorph     → transformado em gato (Patricia)
//  high/hangover → ult do Filipe (imune) e ressaca
//  hurricane, vanish, dance → imune enquanto dura (Lara, La Mysteria, Diana)
//  arrested      → detido pela polícia (Daniela): +50% dano recebido
//  incense       → buff do incenso da Lara
//  study         → Daniela a estudar (queima quem está muito perto e leva −50% de dano)
//  charmed       → corações (La Mysteria)
//  setback       → contratempo aleatório (3s)
export const has = (f, k) => (f.fx[k] || 0) > 0;
export function addFx(f, k, frames) { f.fx[k] = Math.max(f.fx[k] || 0, frames); }

export const STATUS_LABELS = {
  slow: ['🐢 LENTO', '#93c5fd'],
  weak: ['💧 FRACO', '#a5b4fc'],
  silence: ['🤐 SEM ESPECIAIS', '#cbd5e1'],
  fragile: ['💔 FRÁGIL', '#fda4af'],
  confused: ['😵 BARALHADO', '#f0abfc'],
  hangover: ['🤢 RESSACA', '#a3e635'],
  high: ['🌿 ZEN · IMUNE', '#86efac'],
  incense: ['🕯️ INCENSO', '#c4b5fd'],
  arrested: ['🚔 DETIDO', '#93c5fd'],
  study: ['📖🔥 A ESTUDAR · −50% DANO', '#fde68a'],
};

export function isImmune(f) {
  return has(f, 'high') || has(f, 'hurricane') || has(f, 'vanish') || has(f, 'dance');
}

export function speedMul(f) {
  let m = 1;
  if (f.buff.efficiency > 0) m *= 1.35;
  if (has(f, 'slow')) m *= 0.6;
  if (has(f, 'hangover')) m *= 0.5;
  if (has(f, 'hurricane')) m *= 2.2;
  if (has(f, 'polymorph')) m *= 0.85;
  if (f.fate && f.fate.id === 'eremita') m *= 0.7;
  return m;
}

function dealtMul(f) {
  let m = 1;
  if (has(f, 'weak')) m *= 0.75;
  if (has(f, 'incense')) m *= 1.3;
  // Modo sexismo: personagens femininas com loiça/roupa por lavar ou com o período: −50% de dano
  const A = G.arena;
  if (A && A.on && f.def.female && (A.dishes > 0 || A.laundry || f.bleeding)) m *= 0.5;
  return m;
}

function takenMul(f) {
  let m = 1;
  if (f.marked > 0) m *= 1.4;          // analisado pelo Pedro
  if (has(f, 'fragile')) m *= 1.2;
  if (has(f, 'arrested')) m *= 1.5;
  if (f.fate && f.fate.id === 'torre') m *= 1.25;
  if (has(f, 'study')) m *= 0.5;       // Daniela a estudar: 50% de resistência
  return m;
}

/** Que golpes usa agora (o Tiago em Modo Luchador troca de golpes). */
export const kitOf = (f) => (f.form === 'wrestler' ? f.def.wrestler : f.def);

// ---------------------------------------------------------------- ajudas para as personagens
export function playAnim(f, name, frames) {
  f.anim = name;
  f.animT = frames;
  f.animMax = frames;
}

/** Cooldown afetado pela passiva, pelo buff "Eficiência Máxima" e pela sina "O Louco". */
export function setCooldown(f, move, frames, fixed = false) {
  let m = fixed ? 1 : f.def.cdMul * (f.buff.efficiency > 0 ? 0.4 : 1);
  if (f.fate && f.fate.id === 'louco') m *= 1.5;
  f.cd[move] = Math.round(frames * m);
}

/**
 * Golpe corpo a corpo. A caixa é relativa aos pés do lutador, virada para onde ele olha.
 * ox/oy/w/h: posição e tamanho · delay: frames até ficar ativa · dur: frames ativa.
 */
export function melee(f, opts) {
  G.hitboxes.push({ owner: f, hit: new Set(), delay: 0, dur: 5, kbx: 5, kby: 3, ...opts });
}

export function projectile(f, opts) {
  G.projectiles.push({ owner: f, hit: new Set(), vx: 0, vy: 0, g: 0, r: 10, life: 90, rot: 0, spin: 0, delay: 0, ...opts });
}

export const pendingDamage = (f) => f.pending.reduce((sum, p) => sum + p.amount, 0);

/** Inimigo vivo mais próximo. */
export function nearestEnemy(f) {
  let best = null;
  let bd = Infinity;
  for (const e of enemiesOf(f)) {
    const d = Math.hypot(e.x - f.x, e.y - f.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

// ---------------------------------------------------------------- dano
/**
 * Aplica dano a `target`. Devolve true se acertou.
 * opts: unblockable, isUlt (não carrega o ultimate de quem bate), stun (frames), noDefer, noFx.
 */
export function damage(target, amount, src, dir, kbx, kby, opts = {}) {
  if (!isAlive(target) || target.inv > 0) return false;
  if (isImmune(target)) {
    if (G.tick - (target.immuneTextAt || -99) > 30) {
      target.immuneTextAt = G.tick;
      popText(target.x, target.y - 120, 'IMUNE!', '#86efac', 18);
    }
    return false;
  }

  let d = amount * (src ? dealtMul(src) : 1) * takenMul(target);

  // Namorado contra a namorada: −75% de dano (AS MULHERES, pensam elas, TÊM SEMPRE RAZÃO)
  if (src && src.coupleDebuff === target) d *= 0.25;

  // Pedro: "Pesquisa" — estuda o rival a cada golpe
  if (src && src.def.id === 'pedro' && !opts.isUlt) {
    const stacks = target.research || 0;
    d *= 1 + 0.06 * stacks;
    target.research = Math.min(5, stacks + 1);
  }
  // Patricia: quem está lento por causa das regras leva mais
  if (src && src.def.id === 'patricia' && has(target, 'slow')) d *= 1.15;
  // Daniela: a secretária protege-a pela frente
  if (target.def.id === 'daniela' && src && src !== target && Math.sign(src.x - target.x) === target.facing) {
    d *= 0.7;
    if (Math.random() < 0.3) popText(target.x + target.facing * 40, target.y - 70, '📚 a secretária aguentou', '#fde68a', 13);
  }

  // Dano contínuo (queimadura do estudo da Daniela): sem empurrão, sem atordoar, sem interromper
  if (opts.dot) {
    d = Math.max(1, Math.round(d));
    if (src && src !== target) src.ult = Math.min(100, src.ult + d * 0.5);
    target.hp -= d;
    popText(target.x + rnd(-14, 14), target.y - 100, `-${d}🔥`, '#fb923c', 16);
    for (let i = 0; i < 4; i++) particle({ x: target.x + rnd(-14, 14), y: target.y - rnd(10, 70), vx: rnd(-0.5, 0.5), vy: -rnd(1, 2.5), color: Math.random() < 0.5 ? '#f97316' : '#fde047', life: 20, size: 4 });
    if (target.hp <= 0) knockOut(target, src);
    return true;
  }

  const blocked = target.blocking && !opts.unblockable;
  if (blocked) { d *= 0.3; kbx *= 0.25; kby *= 0.25; }
  d = Math.max(1, Math.round(d));

  // Carga do ultimate (o Tiago em Modo Luchador já não tem ultimate)
  const ultRate = G.mode === 'training' ? 3 : 1;
  if (src && src !== target && !opts.isUlt && !src.form) src.ult = Math.min(100, src.ult + d * 0.9 * ultRate);
  if (!target.def.dummy && !target.form) target.ult = Math.min(100, target.ult + d * 0.45 * ultRate);

  // Filipe: procrastina metade do dano
  let now = d;
  if (target.def.id === 'filipe' && !opts.noDefer) {
    const later = Math.round(d * 0.5);
    now = d - later;
    if (later > 0) {
      target.pending.push({ amount: later, t: 240 });
      popText(target.x + 18, target.y - 118, `+${later} p/ amanhã`, '#ffb347', 16);
      iconBurst(target.x, target.y - 90, ['📅'], 1, 18);
    }
  }

  target.hp -= now;
  popText(target.x + rnd(-14, 14), target.y - 100, `-${now}`, blocked ? '#9aa4b2' : (d >= 20 ? '#fde047' : '#fff'), blocked ? 16 : Math.min(44, 18 + d * 1.1));

  // Combos: golpes seguidos em menos de ~1s
  if (src && src !== target) {
    src.combo = src.comboT > 0 ? src.combo + 1 : 1;
    src.comboT = 75;
  }

  const w = target.def.weight;
  target.vx = (dir * kbx) / w;
  if (kby) { target.vy = -kby / w; target.onGround = false; }
  target.hitstun = blocked ? 6 : Math.round(8 + (kbx + kby) * 0.9);
  if (opts.stun) target.stun = Math.max(target.stun, opts.stun);

  // Levar com um golpe interrompe o que estava a fazer
  target.dash = null;
  target.act = 0;
  target.onLand = null;
  target.fx.chore = 0; // levar um golpe interrompe a tarefa (comer, lavar…)
  G.hitboxes = G.hitboxes.filter((h) => !(h.owner === target && h.delay > 0));

  const hx = target.x - dir * 10;
  const hy = target.y - 55;
  burst(hx, hy, blocked ? '#cbd5e1' : (src ? src.def.color : '#fff'), blocked ? 5 : 10, blocked ? 3 : 6);
  if (blocked) {
    impact(hx, hy, '#94a3b8', 18, 8);
    popText(target.x, target.y - 128, 'DEFENDEU', '#cbd5e1', 14);
  } else {
    impact(hx, hy, src ? src.def.color : '#fff', 18 + d * 1.4);
    G.hitstop = Math.max(G.hitstop, d >= 10 ? 5 : 2); // mini-pausa em todos os golpes, maior nos fortes
    if (d >= 10) { addShake(d * 0.6); sfx('heavy'); } else { addShake(2); sfx('hit'); }
    if (src && !opts.noFx) { const k = kitOf(src); if (k.onHitFx) k.onHitFx(src, target, hx, hy, d); }
    if (kbx + kby > 16) target.launched = 24; // deixa rasto de fumo enquanto voa
  }
  rumble(target, blocked ? 0.2 : clamp(d / 20, 0.25, 1), 120);
  rumble(src, 0.25, 60);

  if (target.hp <= 0) knockOut(target, src);
  return true;
}

/** Filipe: o dano adiado chega todo de uma vez, com flash no ecrã. */
export function procrastinatedHit(f, amount) {
  f.hp -= amount;
  screenFlash('#ff8a00', 0.55);
  addShake(12);
  sfx('flash');
  rumble(f, 1, 300);
  banner(`DANO PROCRASTINADO −${amount}`, '#ff8a00', 'O Filipe deixou isto para amanhã... e amanhã chegou!', 80, 54);
  popText(f.x, f.y - 110, `-${amount} ⏰`, '#ff8a00', 30);
  burst(f.x, f.y - 50, '#ff8a00', 22, 7);
  iconBurst(f.x, f.y - 80, ['⏰', '📅', '😱'], 5, 22);
  ring(f.x, f.y - 46, '#ff8a00', 260, 22, 8);
  if (f.hp <= 0) knockOut(f, null);
}

export function knockOut(t, src) {
  if (t.dead) return;
  t.dead = true;
  t.lives--;
  t.respawnT = 110;
  t.pending = [];
  t.dash = null;
  t.hp = 0;
  burst(t.x, t.y - 50, t.def.color, 40, 10, 0.1);
  ring(t.x, t.y - 40, t.def.color, 160, 30, 10);
  popText(t.x, t.y - 120, 'K.O.!', '#ff4d4d', 44);
  if (t.fate) popText(t.x, t.y - 160, `A sina "${t.fate.card}" foi-se`, '#c4b5fd', 16);
  if (t.form === 'wrestler') popText(t.x, t.y - 180, 'O luchador tira a máscara…', '#bbf7d0', 16);
  addShake(18);
  G.hitstop = 10;
  sfx('ko');
  rumble(t, 1, 400);
  if (src && src !== t) src.kos++;

  if (t.lives <= 0 && !G.endTimer) {
    G.endTimer = 140;
    G.winner = G.fighters.find((f) => f !== t && f.lives > 0) || null;
  }
}
