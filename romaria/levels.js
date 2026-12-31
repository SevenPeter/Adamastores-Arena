// Os níveis (salas, portas, monstros, arenas) e a sua transformação em geometria e luz.
//
// Um nível é uma grelha escavada por salas. Cada sala diz como é no mundo gótico (paredes, chão, teto, altura)
// e o que é na realidade (fachadas, passeio, céu). As duas malhas partilham a mesma grelha, casa a casa.
// Coordenadas: x para a direita e z para baixo no mapa (o Romeiro começa em baixo e sobe).

((R) => {
  'use strict';
  const { clamp, hash } = R;

  const SOLID = 0; const OPEN = 1; const DOOR = 2; const COLUMN = 3; const SEAL = 4;
  Object.assign(R, { SOLID, OPEN, DOOR, COLUMN, SEAL });
  const DOOR_H = 1.5;

  // Temas das salas: ciclos de texturas ao longo das paredes
  const THEME = {
    nave: ['nave', 'vitral', 'nave', 'nicho'],
    claustro: ['nave', 'nicho', 'nave', 'nave'],
    talha: ['talha', 'talha', 'nicho'],
    coro: ['talha', 'vitral', 'talha', 'nicho'],
    ossos: ['ossos'], cripta: ['cripta'], carne: ['carne'], osscrip: ['ossos', 'cripta', 'ossos'], podre: ['carne', 'ossos', 'carne'],
    muro: ['muro'], calvario: ['muro', 'muro', 'ossos'],
    // realidade
    rua: ['predio', 'cafe', 'azul', 'farmacia', 'garagem', 'padaria'], rua2: ['azul', 'predio', 'padaria', 'predio'], patio: ['predio', 'azul', 'garagem'],
    metro: ['metro', 'cartaz', 'metro', 'metro'], jardim: ['muro', 'muro', 'predio', 'azul'], praca: ['predio', 'azul', 'cafe', 'predio', 'farmacia', 'azul', 'padaria'],
  };

  /*
   * rooms: [x, z, w, h, opções]. H = altura das paredes, vault = quanto sobe a abóbada, sky = sem teto, amb = luz ambiente.
   * things: [tipo, x, z] · foes: [tipo, x, z] (olham para sul até darem por ti) · doors: [x, z, 'D' | 'R' | 'G']
   * arena: ao pisar trigger fecham-se os selos e entram as vagas; no fim abre-se tudo.
   */
  const LEVELS = [
    {
      name: 'A Nave', sub: 'onde ninguém rezou por ti', size: [33, 41], start: [15.5, 37.6, Math.PI], fog: [0.032, [0.055, 0.02, 0.028]], music: 0,
      rooms: [
        [12, 34, 7, 5, { H: 1.5, th: 'claustro', fl: 'f_campas', ce: 'c_abobada', real: 'rua2', rf: 'f_calcada' }],
        [9, 16, 13, 17, { H: 3, vault: 1.15, th: 'nave', fl: 'f_marmore', ce: 'c_abobada', real: 'rua', rf: 'f_calcada' }],
        [2, 18, 6, 12, { H: 3, vault: 0.8, th: 'talha', fl: 'f_marmore', ce: 'c_abobada', real: 'patio', rf: 'f_asfalto' }],
        [23, 17, 8, 15, { H: 3, sky: 1, th: 'claustro', fl: 'f_campas', real: 'rua2', rf: 'f_calcada', amb: [0.42, 0.24, 0.24] }],
        [10, 4, 11, 10, { H: 3, vault: 1.4, th: 'coro', fl: 'f_marmore', ce: 'c_abobada', real: 'praca', rf: 'f_calcada' }],
        [15, 14, 1, 1, { H: 1.5, th: 'claustro', fl: 'f_marmore', ce: 'c_abobada', real: 'rua2', rf: 'f_calcada' }],
        [14, 1, 3, 2, { H: 1.5, th: 'ossos', fl: 'f_campas', ce: 'c_osso', real: 'rua2', rf: 'f_calcada' }],
      ],
      columns: [[12, 18], [18, 18], [12, 21], [18, 21], [12, 24], [18, 24], [12, 27], [18, 27], [12, 30], [18, 30], [25, 20], [28, 20], [25, 24], [28, 24], [25, 28], [28, 28], [12, 6], [18, 6], [12, 11], [18, 11]],
      doors: [[15, 33, 'D'], [8, 24, 'D'], [22, 24, 'D'], [15, 15, 'R']],
      seals: [[15, 14, 'arena'], [15, 3, 'exit']],
      things: [
        ['candles', 12.5, 34.5], ['candles', 18.5, 34.5], ['statue', 12.6, 38.4], ['statue', 18.4, 38.4], ['shells', 17.5, 36.5],
        ['pew', 14.3, 20.5], ['pew', 16.7, 20.5], ['pew', 14.3, 22.5], ['pew', 16.7, 22.5], ['pew', 14.3, 26.5], ['pew', 16.7, 26.5], ['pew', 14.3, 28.5], ['pew', 16.7, 28.5],
        ['candles', 9.5, 18], ['candles', 21.5, 18], ['candles', 9.5, 27.2], ['candles', 21.5, 27.2], ['candles', 13.5, 16.5], ['candles', 17.5, 16.5], ['candles', 9.6, 32.4], ['candles', 21.4, 32.4],
        ['cage', 15.5, 24.5], ['cage', 10.5, 20.5], ['cage', 20.5, 29.5], ['vial', 9.6, 30.5], ['vial', 21.4, 21.5], ['shells', 20.5, 31.5], ['bones', 9.8, 23],
        ['altar', 5, 19], ['candles', 2.6, 20.5], ['candles', 7.4, 20.5], ['candles', 2.6, 28.5], ['candles', 7.4, 28.5], ['bacamarte', 5, 21.2], ['shells', 3.5, 24.5], ['shells', 6.5, 26.5], ['vial', 3, 29.2], ['cage', 5, 25.5],
        ['statue', 23.6, 17.7], ['statue', 30.4, 17.7], ['statue', 23.6, 31.3], ['statue', 30.4, 31.3], ['tomb', 27, 22.5], ['tomb', 27, 26.5], ['impaled', 24.2, 26], ['impaled', 30, 22.5], ['keyr', 27, 18.2], ['vial', 30.3, 27.5], ['heart', 23.7, 29.4], ['bones', 30, 30], ['candles', 25.9, 18], ['candles', 28.1, 18], ['shells', 27, 30.6],
        ['altar', 15.5, 4.8], ['candles', 10.6, 4.6], ['candles', 20.4, 4.6], ['candles', 10.6, 13.4], ['candles', 20.4, 13.4], ['candles', 10.6, 9], ['candles', 20.4, 9], ['habit', 13, 5], ['vial', 18, 5], ['shells', 11, 8], ['shells', 20, 8], ['vial', 20.2, 12.4], ['cage', 13, 8.5], ['cage', 18, 8.5],
      ],
      foes: [
        ['flagelante', 14, 30.5], ['flagelante', 17.4, 24.5], ['flagelante', 13.4, 18.5], ['cirio', 15.5, 17.2], ['flagelante', 10.5, 25.5],
        ['flagelante', 4, 22.5], ['cirio', 6, 28], ['flagelante', 3.4, 27.5],
        ['carpideira', 27, 20.2], ['flagelante', 24, 23], ['flagelante', 30, 25], ['carpideira', 26.5, 30], ['martir', 24, 20],
      ],
      arena: { trigger: [10, 4, 11, 9], waves: [[['flagelante', 11.5, 5.5], ['flagelante', 19.5, 5.5], ['cirio', 15.5, 6.6]], [['martir', 11, 13], ['martir', 20, 13], ['carpideira', 13.5, 7], ['carpideira', 17.5, 7]], [['carrasco', 15.5, 7], ['flagelante', 11, 10], ['flagelante', 20, 10]]] },
      exit: [15.5, 1.7],
    },
    {
      name: 'Os Ossos', sub: 'nós que aqui estamos por ti esperamos', size: [34, 37], start: [5.5, 32.6, Math.PI], fog: [0.05, [0.04, 0.016, 0.02]], music: 1,
      rooms: [
        [3, 29, 5, 5, { H: 2, th: 'ossos', fl: 'f_campas', ce: 'c_osso', real: 'metro', rf: 'f_metro', rc: 1 }],
        [5, 22, 2, 7, { H: 1.5, th: 'cripta', fl: 'f_terra', ce: 'c_osso', real: 'metro', rf: 'f_metro', rc: 1 }],
        [2, 14, 11, 8, { H: 2.4, vault: 0.6, th: 'osscrip', fl: 'f_campas', ce: 'c_osso', real: 'metro', rf: 'f_metro', rc: 1 }],
        [14, 16, 4, 3, { H: 1.5, th: 'cripta', fl: 'f_terra', ce: 'c_osso', real: 'metro', rf: 'f_metro', rc: 1 }],
        [18, 10, 13, 12, { H: 3, th: 'podre', fl: 'f_terra', ce: 'c_carne', real: 'metro', rf: 'f_metro', rc: 1, amb: [0.36, 0.22, 0.21] }],
        [20, 22, 2, 5, { H: 1.5, th: 'carne', fl: 'f_terra', ce: 'c_carne', real: 'metro', rf: 'f_metro', rc: 1 }],
        [16, 27, 14, 8, { H: 2, vault: 0.6, th: 'cripta', fl: 'f_campas', ce: 'c_osso', real: 'metro', rf: 'f_metro', rc: 1 }],
        [23, 4, 4, 5, { H: 2, th: 'ossos', fl: 'f_campas', ce: 'c_osso', real: 'metro', rf: 'f_metro', rc: 1 }],
        [8, 2, 14, 7, { H: 3, vault: 0.9, th: 'osscrip', fl: 'f_campas', ce: 'c_carne', real: 'metro', rf: 'f_metro', rc: 1, amb: [0.3, 0.2, 0.2] }],
        [22, 6, 1, 1, { H: 1.5, th: 'ossos', fl: 'f_campas', ce: 'c_osso', real: 'metro', rf: 'f_metro', rc: 1 }],
        [4, 4, 3, 3, { H: 1.5, th: 'carne', fl: 'f_terra', ce: 'c_carne', real: 'metro', rf: 'f_metro', rc: 1 }],
      ],
      columns: [[5, 17], [9, 17], [5, 19], [9, 19], [21, 13], [27, 13], [21, 18], [27, 18], [19, 30], [23, 30], [27, 30], [12, 4], [17, 4], [12, 7], [17, 7]],
      doors: [[13, 17, 'D'], [24, 9, 'G']],
      seals: [[22, 6, 'arena'], [7, 5, 'exit']],
      things: [
        ['candles', 3.5, 29.5], ['candles', 7.4, 33.4], ['bones', 7.2, 30], ['shells', 3.6, 33.2], ['vial', 7.3, 31.6], ['candles', 5.4, 25.2], ['bones', 6.6, 23.4],
        ['candles', 2.6, 14.6], ['candles', 12.4, 14.6], ['candles', 2.6, 21.4], ['candles', 7.5, 14.6], ['tomb', 7.5, 18], ['bones', 12, 21], ['bones', 3, 18], ['vial', 12.3, 20], ['shells', 3, 16], ['candles', 12.4, 18.9],
        ['candles', 15.9, 16.4], ['bones', 14.6, 18.5],
        ['orgao', 24.5, 15.5], ['pipes', 19, 11], ['pipes', 30, 11], ['pipes', 30, 21], ['heart', 19, 20.8], ['impaled', 22.6, 11.5], ['impaled', 26.4, 11.5], ['impaled', 19.4, 16], ['impaled', 29.8, 16], ['cage', 24.5, 18.5], ['candles', 18.6, 10.6], ['candles', 30.4, 10.6], ['candles', 30.4, 19.4], ['candles', 23.4, 21.4], ['candles', 18.6, 18.8], ['bones', 28.5, 20.6], ['candles', 22.4, 10.5], ['candles', 26.7, 10.5],
        ['tomb', 18, 32], ['tomb', 21.3, 32], ['tomb', 25, 32], ['tomb', 28.3, 32], ['tomb', 25, 28.5], ['keyg', 29, 28.2], ['candles', 16.6, 27.6], ['candles', 29.4, 27.6], ['candles', 16.6, 34.3], ['candles', 29.4, 34.3], ['candles', 23, 34.3], ['vial', 17, 30], ['shells', 16.8, 33.4], ['pipes', 29.2, 33.2], ['habit', 23, 33.4],
        ['candles', 23.6, 4.5], ['candles', 26.4, 8.4], ['vial', 26.2, 4.6], ['shells', 26.3, 6.4], ['pipes', 23.7, 8.3],
        ['altar', 14.9, 2.7], ['candles', 8.6, 2.6], ['candles', 21.4, 2.6], ['candles', 8.6, 8.4], ['candles', 21.4, 8.4], ['candles', 14.9, 8.5], ['cage', 14.9, 5.5], ['vial', 9, 4], ['heart', 9, 7], ['pipes', 20, 3], ['pipes', 20, 8], ['shells', 11, 8.3],
      ],
      foes: [
        ['flagelante', 6, 23.2], ['flagelante', 4, 15.5], ['flagelante', 11, 16], ['cirio', 7.5, 15.8], ['martir', 11.5, 20],
        ['martir', 16.5, 17.5], ['carpideira', 24.5, 12], ['carrasco', 24.5, 19.8], ['cirio', 29, 14], ['flagelante', 20, 12], ['flagelante', 28.8, 18.5], ['martir', 29.6, 12.5],
        ['flagelante', 21, 25], ['flagelante', 18, 29], ['flagelante', 22, 33.4], ['flagelante', 26.6, 33.4], ['carpideira', 28, 29.5], ['cirio', 24, 29],
        ['cirio', 24.5, 5.5],
      ],
      arena: { trigger: [8, 2, 13, 7], waves: [[['martir', 9, 3], ['martir', 9, 8], ['martir', 9, 5.5], ['cirio', 14.9, 4]], [['carrasco', 10, 5.5], ['carpideira', 14, 3.8], ['carpideira', 14, 7.8]], [['flagelante', 9, 3], ['flagelante', 9, 8], ['flagelante', 20.8, 4.5], ['flagelante', 20, 5.6], ['cirio', 10, 5.5], ['cirio', 15, 7]], [['carrasco', 9.5, 4], ['carrasco', 9.5, 7], ['martir', 15, 7.6]]] },
      exit: [5, 5.5],
    },
    {
      name: 'O Calvário', sub: 'sobe, que ele está à tua espera', size: [33, 42], start: [16.5, 38.8, Math.PI], fog: [0.026, [0.12, 0.035, 0.035]], music: 2,
      rooms: [
        [14, 36, 5, 5, { H: 1.5, th: 'cripta', fl: 'f_campas', ce: 'c_osso', real: 'rua2', rf: 'f_calcada' }],
        [6, 22, 21, 13, { H: 3, sky: 1, th: 'calvario', fl: 'f_terra', real: 'jardim', rf: 'f_relva', amb: [0.5, 0.3, 0.29] }],
        [15, 20, 3, 2, { H: 3, sky: 1, th: 'ossos', fl: 'f_terra', real: 'rua2', rf: 'f_calcada', amb: [0.42, 0.26, 0.25] }],
        [15, 19, 3, 1, { H: 3, sky: 1, th: 'ossos', fl: 'f_campas', real: 'rua2', rf: 'f_calcada', amb: [0.42, 0.26, 0.25] }],
        [5, 3, 23, 16, { H: 3, sky: 1, th: 'calvario', fl: 'f_campas', real: 'praca', rf: 'f_calcada', amb: [0.55, 0.34, 0.32] }],
      ],
      columns: [[10, 8], [22, 8], [10, 14], [22, 14], [16, 6], [13, 25], [19, 25], [10, 29], [22, 29]],
      doors: [[16, 35, 'D']],
      seals: [[15, 19, 'arena'], [16, 19, 'arena'], [17, 19, 'arena']],
      things: [
        ['candles', 14.5, 36.5], ['candles', 18.5, 36.5], ['shells', 14.6, 40], ['pipes', 18.4, 40], ['vial', 18.4, 38.4], ['heart', 14.6, 38.2],
        ['impaled', 14, 33.5], ['impaled', 19, 33.5], ['impaled', 14, 30.5], ['impaled', 19, 30.5], ['impaled', 14.5, 27.5], ['impaled', 18.6, 27.5], ['impaled', 8, 32], ['impaled', 25, 32], ['impaled', 7.4, 26], ['impaled', 25.6, 26], ['impaled', 11, 23.4], ['impaled', 22, 23.4],
        ['turibulo', 8, 28.5], ['incense', 9, 23.2], ['incense', 24, 23.2], ['pipes', 25.5, 29], ['shells', 24.6, 33.8], ['shells', 7, 34], ['vial', 7, 23], ['vial', 26, 23], ['heart', 25.8, 34], ['habit', 26, 28], ['bones', 12, 32], ['bones', 21, 26], ['statue', 14.5, 22.7], ['statue', 18.5, 22.7], ['candles', 14.3, 23.6], ['candles', 18.7, 23.6],
        ['candles', 15.4, 20.6], ['candles', 17.6, 20.6],
        ['statue', 5.8, 3.8], ['statue', 27.2, 3.8], ['statue', 5.8, 18.2], ['statue', 27.2, 18.2], ['altar', 16.5, 3.8], ['candles', 14.8, 3.8], ['candles', 18.2, 3.8], ['candles', 5.6, 10], ['candles', 27.4, 10], ['impaled', 8, 4], ['impaled', 11, 4], ['impaled', 22, 4], ['impaled', 25, 4], ['impaled', 6, 14.5], ['impaled', 27, 14.5],
        ['heart', 6.2, 6.5], ['heart', 26.8, 6.5], ['vial', 6, 16.5], ['vial', 27, 16.5], ['incense', 7, 9], ['incense', 26, 9], ['incense', 13, 17.6], ['pipes', 6.4, 12], ['pipes', 26.6, 12], ['shells', 20, 17.6], ['shells', 8.5, 17.8], ['shells', 24.5, 17.8],
      ],
      foes: [
        ['flagelante', 16.5, 30], ['flagelante', 12, 30], ['flagelante', 21, 30], ['martir', 9, 25], ['martir', 24, 25], ['carpideira', 16.5, 25], ['carrasco', 16.5, 23.6], ['cirio', 8, 30.5], ['cirio', 25, 30.5], ['carpideira', 23, 33],
      ],
      arena: { trigger: [5, 3, 23, 15], boss: 1, waves: [[['prior', 16.5, 8]]] },
      exit: null,
    },
  ];
  R.LEVELS = LEVELS;

  // ==================================================================== grelha
  class Level {
    constructor(def) {
      this.def = def; const [w, h] = def.size; this.w = w; this.h = h;
      this.kind = new Uint8Array(w * h); this.room = new Int16Array(w * h).fill(-1); this.door = {};
      const rooms = this.rooms = def.rooms.map(([x, z, rw, rh, o]) => ({ x, z, w: rw, h: rh, amb: [0.27, 0.2, 0.25], ...o }));
      rooms.forEach((r, i) => { for (let z = r.z; z < r.z + r.h; z++) for (let x = r.x; x < r.x + r.w; x++) { const k = z * w + x; if (this.kind[k] === OPEN && rooms[this.room[k]].H <= r.H) continue; this.kind[k] = OPEN; this.room[k] = i; } });
      for (const [x, z] of def.columns) this.kind[z * w + x] = COLUMN;
      this.doors = [];
      const mk = (x, z, type, tag) => {
        const k = z * w + x; const inRoom = this.kind[k] === OPEN;
        if (!inRoom) { // a porta fica no meio de uma parede: ganha uma salinha só dela
          const near = [k - 1, k + 1, k - w, k + w].map((q) => this.room[q]).find((q) => q >= 0); const src = rooms[near] || rooms[0];
          rooms.push({ x, z, w: 1, h: 1, H: DOOR_H, th: src.th === 'muro' ? 'muro' : 'claustro', fl: src.fl, ce: 'c_abobada', real: 'rua2', rf: src.rf, rc: src.rc, amb: src.amb }); this.room[k] = rooms.length - 1;
        }
        const horiz = this.solidAt(x - 1, z) || (tag && this.kind[k - 1] !== SOLID && this.solidAt(x - 2, z)) || type === 'S3' || (tag && def.seals.some((s) => s[0] !== x && s[1] === z)); // folha ao longo de x
        const d = { x, z, type, tag, horiz: !!horiz, open: tag === 'arena' ? 1 : 0, want: tag === 'arena' ? 1 : 0, H: rooms[this.room[k]].H, t: 0 };
        this.kind[k] = type === 'S' ? SEAL : DOOR; this.doors.push(d); this.door[k] = d;
      };
      for (const [x, z, t] of def.doors) mk(x, z, t);
      for (const [x, z, tag] of def.seals) mk(x, z, 'S', tag);
    }
    k(x, z) { return (z | 0) * this.w + (x | 0); }
    solidAt(x, z) { return x < 0 || z < 0 || x >= this.w || z >= this.h || this.kind[z * this.w + x] === SOLID; }
    /** Bloqueia movimento e tiros? (colunas à parte: são redondas) */
    blocked(x, z) { if (this.solidAt(x, z)) return true; const d = this.door[z * this.w + x]; return !!d && d.open < 0.75; }
    roomAt(x, z) { return this.rooms[this.room[this.k(x, z)]]; }

    /** Raio pela grelha: distância até à primeira parede, porta fechada ou coluna. Devolve {d, nx, nz}. */
    cast(ox, oz, dx, dz, max = 60, lightOnly = false) {
      let x = Math.floor(ox); let z = Math.floor(oz); const sx = Math.sign(dx) || 1; const sz = Math.sign(dz) || 1;
      const ix = Math.abs(1 / (dx || 1e-9)); const iz = Math.abs(1 / (dz || 1e-9));
      let tx = (sx > 0 ? x + 1 - ox : ox - x) * ix; let tz = (sz > 0 ? z + 1 - oz : oz - z) * iz; let t = 0; let nx = 0; let nz = 0;
      for (let i = 0; i < 200; i++) {
        if (t > max) break;
        const kd = x >= 0 && z >= 0 && x < this.w && z < this.h ? this.kind[z * this.w + x] : SOLID;
        if (kd === SOLID) return { d: t, nx, nz };
        if ((kd === DOOR || kd === SEAL)) {
          const D = this.door[z * this.w + x];
          if (lightOnly ? kd === DOOR || D.tag === 'exit' : D.open < 0.75) { const q = D.horiz ? (z + 0.5 - oz) / (dz || 1e-9) : (x + 0.5 - ox) / (dx || 1e-9); if (q >= t - 1e-6 && q <= Math.min(tx, tz)) return { d: q, nx: D.horiz ? 0 : -sx, nz: D.horiz ? -sz : 0, door: D }; }
        }
        if (kd === COLUMN) { const cx = x + 0.5 - ox; const cz = z + 0.5 - oz; const b = cx * dx + cz * dz; const c = cx * cx + cz * cz - 0.1156; const q = b * b - c; if (q > 0) { const s = b - Math.sqrt(q); if (s > 0) return { d: s, nx: (ox + dx * s - x - 0.5) / 0.34, nz: (oz + dz * s - z - 0.5) / 0.34, col: 1 }; } }
        if (tx < tz) { t = tx; tx += ix; x += sx; nx = -sx; nz = 0; } else { t = tz; tz += iz; z += sz; nx = 0; nz = -sz; }
      }
      return { d: max, nx: 0, nz: 0, miss: 1 };
    }
    sees(ax, az, bx, bz) { const dx = bx - ax; const dz = bz - az; const L = Math.hypot(dx, dz); return L < 0.01 || this.cast(ax, az, dx / L, dz / L, L).d >= L - 0.05; }

    /** Empurra um círculo para fora de paredes, portas fechadas, colunas e objetos sólidos. */
    collide(p, r, solids) {
      const x0 = Math.floor(p.x - r); const x1 = Math.floor(p.x + r); const z0 = Math.floor(p.z - r); const z1 = Math.floor(p.z + r); let hit = false;
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        if (this.blocked(x, z)) {
          const cx = clamp(p.x, x, x + 1); const cz = clamp(p.z, z, z + 1); let dx = p.x - cx; let dz = p.z - cz; const d = Math.hypot(dx, dz);
          if (d < r) { hit = true; if (d > 1e-5) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; } else { dx = p.x - x - 0.5; dz = p.z - z - 0.5; if (Math.abs(dx) > Math.abs(dz)) p.x = dx > 0 ? x + 1 + r : x - r; else p.z = dz > 0 ? z + 1 + r : z - r; } }
        } else if (this.kind[z * this.w + x] === COLUMN) { const dx = p.x - x - 0.5; const dz = p.z - z - 0.5; const d = Math.hypot(dx, dz) || 1e-4; const m = 0.35 + r; if (d < m) { hit = true; p.x = x + 0.5 + (dx / d) * m; p.z = z + 0.5 + (dz / d) * m; } }
      }
      if (solids) for (const s of solids) { const dx = p.x - s.x; const dz = p.z - s.z; const m = s.r + r; const q = dx * dx + dz * dz; if (q < m * m && q > 1e-6) { const d = Math.sqrt(q); p.x = s.x + (dx / d) * m; p.z = s.z + (dz / d) * m; hit = true; } }
      return hit;
    }

    // ================================================================ geometria
    build(real) {
      const wl = real ? R.REAL_WALLS : R.GOTHIC_WALLS; const fl = real ? R.REAL_FLATS : R.GOTHIC_FLATS;
      const wi = (n) => Math.max(0, wl.indexOf(n)); const fi = (n) => 100 + Math.max(0, fl.indexOf(n));
      const V = []; const F = []; const w = this.w;
      // vértice: posição, uv, camada, normal
      const quad = (out, a, b, c, d, ua, ub, uc, ud, layer, n) => { for (const [p, u] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]]) out.push(p[0], p[1], p[2], u[0], u[1], layer, n[0], n[1], n[2]); };
      const wallQuad = (x0, z0, x1, z1, y0, y1, layer, n, u0 = 0, u1 = 1) => {
        // cortado de 1,5 em 1,5 para a iluminação por altura e as repetições baterem certo
        let y = y0; while (y < y1 - 1e-4) {
          const seg = Math.floor(y / 1.5 + 1e-4); const t = Math.min(y1, (seg + 1) * 1.5); let L = layer; let va; let vb;
          if (y >= 3 - 1e-4) { if (real) { va = 0.5 - ((y - seg * 1.5) / 1.5) * 0.5; vb = 0.5 - ((t - seg * 1.5) / 1.5) * 0.5; } else { L = fi('c_abobada'); va = -y; vb = -t; } } else { va = 1 - y / 3; vb = 1 - t / 3; }
          quad(V, [x0, y, z0], [x1, y, z1], [x1, t, z1], [x0, t, z0], [u0, va], [u1, va], [u1, vb], [u0, vb], L, n); y = t;
        }
      };
      const pickTex = (r, along, facing) => { const c = THEME[real ? r.real : r.th]; const n = c.length; return wi(c[(((along + facing * 2) % n) + n) % n]); };
      const topOf = (r) => (real ? (r.rc ? Math.min(r.H, 1.9) : 6) : r.H);
      const vaultY = (r, x, z) => { // abóbada de arestas: a mais alta de duas abóbadas de berço
        if (real || !r.vault) return topOf(r); const nx = Math.max(1, Math.round(r.w / 3)); const nz = Math.max(1, Math.round(r.h / 3));
        const f = (q, n) => { const u = ((q * n) % 1 + 1) % 1; const s = Math.abs(u * 2 - 1); return Math.sqrt(Math.max(0, 1 - s ** 1.7)); };
        return r.H + r.vault * Math.max(f((x - r.x) / r.w, nx), f((z - r.z) / r.h, nz));
      };
      for (let z = 0; z < this.h; z++) {
        for (let x = 0; x < w; x++) {
          const k = z * w + x; const kd = this.kind[k]; if (kd === SOLID) continue;
          const r = this.rooms[this.room[k]]; const top = topOf(r); const reach = !real && r.vault ? r.H + r.vault : top;
          // chão
          quad(F, [x, 0, z + 1], [x + 1, 0, z + 1], [x + 1, 0, z], [x, 0, z], [x / 2, (z + 1) / 2], [(x + 1) / 2, (z + 1) / 2], [(x + 1) / 2, z / 2], [x / 2, z / 2], fi(real ? r.rf : r.fl), [0, 1, 0]);
          // teto
          if (real ? r.rc : !r.sky) {
            const L = fi(real ? 'c_metro' : r.ce);
            if (!real && r.vault) {
              const N = 5; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
                const xa = x + i / N; const xb = x + (i + 1) / N; const za = z + j / N; const zb = z + (j + 1) / N; const e = 0.02;
                const cx = (xa + xb) / 2; const cz = (za + zb) / 2; const gx = vaultY(r, cx + e, cz) - vaultY(r, cx - e, cz); const gz = vaultY(r, cx, cz + e) - vaultY(r, cx, cz - e); const n = R.norm([gx, -0.04, gz]);
                // nervuras: nas diagonais e nos bordos de cada tramo
                const bx = r.w / Math.max(1, Math.round(r.w / 3)); const bz = r.h / Math.max(1, Math.round(r.h / 3)); const ux = (((cx - r.x) / bx) % 1); const uz = (((cz - r.z) / bz) % 1);
                const rib = Math.min(Math.abs(ux - uz), Math.abs(ux + uz - 1)) < 0.05 || Math.min(ux, 1 - ux, uz, 1 - uz) < 0.05;
                quad(V, [xa, vaultY(r, xa, za), za], [xb, vaultY(r, xb, za), za], [xb, vaultY(r, xb, zb), zb], [xa, vaultY(r, xa, zb), zb], rib ? [0.3, za] : [xa, za], rib ? [0.7, za] : [xb, za], rib ? [0.7, zb] : [xb, zb], rib ? [0.3, zb] : [xa, zb], rib ? fi('c_nervura') : L, n);
              }
            } else quad(V, [x, top, z], [x + 1, top, z], [x + 1, top, z + 1], [x, top, z + 1], [x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1], L, [0, -1, 0]);
          }
          // paredes: para cada lado que dá para pedra (ou para uma sala mais baixa, que deixa um lintel)
          for (const [dx, dz, f] of [[0, -1, 0], [0, 1, 1], [-1, 0, 2], [1, 0, 3]]) {
            const X = x + dx; const Z = z + dz; const solid = this.solidAt(X, Z); let y0 = 0;
            if (!solid) { const q = this.rooms[this.room[Z * w + X]]; if (q === r) continue; const qt = real ? (this.door[Z * w + X] ? DOOR_H : topOf(q)) : q.sky && !r.sky ? 99 : q.H; if (qt >= reach - 1e-4) continue; y0 = qt; }
            const along = dx ? z - r.z - (r.h >> 1) : x - r.x - (r.w >> 1); const cyc = 400 * THEME[real ? r.real : r.th].length; const rev = f === 1 || f === 2; const half = real ? ((along % 2) + 2) % 2 : 0; const tex = pickTex(r, (real ? Math.floor(along / 2) : along) + cyc, dx ? 1 : 0); const n = [-dx, 0, -dz];
            const P = f === 0 ? [x, z, x + 1, z] : f === 1 ? [x + 1, z + 1, x, z + 1] : f === 2 ? [x, z + 1, x, z] : [x + 1, z, x + 1, z + 1];
            const h2 = rev ? 1 - half : half; const tall = real && !r.rc ? [4.5, 6, 7.5, 6][R.hash(Math.floor(along / 2) + 50, f, r.x) * 4 | 0] : reach; wallQuad(...P, y0, tall, tex, n, real ? h2 / 2 : 0, real ? (h2 + 1) / 2 : 1);
          }
          if (kd === COLUMN) { // coluna redonda com nervuras
            const N = 10; const T = wi(real ? 'poste' : 'coluna'); const rad = real ? (r.rc ? 0.2 : 0.09) : 0.32; const ht = real ? (r.rc ? top : 2.4) : Math.max(r.H, vaultY(r, x + 0.5, z + 0.5));
            for (let i = 0; i < N; i++) {
              const a = (i / N) * 6.28319; const b = ((i + 1) / N) * 6.28319; const m = (a + b) / 2; const c = [x + 0.5, z + 0.5]; const nn = [Math.cos(m), 0, Math.sin(m)];
              const ring = (ra, rb, ya, yb) => quad(V, [c[0] + Math.cos(b) * ra, ya, c[1] + Math.sin(b) * ra], [c[0] + Math.cos(a) * ra, ya, c[1] + Math.sin(a) * ra], [c[0] + Math.cos(a) * rb, yb, c[1] + Math.sin(a) * rb], [c[0] + Math.cos(b) * rb, yb, c[1] + Math.sin(b) * rb], [(i + 1) / N, 1 - ya / 3], [i / N, 1 - ya / 3], [i / N, 1 - Math.min(3, yb) / 3], [(i + 1) / N, 1 - Math.min(3, yb) / 3], T, nn);
              if (real) ring(rad, rad, 0, ht); else { ring(rad * 1.28, rad * 1.28, 0, 0.16); ring(rad * 1.28, rad, 0.16, 0.24); ring(rad, rad, 0.24, 2.0); ring(rad, rad * 1.35, 2.0, 2.3); ring(rad * 1.35, r.sky ? 0.1 : rad * 1.7, 2.3, ht + 0.1); }
            }
          }
        }
      }
      // folhas das portas: malha própria à volta de (0,0), movida ao desenhar
      const leaves = {};
      for (const t of ['D', 'R', 'G', 'S']) for (const horiz of [0, 1]) for (const H of [1.5, 3]) {
        const out = []; const T = wi(real ? 'porta' : t === 'D' ? 'porta' : t === 'R' ? 'portar' : t === 'G' ? 'portag' : 'selo'); const e = t === 'S' ? 0.12 : 0.08; const v0 = 1 - H / 3;
        for (const s of [-1, 1]) { const f = (u, y) => (horiz ? [u - 0.5, y, s * e] : [s * e, y, u - 0.5]); quad(out, f(0, 0), f(1, 0), f(1, H), f(0, H), [0, 1], [1, 1], [1, v0], [0, v0], T, horiz ? [0, 0, s] : [s, 0, 0]); }
        const q = horiz ? [[-0.5, 0, -e], [0.5, 0, -e], [0.5, 0, e], [-0.5, 0, e]] : [[-e, 0, -0.5], [e, 0, -0.5], [e, 0, 0.5], [-e, 0, 0.5]]; quad(out, ...q, [0, 0.98], [1, 0.98], [1, 1], [0, 1], T, [0, -1, 0]);
        leaves[t + horiz + H] = new Float32Array(out);
      }
      return { walls: new Float32Array(V), floor: new Float32Array(F), leaves };
    }

    // ================================================================ luz
    /** Luzes fixas: velas, altares e vitrais. */
    lights() {
      const L = [];
      for (const [t, x, z] of this.def.things) { if (t === 'candles') L.push({ x, z, r: 7, c: [1.95, 1.2, 0.62], y: 0.95 }); if (t === 'altar') L.push({ x, z: z + 0.35, r: 7, c: [2.0, 1.2, 0.6], y: 0.95 }); if (['keyr', 'keyg', 'heart', 'bacamarte', 'orgao', 'turibulo'].includes(t)) L.push({ x, z, r: 2, c: [0.5, 0.3, 0.12], y: 0.4 }); }
      this.shafts = [];
      for (let z = 0; z < this.h; z++) for (let x = 0; x < this.w; x++) {
        const k = z * this.w + x; if (this.kind[k] === SOLID) continue; const r = this.rooms[this.room[k]]; if (r.sky) continue; const c = THEME[r.th]; if (!c.includes('vitral')) continue;
        for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { if (!this.solidAt(x + dx, z + dz)) continue; const along = dx ? z - r.z - (r.h >> 1) : x - r.x - (r.w >> 1); const n = c.length; if (c[(((along + (dx ? 2 : 0)) % n) + n) % n] !== 'vitral') continue; L.push({ x: x + 0.5 - dx * 0.9, z: z + 0.5 - dz * 0.9, r: 4.4, c: [1.5, 0.34, 0.27], y: 0.4 }); this.shafts.push({ x: x + 0.5 + dx * 0.48, z: z + 0.5 + dz * 0.48, nx: -dx, nz: -dz }); }
      }
      return L;
    }
    bake(real) {
      const S = 6; const W = this.w * S; const H = this.h * S; const A = new Float32Array(W * H * 3); const mask = new Uint8Array(W * H);
      const sun = [0.5, 0.78, 0.38];
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
        const cx = (x / S) | 0; const cz = (z / S) | 0; if (this.solidAt(cx, cz)) continue; const k = z * W + x; mask[k] = 1; const r = this.rooms[this.room[cz * this.w + cx]]; let a = r.sky ? r.amb.map((v) => v * 1.5) : r.amb;
        if (real) { a = r.rc ? [0.92, 0.94, 0.96] : [0.62, 0.68, 0.78]; if (!r.rc) { const hl = Math.hypot(sun[0], sun[2]); const q = this.cast((x + 0.5) / S, (z + 0.5) / S, sun[0] / hl, sun[2] / hl, 12, true); if (q.miss || q.d * (sun[1] / hl) > 3.2) a = [1.12, 1.07, 0.96]; } }
        A[k * 3] = a[0]; A[k * 3 + 1] = a[1]; A[k * 3 + 2] = a[2];
      }
      if (!real) for (const l of this.lights()) {
        const x0 = Math.max(0, ((l.x - l.r) * S) | 0); const x1 = Math.min(W - 1, ((l.x + l.r) * S) | 0); const z0 = Math.max(0, ((l.z - l.r) * S) | 0); const z1 = Math.min(H - 1, ((l.z + l.r) * S) | 0);
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const k = z * W + x; if (!mask[k]) continue; const dx = (x + 0.5) / S - l.x; const dz = (z + 0.5) / S - l.z; const d = Math.hypot(dx, dz); if (d > l.r) continue; if (d > 0.35 && this.cast(l.x, l.z, dx / d, dz / d, d, true).d < d - 0.02) continue; const f = ((1 - d / l.r) ** 2) / (0.55 + d * d * 0.32); A[k * 3] += l.c[0] * f; A[k * 3 + 1] += l.c[1] * f; A[k * 3 + 2] += l.c[2] * f; }
      }
      for (let pass = 0; pass < 2; pass++) { const m2 = mask.slice(); for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) { const k = z * W + x; if (mask[k]) continue; let n = 0; const s = [0, 0, 0]; for (const q of [k - 1, k + 1, k - W, k + W]) if (mask[q]) { n++; for (let i = 0; i < 3; i++) s[i] += A[q * 3 + i]; } if (n) { for (let i = 0; i < 3; i++) A[k * 3 + i] = s[i] / n; m2[k] = 1; } } mask.set(m2); }
      return { A, W, H, S };
    }
  }
  R.Level = Level; R.levelHash = hash;
})(window.ROMARIA);
