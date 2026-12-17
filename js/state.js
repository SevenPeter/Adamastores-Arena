// Estado partilhado do jogo. Um único objeto mutável que todos os módulos importam.

const SECRET_KEY = 'adamastores.secret';
const SEXISM_KEY = 'adamastores.sexism';
let savedSecret = false;
let savedSexism = false;
try {
  savedSecret = localStorage.getItem(SECRET_KEY) === '1';
  savedSexism = localStorage.getItem(SEXISM_KEY) === '1';
} catch (e) { /* sem localStorage */ }

export const G = {
  tick: 0,
  scene: 'title', // title | controls | select | fight | end
  mode: '1p',     // 1p (vs CPU) | training (vs boneco)

  // Combate
  fighters: [],
  hitboxes: [],
  projectiles: [],
  effects: [],
  particles: [],
  texts: [],
  banners: [],
  walls: [],      // muralhas de livros da Daniela
  arena: null,    // Modo sexismo: mesa, loiça, máquina, casa de banho (ver arena.js)
  fightTime: 0,   // frames desde o início da luta

  // Efeitos de ecrã
  shake: 0,
  flash: null,   // { color, alpha }
  hitstop: 0,    // frames de "congelamento" após golpes
  cutIn: null,   // apresentação de ultimate em curso

  paused: false,
  endTimer: 0,
  winner: null,

  /** Escolhas do ecrã de seleção (sobrevivem à revanche). Lado 0 = jogador, lado 1 = CPU/boneco. */
  setup: {
    sides: [
      { ci: 0, ready: false },
      { ci: 1, ready: false },
    ],
    cpuLevel: 1, // 0 fácil, 1 normal, 2 difícil
    secret: savedSecret, // personagens secretas desbloqueadas?
    sexism: savedSexism, // Modo sexismo ligado?
  },
};

export function setSecret(on) {
  G.setup.secret = on;
  try { localStorage.setItem(SECRET_KEY, on ? '1' : '0'); } catch (e) { /* ignora */ }
}

export function setSexism(on) {
  G.setup.sexism = on;
  try { localStorage.setItem(SEXISM_KEY, on ? '1' : '0'); } catch (e) { /* ignora */ }
}

/** Limpa tudo o que pertence a uma luta. */
export function resetWorld() {
  G.fighters = [];
  G.hitboxes = [];
  G.projectiles = [];
  G.effects = [];
  G.particles = [];
  G.texts = [];
  G.banners = [];
  G.walls = [];
  G.arena = null;
  G.fightTime = 0;
  G.shake = 0;
  G.flash = null;
  G.hitstop = 0;
  G.cutIn = null;
  G.paused = false;
  G.endTimer = 0;
  G.winner = null;
}
