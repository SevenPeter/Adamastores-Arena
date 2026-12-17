// Índice das personagens.
//  CHARACTERS = as 5 personagens base · SECRET = as 5 namoradas (Botão secreto) · ALL = as 10
//  O índice de seleção (ci) aponta para ALL.

import { pedro, filipe, fabian, pires, tiago } from './chars/main.js';
import { SECRET_CHARACTERS } from './chars/secret.js';

export const CHARACTERS = [pedro, filipe, fabian, pires, tiago];
export const SECRET = SECRET_CHARACTERS;
export const ALL = [...CHARACTERS, ...SECRET];

/** Boneco do modo Treino: não se mexe nem ataca. */
export const DUMMY = {
  id: 'dummy', name: 'Boneco', title: 'de Treino', color: '#9ca3af',
  speed: 0, accel: 0.3, jump: 0, grav: 1, weight: 1, cdMul: 1, dummy: true,
  passive: '', moves: [], ai: { range: 0, sp1: [0, 0], sp2: [0, 0] },
  atk() {}, sp1() {}, sp2() {}, ult() {},
};
