import {regulationEnds} from './rules.js';
import {rival} from './teams.js';
export function newMatch({gauge = null} = {}) {
  return {end: 1, turn: 0, hammer: 'amber', next: 'teal', board: [], totals: {amber: 0, teal: 0}, ends: [], history: [], finished: false, gauge, measure: null};
}
export function finish(state) {
  return state.end >= regulationEnds && state.totals.amber !== state.totals.teal;
}
export function nextEnd(state, hammer) {
  return {...state, end: state.end + 1, hammer, turn: 0, next: rival(hammer), board: []};
}
