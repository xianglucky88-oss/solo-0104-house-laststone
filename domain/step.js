import {shot} from './shots.js';
import {settle} from './settle.js';
import {violation} from './protection.js';
import {rival} from './teams.js';
import {stonesPerEnd} from './rules.js';
import {closeEnd} from './end.js';
import {closeAuctionEnd} from './auction-end.js';
export function step(state, action) {
  if (state.finished) throw new Error('比赛已结束。');
  if (state.training && !state.revealed) throw new Error('双方锁定报价前不能投壶。');
  const delivery = shot(action), id = state.history.length + 1, team = state.next;
  const result = settle(state.board, delivery, id, team);
  const foul = violation(result.off, state.board, team, state.turn);
  const board = foul ? state.board : result.active;
  const entry = {action: delivery, team, end: state.end, foul: foul?.id ?? null, contacts: result.contacts, off: foul ? [id] : result.off.map(s => s.id), board};
  const updated = {...state, board, turn: state.turn + 1, next: rival(team), history: [...state.history, entry]};
  return updated.turn === stonesPerEnd ? (state.training ? closeAuctionEnd(updated) : closeEnd(updated)) : updated;
}
