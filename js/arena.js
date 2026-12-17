// Modo sexismo (opcional, liga-se no menu): mesa com comida na plataforma de cima, banca com loiça,
// máquina de lavar à esquerda e casa de banho à direita. Interage-se com a tecla M.
//
// - Comer cura (o brownie tem 50% de estar "batizado" e atordoa). Depois fica loiça por lavar.
// - As personagens femininas levam −50% de dano provocado enquanto houver loiça por lavar,
//   roupa por lavar ou enquanto estiverem com o período.
// - De 10 em 10 segundos, cada personagem feminina tem 50% de chance de um contratempo:
//   "Vai lavar a roupa, mulher!" ou "Período" (deixa poças de sangue até ir à casa de banho).
// - Neste modo os homens não têm contratempos nem o debuff de casal.

import { G } from './state.js';
import { W, GROUND, PLATFORMS, FONT, IMPACT, secs, rnd, pick } from './config.js';
import { sfx } from './audio.js';
import { popText, banner, burst, particle, iconBurst } from './fx.js';
import { addFx, has, playAnim } from './combat.js';

const TOP = PLATFORMS.reduce((a, p) => (p.y < a.y ? p : a));
export const SPOTS = {
  table: { x: TOP.x + 48, y: TOP.y },
  sink: { x: TOP.x + 236, y: TOP.y },
  machine: { x: 56, y: GROUND },
  laundry: { x: 120, y: GROUND },
  wc: { x: W - 50, y: GROUND },
};
const REACH = 62;

export const FOODS = [
  { name: 'Tosta mista sem fiambre', icon: '🥪', heal: 15 },
  { name: 'Bolo de manteiga', icon: '🍰', heal: 20 },
  { name: 'Brownie', icon: '🍫', heal: 20, drugged: 0.5 },
  { name: 'Arroz com feijão', icon: '🍚', heal: 20 },
  { name: 'Massa com feijão e ketchup (Filipe Special)', icon: '🍝', heal: 12, special: { filipe: 35 } },
  { name: 'Laranja sem glúten', icon: '🍊', heal: 10 },
  { name: 'Sandes de talos de couve com azeite e sementes', icon: '🥬', heal: 15 },
];

export const isFemale = (f) => !!f.def.female;
const on = () => G.arena && G.arena.on;

/** Começo da luta. */
export function setupArena() {
  if (!G.setup.sexism) { G.arena = null; return; }
  G.arena = {
    on: true,
    food: pick(FOODS),
    foodT: 0,          // passos até vir comida nova
    dishes: 0,         // loiça suja na banca
    laundry: null,     // { by } roupa por lavar ao lado da máquina
    machineT: 0,       // máquina a trabalhar
    wcT: 0,            // casa de banho ocupada
    blood: [],         // poças { x, y, r }
  };
  for (const f of G.fighters) {
    f.setbackAt = Infinity; // os contratempos normais não contam neste modo
    f.sexT = secs(10);
    f.bleeding = false;
  }
  banner('MODO SEXISMO', '#f472b6', 'M para comer, lavar a loiça, lavar a roupa ou ir à casa de banho', 150, 52);
}

/** Razões do debuff de dano de uma personagem feminina (lista vazia = sem debuff). */
export function sexismReasons(f) {
  if (!on() || !isFemale(f)) return [];
  const r = [];
  if (G.arena.dishes > 0) r.push('loiça por lavar');
  if (G.arena.laundry) r.push('roupa por lavar');
  if (f.bleeding) r.push('período');
  return r;
}

// ---------------------------------------------------------------- todos os passos
export function updateArena() {
  if (!on()) return;
  const A = G.arena;
  if (!A.food && --A.foodT <= 0) {
    A.food = pick(FOODS);
    popText(SPOTS.table.x, SPOTS.table.y - 90, 'Comida na mesa! 🍽️', '#fde68a', 18);
  }
  if (A.machineT > 0) A.machineT--;
  if (A.wcT > 0) A.wcT--;

  for (const f of G.fighters) {
    if (f.dead || f.out || f.sexT === undefined) continue;
    // Contratempos das personagens femininas: de 10 em 10 s, 50% de chance
    if (isFemale(f) && --f.sexT <= 0) {
      f.sexT = secs(10);
      const options = [];
      if (!A.laundry) options.push('laundry');
      if (!f.bleeding) options.push('period');
      if (options.length && Math.random() < 0.5) startChoreSetback(f, pick(options));
    }
    // Poças de sangue enquanto está com o período
    if (f.bleeding && f.onGround && G.tick % 22 === 0) {
      A.blood.push({ x: f.x + rnd(-8, 8), y: f.y, r: rnd(7, 13) });
      if (A.blood.length > 60) A.blood.shift();
    }
  }
}

function startChoreSetback(f, kind) {
  if (kind === 'laundry') {
    G.arena.laundry = { by: f };
    banner('VAI LAVAR A ROUPA, MULHER! 🧺', '#f472b6', `${f.def.name}: a roupa suja está ao lado da máquina (M para lavar)`, 140, 46);
    iconBurst(SPOTS.laundry.x, SPOTS.laundry.y - 30, ['👕', '👖', '🧦'], 4, 20);
  } else {
    f.bleeding = true;
    banner('PERÍODO 🩸', '#ef4444', `${f.def.name}: tem de ir à casa de banho (M) para parar`, 140, 50);
  }
  sfx('oops');
}

// ---------------------------------------------------------------- tecla M
const near = (f, spot) => Math.abs(f.x - spot.x) < REACH && Math.abs(f.y - spot.y) < 30;

/** O que há para fazer perto deste lutador (para o CPU e para a tecla M). */
export function interact(f) {
  if (!on()) { popText(f.x, f.y - 120, 'M só faz algo no Modo sexismo', '#94a3b8', 13); return false; }
  const A = G.arena;

  if (near(f, SPOTS.wc) && f.bleeding) {
    f.bleeding = false;
    A.blood = [];
    A.wcT = 60;
    chore(f, 'still', 50);
    popText(f.x, f.y - 130, 'Arena limpinha ✨', '#bbf7d0', 20);
    sfx('splash');
    return true;
  }
  if (near(f, SPOTS.machine) || near(f, SPOTS.laundry)) {
    if (A.laundry) {
      A.laundry = null;
      A.machineT = secs(5);
      chore(f, 'crouch', 50);
      popText(f.x, f.y - 130, 'Roupa a lavar 🧺', '#bae6fd', 20);
      sfx('water');
      return true;
    }
  }
  if (near(f, SPOTS.sink) && A.dishes > 0) {
    A.dishes = 0;
    chore(f, 'repair', 50);
    popText(f.x, f.y - 130, 'Loiça lavada ✨', '#bae6fd', 20);
    for (let i = 0; i < 10; i++) particle({ x: SPOTS.sink.x + rnd(-20, 20), y: SPOTS.sink.y - 40, vx: rnd(-1.5, 1.5), vy: -rnd(1, 3), color: '#e0f2fe', life: 25, size: rnd(3, 6), g: 0.1 });
    sfx('splash');
    return true;
  }
  if (near(f, SPOTS.table)) {
    if (!A.food) { popText(f.x, f.y - 120, 'Ainda não há comida…', '#94a3b8', 14); return false; }
    eat(f, A.food);
    A.food = null;
    A.foodT = secs(8);
    A.dishes = 1;
    return true;
  }
  popText(f.x, f.y - 120, 'Nada para fazer aqui', '#94a3b8', 13);
  return false;
}

function chore(f, pose, frames) {
  f.chorePose = pose;
  addFx(f, 'chore', frames);
  f.vx = 0;
  f.dash = null;
  playAnim(f, 'busy', frames);
}

function eat(f, food) {
  chore(f, 'eat', 40);
  sfx('chomp');
  if (food.drugged && Math.random() < food.drugged) {
    f.stun = Math.max(f.stun, 150);
    popText(f.x, f.y - 140, 'Brownie batizado 😵‍💫', '#c4b5fd', 22);
    burst(f.x, f.y - 60, '#86efac', 16, 4);
    return;
  }
  const heal = (food.special && food.special[f.def.id]) || food.heal;
  f.hp = Math.min(100, f.hp + heal);
  popText(f.x, f.y - 140, `${food.icon} +${heal}`, '#86efac', 24);
  if (food.special && food.special[f.def.id]) popText(f.x, f.y - 165, 'O verdadeiro Filipe Special!', '#fdba74', 16);
}

// ---------------------------------------------------------------- desenho (atrás dos lutadores)
function label(ctx, s, x, y, size, color) {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.85)';
  ctx.lineWidth = 4;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** Divide um nome comprido em 2 linhas. */
function twoLines(s, max = 22) {
  if (s.length <= max) return [s];
  const words = s.split(' ');
  let a = '';
  while (words.length && (a + ' ' + words[0]).trim().length <= Math.max(max, s.length / 2)) a = (a + ' ' + words.shift()).trim();
  return [a, words.join(' ')];
}

export function drawArenaProps(ctx) {
  if (!on()) return;
  const A = G.arena;
  const blink = (G.tick >> 4) % 2;
  ctx.save();

  // Poças de sangue
  for (const b of A.blood) {
    ctx.fillStyle = 'rgba(153,27,27,.9)';
    ctx.beginPath(); ctx.ellipse(b.x, b.y - 1, b.r, b.r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(239,68,68,.6)';
    ctx.beginPath(); ctx.ellipse(b.x - b.r * 0.3, b.y - 2, b.r * 0.35, b.r * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Mesa com comida
  const t = SPOTS.table;
  ctx.fillStyle = '#7c4a1e';
  ctx.fillRect(t.x - 42, t.y - 36, 84, 7);
  ctx.fillStyle = '#5b3412';
  ctx.fillRect(t.x - 38, t.y - 29, 5, 29);
  ctx.fillRect(t.x + 33, t.y - 29, 5, 29);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.ellipse(t.x, t.y - 38, 20, 4, 0, 0, Math.PI * 2); ctx.fill();
  if (A.food) {
    ctx.font = '26px system-ui, "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(A.food.icon, t.x, t.y - 42 + Math.sin(G.tick * 0.1) * 2);
    const lines = twoLines(A.food.name);
    lines.forEach((l, i) => label(ctx, l, t.x, t.y - 78 - (lines.length - 1 - i) * 15, 13, '#fde68a'));
  } else {
    label(ctx, `comida nova em ${Math.ceil(A.foodT / secs(1))}s`, t.x, t.y - 78, 11, '#94a3b8');
  }

  // Banca com loiça
  const s = SPOTS.sink;
  ctx.fillStyle = '#64748b';
  ctx.fillRect(s.x - 34, s.y - 34, 68, 34);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(s.x - 38, s.y - 38, 76, 6);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(s.x + 22, s.y - 38); ctx.lineTo(s.x + 22, s.y - 54); ctx.lineTo(s.x + 10, s.y - 54); ctx.stroke(); // torneira
  const plates = 3 + A.dishes * 3;
  for (let i = 0; i < plates; i++) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.ellipse(s.x - 12 + (i % 2) * 3, s.y - 41 - i * 3, 15, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    if (A.dishes && i % 2) { ctx.fillStyle = '#92400e'; ctx.fillRect(s.x - 16 + i, s.y - 43 - i * 3, 6, 2); }
  }
  if (A.dishes) {
    for (let i = 0; i < 3; i++) { // moscas
      const a = G.tick * 0.25 + i * 2;
      ctx.fillStyle = '#0b0b12';
      ctx.fillRect(s.x - 10 + Math.cos(a) * 16, s.y - 62 + Math.sin(a * 1.3) * 6, 2.5, 2.5);
    }
    label(ctx, '🧽 LOIÇA POR LAVAR', s.x, s.y - 66, 13, blink ? '#fca5a5' : '#fde68a');
  }

  // Máquina de lavar
  const m = SPOTS.machine;
  ctx.fillStyle = '#e5e7eb';
  ctx.beginPath(); ctx.roundRect(m.x - 34, m.y - 80, 68, 80, 6); ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(m.x - 34, m.y - 80, 68, 14);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(m.x + 18, m.y - 75, 6, 4);
  ctx.fillStyle = '#1e3a8a';
  ctx.beginPath(); ctx.arc(m.x, m.y - 36, 21, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.stroke();
  if (A.machineT > 0) { // roupa às voltas
    ['#f472b6', '#facc15', '#60a5fa', '#f8fafc'].forEach((c, i) => {
      const a = G.tick * 0.3 + i * 1.57;
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(m.x + Math.cos(a) * 10, m.y - 36 + Math.sin(a) * 10, 5, 0, Math.PI * 2); ctx.fill();
    });
  } else {
    ctx.fillStyle = 'rgba(147,197,253,.35)';
    ctx.beginPath(); ctx.arc(m.x - 6, m.y - 42, 7, 0, Math.PI * 2); ctx.fill();
  }

  // Roupa por lavar
  if (A.laundry) {
    const l = SPOTS.laundry;
    ['#f472b6', '#60a5fa', '#facc15', '#a3e635', '#f8fafc', '#c084fc'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(l.x - 18 + (i % 3) * 18, l.y - 8 - (i >> 1) * 8, 14, 8, (i - 2) * 0.3, 0, Math.PI * 2); ctx.fill();
    });
    label(ctx, '🧺 ROUPA POR LAVAR', l.x + 10, l.y - 100, 13, blink ? '#fca5a5' : '#fde68a');
  }

  // Casa de banho
  const w = SPOTS.wc;
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(w.x - 30, w.y - 104, 60, 104);
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 3;
  ctx.strokeRect(w.x - 30, w.y - 104, 60, 104);
  ctx.fillStyle = '#fde047';
  ctx.beginPath(); ctx.arc(w.x - 18, w.y - 50, 3, 0, Math.PI * 2); ctx.fill(); // puxador
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(w.x - 20, w.y - 96, 40, 20);
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1e3a8a';
  ctx.fillText(A.wcT > 0 ? 'OCUP.' : 'WC 🚻', w.x, w.y - 81);
  if (G.fighters.some((f) => f.bleeding && !f.dead)) label(ctx, '🩸 M aqui para parar', w.x - 30, w.y - 112, 12, blink ? '#fca5a5' : '#fde68a');

  ctx.restore();
}
