import {scoring} from './scoring.js';
import {settle} from './settle.js';
import {violation} from './protection.js';
import {tactics} from './tactics.js';
export function opponent(state) {
  const rank = tactics.map(action => {
    const result = settle(state.board, action, state.history.length + 1, state.next);
    const foul = violation(result.off, state.board, state.next, state.turn);
    const score = scoring(foul ? state.board : result.active);
    const advantage = score.team === state.next ? score.points : -score.points;
    const nearest = score.rows.find(s => s.team === state.next)?.distance ?? 5;
    return {action, value: advantage * 10 - nearest - Number(Boolean(foul)) * 100};
  });
  rank.sort((a, b) => b.value - a.value);
  return rank[0].action;
}
