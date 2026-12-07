import {newMatch} from './match.js';
import {rival} from './teams.js';
import {optimizeHammers, trainingTeams} from './auction-opt.js';

function asNonNegativeInteger(value, label) {
  if (!Number.isInteger(value) || value < 0) throw new Error(`${label}必须是非负整数。`);
  return value;
}
function asPositiveInteger(value, label) {
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${label}必须是正整数。`);
  return value;
}

function normalizeCaps(caps, endCount) {
  const source = caps ?? {
    amber: Array(endCount).fill(10),
    teal: Array(endCount).fill(10)
  };
  if (!source || typeof source !== 'object') throw new Error('两套后手配额无效。');
  const rows = {};
  for (const team of trainingTeams) {
    const row = source[team];
    if (!Array.isArray(row) || row.length !== endCount) throw new Error(`${team} 队后手配额数量错误。`);
    rows[team] = row.map((value, index) => asPositiveInteger(value, `第 ${index + 1} 局 ${team} 队后手配额`));
  }
  return rows;
}

export function normalizeTrainingConfig(value = {}) {
  const endCount = asPositiveInteger(value.endCount ?? 3, '训练局数');
  const list = key => {
    if (!value[key]) return Array.from({length: endCount}, (_, index) => `${key === 'groups' ? '组别' : '冰道'}${index + 1}`);
    const row = value[key];
    if (!Array.isArray(row) || row.length !== endCount) throw new Error(`${key} 数量必须与训练局数一致。`);
    return row.map(item => String(item));
  };
  const groups = list('groups');
  const sheets = list('sheets');
  const caps = normalizeCaps(value.caps, endCount);
  const quotas = value.quotas ?? {};
  const normalizedQuotas = {
    amber: asNonNegativeInteger(quotas.amber ?? Math.ceil(endCount / 2), '琥珀后手总配额'),
    teal: asNonNegativeInteger(quotas.teal ?? Math.floor(endCount / 2), '松石后手总配额')
  };
  if (normalizedQuotas.amber + normalizedQuotas.teal !== endCount) throw new Error('两套后手总配额之和必须等于训练局数。');
  return {
    endCount,
    groups,
    sheets,
    caps,
    quotas: normalizedQuotas
  };
}

export function newAuction(config = {}) {
  const normalized = normalizeTrainingConfig(config);
  const base = newMatch();
  return {
    ...base,
    training: true,
    mode: 'sealed-bid',
    config: normalized,
    bids: trainingTeams.map(() => Array(normalized.endCount).fill(null)),
    locks: {amber: false, teal: false},
    revealed: false,
    assignment: null,
    hammer: null,
    next: null
  };
}

function readTeamBids(team, values, state) {
  if (!trainingTeams.includes(team)) throw new Error('队色无效。');
  if (!Array.isArray(values) || values.length !== state.config.endCount) throw new Error('整份报价必须覆盖全部训练局。');
  return values.map((value, index) => {
    if (value === null || value === undefined || value === '') return null;
    if (!Number.isInteger(value) || value < 0) throw new Error(`第 ${index + 1} 局报价必须是非负整数或弃标。`);
    const cap = state.config.caps[team][index];
    if (value > cap) throw new Error(`第 ${index + 1} 局报价超过本队上限 ${cap}。`);
    return value;
  });
}

export function lockBids(state, team, values) {
  if (!state.training || state.revealed) throw new Error('当前不在密封报价阶段。');
  const teamIndex = trainingTeams.indexOf(team);
  const bids = state.bids.map(row => [...row]);
  bids[teamIndex] = readTeamBids(team, values, state);
  const locks = {...state.locks, [team]: true};
  if (!locks.amber || !locks.teal) return {...state, bids, locks};
  const assignment = optimizeHammers(bids, state.config.caps, state.config.quotas);
  const sealed = {...state, bids, locks, revealed: true, assignment, hammer: null, next: null};
  return {...sealed, hammer: assignment[0], next: rival(assignment[0])};
}

export function reopenAuction(state) {
  if (!state.training) throw new Error('普通赛不使用暗标重开。');
  return newAuction(state.config);
}
