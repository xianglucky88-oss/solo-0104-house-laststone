import {scoring} from './scoring.js';
import {rival} from './teams.js';

function resultFromTotals(totals) {
  if (totals.amber === totals.teal) return 'draw';
  return totals.amber > totals.teal ? 'amber' : 'teal';
}

export function closeAuctionEnd(state) {
  if (!state.training) throw new Error('暗标训练局只能由训练赛结算。');
  const endIndex = state.end - 1;
  if (!Array.isArray(state.assignment) || state.assignment[endIndex] === undefined) throw new Error('当前训练局缺少锁定的后手安排。');
  const hammer = state.assignment[endIndex];
  const bid = state.assignment.winningBids[endIndex];
  const points = scoring(state.board);
  const stoneTotals = {...state.stoneTotals};
  const paymentTotals = {...state.paymentTotals};
  const totals = {...state.totals};
  if (points.team) {
    stoneTotals[points.team] += points.points;
    totals[points.team] += points.points;
  }
  const payee = rival(hammer);
  paymentTotals[payee] += bid;
  totals[payee] += bid;
  const closed = {
    ...state,
    totals,
    stoneTotals,
    paymentTotals,
    ends: [...state.ends, {index: state.end, hammer, points, payment: {team: payee, bid}}]
  };
  if (state.end === state.config.endCount) {
    return {...closed, finished: true, result: resultFromTotals(totals), hammer: null, next: null};
  }
  const nextHammerTeam = state.assignment[state.end];
  return {...closed, end: state.end + 1, hammer: nextHammerTeam, turn: 0, next: rival(nextHammerTeam), board: []};
}
