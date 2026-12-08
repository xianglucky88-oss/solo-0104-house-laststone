import {shot} from './shots.js';
import {settle} from './settle.js';
import {violation} from './protection.js';
import {rival} from './teams.js';
import {stonesPerEnd} from './rules.js';
import {closeEnd} from './end.js';
import {planThrow} from './bench.js';
export function step(state, action) {
  if (state.finished) throw new Error('比赛已结束。');
  const delivery = shot(action);
  const team = state.next;
  const stone = planThrow(state, team, delivery.stone, delivery.kind);
  const id = state.history.length + 1;
  const result = settle(state.board, delivery, id, team, stone);
  const foul = violation(result.off, state.board, team, state.turn);
  const board = foul ? state.board : result.active;
  const entry = {
    seq: state.seq, action: delivery, team, stone: stone.id, end: state.end,
    foul: foul?.id ?? null, contacts: result.contacts,
    off: foul ? [id] : result.off.map(s => s.id), board,
  };
  const roster = {
    ...state.roster,
    [team]: state.roster[team].map(item => item.id === stone.id ? {...item, used: true} : item),
  };
  const updated = {
    ...state, board, roster, seq: state.seq + 1,
    turn: state.turn + 1, next: rival(team),
    thrown: {...state.thrown, [team]: state.thrown[team] + 1},
    history: [...state.history, entry],
  };
  return updated.turn === stonesPerEnd ? closeEnd(updated) : updated;
}
