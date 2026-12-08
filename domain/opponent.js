import {scoring} from './scoring.js';
import {settle} from './settle.js';
import {violation} from './protection.js';
import {tactics} from './tactics.js';
import {allowedFor, availableStones} from './training-stones.js';
import {inspectBoth} from './bench.js';
export function opponent(state) {
  const team = state.next;
  const stones = availableStones(state, team);
  const rank = [];
  for (const action of tactics) {
    // 只考虑当前投手授权且投法相容的未用壶。
    const usable = stones.filter(stone => allowedFor(stone, action.kind));
    for (const stone of usable) {
      // 预占后须保证双方余下投次仍可配齐。
      if (inspectBoth(state, team, stone.id).length) continue;
      const result = settle(state.board, action, state.history.length + 1, team, stone);
      const foul = violation(result.off, state.board, team, state.turn);
      const score = scoring(foul ? state.board : result.active);
      const advantage = score.team === team ? score.points : -score.points;
      const nearest = score.rows.find(s => s.team === team)?.distance ?? 5;
      const value = advantage * 10 - nearest - Number(Boolean(foul)) * 100 - stone.wear;
      rank.push({action: {...action, stone: stone.id}, value});
    }
  }
  rank.sort((a, b) => b.value - a.value);
  if (!rank.length) throw new Error('当前投手没有可配的授权壶。');
  return rank[0].action;
}
