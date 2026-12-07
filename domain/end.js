import {scoring} from './scoring.js';
import {nextHammer} from './transfer.js';
import {finish, nextEnd} from './match.js';

function decideResult(totals) {
  if (totals.amber === totals.teal) return 'draw';
  return totals.amber > totals.teal ? 'amber' : 'teal';
}

export function closeEnd(state) {
  const points = scoring(state.board);
  const totals = {...state.totals};
  const stoneTotals = {...state.stoneTotals};
  if (points.team) {
    totals[points.team] += points.points;
    stoneTotals[points.team] += points.points;
  }
  const closed = {
    ...state,
    totals,
    stoneTotals,
    ends: [...state.ends, {index: state.end, hammer: state.hammer, points, payment: null}]
  };
  if (finish(closed)) return {...closed, finished: true, result: decideResult(closed.totals)};
  return nextEnd(closed, nextHammer(state.hammer, points));
}
