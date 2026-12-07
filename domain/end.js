import {scoring} from './scoring.js';
import {nextHammer} from './transfer.js';
import {finish, nextEnd} from './match.js';
export function closeEnd(state, points = scoring(state.board), measure = null) {
  const totals = {...state.totals};
  if (points.team) totals[points.team] += points.points;
  const record = {index: state.end, hammer: state.hammer, points};
  if (measure) record.measure = measure;
  const closed = {...state, measure: null, totals, ends: [...state.ends, record]};
  return finish(closed) ? {...closed, finished: true} : nextEnd(closed, nextHammer(state.hammer, points));
}
