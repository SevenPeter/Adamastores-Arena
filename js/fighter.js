// Lutador: física, movimento, estados e leitura dos botões.

import { G } from './state.js';
import { W, GROUND, GRAV, PLATFORMS, SPAWN_X, LIVES, JUMP_BOOST, rnd } from './config.js';
import { sfx } from './audio.js';
import { NO_INPUT, rumble } from './input.js';
import { interact } from './arena.js';
import { burst, dust, speedLines, popText, banner } from './fx.js';
import {
  damage, enemiesOf, hurtbox, overlap, procrastinatedHit, knockOut, has, addFx, speedMul, kitOf, playAnim,
} from './combat.js';

const PET_COLORS = { cat: ['#f59e0b', '#1f2937', '#e5e7eb'], dog: ['#a16207', '#f5f5f4'] };

export class Fighter {
  /**
   * @param def        personagem
   * @param side       0 = jogador (esquerda), 1 = CPU/boneco (direita)
   * @param controller função que devolve o estado dos botões neste frame (ou null)
   * @param dev        'player' ou 'cpu' (usado para a vibração e para as etiquetas)
   */
  constructor(def, side, controller, dev) {
    this.def = def;
    this.side = side;
    this.controller = controller;
    this.dev = dev;
    this.lives = def.dummy ? Infinity : LIVES;
    this.ult = 0;
    this.kos = 0;
    this.out = false;
    this.held = NO_INPUT; // botões mantidos neste frame
    this.buffer = {};     // toques guardados uns frames (não se perdem durante pausas de impacto)
    // Contratempo: acontece uma vez por luta, num momento aleatório entre os 8 e os 40 segundos
    this.setbackAt = def.setback ? Math.round(rnd(480, 2400)) : Infinity;
    this.setbackDone = false;
    if (def.pets) {
      const used = { cat: 0, dog: 0 };
      this.pets = def.pets.map((kind) => ({ kind, color: PET_COLORS[kind][used[kind]++], x: 0, y: 0, phase: 0, away: false }));
    }
    this.spawn(true);
  }

  spawn(first) {
    Object.assign(this, {
      x: SPAWN_X[this.side], y: first ? GROUND : 90, vx: 0, vy: 0,
      onGround: first, onPlatform: false, jumps: 2, hp: 100, inv: first ? 60 : 120,
      cd: { atk: 0, sp1: 0, sp2: 0 }, act: 0, hitstun: 0, stun: 0, offside: 0, marked: 0,
      buff: { efficiency: 0 }, dash: null, anim: null, animT: 0, animMax: 0, walk: 0,
      pending: [], dead: false, respawnT: 0, dropT: 0, blocking: false, research: 0,
      combo: 0, comboT: 0, launched: 0,
      fx: {},        // estados temporários (ver combat.js)
      form: null,    // 'wrestler' = Tiago em Modo Luchador (até morrer)
      fate: null,    // sina da Lara (até morrer)
      onLand: null,  // função chamada ao aterrar (cotovelada do luchador)
      fullyStudied: false,
    });
    this.facing = this.x < W / 2 ? 1 : -1;
    if (this.pets) {
      this.pets.forEach((p, j) => { p.x = this.x - this.facing * (34 + j * 19); p.y = this.y; p.away = false; });
    }
  }
}

const TIMERS = ['act', 'hitstun', 'stun', 'offside', 'marked', 'inv', 'dropT', 'animT', 'comboT', 'launched'];
const BUFFER_FRAMES = 8;

/**
 * Lê o controlador. Chamado em TODOS os frames da luta, mesmo durante o hitstop,
 * para nenhum toque se perder. Um toque fica guardado BUFFER_FRAMES frames.
 */
export function readController(f) {
  if (f.out || f.dead || !f.controller) { f.held = NO_INPUT; return; }
  const I = f.controller(f);
  f.held = I;
  if (I.tap) for (const k in I.tap) if (I.tap[k]) f.buffer[k] = BUFFER_FRAMES;
}

export function updateFighter(f) {
  if (f.out) return;
  if (f.dead) {
    if (--f.respawnT <= 0) {
      if (f.lives > 0) f.spawn(false); else f.out = true;
    }
    return;
  }

  // Temporizadores
  for (const k in f.cd) if (f.cd[k] > 0) f.cd[k]--;
  for (const k in f.buffer) if (f.buffer[k] > 0) f.buffer[k]--;
  for (const k of TIMERS) if (f[k] > 0) f[k]--;
  const wasHigh = has(f, 'high');
  for (const k in f.fx) if (f.fx[k] > 0) f.fx[k]--;
  if (f.buff.efficiency > 0) f.buff.efficiency--;
  if (wasHigh && !has(f, 'high')) startHangover(f);

  // Efeitos por segundo
  if (G.tick % 60 === 0) {
    if (has(f, 'incense') && f.hp < 100) f.hp = Math.min(100, f.hp + 1);
    if (f.fate && f.fate.id === 'morte') {
      f.hp -= 1;
      popText(f.x + rnd(-10, 10), f.y - 100, '-1 ☠', '#a78bfa', 14);
      if (f.hp <= 0) { knockOut(f, f.fate.by); return; }
    }
  }

  // Filipe: o dano procrastinado vence (fica congelado enquanto está "zen")
  if (f.pending.length && !has(f, 'high')) {
    let due = 0;
    f.pending = f.pending.filter((p) => { if (--p.t <= 0) { due += p.amount; return false; } return true; });
    if (due > 0) procrastinatedHit(f, due);
    if (f.dead) return;
  }

  // Contratempo aleatório (uma vez por luta)
  if (!f.setbackDone && G.fightTime >= f.setbackAt && f.hitstun <= 0 && f.stun <= 0 && !f.dash && f.onGround) startSetback(f);

  // Botões (baralhado = esquerda e direita trocadas)
  let I = f.held;
  const confused = has(f, 'confused') || (f.fate && f.fate.id === 'lua' && G.tick % 150 < 45);
  if (confused) I = { ...I, x: -I.x };
  const pressed = (k) => {
    if (!(f.buffer[k] > 0)) return false;
    f.buffer[k] = 0; // gasta o toque
    return true;
  };

  const busy = has(f, 'setback') || has(f, 'chore');
  const free = f.hitstun <= 0 && f.stun <= 0 && f.act <= 0 && !busy;
  const noAttacks = has(f, 'polymorph') || has(f, 'hurricane') || has(f, 'vanish') || has(f, 'study');
  f.blocking = free && !!I.block && f.onGround && !noAttacks;
  const speed = f.def.speed * speedMul(f);

  // Movimento horizontal
  if (f.dash) {
    updateDash(f);
  } else if (free && !f.blocking) {
    const accel = f.onGround ? f.def.accel : 0.12;
    f.vx += (I.x * speed - f.vx) * accel;
    if (Math.abs(I.x) > 0.2) f.facing = Math.sign(I.x);
  } else {
    const friction = f.def.id === 'fabian' ? 0.96 : 0.82;
    f.vx *= f.onGround ? friction : 0.98;
  }

  // Salto, salto duplo e descer de plataformas (↓ + saltar)
  if (free && !f.blocking && pressed('jump')) {
    if (I.down && f.onPlatform) {
      f.dropT = 14;
      f.onGround = false;
      f.y += 2;
    } else if (f.jumps > 0) {
      f.vy = -f.def.jump * JUMP_BOOST;
      f.jumps--;
      f.onGround = false;
      if (f.jumps === 1) dust(f.x, f.y, 6); else burst(f.x, f.y - 10, '#e2e8f0', 8, 3, 0);
      sfx('jump');
    }
  }
  if (!f.onGround && I.down && f.vy > 0 && free) f.vy += 0.5; // queda rápida

  // Interagir com a arena (tecla M: comer, lavar, casa de banho)
  if (free && !f.blocking && pressed('interact')) interact(f);

  // Ataques (um por frame)
  if (free && !f.blocking && !noAttacks) {
    const kit = kitOf(f);
    const silenced = has(f, 'silence');
    if (f.cd.atk <= 0 && pressed('atk')) kit.atk(f);
    else if (!silenced && f.cd.sp1 <= 0 && pressed('sp1')) kit.sp1(f);
    else if (!silenced && f.cd.sp2 <= 0 && pressed('sp2')) kit.sp2(f);
    else if (silenced && (pressed('sp1') || pressed('sp2'))) popText(f.x, f.y - 120, '🤐 sem especiais!', '#cbd5e1', 15);
    else if (!f.form && f.ult >= 100 && pressed('ult')) {
      f.ult = 0;
      f.def.ult(f);
      sfx('ult');
      rumble(f, 0.8, 400);
    }
  }

  const wasAir = !f.onGround;
  const fallSpeed = f.vy;
  applyPhysics(f);

  if (wasAir && f.onGround) {
    if (fallSpeed > 7) dust(f.x, f.y, Math.min(14, fallSpeed | 0));
    if (f.onLand) { const cb = f.onLand; f.onLand = null; cb(f); }
  }
  if (f.launched > 0 && G.tick % 2 === 0) burst(f.x, f.y - 46, 'rgba(203,213,225,.8)', 1, 1, -0.02);
  if (f.dash) speedLines(f, f.def.color);

  f.walk += Math.abs(f.vx) * 0.09;
  if (f.pets) updatePets(f);
}

function startSetback(f) {
  f.setbackDone = true;
  addFx(f, 'setback', 180);
  f.dash = null;
  f.vx = 0;
  f.act = 0;
  playAnim(f, 'busy', 180);
  banner('CONTRATEMPO!', f.def.color, `${f.def.name}: ${f.def.setback.title}`, 100, 46);
  sfx('oops');
  f.def.setback.start(f);
}

function startHangover(f) {
  addFx(f, 'hangover', 180);
  popText(f.x, f.y - 130, 'RESSACA 🤢', '#a3e635', 26);
  burst(f.x, f.y - 60, '#a3e635', 14, 4);
  sfx('oops');
}

function updateDash(f) {
  const d = f.dash;
  f.vx = d.vx;
  if (d.fx) d.fx(f);
  if (d.dmg) {
    const box = hurtbox(f);
    box.x -= 12;
    box.w += 24;
    for (const e of enemiesOf(f)) {
      if (!d.hit.has(e) && overlap(box, hurtbox(e))) {
        d.hit.add(e);
        if (damage(e, d.dmg, f, Math.sign(d.vx), d.kbx, d.kby, { stun: d.stun }) && d.onHit) d.onHit(e);
      }
    }
  }
  if (f.dash && --d.t <= 0) {
    f.dash = null;
    f.vx *= 0.4;
  }
}

function applyPhysics(f) {
  const prevY = f.y;
  const prevX = f.x;
  f.vy = Math.min(f.vy + GRAV * f.def.grav, 17);
  f.x += f.vx;
  f.y += f.vy;

  // Paredes: se for projetado contra elas, ressalta um pouco
  if (f.x < 22) { f.x = 22; f.vx = f.hitstun > 0 ? Math.abs(f.vx) * 0.5 : 0; }
  if (f.x > W - 22) { f.x = W - 22; f.vx = f.hitstun > 0 ? -Math.abs(f.vx) * 0.5 : 0; }
  if (f.y < 40) { f.y = 40; if (f.vy < 0) f.vy = 0; }

  // Muralhas de livros (só bloqueiam os inimigos de quem as pôs; salta-se por cima)
  for (const w of G.walls) {
    if (w.owner === f || f.y <= w.y - w.h || f.y > w.y + 4) continue;
    const edge = w.half + 18;
    if (prevX <= w.x - edge && f.x > w.x - edge) { f.x = w.x - edge; f.vx = Math.min(0, f.vx); }
    else if (prevX >= w.x + edge && f.x < w.x + edge) { f.x = w.x + edge; f.vx = Math.max(0, f.vx); }
  }

  f.onGround = false;
  f.onPlatform = false;
  if (f.y >= GROUND) {
    f.y = GROUND;
    f.vy = 0;
    f.onGround = true;
  } else if (f.vy >= 0 && f.dropT <= 0) {
    for (const p of PLATFORMS) {
      if (prevY <= p.y + 0.01 && f.y >= p.y && f.x > p.x - 6 && f.x < p.x + p.w + 6) {
        f.y = p.y;
        f.vy = 0;
        f.onGround = true;
        f.onPlatform = true;
        break;
      }
    }
  }
  if (f.onGround) f.jumps = 2;
}

function updatePets(f) {
  f.pets.forEach((p, j) => {
    if (p.away) return;
    const tx = f.x - f.facing * (34 + j * 19);
    const dx = tx - p.x;
    p.x += dx * 0.12;
    p.y += (f.y - p.y) * 0.18;
    p.phase += 0.08 + Math.min(0.4, Math.abs(dx) * 0.02);
  });
}
