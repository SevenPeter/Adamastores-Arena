// As 5 personagens secretas ("as namoradas"), desbloqueadas com o Botão secreto na seleção:
// Patricia, Lara, La Mysteria, Daniela e Diana. Mesmo formato que chars/main.js.

import { G } from '../state.js';
import { W, H, GROUND, FONT, IMPACT, clamp, lerp, rnd, pick } from '../config.js';
import { sfx } from '../audio.js';
import {
  popText, burst, ring, particle, screenFlash, addShake, slash, bubble, stamp, iconBurst, cutIn, dust, banner,
} from '../fx.js';
import {
  damage, melee, projectile, playAnim, setCooldown, enemiesOf, nearestEnemy, addFx, has, isAlive, STATUS_LABELS,
} from '../combat.js';
import { drawNpc, drawMeeple, drawBook, drawCrystal, drawPet } from '../npc.js';
import { flavor, setbackScene } from './common.js';

const poof = (x, y, color = '#e9d5ff', n = 18) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    particle({ x, y, vx: Math.cos(a) * rnd(1.5, 4), vy: Math.sin(a) * rnd(1, 3), color, life: rnd(20, 34), size: rnd(5, 10), g: -0.03 });
  }
};

// ====================================================================== PATRICIA
const CONFUSION = ['Uh?', 'Não entendi essa regra…', 'Podes explicar outra vez?', 'Espera… isso conta?', 'De quem é a vez?', 'Isso não estava no manual!', 'Posso fazer undo?'];

/** Balões de confusão por cima de quem leva com o manual. */
function confuse(t, frames) {
  addFx(t, 'slow', frames);
  addFx(t, 'confusedTalk', frames);
  if (t.confusing) return; // já tem balões a aparecer
  t.confusing = true;
  let next = 0;
  G.effects.push({
    t: 600, max: 600,
    upd(e) {
      if (!isAlive(t) || !has(t, 'confusedTalk')) { t.confusing = false; e.done = true; return; }
      if (--next <= 0) {
        next = 62;
        bubble(t.x, t.y - 118, pick(CONFUSION), '#7c3aed', 56);
      }
    },
    draw(ctx) {
      ctx.font = `bold 18px ${FONT}`;
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const a = G.tick * 0.08 + i * 2.1;
        ctx.fillStyle = i % 2 ? '#fde047' : '#c4b5fd';
        ctx.fillText(i === 1 ? '!' : '?', t.x + Math.cos(a) * 22, t.y - 100 + Math.sin(a * 1.4) * 6);
      }
    },
  });
}

export const patricia = {
  id: 'patricia', female: true, name: 'Patricia', title: 'Rule Master', color: '#fb7185', secret: true, partner: 'pedro',
  speed: 6.0, accel: 0.28, jump: 13.2, grav: 1, weight: 1, cdMul: 1,
  passive: 'Regras são regras: +15% de dano contra quem está lento.',
  moves: [
    ['X', 'Meeplada', 'pancada com o meeple'],
    ['Y', 'Manual de Regras', 'livro que deixa o rival lento e confuso'],
    ['B', 'Vamos chegar atrasados!', 'dash para a frente'],
    ['RB', 'POLIMORFIA', 'transforma o rival num gato durante 3s'],
  ],
  ai: { range: 60, sp1: [150, 650], sp2: [90, 330] },

  onHitFx(f, t, x, y) {
    iconBurst(x, y, ['🎲', '♟️', '🃏'], 2, 18);
    flavor(x, y - 60, ['Regra 4b!', 'Perdeste a vez', 'Vai para a prisão', '+2 pontos de vitória', 'Isso é batota!'], '#fecdd3');
  },

  atk(f) {
    melee(f, { ox: 6, oy: -74, w: 62, h: 40, delay: 3, dur: 6, dmg: 7, kbx: 7, kby: 4 });
    slash(f, { ox: 22, oy: -62, r: 36, a0: -1.6, a1: 0.8, width: 8, dur: 11 });
    playAnim(f, 'swipe', 12);
    f.act = 8;
    setCooldown(f, 'atk', 18);
    sfx('whoosh');
  },
  sp1(f) {
    projectile(f, {
      draw: (ctx, p) => drawBook(ctx, p.x, p.y, p.rot, '#7c3aed', 'REGRAS', 1.2),
      x: f.x + f.facing * 26, y: f.y - 72, vx: f.facing * 10, vy: -2.5, g: 0.1, r: 15, dmg: 6, kbx: 4, kby: 3, life: 100, spin: 0.18 * f.facing,
      trail: (p) => { if (Math.random() < 0.4) particle({ x: p.x, y: p.y, vx: 0, vy: 0.4, color: '#f8fafc', life: 14, size: 2 }); },
      onHit: (p, e) => {
        confuse(e, 180);
        popText(e.x, e.y - 140, '🐢 LENTO', '#93c5fd', 18);
        sfx('paper');
      },
    });
    playAnim(f, 'throw', 14);
    f.act = 10;
    setCooldown(f, 'sp1', 70);
    sfx('whoosh');
  },
  sp2(f) {
    f.dash = {
      t: 18, vx: f.facing * 17, dmg: 5, kbx: 9, kby: 5, hit: new Set(),
      fx: (g) => { if (G.tick % 3 === 0) iconBurst(g.x - g.facing * 20, g.y - 60, ['⏰'], 1, 14); },
    };
    f.act = 18;
    playAnim(f, 'run', 18);
    bubble(f.x, f.y - 118, 'Vamos chegar atrasados!', '#be123c', 50);
    dust(f.x, f.y, 8, 3);
    setCooldown(f, 'sp2', 70);
    sfx('whoosh');
  },
  ult(f) {
    cutIn(f, 'POLIMORFIA!', 'Regra da casa: agora és um gato.');
    playAnim(f, 'shout', 40);
    f.act = 18;
    screenFlash('#fb7185', 0.3);
    for (const t of enemiesOf(f)) {
      let k = 0;
      G.effects.push({ // feitiço viaja até ao alvo
        t: 24, max: 24,
        upd(e) {
          k = 1 - e.t / e.max;
          if (e.t === 1 && isAlive(t)) {
            if (has(t, 'high') || has(t, 'vanish') || has(t, 'hurricane')) { popText(t.x, t.y - 120, 'IMUNE!', '#86efac', 18); return; }
            addFx(t, 'polymorph', 180);
            t.dash = null;
            t.act = 0;
            t.blocking = false;
            poof(t.x, t.y - 40, '#fbcfe8', 26);
            popText(t.x, t.y - 120, 'MIAU?!', '#fbcfe8', 30);
            sfx('poof');
            sfx('meow');
          }
        },
        draw(ctx) {
          const x = lerp(f.x, t.x, k);
          const y = lerp(f.y - 80, t.y - 50, k) - Math.sin(k * Math.PI) * 60;
          for (let i = 0; i < 6; i++) drawMeeple(ctx, x - (t.x - f.x) * 0.03 * i, y + Math.sin(G.tick * 0.5 + i) * 6, 10 - i, ['#facc15', '#fb7185', '#a78bfa'][i % 3], G.tick * 0.2 + i);
        },
      });
    }
    sfx('magic');
  },

  setback: {
    title: 'perdeu o meeple amarelo', pose: 'crouch',
    start(f) {
      setbackScene(f, {
        lines: [[0, 'me', 'Alguém viu o meeple amarelo?!'], [70, 'me', 'Não podemos jogar sem ele!'], [140, 'me', 'Ah… estava no bolso 🙄']],
        draw(ctx, age, sc) {
          if (age < 140) {
            ctx.font = `bold 22px ${FONT}`;
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fde047';
            ctx.fillText('?', sc.x + Math.sin(age * 0.1) * 30, sc.y - 6);
          } else {
            const k = Math.min(1, (age - 140) / 12);
            drawMeeple(ctx, sc.x + sc.s * 8, sc.y - 60 - k * 40, 16, '#facc15', 0);
          }
        },
      });
    },
  },
};

// ====================================================================== LARA
const CURSES = ['slow', 'weak', 'silence', 'fragile', 'confused'];
const CURSE_COLORS = { slow: '#93c5fd', weak: '#a5b4fc', silence: '#cbd5e1', fragile: '#fda4af', confused: '#f0abfc' };
export const FATES = [
  { id: 'torre', card: 'A TORRE', icon: '🗼', desc: 'Leva +25% de dano' },
  { id: 'eremita', card: 'O EREMITA', icon: '🏮', desc: 'Anda 30% mais devagar' },
  { id: 'lua', card: 'A LUA', icon: '🌙', desc: 'De vez em quando anda ao contrário' },
  { id: 'morte', card: 'A MORTE', icon: '💀', desc: 'Perde 1 de vida por segundo' },
  { id: 'louco', card: 'O LOUCO', icon: '🃏', desc: 'Cooldowns +50%' },
];

/** Incenso: enquanto a Lara estiver perto, +30% dano e +1 vida/s. */
function placeIncense(f) {
  if (f.incense) f.incense.done = true;
  const x = f.x + f.facing * 20;
  const y = f.y;
  const R = 255; // raio do incenso (era 170, +50%)
  const fx = {
    t: 480, max: 480,
    upd(e) {
      if (f.dead) { e.done = true; return; }
      if (Math.abs(f.x - x) < R && Math.abs(f.y - y) < 210) addFx(f, 'incense', 2);
      if (G.tick % 6 === 0) particle({ x: x + Math.sin(G.tick * 0.07) * 6, y: y - 34, vx: Math.sin(G.tick * 0.05) * 0.5, vy: -rnd(0.6, 1.2), color: 'rgba(196,181,253,.55)', life: 60, size: rnd(4, 8), g: -0.005 });
    },
    draw(ctx, e) {
      const a = Math.min(1, e.t / 30);
      ctx.globalAlpha = a * (0.18 + 0.06 * Math.sin(G.tick * 0.1));
      ctx.fillStyle = '#8b5cf6';
      ctx.beginPath(); ctx.ellipse(x, y, R, R * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#8b5cf6';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y, R, R * 0.16, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#1f1235';
      ctx.fillRect(x - 10, y - 8, 20, 8);            // suporte
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 3, y - 34); ctx.stroke(); // pau de incenso
      ctx.fillStyle = (G.tick >> 3) % 2 ? '#f97316' : '#ef4444';
      ctx.fillRect(x + 2, y - 36, 3, 3);
    },
  };
  f.incense = fx;
  G.effects.push(fx);
}

/** Carta de tarot no ecrã. */
function tarotCard(fate, target) {
  G.effects.push({
    t: 150, max: 150,
    draw(ctx, e) {
      const age = e.max - e.t;
      const flip = Math.min(1, age / 24);
      const a = Math.min(1, e.t / 20);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(10,4,20,.45)';
      ctx.fillRect(0, 0, W, H);
      ctx.translate(W / 2, 300);
      ctx.scale(Math.abs(Math.cos((1 - flip) * Math.PI / 2)) || 0.02, 1);
      const shown = flip > 0.5;
      ctx.fillStyle = shown ? '#f5f3ff' : '#4c1d95';
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.roundRect(-110, -170, 220, 340, 16); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center';
      if (!shown) {
        ctx.fillStyle = '#c4b5fd';
        ctx.font = `bold 60px ${FONT}`;
        ctx.fillText('✦', 0, 20);
        return;
      }
      ctx.strokeStyle = '#7c3aed';
      ctx.lineWidth = 2;
      ctx.strokeRect(-96, -156, 192, 312);
      ctx.font = '86px system-ui, "Segoe UI Emoji", sans-serif';
      ctx.fillText(fate.icon, 0, 10);
      ctx.fillStyle = '#4c1d95';
      ctx.font = `32px ${IMPACT}`;
      ctx.fillText(fate.card, 0, 90);
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillStyle = '#6d28d9';
      ctx.fillText(fate.desc, 0, 124);
      ctx.fillText(`para ${target.def.name}, até cair`, 0, 146);
    },
  });
}

export const lara = {
  id: 'lara', female: true, name: 'Lara', title: 'Darkness Incarnate', color: '#8b5cf6', secret: true, partner: 'filipe',
  speed: 6.0, accel: 0.26, jump: 13.2, grav: 0.95, weight: 0.95, cdMul: 1,
  passive: 'Ocultismo: o incenso dá-lhe +30% de dano e +1 vida/s enquanto estiver perto dele.',
  moves: [
    ['X', 'Cristal Amaldiçoado', 'maldição aleatória (1 por segundo)'],
    ['Y', 'Incenso', 'buff de dano e cura perto do incenso'],
    ['B', 'Furacão de Livros e Morcegos', 'muito rápida e imune, sem dano'],
    ['RB', 'LER A SINA', 'carta de tarot: maldição até o rival cair'],
  ],
  ai: { range: 380, sp1: [0, 2000], sp2: [0, 110] },

  onHitFx(f, t, x, y) {
    iconBurst(x, y, ['🦇', '🔮', '✦'], 2, 18);
    flavor(x, y - 60, ['Mercúrio retrógrado', 'Está escrito…', 'Má energia', 'Eu avisei', '✦ karma ✦'], '#ddd6fe');
  },

  atk(f) {
    const curse = pick(CURSES);
    const col = CURSE_COLORS[curse];
    projectile(f, {
      draw: (ctx, p) => drawCrystal(ctx, p.x, p.y, p.rot, col),
      x: f.x + f.facing * 24, y: f.y - 72, vx: f.facing * 12, vy: -1.5, g: 0.06, r: 12, dmg: 9, kbx: 6, kby: 4, life: 100, spin: 0.2 * f.facing,
      trail: (p) => particle({ x: p.x, y: p.y, vx: rnd(-0.5, 0.5), vy: rnd(-0.5, 0.5), color: col, life: 16, size: 3 }),
      onHit: (p, e) => {
        addFx(e, curse, 240);
        popText(e.x, e.y - 140, STATUS_LABELS[curse][0], col, 20);
        ring(e.x, e.y - 50, col, 80, 16, 3);
      },
    });
    playAnim(f, 'throw', 14);
    f.act = 10;
    setCooldown(f, 'atk', 60, true); // só uma pedra por segundo
    sfx('magic');
  },
  sp1(f) {
    placeIncense(f);
    popText(f.x, f.y - 120, '🕯️ incenso aceso', '#c4b5fd', 18);
    playAnim(f, 'crouch', 20);
    f.act = 16;
    setCooldown(f, 'sp1', 600);
    sfx('magic');
  },
  sp2(f) {
    addFx(f, 'hurricane', 150);
    f.act = 0;
    poof(f.x, f.y - 50, '#4c1d95', 20);
    popText(f.x, f.y - 130, 'FURACÃO!', '#c4b5fd', 24);
    G.effects.push({
      t: 150, max: 150,
      upd(e) {
        if (f.dead || !has(f, 'hurricane')) { e.done = true; return; }
        if (G.tick % 3 === 0) particle({ x: f.x + rnd(-40, 40), y: f.y - rnd(10, 110), vx: -f.vx * 0.3 + rnd(-1, 1), vy: rnd(-1, 1), color: pick(['#a78bfa', '#f8fafc', '#1e1b2e']), life: 20, size: 3 });
      },
    });
    setCooldown(f, 'sp2', 420);
    sfx('whoosh');
  },
  ult(f) {
    cutIn(f, 'LER A SINA', 'As cartas nunca mentem…');
    playAnim(f, 'shout', 50);
    f.act = 30;
    screenFlash('#4c1d95', 0.45);
    sfx('magic');
    for (const t of enemiesOf(f)) {
      const fate = pick(FATES);
      t.fate = { ...fate, by: f };
      tarotCard(fate, t);
      ring(t.x, t.y - 50, '#8b5cf6', 160, 30, 6);
    }
  },

  setback: {
    title: 'um gato preto atravessou-se à frente', pose: 'still',
    start(f) {
      setbackScene(f, {
        lines: [[10, 'me', 'Um gato preto?! A MIM?!'], [80, 'me', 'Isto não é bom sinal…'], [140, 'me', 'Ok, ok. Dou a volta.']],
        draw(ctx, age, sc) {
          const x = lerp(sc.npcX + sc.npcS * 120, sc.npcX - sc.npcS * 60, Math.min(1, age / 150));
          drawPet(ctx, x, sc.y, 'cat', -sc.npcS, age * 0.3, '#111827', 1.2);
          if (age > 60 && age < 120) {
            ctx.font = `bold 18px ${FONT}`;
            ctx.fillStyle = '#fde047';
            ctx.textAlign = 'center';
            ctx.fillText('😾', x, sc.y - 34);
          }
        },
      });
    },
  },
};

// ====================================================================== DIANA
const INSULTS = ['Esse look não!', 'Nem foste convidado!', 'O bouquet é MEU!', 'Vai dançar, vai!', 'Que vergonha alheia!', 'Fora da pista!', 'Quem te deu convite?!', 'Isso é vestido ou pijama?', 'Sai da foto!', 'A noiva é que manda!'];
const MAID_DRESSES = ['#f9a8d4', '#c4b5fd', '#fda4af', '#a5f3fc', '#fde68a'];

export const diana = {
  id: 'diana', female: true, name: 'Diana', title: 'The Bride', color: '#f9a8d4', secret: true, partner: 'tiago',
  speed: 6.1, accel: 0.27, jump: 13, grav: 1, weight: 1.05, cdMul: 1,
  passive: 'Noiva de luta livre: agarra, atira e tem o noivo de prevenção.',
  moves: [
    ['X', 'Suplex Nupcial', 'agarra o rival e atira-o para trás'],
    ['Y', 'Dance move!', 'pirueta para a frente: dano e esquiva'],
    ['B', 'TIAGO!!!', 'o noivo aparece, bate e vai embora'],
    ['RB', 'BRIDESMAIDS ASSEMBLE', '10 damas de honor atacam e insultam'],
  ],
  ai: { range: 50, sp1: [60, 300], sp2: [0, 700] },

  onHitFx(f, t, x, y) {
    iconBurst(x, y, ['💐', '💍', '🌸'], 2, 18);
    flavor(x, y - 60, ['Sim, aceito!', 'Até que a morte…', 'Pede a minha mão!', '1… 2… 3!', 'Dia do sim!'], '#fbcfe8');
  },

  atk(f) {
    melee(f, {
      ox: 2, oy: -84, w: 56, h: 64, delay: 4, dur: 5, dmg: 11, kbx: 3, kby: 9, stun: 24,
      onHit: (e) => {
        e.x = clamp(f.x - f.facing * 54, 22, W - 22); // atira o rival por cima do ombro
        e.vx = -f.facing * 3;
        e.vy = -9;
        e.onGround = false;
        popText(e.x, e.y - 130, 'SUPLEX!', '#fbcfe8', 28);
        dust(e.x, f.y, 12, 4);
        addShake(6);
      },
    });
    playAnim(f, 'grab', 18);
    f.act = 16;
    setCooldown(f, 'atk', 32);
    sfx('whoosh');
  },
  sp1(f) {
    addFx(f, 'dance', 26);
    f.dash = {
      t: 24, vx: f.facing * 13, dmg: 9, kbx: 8, kby: 6, hit: new Set(),
      fx: (g) => { if (G.tick % 2 === 0) particle({ x: g.x + rnd(-20, 20), y: g.y - rnd(20, 90), vx: 0, vy: -0.6, color: pick(['#f9a8d4', '#fde047', '#f8fafc']), life: 20, size: 3 }); },
    };
    playAnim(f, 'spin', 24);
    f.act = 24;
    popText(f.x, f.y - 125, 'Dance move! 💃', '#fbcfe8', 20);
    setCooldown(f, 'sp1', 60);
    sfx('whoosh');
  },
  sp2(f) {
    const target = nearestEnemy(f);
    bubble(f.x, f.y - 120, 'TIAGO!!!', '#be185d', 55);
    playAnim(f, 'shout', 20);
    f.act = 10;
    setCooldown(f, 'sp2', 300);
    sfx('whistle');
    if (!target) return;
    let x = clamp(f.x - f.facing * 200, -40, W + 40);
    let y = f.y;
    let phase = 'run';
    let hold = 0;
    let s = Math.sign(target.x - x) || 1;
    G.effects.push({
      t: 260, max: 260,
      upd(e) {
        if (phase === 'run') {
          if (!isAlive(target)) { phase = 'leave'; return; }
          s = Math.sign(target.x - x) || s;
          x += s * 13;
          y += (target.y - y) * 0.2;
          if (Math.abs(target.x - x) < 46 && Math.abs(target.y - y) < 80) {
            phase = 'hit';
            hold = 26;
            damage(target, 12, f, s, 12, 8);
            bubble(x, y - 118, 'Ninguém toca na minha noiva!', '#0b0b12', 60);
            sfx('heavy');
          }
        } else if (phase === 'hit') {
          if (--hold <= 0) phase = 'leave';
        } else {
          s = x < W / 2 ? -1 : 1;
          x += s * 14;
          y += (GROUND - y) * 0.1;
          if (x < -80 || x > W + 80) e.done = true;
        }
      },
      draw(ctx, e) {
        const walk = (e.max - e.t) * 0.5;
        drawNpc(ctx, x, y, s, {
          tux: true, color: '#4ade80', hat: 'cap', capColor: '#166534', moving: phase !== 'hit', walk,
          armFront: phase === 'hit' ? 1.6 : undefined,
        });
        if (phase === 'hit') { ctx.font = '18px system-ui, "Segoe UI Emoji"'; ctx.textAlign = 'center'; ctx.fillText('🤵', x, y - 100); }
      },
    });
  },
  ult(f) {
    cutIn(f, 'BRIDESMAIDS ASSEMBLE!', '10 damas de honor. Zero paciência.');
    playAnim(f, 'shout', 50);
    f.act = 24;
    screenFlash('#f9a8d4', 0.35);
    sfx('cheer');
    const target = nearestEnemy(f);
    if (!target) return;
    const maids = Array.from({ length: 10 }, (_, i) => ({
      i, wait: i * 11, side: i % 2 ? 1 : -1, x: i % 2 ? W + 40 : -40, y: GROUND,
      dress: MAID_DRESSES[i % MAID_DRESSES.length], hair: i % 3 === 0 ? 'bun' : 'long', hairColor: pick(['#78350f', '#fde68a', '#1f2937', '#b45309']),
      phase: 'run', hold: 0, insult: INSULTS[i],
    }));
    G.effects.push({
      t: 420, max: 420,
      upd(e) {
        let active = 0;
        for (const m of maids) {
          if (m.phase === 'gone') continue;
          active++;
          if (m.wait > 0) { m.wait--; continue; }
          if (m.phase === 'run') {
            if (!isAlive(target)) { m.phase = 'leave'; continue; }
            const s = Math.sign(target.x - m.x) || 1;
            m.x += s * 11;
            m.y += (target.y - m.y) * 0.25;
            if (Math.abs(target.x - m.x) < 42) {
              m.phase = 'hit';
              m.hold = 16;
              damage(target, 3, f, s, 3, 3, { unblockable: true, isUlt: true });
              bubble(m.x, m.y - 110, m.insult, '#be185d', 50);
            }
          } else if (m.phase === 'hit') {
            if (--m.hold <= 0) m.phase = 'leave';
          } else {
            m.x += (m.x < W / 2 ? -1 : 1) * 12;
            m.y += (GROUND - m.y) * 0.1;
            if (m.x < -60 || m.x > W + 60) m.phase = 'gone';
          }
        }
        if (!active) e.done = true;
      },
      draw(ctx, e) {
        for (const m of maids) {
          if (m.phase === 'gone' || m.wait > 0) continue;
          const s = m.phase === 'leave' ? (m.x < W / 2 ? -1 : 1) : (Math.sign(target.x - m.x) || 1);
          drawNpc(ctx, m.x, m.y, s, {
            dress: m.dress, color: '#fce7f3', hair: m.hair, hairColor: m.hairColor, bouquet: true,
            moving: m.phase !== 'hit', walk: (e.max - e.t) * 0.5 + m.i, armFront: m.phase === 'hit' ? 2.2 : undefined,
          });
        }
      },
    });
  },

  setback: {
    title: 'a wedding planner ligou por causa dos guardanapos', pose: 'phone',
    start(f) {
      setbackScene(f, {
        lines: [[0, 'me', 'Estou? Sim, é a noiva.'], [60, 'me', 'Guardanapos SALMÃO?!'], [120, 'me', 'CORAL! Eu disse CORAL!']],
        upd(age, sc) { if (age % 30 === 0) iconBurst(sc.x + sc.s * 20, sc.y - 100, ['📞', '💢'], 1, 16); },
      });
    },
  },
};

// ====================================================================== DANIELA
const DANI_LAWS = ['Art. 483.º', 'CC', 'CPP', 'Lei 7/2009', 'Art. 1.º'];
export const daniela = {
  id: 'daniela', female: true, name: 'Daniela', title: 'The Judge', color: '#fbbf24', secret: true, partner: 'pires',
  speed: 4.7, accel: 0.22, jump: 12.4, grav: 1.05, weight: 1.35, cdMul: 1,
  passive: 'Secretária blindada: leva −30% de dano pela frente. Anda 20% mais devagar.',
  moves: [
    ['X', 'Atirar Leis', 'folhas de lei a curta distância'],
    ['Y', 'Muralha de Sebentas', 'parede de livros que trava rivais e projéteis'],
    ['B', 'Directa de Estudo', '3s: queima quem está muito perto e leva −50% de dano'],
    ['RB', 'JULGO-TE CULPADO', 'um polícia prende o rival: indefeso e leva +50%'],
  ],
  ai: { range: 150, sp1: [140, 520], sp2: [0, 110] },

  onHitFx(f, t, x, y) {
    iconBurst(x, y, ['📚', '⚖️'], 2, 18);
    flavor(x, y - 60, ['Art. 483.º!', 'Matéria de exame', 'Isto sai no teste', 'Jurisprudência!', 'Indeferido.'], '#fde68a');
  },

  atk(f) { // atira folhas de lei, só chegam a curta distância
    [-0.12, 0.1].forEach((a, i) => {
      projectile(f, {
        type: 'paper', label: pick(DANI_LAWS), x: f.x + f.facing * 40, y: f.y - 66 - i * 8,
        vx: f.facing * Math.cos(a) * 11, vy: Math.sin(a) * 11, r: 13, dmg: 5, kbx: 5, kby: 3, life: 17, spin: 0.3 * f.facing,
        trail: (p) => { if (Math.random() < 0.4) particle({ x: p.x, y: p.y, vx: 0, vy: 0.4, color: '#fde68a', life: 12, size: 2 }); },
        onEnd: (p) => { if (!p.hit.size) burst(p.x, p.y, '#f8fafc', 5, 2, 0.1); },
      });
    });
    playAnim(f, 'throw', 14);
    f.act = 10;
    setCooldown(f, 'atk', 26);
    sfx('paper');
  },
  sp1(f) {
    G.walls = G.walls.filter((w) => w.owner !== f);
    const x = clamp(f.x + f.facing * 95, 40, W - 40);
    G.walls.push({ owner: f, x, y: f.y, half: 16, h: 110, t: 240, max: 240 });
    dust(x, f.y, 14, 4);
    popText(x, f.y - 130, 'MURALHA DE SEBENTAS', '#fde68a', 18);
    playAnim(f, 'throw', 14);
    f.act = 12;
    setCooldown(f, 'sp1', 360);
    sfx('paper');
    sfx('heavy');
  },
  sp2(f) { // Directa de estudo: 3s a queimar quem está muito perto, com 50% de resistência
    const R = 88;
    addFx(f, 'study', 180);
    popText(f.x, f.y - 130, 'Directa de estudo 📖🔥', '#fde68a', 18);
    ring(f.x, f.y, '#f97316', R * 2, 20, 5);
    G.effects.push({
      t: 180, max: 180,
      upd(e) {
        if (f.dead || !has(f, 'study')) { e.done = true; return; }
        const age = e.max - e.t;
        if (age % 20 === 10) {
          for (const t of enemiesOf(f)) {
            if (Math.abs(t.x - f.x) < R + 18 && Math.abs(t.y - f.y) < 90) damage(t, 3, f, 0, 0, 0, { dot: true });
          }
        }
        if (G.tick % 2 === 0) {
          const a = Math.random() * Math.PI * 2;
          particle({ x: f.x + Math.cos(a) * R, y: f.y - 4 + Math.sin(a) * R * 0.22, vx: 0, vy: -rnd(1, 2.4), color: pick(['#f97316', '#fde047', '#ef4444']), life: 22, size: rnd(3, 6), g: -0.02 });
        }
      },
      draw(ctx, e) {
        ctx.globalAlpha = Math.min(1, e.t / 20) * (0.25 + 0.1 * Math.sin(G.tick * 0.4));
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.ellipse(f.x, f.y, R, R * 0.22, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = Math.min(1, e.t / 20);
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, R, R * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
      },
    });
    setCooldown(f, 'sp2', 480);
    sfx('paper');
    sfx('zap');
  },
  ult(f) {
    cutIn(f, 'JULGO-TE CULPADO!', 'Chamem a polícia.');
    playAnim(f, 'smash', 40);
    f.act = 20;
    stamp(W / 2, 250, 'JULGO-TE CULPADO!', '#ef4444', 90, 56);
    screenFlash('#ef4444', 0.25);
    sfx('gavel');
    sfx('siren');
    const target = nearestEnemy(f);
    if (!target) return;
    let x = target.x < W / 2 ? W + 40 : -40;
    let y = GROUND;
    let s = Math.sign(target.x - x) || 1;
    let phase = 'run';
    let hold = 0;
    G.effects.push({
      t: 480, max: 480,
      upd(e) {
        if (phase === 'run') {
          if (!isAlive(target)) { phase = 'leave'; return; }
          s = Math.sign(target.x - x) || s;
          x += s * 15;
          y += (target.y - y) * 0.25;
          if (Math.abs(target.x - x) < 50) {
            phase = 'hold';
            hold = 210;
            addFx(target, 'arrested', 210);
            target.stun = Math.max(target.stun, 210);
            target.dash = null;
            target.act = 0;
            target.blocking = false;
            target.vx = 0;
            bubble(x, y - 118, 'Está detido!', '#1e3a8a', 70);
            stamp(target.x, target.y - 150, 'DETIDO', '#3b82f6', 80, 38);
            sfx('siren');
          }
        } else if (phase === 'hold') {
          if (!isAlive(target) || --hold <= 0) phase = 'leave';
          else { x = target.x - s * 40; y = target.y; }
        } else {
          s = x < W / 2 ? -1 : 1;
          x += s * 12;
          y += (GROUND - y) * 0.1;
          if (x < -80 || x > W + 80) e.done = true;
        }
      },
      draw(ctx, e) {
        drawNpc(ctx, x, y, s, {
          uniform: '#1e3a8a', color: '#bfdbfe', hat: 'police', moving: phase !== 'hold', walk: (e.max - e.t) * 0.5,
          handcuffs: phase === 'hold', armFront: phase === 'hold' ? 1.5 : undefined,
        });
      },
    });
  },

  setback: {
    title: 'adormeceu em cima dos livros', pose: 'sleep',
    start(f) {
      setbackScene(f, {
        lines: [[0, 'me', 'Só 5 minutinhos…'], [150, 'me', 'Hã?! Já é o exame?!']],
        upd(age, sc) { if (age < 145 && age % 22 === 0) popText(sc.x + sc.s * 10 + rnd(-6, 6), sc.y - 95, pick(['Z', 'z', 'Zz']), '#e0e7ff', 18); },
      });
    },
  },
};

// ====================================================================== LA MYSTERIA (a namorada do Fabian; id interno 'unknown')
const REVEALS = ['…a prancha de surf 🏄', '…uma IA 🤖', '…o próprio Mar 🌊', '…segredo de Estado 🤫', '…ainda ninguém sabe!', '…um match do Tinder 📱', '…a mãe dele 😬', '…tu! Sim, TU 🫵'];

export const unknown = {
  id: 'unknown', female: true, name: 'La Mysteria', title: 'Who could it be?', color: '#f472b6', secret: true, partner: 'fabian',
  speed: 6.3, accel: 0.3, jump: 13.4, grav: 1, weight: 0.95, cdMul: 1,
  passive: 'Identidade secreta: o aspeto muda a toda a hora. Ninguém sabe quem é.',
  moves: [
    ['X', 'Milf Strike!', 'malada com a carteira'],
    ['Y', 'Petra Slide', 'desliza numa prancha de surf e atira ao ar'],
    ['B', 'Quem sou eu?', 'desaparece e aparece nas costas do rival'],
    ['RB', 'A REVELAÇÃO', 'finalmente sabemos quem é… ou não'],
  ],
  ai: { range: 60, sp1: [80, 320], sp2: [220, 900] },

  onHitFx(f, t, x, y) {
    iconBurst(x, y, ['💋', '❓', '👜'], 2, 18);
    flavor(x, y - 60, ['Quem sou eu? 😏', 'O Fabian que o diga', 'Adivinha!', 'Sem spoilers', '???'], '#fbcfe8');
  },

  atk(f) {
    melee(f, { ox: 4, oy: -72, w: 66, h: 46, delay: 4, dur: 6, dmg: 10, kbx: 9, kby: 5 });
    slash(f, { ox: 18, oy: -60, r: 42, a0: -2.0, a1: 0.9, width: 9, color: '#f472b6', dur: 12 });
    playAnim(f, 'swipe', 14);
    f.act = 12;
    setCooldown(f, 'atk', 30);
    if (Math.random() < 0.5) popText(f.x + f.facing * 40, f.y - 120, 'MILF STRIKE!', '#f472b6', 20);
    sfx('whoosh');
  },
  sp1(f) {
    f.dash = {
      t: 22, vx: f.facing * 15, dmg: 9, kbx: 6, kby: 12, stun: 20, hit: new Set(),
      fx: (g) => particle({
        x: g.x - g.facing * rnd(10, 40), y: g.y - rnd(0, 20), vx: -g.facing * rnd(1, 3), vy: -rnd(1, 4),
        color: Math.random() < 0.5 ? '#22d3ee' : '#e0f2fe', life: 25, size: rnd(2, 5), g: 0.2,
      }),
    };
    playAnim(f, 'slide', 22);
    f.act = 22;
    popText(f.x, f.y - 120, 'PETRA SLIDE! 🏄‍♀️', '#f472b6', 22);
    setCooldown(f, 'sp1', 60);
    sfx('splash');
  },
  sp2(f) {
    addFx(f, 'vanish', 40);
    f.act = 40;
    f.vx = 0;
    poof(f.x, f.y - 50, '#fbcfe8', 22);
    popText(f.x, f.y - 120, 'Quem sou eu?', '#fbcfe8', 20);
    sfx('poof');
    G.effects.push({
      t: 40, max: 40,
      upd(e) {
        if (e.t !== 1 || f.dead) return;
        const t = nearestEnemy(f);
        if (t) {
          f.x = clamp(t.x - t.facing * 64, 22, W - 22);
          f.y = Math.min(t.y, GROUND);
          f.vy = 0;
          f.facing = Math.sign(t.x - f.x) || f.facing;
        }
        f.fx.vanish = 0;
        f.act = 0;
        poof(f.x, f.y - 50, '#f472b6', 22);
        popText(f.x, f.y - 120, 'Surpresa! 😘', '#f472b6', 20);
        sfx('poof');
      },
    });
    setCooldown(f, 'sp2', 300);
  },
  ult(f) {
    cutIn(f, 'A REVELAÇÃO', 'A namorada do Fabian é…');
    playAnim(f, 'shout', 80);
    f.act = 72;
    sfx('drum');
    G.effects.push({
      t: 150, max: 150,
      upd(e) {
        const age = e.max - e.t;
        if (age < 70 && age % 8 === 0) sfx('drum');
        if (age === 70) {
          const who = pick(REVEALS);
          stamp(W / 2, 260, who, '#f472b6', 90, 46);
          banner('A namorada do Fabian é…', '#f472b6', who, 100, 40);
          screenFlash('#f472b6', 0.5);
          addShake(10);
          sfx('cheer');
          for (const t of enemiesOf(f)) {
            if (damage(t, 26, f, Math.sign(t.x - f.x) || f.facing, 10, 10, { unblockable: true, isUlt: true, stun: 60 })) {
              addFx(t, 'charmed', 150);
              popText(t.x, t.y - 140, 'CHOQUE! 😱', '#fbcfe8', 26);
            }
          }
        }
      },
      draw(ctx, e) {
        const age = e.max - e.t;
        if (age >= 80) return;
        const a = age < 70 ? Math.min(1, age / 10) * 0.7 : 0.7 * (1 - (age - 70) / 10);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        ctx.ellipse(f.x, f.y - 50, 90, 130, 0, 0, Math.PI * 2);
        ctx.fill('evenodd');
        ctx.globalAlpha = 1;
        ctx.font = `bold 26px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fbcfe8';
        if (age < 70) ctx.fillText(`🥁 ${'.'.repeat(1 + ((age >> 3) % 3))}`, W / 2, 120);
      },
    });
  },

  setback: {
    title: 'o Fabian não pára de mandar mensagens', pose: 'phone',
    start(f) {
      setbackScene(f, {
        lines: [[0, 'me', 'Ai, é o Fabian outra vez…'], [60, 'me', '"És a minha onda perfeita" 🙄'], [125, 'me', 'Visto às 14:02.']],
        upd(age, sc) { if (age % 24 === 0) { iconBurst(sc.x + sc.s * 18, sc.y - 96, ['💬', '🏄', '❤️'], 1, 16); sfx('heart'); } },
      });
    },
  },
};

// Pela mesma ordem dos namorados (cada uma fica por baixo do seu no menu):
// Pedro–Patricia, Filipe–Lara, Fabian–La Mysteria, Pires–Daniela, Tiago–Diana
export const SECRET_CHARACTERS = [patricia, lara, unknown, daniela, diana];
