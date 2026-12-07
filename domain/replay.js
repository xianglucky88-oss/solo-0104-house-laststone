import {newAuction, normalizeTrainingConfig, lockBids} from './auction.js';
import {step} from './step.js';
import {trainingTeams, isOptimalAssignment} from './auction-opt.js';
import {replayStandard, encodeStandard} from './standard-replay.js';

export {encodeStandard, replayStandard};
export function encode(state) {
  return state.training ? {
    format: 'house-laststone-training/1',
    config: state.config,
    bids: state.bids,
    locks: state.locks,
    revealed: state.revealed,
    assignment: state.assignment,
    deliveries: state.history.map(entry => entry.action)
  } : encodeStandard(state);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function verifyAuctionInput(data) {
  const config = normalizeTrainingConfig(data.config);
  assert(Array.isArray(data.bids) && data.bids.length === 2, '报价队数必须为两队。');
  const bids = data.bids.map((row, teamIndex) => {
    assert(Array.isArray(row) && row.length === config.endCount, '整份报价局数不匹配。');
    return row.map((bid, end) => {
      if (bid === null) return null;
      assert(Number.isInteger(bid) && bid >= 0 && bid <= config.caps[trainingTeams[teamIndex]][end], '报价超出非负整数或本队上限。');
      return bid;
    });
  });
  assert(data.locks && typeof data.locks === 'object', '锁定状态缺失。');
  const locks = {amber: Boolean(data.locks.amber), teal: Boolean(data.locks.teal)};
  for (const team of trainingTeams) {
    if (locks[team]) assert(bids[trainingTeams.indexOf(team)].every(value => value === null || Number.isInteger(value)), '锁定队报价无效。');
  }
  return {config, bids, locks};
}

function verifyAssignments(state, data) {
  assert(data.revealed === true && Array.isArray(data.assignment), '已揭暗标缺少排局。');
  assert(isOptimalAssignment(data.assignment, state.bids, state.config.caps, state.config.quotas), '后手排局不满足配额或未使中标价最大。');
  assert(state.assignment && state.assignment.every((team, end) => team === data.assignment[end]), '实投排局与报价最优解不一致。');
  assert(state.assignment.total === data.assignment.total, '中标总价已被改动。');
  assert(state.assignment.winningBids.every((bid, end) => bid === data.assignment.winningBids[end]), '逐局中标价已被改动。');
}

function rivalTeam(team) {
  return team === 'amber' ? 'teal' : 'amber';
}
function configEndCount(state) {
  return state.config.endCount * 10;
}
function sum(ends, team, kind) {
  return ends.reduce((total, record) => total + (kind === 'points'
    ? (record.points.team === team ? record.points.points : 0)
    : (record.payment?.team === team ? record.payment.bid : 0)), 0);
}

function verifyRecordedEnds(state) {
  const completedEnds = state.ends.length;
  assert(state.ends.every((record, index) => record.index === index + 1 && record.hammer === state.assignment[index]), '局次或队色排局被改动。');
  for (let end = 1; end <= completedEnds; end += 1) {
    const entries = state.history.filter(entry => entry.end === end);
    assert(entries.length === 10, '已关局必须实打通常十投。');
    assert(entries[0].team === rivalTeam(state.assignment[end - 1]), '后手队的对手必须先投。');
  }
  const activeEnd = state.finished ? state.config.endCount + 1 : state.end;
  const activeEntries = state.history.filter(entry => entry.end === activeEnd);
  assert(activeEntries.length === (state.finished ? 0 : state.turn), '当前局进度与投壶记录不一致。');
  const expectedTotals = {
    amber: sum(state.ends, 'amber', 'points') + sum(state.ends, 'amber', 'payment'),
    teal: sum(state.ends, 'teal', 'points') + sum(state.ends, 'teal', 'payment')
  };
  assert(state.totals.amber === expectedTotals.amber && state.totals.teal === expectedTotals.teal, '两类总分合并不一致。');
  assert(state.stoneTotals.amber === sum(state.ends, 'amber', 'points') && state.stoneTotals.teal === sum(state.ends, 'teal', 'points'), '局分账已被改动。');
  assert(state.paymentTotals.amber === sum(state.ends, 'amber', 'payment') && state.paymentTotals.teal === sum(state.ends, 'teal', 'payment'), '中标价分账已被改动。');
  const expectedResult = expectedTotals.amber === expectedTotals.teal ? 'draw' : expectedTotals.amber > expectedTotals.teal ? 'amber' : 'teal';
  assert(state.finished === (state.history.length === configEndCount(state)), '比赛完成状态与实投局数不一致。');
  assert(!state.finished || state.result === expectedResult, '赛果没有按两类总分判定。');
}

export function replay(data) {
  if (!data || typeof data !== 'object') throw new Error('录像格式无效。');
  if (data.format === 'house-laststone/1') return replayStandard(data);
  if (data.format !== 'house-laststone-training/1') throw new Error('录像格式无效。');
  const {config, bids, locks} = verifyAuctionInput(data);
  assert(JSON.stringify(normalizeTrainingConfig(data.config)) === JSON.stringify(config), '训练配置字段或顺序外的内容已被改动。');
  let state = newAuction(config);
  state.bids = bids;
  state.locks = locks;
  if (!locks.amber || !locks.teal) {
    assert(data.revealed === false && data.assignment === null, '未双方锁定不能揭晓排局。');
    assert(Array.isArray(data.deliveries) && data.deliveries.length === 0, '未揭录像不能包含实投。');
    return state;
  }
  assert(Array.isArray(data.deliveries) && data.deliveries.length <= config.endCount * 10, '实投数量超出训练局。');
  state.locks = {amber: false, teal: false};
  const firstTeam = locks.teal ? 'teal' : 'amber';
  const secondTeam = rivalTeam(firstTeam);
  const locked = lockBids(state, firstTeam, state.bids[trainingTeams.indexOf(firstTeam)]);
  state = lockBids(locked, secondTeam, state.bids[trainingTeams.indexOf(secondTeam)]);
  assert(state.bids.every((row, teamIndex) => row.every((bid, end) => bid === bids[teamIndex][end])), '报价与锁定内容不一致。');
  state = data.deliveries.reduce(step, state);
  verifyAssignments(state, data);
  verifyRecordedEnds(state);
  return state;
}
