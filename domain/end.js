import {scoring} from './scoring.js';
import {nextHammer} from './transfer.js';
import {finish, nextEnd} from './match.js';
export function closeEnd(state) {
  const points = scoring(state.board);
  const totals = {...state.totals};
  if (points.team) totals[points.team] += points.points;
  const closed = {...state, totals, ends: [...state.ends, {index: state.end, hammer: state.hammer, points}]};
  return finish(closed) ? {...closed, finished: true} : nextEnd(closed, nextHammer(state.hammer, points));
}
