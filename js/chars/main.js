// As 5 personagens base: Pedro, Filipe, Fabian, Pires e Tiago.
// Cada uma define estatísticas, textos para o menu, 4 golpes (atk, sp1, sp2, ult) e um contratempo.
//
// Estatísticas: speed (velocidade), accel (aceleração no chão), jump (força do salto),
// grav (multiplicador da gravidade), weight (resistência a empurrões), cdMul (multiplicador dos cooldowns).
// onHitFx(f, alvo, x, y, dano) é chamado sempre que a personagem acerta: é o "estilo" dos golpes.
// ai: range = distância preferida, sp1/sp2 = [mín, máx] de distância em que o CPU usa o golpe.

import { G } from '../state.js';
import { W, GROUND, FONT, clamp, lerp, rnd, pick } from '../config.js';
import { sfx } from '../audio.js';
import {
  popText, burst, ring, particle, screenFlash, addShake, slash, bubble, stamp, iconBurst, cutIn, dust,
} from '../fx.js';
import {
  damage, melee, projectile, playAnim, setCooldown, enemiesOf, hurtbox, nearestEnemy, addFx, isAlive,
} from '../combat.js';
import { drawNpc, drawShark, drawPoop, drawChair } from '../npc.js';
import { flavor, setbackScene } from './common.js';

// ====================================================================== PEDRO
export const pedro = {
  id: 'pedro', name: 'Pedro', title: 'Efficiency Master', color: '#3da5ff',
  speed: 6.2, accel: 0.3, jump: 13.2, grav: 1, weight: 1, cdMul: 0.8,
  passive: 'Pesquisa: cada golpe no mesmo rival estuda-o (+6% dano, até 5x). Cooldowns 20% mais curtos.',
  moves: [
    ['X', 'Atalho de Teclado', 'jab rápido'],
    ['Y', 'Gráfico de Barras', 'projétil'],
    ['B', 'Otimização de Rota', 'teletransporte que corta'],
    ['RB', 'EFICIÊNCIA MÁXIMA', 'impulso de análise, cooldowns −60%, rival +40% dano'],
  ],
  ai: { range: 60, sp1: [150, 700], sp2: [60, 220] },

  onHitFx(f, t, x, y) {
    flavor(x, y - 60, ['Ctrl+C', 'Ctrl+V', 'Alt+Tab', '+12%', 'KPI ↑', 'Otimizado!', '✓ Feito'], '#93c5fd');
    if (t.research === 5 && !t.fullyStudied) {
      t.fullyStudied = true;
      popText(t.x, t.y - 150, 'ESTUDADO A 100%', '#3da5ff', 22);
    }
  },

  atk(f) {
    melee(f, { ox: 6, oy: -76, w: 60, h: 32, delay: 2, dur: 5, dmg: 5, kbx: 5, kby: 3 });
    slash(f, { ox: 24, oy: -62, r: 30, a0: -0.7, a1: 0.5, width: 6, dur: 9 });
    playAnim(f, 'jab', 10);
    f.act = 6;
    setCooldown(f, 'atk', 14);
    sfx('whoosh');
  },
  sp1(f) {
    projectile(f, {
      type: 'chart', x: f.x + f.facing * 28, y: f.y - 64, vx: f.facing * 11, r: 16, dmg: 9, kbx: 8, kby: 5, life: 100,
      trail: (p) => particle({ x: p.x - Math.sign(p.vx) * 16, y: p.y + rnd(-10, 10), vx: -Math.sign(p.vx), vy: rnd(-0.5, 0.5), color: pick(['#3da5ff', '#4ade80']), life: 16, size: 4 }),
      onHit: (p) => iconBurst(p.x, p.y, ['📈', '📊', '📉'], 3),
    });
    playAnim(f, 'throw', 14);
    f.act = 10;
    setCooldown(f, 'sp1', 45);
    sfx('shoot');
  },
  sp2(f) {
    const ox = f.x;
    const nx = clamp(f.x + f.facing * 230, 24, W - 24);
    const lo = Math.min(ox, nx);
    const hi = Math.max(ox, nx);
    for (const e of enemiesOf(f)) {
      const h = hurtbox(e);
      if (h.x + h.w > lo && h.x < hi && h.y < f.y && h.y + h.h > f.y - 92) damage(e, 7, f, f.facing, 7, 6);
    }
    const y = f.y;
    const color = f.def.color;
    G.effects.push({
      t: 22, max: 22,
      draw(ctx, e) {
        const a = e.t / e.max;
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        for (let i = 0; i < 4; i++) { // silhuetas "fantasma" ao longo da rota
          const gx = lerp(ox, nx, i / 4);
          ctx.globalAlpha = a * (0.15 + i * 0.12);
          ctx.beginPath(); ctx.arc(gx, y - 80, 10, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(gx, y - 70); ctx.lineTo(gx, y - 36); ctx.lineTo(gx - 10, y); ctx.moveTo(gx, y - 36); ctx.lineTo(gx + 10, y); ctx.stroke();
        }
        ctx.globalAlpha = a * 0.7;
        ctx.lineWidth = 3;
        for (let i = 0; i < 5; i++) {
          const yy = y - 15 - i * 16;
          ctx.beginPath(); ctx.moveTo(ox, yy); ctx.lineTo(nx, yy); ctx.stroke();
        }
        ctx.font = `bold 16px ${FONT}`;
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.fillText('rota ótima ✓', (ox + nx) / 2, y - 104);
      },
    });
    ring(ox, y, color, 90, 14, 4);
    f.x = nx;
    f.vx = f.facing * 3;
    if (f.vy > 0) f.vy = 0;
    f.inv = Math.max(f.inv, 8);
    ring(nx, y, color, 120, 16, 5);
    burst(nx, y - 46, color, 12, 4, 0);
    setCooldown(f, 'sp2', 70);
    sfx('zap');
  },
  ult(f) {
    f.buff.efficiency = 360;
    for (const e of enemiesOf(f)) {
      e.marked = 360;
      // Impulso de análise: pequeno dano a quem estiver perto
      if (Math.hypot(e.x - f.x, e.y - f.y) < 500) damage(e, 10, f, Math.sign(e.x - f.x) || f.facing, 8, 6, { unblockable: true, isUlt: true });
    }
    playAnim(f, 'shout', 40);
    f.act = 20;
    cutIn(f, 'EFICIÊNCIA MÁXIMA', 'Cooldowns −60% · rival analisado (+40% dano)');
    screenFlash('#3da5ff', 0.35);
    ring(f.x, f.y - 40, '#3da5ff', 500, 40, 12);
    const drops = Array.from({ length: 50 }, () => ({ x: rnd(0, W), y: rnd(-400, 0), v: rnd(6, 12), c: pick(['0', '1', '%', '∑', '✓']) }));
    G.effects.push({ // chuva de dados
      t: 90, max: 90,
      upd() { for (const d of drops) d.y += d.v; },
      draw(ctx, e) {
        ctx.globalAlpha = Math.min(1, e.t / 20) * 0.7;
        ctx.fillStyle = '#7dd3fc';
        ctx.font = `bold 18px ${FONT}`;
        ctx.textAlign = 'center';
        for (const d of drops) ctx.fillText(d.c, d.x, d.y);
      },
    });
  },

  setback: {
    title: 'um velhote quer saber se a mensagem é burla', pose: 'talk',
    start(f) {
      setbackScene(f, {
        lines: [[0, 'npc', 'Ó menino, isto é burla?'], [58, 'me', 'É burla! Não carregue aí!'], [118, 'npc', 'E este? "Ganhou um iPhone"…']],
        draw(ctx, age, sc) {
          drawNpc(ctx, sc.npcX, sc.y, sc.npcS, { hair: 'grey', cane: false, phone: true, hunch: true, armFront: 1.7 + Math.sin(age * 0.1) * 0.1, color: '#cbd5e1' });
        },
      });
    },
  },
};

// ====================================================================== FILIPE
const CHILL = ['Relaxa, man…', 'Tá-se bem 🌿', 'Amanhã trato disso', 'Isto é que é vida', 'Paz e amor ✌️'];

export const filipe = {
  id: 'filipe', name: 'Filipe', title: 'Doom of Tomorrow', color: '#ff8a00',
  speed: 7.3, accel: 0.14, jump: 12.6, grav: 1, weight: 1.1, cdMul: 1,
  passive: 'Procrastinação: metade do dano que leva fica "para amanhã" e cai 4s depois, de uma vez, com flash no ecrã.',
  moves: [
    ['X', 'Trim Trim!', 'pancada com a roda'],
    ['Y', 'Arranque', 'investida de bicicleta'],
    ['B', 'Cavalinho', 'empina a bicla e lança para cima'],
    ['RB', 'PAUSA PARA O CHARRO', '5s imune, depois 3s de ressaca (−50% velocidade)'],
  ],
  ai: { range: 65, sp1: [80, 320], sp2: [0, 90] },

  onHitFx(f, t, x, y) {
    flavor(x, y - 60, ['TRIM!', 'Sai da frente!', '🚲', 'Fica p/ amanhã', 'Depois vejo isso'], '#fdba74');
  },

  atk(f) {
    melee(f, { ox: 18, oy: -46, w: 52, h: 42, delay: 3, dur: 6, dmg: 7, kbx: 8, kby: 4 });
    slash(f, { ox: 26, oy: -26, r: 30, a0: -1.2, a1: 0.9, width: 7, dur: 10 });
    playAnim(f, 'bell', 12);
    f.act = 8;
    setCooldown(f, 'atk', 22);
    const bx = f.x + f.facing * 16;
    const by = f.y - 54;
    ring(bx, by, '#fde68a', 40, 14, 3);
    ring(bx, by, '#fde68a', 70, 20, 2);
    popText(f.x + f.facing * 30, f.y - 100, '🔔 TRIM TRIM!', '#fde68a', 16);
    sfx('bell');
  },
  sp1(f) {
    const startX = f.x;
    const y = f.y;
    let endX = f.x;
    G.effects.push({ // marcas dos pneus no chão
      t: 70, max: 70,
      upd() { if (f.dash) endX = f.x; },
      draw(ctx, e) {
        ctx.globalAlpha = (e.t / e.max) * 0.6;
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(startX, y - 1); ctx.lineTo(endX, y - 1); ctx.stroke();
      },
    });
    f.dash = {
      t: 22, vx: f.facing * 16, dmg: 12, kbx: 13, kby: 7, hit: new Set(),
      fx: (g) => {
        if (G.tick % 2 === 0) particle({ x: g.x - g.facing * 30, y: g.y - 4, vx: -g.facing * 2, vy: -1, color: '#a8a29e', life: 20 });
      },
    };
    f.act = 22;
    setCooldown(f, 'sp1', 80);
    popText(f.x, f.y - 110, 'VRUUUM!', '#ff8a00', 20);
    sfx('skid');
  },
  sp2(f) {
    f.vy = -12;
    f.onGround = false;
    melee(f, { ox: -20, oy: -120, w: 80, h: 120, delay: 0, dur: 16, dmg: 9, kbx: 3, kby: 13 }); // apanha quem está ao lado e atira-o ao ar
    slash(f, { ox: 0, oy: -90, r: 50, a0: -0.2, a1: -2.6, width: 8, dur: 14 });
    playAnim(f, 'wheelie', 30);
    f.act = 10;
    setCooldown(f, 'sp2', 50);
    dust(f.x - f.facing * 26, f.y, 10, 3);
    bubble(f.x, f.y - 118, 'Cavalinho!');
    sfx('jump');
  },
  ult(f) {
    addFx(f, 'high', 300);
    playAnim(f, 'smoke', 50);
    f.act = 20;
    cutIn(f, 'PAUSA PARA O CHARRO', '5 segundos imune… depois vem a ressaca');
    screenFlash('#86efac', 0.3);
    G.effects.push({ // nuvens de fumo enquanto está "zen"
      t: 300, max: 300,
      upd(e) {
        if (f.dead) { e.done = true; return; }
        if (G.tick % 5 === 0) particle({ x: f.x + rnd(-24, 24), y: f.y - rnd(60, 105), vx: rnd(-0.5, 0.5), vy: -rnd(0.5, 1.5), color: 'rgba(209,213,219,.65)', life: 55, size: rnd(6, 12), g: -0.01 });
        if (e.t % 80 === 0) popText(f.x, f.y - 135, pick(CHILL), '#86efac', 16);
      },
    });
    sfx('poof');
  },

  setback: {
    title: 'parou para fumar um charro', pose: 'smoke',
    start(f) {
      setbackScene(f, {
        lines: [[0, 'me', 'Só uma passa…'], [80, 'me', 'Relaxa, man.'], [140, 'me', 'Onde é que eu ia?']],
        upd(age) {
          if (age % 7 === 0) particle({ x: f.x + f.facing * 18, y: f.y - 92, vx: rnd(-0.4, 0.4), vy: -rnd(0.5, 1.2), color: 'rgba(209,213,219,.7)', life: 50, size: rnd(5, 10), g: -0.01 });
        },
      });
    },
  },
};

// ====================================================================== FABIAN
export const fabian = {
  id: 'fabian', name: 'Fabian', title: 'King of the Waves', color: '#22d3ee',
  speed: 6.4, accel: 0.07, jump: 13, grav: 0.85, weight: 0.95, cdMul: 1,
  passive: 'Surfista: desliza na prancha (pouco atrito) e flutua mais no ar.',
  moves: [
    ['X', 'Pranchada', 'golpe com a prancha'],
    ['Y', 'Bola de Água', 'projétil em arco'],
    ['B', 'Apanha a Onda', 'surfa uma onda contra o rival'],
    ['RB', 'TSUNAMI', 'onda gigante atravessa a arena'],
  ],
  ai: { range: 70, sp1: [180, 480], sp2: [60, 280] },

  onHitFx(f, t, x, y) {
    burst(x, y, '#67e8f9', 14, 6, 0.3);
    flavor(x, y - 60, ['Aloha!', 'Splash!', '🌊', 'Molhado!', 'Que onda!'], '#a5f3fc');
  },

  atk(f) {
    melee(f, { ox: 0, oy: -64, w: 74, h: 56, delay: 4, dur: 6, dmg: 8, kbx: 9, kby: 5 });
    slash(f, { ox: 10, oy: -50, r: 46, a0: -2.0, a1: 1.1, width: 12, color: '#67e8f9', dur: 13 });
    playAnim(f, 'swipe', 14);
    f.act = 10;
    setCooldown(f, 'atk', 22);
    for (let i = 0; i < 8; i++) particle({ x: f.x + f.facing * rnd(10, 60), y: f.y - rnd(20, 90), vx: f.facing * rnd(1, 4), vy: -rnd(0, 3), color: '#a5f3fc', life: 20, size: 3, g: 0.25 });
    sfx('whoosh');
  },
  sp1(f) {
    projectile(f, {
      type: 'water', x: f.x + f.facing * 24, y: f.y - 72, vx: f.facing * 9, vy: -6, g: 0.35, r: 13, dmg: 10, kbx: 7, kby: 6, life: 120,
      trail: (p) => particle({ x: p.x, y: p.y, vx: rnd(-1, 1), vy: rnd(-1, 1), color: '#a5f3fc', life: 14, size: 3, g: 0.1 }),
      onHit: () => sfx('splash'),
    });
    playAnim(f, 'throw', 14);
    f.act = 10;
    setCooldown(f, 'sp1', 40);
    sfx('water');
  },
  sp2(f) {
    f.dash = {
      t: 24, vx: f.facing * 12, dmg: 8, kbx: 11, kby: 8, hit: new Set(),
      fx: (g) => particle({
        x: g.x - g.facing * rnd(10, 40), y: g.y - rnd(0, 20), vx: -g.facing * rnd(1, 3), vy: -rnd(1, 4),
        color: Math.random() < 0.5 ? '#22d3ee' : '#e0f2fe', life: 25, size: rnd(2, 5), g: 0.2,
      }),
    };
    f.act = 24;
    setCooldown(f, 'sp2', 65);
    bubble(f.x, f.y - 118, pick(['Que onda!', 'Aloha!', 'Surf’s up!']));
    sfx('splash');
  },
  ult(f) {
    const dir = f.facing;
    const hit = new Set();
    let x = dir > 0 ? -220 : W + 220;
    G.effects.push({
      t: 400, max: 400,
      upd(e) {
        x += dir * 13;
        for (const t of enemiesOf(f)) {
          if (!hit.has(t) && Math.abs(t.x - x) < 95) {
            hit.add(t);
            if (damage(t, 24, f, dir, 20, 12, { unblockable: true, isUlt: true })) popText(t.x, t.y - 140, 'ENGOLIDO PELA ONDA!', '#a5f3fc', 24);
            sfx('splash');
          }
        }
        if (G.tick % 2 === 0) particle({ x: x + rnd(-60, 60), y: rnd(280, 620), vx: dir * rnd(2, 6), vy: -rnd(1, 4), color: '#e0f2fe', life: 30, size: rnd(2, 6), g: 0.2 });
        if (G.tick % 6 === 0) addShake(3);
        if ((dir > 0 && x > W + 260) || (dir < 0 && x < -260)) e.done = true;
      },
      draw(ctx) {
        const back = x - dir * 520;
        const gr = ctx.createLinearGradient(0, 260, 0, GROUND);
        gr.addColorStop(0, 'rgba(165,243,252,.9)');
        gr.addColorStop(1, 'rgba(8,145,178,.85)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(back, GROUND);
        ctx.lineTo(back, GROUND - 160);
        ctx.bezierCurveTo(x - dir * 260, GROUND - 260, x - dir * 120, 250, x + dir * 10, 260);
        ctx.bezierCurveTo(x + dir * 90, 270, x + dir * 70, 340, x + dir * 20, 330);
        ctx.quadraticCurveTo(x + dir * 60, 480, x + dir * 110, GROUND);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f0fdff';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x - dir * 120, 270);
        ctx.bezierCurveTo(x - dir * 40, 248, x + dir * 80, 262, x + dir * 20, 330);
        ctx.stroke();
        // Fabian em miniatura a surfar a crista
        ctx.fillStyle = '#fde047';
        ctx.beginPath(); ctx.ellipse(x - dir * 40, 258, 22, 4, -0.2 * dir, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x - dir * 40, 222, 6, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - dir * 40, 228); ctx.lineTo(x - dir * 40, 244); ctx.lineTo(x - dir * 48, 255);
        ctx.moveTo(x - dir * 40, 244); ctx.lineTo(x - dir * 32, 255);
        ctx.moveTo(x - dir * 52, 230); ctx.lineTo(x - dir * 28, 234);
        ctx.stroke();
      },
    });
    playAnim(f, 'shout', 40);
    f.act = 20;
    screenFlash('#22d3ee', 0.35);
    cutIn(f, 'TSUNAMI!', 'O King of the Waves chamou o mar');
    sfx('splash');
  },

  setback: {
    title: 'um tubarão comeu-lhe a prancha', pose: 'repair',
    start(f) {
      setbackScene(f, {
        lines: [[8, 'me', 'TUBARÃO!!'], [60, 'me', 'A minha prancha!!'], [128, 'me', 'Quase… quase…']],
        upd(age, sc) {
          if (age === 24) {
            sfx('chomp');
            popText(sc.x, sc.y - 80, 'CHOMP!', '#e2e8f0', 32);
            burst(sc.x, sc.y - 6, '#fde047', 12, 5);
            addShake(6);
          }
          if (age > 50 && age % 25 === 0) { popText(sc.x + sc.s * 30, sc.y - 50, '🔨 toc', '#e5e7eb', 14); sfx('gavel'); }
        },
        draw(ctx, age, sc) {
          if (age >= 50) return;
          const p = age / 50;
          const sx = sc.x - sc.s * 110 + sc.s * 150 * p;
          const sy = sc.y + 30 - Math.sin(p * Math.PI) * 110;
          drawShark(ctx, sx, sy, sc.s, age > 16 && age < 30 ? 1 : 0.25);
        },
      });
    },
  },
};

// ====================================================================== PIRES
const LAWS = ['Art. 1.º', 'Lei 7/2009', 'Dec.-Lei', 'CPC §3', 'DR I Série'];

export const pires = {
  id: 'pires', name: 'Pires', title: 'The Lawman', color: '#c084fc',
  speed: 5.3, accel: 0.25, jump: 12.5, grav: 1.05, weight: 1.25, cdMul: 1,
  passive: 'Peso da Lei: mais pesado, é empurrado menos pelos golpes.',
  moves: [
    ['X', 'Martelada', 'martelo de juiz, lento mas forte'],
    ['Y', 'Folhas de Lei', '3 folhas de leis em leque'],
    ['B', 'Objeção!', 'pancada no chão que atordoa'],
    ['RB', 'SENTENÇA', 'martelo gigante cai sobre o rival'],
  ],
  ai: { range: 65, sp1: [120, 600], sp2: [0, 150] },

  onHitFx(f, t, x, y) {
    iconBurst(x, y, ['§', '⚖️'], 2, 20);
    flavor(x, y - 60, ['Indeferido!', 'Ordem no tribunal!', 'Art. 1.º!', 'Provado!', 'Sem recurso!'], '#e9d5ff');
  },

  atk(f) {
    melee(f, {
      ox: 4, oy: -86, w: 68, h: 86, delay: 9, dur: 6, dmg: 12, kbx: 11, kby: 7,
      onHit: (e) => {
        popText(e.x, e.y - 130, 'TOC!', '#e9d5ff', 30);
        burst(e.x, e.y - 60, '#a16207', 10, 5, 0.3); // lascas de madeira
        sfx('gavel');
      },
    });
    G.effects.push({ // o rasto só aparece quando o martelo desce
      t: 22, max: 22,
      upd(e) { if (e.t === 13 && !f.dead && f.hitstun <= 0) slash(f, { ox: 8, oy: -60, r: 54, a0: -2.4, a1: 0.6, width: 12, color: '#fbbf24', dur: 10 }); },
    });
    playAnim(f, 'smash', 22);
    f.act = 18;
    setCooldown(f, 'atk', 34);
  },
  sp1(f) {
    for (const a of [-0.22, 0, 0.22]) {
      projectile(f, {
        type: 'paper', label: pick(LAWS), x: f.x + f.facing * 24, y: f.y - 66,
        vx: f.facing * Math.cos(a) * 10, vy: Math.sin(a) * 10, r: 12, dmg: 5, kbx: 4, kby: 3, life: 70, spin: 0.25,
        trail: (p) => { if (Math.random() < 0.3) particle({ x: p.x, y: p.y, vx: 0, vy: 0.5, color: '#f8fafc', life: 12, size: 2 }); },
      });
    }
    playAnim(f, 'throw', 14);
    f.act = 10;
    setCooldown(f, 'sp1', 45);
    sfx('paper');
  },
  sp2(f) {
    for (const e of enemiesOf(f)) {
      if (Math.abs(e.x - f.x) < 165 && Math.abs(e.y - f.y) < 110) damage(e, 8, f, Math.sign(e.x - f.x) || f.facing, 4, 8, { stun: 45 });
    }
    ring(f.x, f.y, '#c084fc', 330, 26, 10);
    dust(f.x - 40, f.y, 8, 4);
    dust(f.x + 40, f.y, 8, 4);
    bubble(f.x, f.y - 120, 'OBJEÇÃO!', '#7e22ce', 70);
    playAnim(f, 'smash', 16);
    f.act = 16;
    addShake(7);
    setCooldown(f, 'sp2', 90);
    sfx('gavel');
    sfx('heavy');
  },
  ult(f) {
    for (const t of enemiesOf(f)) {
      let lx = t.x;
      let ly = t.y;
      G.effects.push({
        t: 78, max: 78,
        upd(e) {
          if (e.t > 22 && !t.dead) { lx = t.x; ly = t.y; } // segue o alvo e depois fixa a posição
          if (e.t === 1) {
            if (!t.dead && Math.abs(t.x - lx) < 75 && Math.abs(t.y - ly) < 110
              && damage(t, 28, f, Math.sign(t.x - f.x) || 1, 5, 5, { unblockable: true, isUlt: true, stun: 60 })) {
              stamp(lx, ly - 150, 'CULPADO!', '#ef4444', 80, 48);
              sfx('stamp');
            } else {
              stamp(lx, ly - 150, 'ABSOLVIDO', '#4ade80', 60, 34);
            }
            addShake(16);
            burst(lx, ly, '#a16207', 24, 8);
            dust(lx, ly, 16, 5);
            ring(lx, ly, '#c084fc', 220, 24, 8);
            sfx('heavy');
          }
        },
        draw(ctx, e) {
          const locked = e.t <= 22;
          ctx.strokeStyle = locked ? '#ef4444' : 'rgba(239,68,68,.6)';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.ellipse(lx, ly, 50, 14, 0, 0, Math.PI * 2); ctx.stroke();
          const p = locked ? 1 - e.t / 22 : 0;
          const gy = lerp(ly - 330, ly - 60, p * p);
          ctx.translate(lx, gy);
          ctx.fillStyle = '#78350f'; ctx.fillRect(-7, -130, 14, 120);
          ctx.fillStyle = '#a16207'; ctx.fillRect(-60, -10, 120, 52);
          ctx.fillStyle = '#fbbf24'; ctx.fillRect(-60, 4, 120, 8); ctx.fillRect(-60, 26, 120, 8);
        },
      });
    }
    playAnim(f, 'smash', 40);
    f.act = 24;
    screenFlash('#c084fc', 0.3);
    cutIn(f, 'SENTENÇA!', 'O tribunal vai decidir...');
  },

  setback: {
    title: 'um vizinho quer apoio jurídico à borla', pose: 'talk',
    start(f) {
      setbackScene(f, {
        lines: [[0, 'npc', 'Sr. Doutor, só uma perguntinha…'], [60, 'me', 'Não posso, não é a minha área!'], [120, 'npc', 'Mas é rapidinho, é sobre heranças…']],
        draw(ctx, age, sc) {
          drawNpc(ctx, sc.npcX, sc.y, sc.npcS, { hat: 'cap', capColor: '#b45309', color: '#fca5a5', armFront: 1.2 + Math.sin(age * 0.3) * 0.4 });
        },
      });
    },
  },
};

// ====================================================================== TIAGO
const STATS = ['+1 falta', 'Posse 63%', 'xG 0.02', 'Remates: 0', 'Cartão 🟨', 'Duelos ganhos: 1'];

export const tiago = {
  id: 'tiago', name: 'Tiago', title: 'The Beastmaster', color: '#4ade80',
  speed: 5.9, accel: 0.25, jump: 13, grav: 1, weight: 1, cdMul: 1,
  passive: 'Matilha: anda sempre com 3 gatos e 2 cães, que usa nos ataques.',
  moves: [
    ['X', 'Arranhão', 'gato à frente'],
    ['Y', 'Solta o Cão', 'cão corre e morde'],
    ['B', 'Ataque Felino', '3 gatos teleguiados'],
    ['RB', 'MODO LUCHADOR', 'vira luchador até cair: cadeiras e cotoveladas'],
  ],
  ai: { range: 60, sp1: [100, 600], sp2: [0, 900] },
  pets: ['cat', 'cat', 'cat', 'dog', 'dog'],

  onHitFx(f, t, x, y) {
    iconBurst(x, y, ['🐾'], 2, 16);
    for (let i = 0; i < 5; i++) particle({ x, y, vx: rnd(-2, 2), vy: rnd(-2, 1), color: pick(['#f59e0b', '#e5e7eb', '#a16207']), life: 30, size: 3, g: 0.05 });
    flavor(x, y - 60, STATS, '#bbf7d0', 0.35);
  },

  atk(f) {
    melee(f, { ox: 4, oy: -64, w: 62, h: 42, delay: 3, dur: 6, dmg: 6, kbx: 5, kby: 3 });
    playAnim(f, 'jab', 10);
    f.act = 6;
    setCooldown(f, 'atk', 16);
    const x = f.x + f.facing * 40;
    const y = f.y - 46;
    const s = f.facing;
    G.effects.push({
      t: 12, max: 12,
      draw(ctx, e) {
        ctx.globalAlpha = e.t / 12;
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 3;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath(); ctx.moveTo(x - s * 14, y - 18 + i * 9); ctx.lineTo(x + s * 14, y + 6 + i * 9); ctx.stroke();
        }
      },
    });
    sfx('whoosh');
    if (Math.random() < 0.3) sfx('meow');
  },
  sp1(f) {
    const pet = f.pets.find((p) => p.kind === 'dog' && !p.away);
    if (!pet) { popText(f.x, f.y - 110, 'cães ocupados…', '#94a3b8', 14); return; }
    pet.away = true;
    projectile(f, {
      type: 'dog', petColor: pet.color, x: f.x + f.facing * 20, y: f.y, vx: f.facing * 9, g: 0.6, ground: true,
      r: 16, cy: -14, dmg: 11, kbx: 9, kby: 6, life: 110,
      trail: (p) => { if (p.vy === 0) dust(p.x - Math.sign(p.vx) * 14, p.y, 1, 1); },
      onHit: (p) => { bubble(p.x, p.y - 40, 'AU AU!'); sfx('bark'); },
      onEnd: (p) => { pet.away = false; pet.x = p.x; pet.y = p.y; },
    });
    popText(f.x + f.facing * 30, f.y - 100, 'Vai buscar!', '#fde68a', 18);
    playAnim(f, 'throw', 12);
    f.act = 8;
    setCooldown(f, 'sp1', 55);
    sfx('bark');
  },
  sp2(f) {
    const cats = f.pets.filter((p) => p.kind === 'cat' && !p.away);
    if (!cats.length) { popText(f.x, f.y - 110, 'gatos ocupados…', '#94a3b8', 14); return; }
    cats.forEach((pet, k) => {
      pet.away = true;
      projectile(f, {
        type: 'cat', petColor: pet.color, homing: true, x: f.x, y: f.y - 30, vx: f.facing * (4 + k), vy: -7 - k * 1.5,
        r: 10, dmg: 4, kbx: 4, kby: 4, life: 110, delay: k * 6,
        trail: (p) => { if (Math.random() < 0.4) particle({ x: p.x, y: p.y, vx: 0, vy: -0.5, color: pick(['#f9a8d4', '#fde68a']), life: 14, size: 3 }); },
        onHit: () => sfx('meow'),
        onEnd: (p) => { pet.away = false; pet.x = p.x; pet.y = Math.min(p.y, GROUND); },
      });
    });
    bubble(f.x, f.y - 118, 'MIAU!');
    playAnim(f, 'throw', 12);
    f.act = 8;
    setCooldown(f, 'sp2', 75);
    sfx('meow');
  },
  /** Ultimate: vira luchador até morrer (e deixa de ter ultimate). */
  ult(f) {
    f.form = 'wrestler';
    f.ult = 0;
    f.cd = { atk: 0, sp1: 0, sp2: 0 };
    playAnim(f, 'shout', 50);
    f.act = 24;
    cutIn(f, 'MODO LUCHADOR!', 'Máscara posta. Cadeiras e cotoveladas até cair.');
    screenFlash('#3b82f6', 0.3);
    burst(f.x, f.y - 50, '#1d4ed8', 30, 8);
    ring(f.x, f.y - 40, '#93c5fd', 300, 30, 10);
    sfx('cheer');
  },

  /** Golpes do Modo Luchador. */
  wrestler: {
    ai: { range: 60, sp1: [150, 550], sp2: [60, 380] },
    onHitFx(f, t, x, y) {
      iconBurst(x, y, ['💥', '⭐'], 2, 18);
      flavor(x, y - 60, ['WOOO!', '1… 2… 3!', 'Que golpe!', 'Olé!', 'Toma lá!'], '#93c5fd', 0.45);
    },
    atk(f) { // chop no peito
      melee(f, { ox: 4, oy: -74, w: 62, h: 40, delay: 3, dur: 6, dmg: 8, kbx: 7, kby: 4 });
      slash(f, { ox: 20, oy: -62, r: 34, a0: -1.2, a1: 0.8, width: 8, color: '#93c5fd', dur: 10 });
      playAnim(f, 'jab', 10);
      f.act = 7;
      setCooldown(f, 'atk', 18);
      sfx('whoosh');
    },
    sp1(f) { // cadeirada
      projectile(f, {
        draw: (ctx, p) => drawChair(ctx, p.x, p.y, p.rot), x: f.x + f.facing * 26, y: f.y - 74,
        vx: f.facing * 10, vy: -5, g: 0.35, r: 16, dmg: 12, kbx: 10, kby: 6, life: 110, spin: 0.3 * f.facing,
        onHit: (p) => { popText(p.x, p.y - 30, 'CADEIRADA!', '#e5e7eb', 24); sfx('gavel'); },
      });
      playAnim(f, 'throw', 14);
      f.act = 10;
      setCooldown(f, 'sp1', 60);
      sfx('whoosh');
    },
    sp2(f) { // salta e cai com a cotovelada
      const t = nearestEnemy(f);
      f.vy = -14;
      f.onGround = false;
      f.vx = clamp(t ? (t.x - f.x) / 38 : f.facing * 6, -9, 9);
      if (t) f.facing = Math.sign(t.x - f.x) || f.facing;
      f.act = 28;
      playAnim(f, 'elbow', 60);
      popText(f.x, f.y - 120, 'Lá vai!', '#93c5fd', 18);
      f.onLand = (g) => {
        for (const e of enemiesOf(g)) {
          if (Math.abs(e.x - g.x) < 115 && Math.abs(e.y - g.y) < 90) damage(e, 14, g, Math.sign(e.x - g.x) || g.facing, 8, 10);
        }
        popText(g.x, g.y - 130, 'COTOVELADA!', '#93c5fd', 28);
        ring(g.x, g.y, '#93c5fd', 240, 22, 8);
        dust(g.x, g.y, 18, 5);
        addShake(12);
        sfx('heavy');
        g.anim = null;
      };
      setCooldown(f, 'sp2', 90);
      sfx('jump');
    },
  },

  setback: {
    title: 'os cães fizeram cocó (e é preciso apanhar)', pose: 'crouch',
    start(f) {
      const s0 = f.facing;
      const spots = [0, 1, 2].map((i) => ({ x: clamp(f.x - s0 * (40 + i * 30), 20, W - 20), gone: 60 + i * 50 }));
      setbackScene(f, {
        lines: [[0, 'me', 'Outra vez?!'], [70, 'me', 'Quem lhes deu chouriço?'], [135, 'me', 'Saco cheio… 🤢']],
        upd(age, sc) {
          for (const sp of spots) if (age === sp.gone) popText(sp.x, sc.y - 30, 'apanhado ✓', '#bbf7d0', 13);
        },
        draw(ctx, age, sc) {
          for (const sp of spots) if (age < sp.gone) drawPoop(ctx, sp.x, sc.y);
        },
      });
    },
  },
};
