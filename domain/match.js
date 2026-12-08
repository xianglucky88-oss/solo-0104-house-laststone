import {regulationEnds} from './rules.js';
import {rival} from './teams.js';
import {trainingRoster} from './training-stones.js';

export function newMatch() {
  return {
    end: 1, turn: 0, hammer: 'amber', next: 'teal', board: [],
    totals: {amber: 0, teal: 0}, ends: [], history: [], finished: false,
    roster: {amber: trainingRoster(), teal: trainingRoster()},
    thrown: {amber: 0, teal: 0},
    withdrawals: [], seq: 0,
  };
}

export function finish(state) {
  return state.end >= regulationEnds && state.totals.amber !== state.totals.teal;
}

// 新局重置本局壶况：已投与撤下全部恢复，投手名单从首位重新循环。
export function nextEnd(state, hammer) {
  return {
    ...state, end: state.end + 1, hammer, turn: 0, next: rival(hammer), board: [],
    roster: {amber: trainingRoster(), teal: trainingRoster()},
    thrown: {amber: 0, teal: 0},
  };
}
