// CPU para o modo 1 jogador. Não é génio nenhum: aproxima-se, ataca, usa especiais,
// às vezes defende ou salta por cima de projéteis. A dificuldade muda o tempo de reação e as probabilidades.

import { G } from './state.js';
import { NO_INPUT } from './input.js';
import { opponentOf, isAlive, kitOf, has } from './combat.js';
import { SPOTS } from './arena.js';

export const CPU_LEVELS = [
  { name: 'Fácil',   think: 22, block: 0.05, dodge: 0.10, special: 0.25, attack: 0.45 },
  { name: 'Normal',  think: 11, block: 0.25, dodge: 0.35, special: 0.50, attack: 0.80 },
  { name: 'Difícil', think: 5,  block: 0.50, dodge: 0.60, special: 0.70, attack: 1.00 },
];

/** Devolve um "controlador" igual ao de um jogador humano, mas decidido pelo CPU. */
export function makeCpuController(level) {
  const L = CPU_LEVELS[level] || CPU_LEVELS[1];
  const mem = { timer: 30, x: 0, down: false, blockT: 0, press: null, wantDouble: false };

  return (f) => {
    const out = { ...NO_INPUT };
    const opp = opponentOf(f);
    if (!isAlive(opp)) return out;

    if (mem.blockT > 0) {
      mem.blockT--;
      out.block = true;
      return out;
    }

    if (--mem.timer <= 0) {
      mem.timer = L.think + ((Math.random() * L.think) | 0);
      decide(f, opp, L, mem);
    }

    // Salto duplo no topo do primeiro salto (para chegar à plataforma de cima)
    if (mem.wantDouble && !f.onGround && f.vy > -1.5 && f.jumps > 0 && !mem.press) { mem.press = 'jump'; mem.wantDouble = false; }

    out.x = mem.x;
    out.down = mem.down;
    if (mem.press) {
      out[mem.press] = true;
      out.tap = { [mem.press]: true }; // um toque neste frame
      mem.press = null;
    }
    return out;
  };
}

function decide(f, opp, L, mem) {
  const ai = kitOf(f).ai;
  const dx = opp.x - f.x;
  const dy = opp.y - f.y;
  const adx = Math.abs(dx);
  const toward = Math.sign(dx) || 1;
  const r = Math.random;
  mem.down = false;

  // 1) Projétil do rival a chegar? Saltar ou defender.
  const incoming = G.projectiles.find((p) => p.owner === opp && p.delay <= 0
    && Math.abs(p.x - f.x) < 220 && Math.sign(f.x - p.x) === Math.sign(p.vx || 1) && Math.abs(p.y - (f.y - 46)) < 90);
  if (incoming && r() < L.dodge) {
    if (r() < 0.5 && f.jumps > 0) mem.press = 'jump';
    else mem.blockT = 18;
    return;
  }

  // 2) Rival a atacar de perto? Defender.
  if ((opp.animT > 0 || opp.dash) && adx < 140 && r() < L.block) {
    mem.blockT = 16;
    mem.x = 0;
    return;
  }

  // 2b) Modo sexismo: tarefas (WC, roupa, loiça) e ir comer quando tem pouca vida
  const job = choreTarget(f);
  if (job && r() < 0.9) { walkTo(f, job.spot, mem, job.act); return; }

  // 3) Ultimate
  if (f.ult >= 100 && !f.form && adx < 700) {
    const worth = f.def.id !== 'filipe' || adx < 350 || f.hp < 40;
    if (worth) { mem.x = toward * 0.3; mem.press = 'ult'; return; }
  }

  // 4) Rival noutro andar
  if (dy < -70) {
    mem.x = toward;
    if (adx < 260 && f.onGround) mem.press = 'jump';
    return;
  }
  if (dy > 70 && f.onPlatform) {
    mem.x = toward;
    mem.down = true;
    mem.press = 'jump';
    return;
  }

  const sameLevel = Math.abs(dy) < 60;

  // 5) Especiais
  const sp2ok = !ai.healSp2 || f.hp < 75; // a Daniela só estuda (cura) quando precisa
  if (sameLevel && sp2ok && f.cd.sp2 <= 0 && adx >= ai.sp2[0] && adx <= ai.sp2[1] && r() < L.special) {
    mem.x = toward * 0.3;
    mem.press = 'sp2';
    return;
  }
  if (sameLevel && f.cd.sp1 <= 0 && adx >= ai.sp1[0] && adx <= ai.sp1[1] && r() < L.special) {
    mem.x = toward * 0.3;
    mem.press = 'sp1';
    return;
  }

  // 6) Ataque normal
  if (sameLevel && adx < ai.range + 25) {
    mem.x = toward * 0.3;
    if (f.cd.atk <= 0 && r() < L.attack) mem.press = 'atk';
    return;
  }

  // 7) Aproximar (com algum ruído para não parecer um robô)
  mem.x = r() < 0.12 ? -toward : toward;
  if (r() < 0.06 && f.onGround) mem.press = 'jump';
}

/** Modo sexismo: para onde o CPU deve ir (ou null). */
function choreTarget(f) {
  const A = G.arena;
  if (!A || !A.on || has(f, 'chore')) return null;
  if (f.bleeding) return { spot: SPOTS.wc, act: 'interact' };
  if (f.def.female && A.laundry) return { spot: SPOTS.machine, act: 'interact' };
  if (f.def.female && A.dishes > 0) return { spot: SPOTS.sink, act: 'interact' };
  if (A.food && f.hp < 55) return { spot: SPOTS.table, act: 'interact' };
  return null;
}

/** Anda até um ponto da arena (sobe às plataformas com salto duplo) e carrega no botão. */
function walkTo(f, spot, mem, act) {
  const dx = spot.x - f.x;
  const dy = spot.y - f.y; // negativo = está mais acima
  const dir = Math.sign(dx) || 1;
  mem.down = false;
  if (dy < -40) { // subir
    if (Math.abs(dx) < 110) {
      mem.x = dir * 0.4;
      if (f.onGround) { mem.press = 'jump'; mem.wantDouble = true; }
    } else mem.x = dir;
    return;
  }
  if (dy > 40) { // descer
    mem.x = dir;
    if (f.onPlatform && Math.abs(dx) < 160) { mem.down = true; mem.press = 'jump'; }
    return;
  }
  if (Math.abs(dx) < 36) { mem.x = 0; mem.press = act; return; }
  mem.x = dir;
}
