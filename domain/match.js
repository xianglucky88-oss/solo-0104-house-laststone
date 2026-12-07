import {regulationEnds} from './rules.js';
export function newMatch(config) {
  return {
    end: 1,
    turn: 0,
    hammer: 'amber',
    next: 'teal',
    board: [],
    totals: {amber: 0, teal: 0},
    stoneTotals: {amber: 0, teal: 0},
    paymentTotals: {amber: 0, teal: 0},
    ends: [],
    history: [],
    finished: false,
    result: null,
    ...config
  };
}
export function finish(state) {
  if (state.training) return false;
  return state.end >= regulationEnds && state.totals.amber !== state.totals.teal;
}
export function nextEnd(state, hammer) {
  return {...state, end: state.end + 1, hammer, turn: 0, next: rivalTeam(hammer), board: []};
}
function rivalTeam(team) {
  return team === 'amber' ? 'teal' : 'amber';
}
