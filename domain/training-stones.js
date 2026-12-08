import {stonesPerEnd} from './rules.js';
import {names} from './teams.js';

export const skaters = Object.freeze(['主将', '副将', '三垒']);

const roster = Object.freeze([
  {id: 'A1', skater: 0, wear: 0.1, kinds: []},
  {id: 'A2', skater: 0, wear: 0.32, kinds: ['draw']},
  {id: 'B1', skater: 1, wear: 0.22, kinds: []},
  {id: 'B2', skater: 1, wear: 0.45, kinds: ['guard', 'draw']},
  {id: 'B3', skater: 1, wear: 0.08, kinds: ['draw']},
  {id: 'C1', skater: 2, wear: 0.58, kinds: ['hit']},
  {id: 'C2', skater: 2, wear: 0.16, kinds: []},
]);

export function trainingRoster() {
  return roster.map(stone => ({...stone, kinds: [...stone.kinds], used: false, withdrawn: false}));
}

export function stoneLabel(stone) {
  const limit = stone.kinds.length ? `（限${stone.kinds.join('/')}）` : '（全投法）';
  return `${stone.id} ${skaters[stone.skater]} · 磨损 ${Math.round(stone.wear * 100)}%${limit}`;
}

export function currentSkaterIndex(state, team) {
  return state.thrown[team] % skaters.length;
}

export function currentSkater(state, team) {
  return skaters[currentSkaterIndex(state, team)];
}

export function remainingSlots(state, team) {
  const slots = [];
  for (let index = state.thrown[team]; index < stonesPerEnd / 2; index++) slots.push(index % skaters.length);
  return slots;
}

export function findStone(state, team, stoneId) {
  return state.roster[team].find(stone => stone.id === stoneId) ?? null;
}

export function availableStones(state, team, skater = currentSkaterIndex(state, team)) {
  return state.roster[team].filter(stone => stone.skater === skater && !stone.used && !stone.withdrawn);
}

export function allowedFor(stone, kind) {
  return stone.kinds.length === 0 || stone.kinds.includes(kind);
}

export function teamLabel(team) {
  return names[team];
}
