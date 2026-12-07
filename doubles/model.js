// 六投双打轮换赛：人员与赛单数据模型。
import {SLOT} from './constants.js';

export class NoFeasibleLineupError extends Error {
  constructor(reason, details = undefined) {
    super(reason);
    this.name = 'NoFeasibleLineupError';
    this.details = details;
  }
}

export class RuleViolationError extends Error {
  constructor(reason, details = undefined) {
    super(reason);
    this.name = 'RuleViolationError';
    this.details = details;
  }
}

// 位置资格为可担任位置的集合（'one' | 'two'）。
export function player({id, name = id, eligible = [SLOT.ONE, SLOT.TWO], range = null}) {
  if (!id || typeof id !== 'string') throw new Error('选手 id 必须为非空字符串。');
  if (!Array.isArray(eligible) || eligible.length === 0) throw new Error(`选手 ${id} 至少需要一个位置资格。`);
  for (const slot of eligible) {
    if (slot !== SLOT.ONE && slot !== SLOT.TWO) throw new Error(`选手 ${id} 存在非法位置资格：${slot}`);
  }
  let oneRange = range;
  if (oneRange) {
    if (!Number.isInteger(oneRange[0]) || !Number.isInteger(oneRange[1]) || oneRange[0] < 0 || oneRange[1] < oneRange[0]) {
      throw new Error(`选手 ${id} 的个人一号局数区间非法。`);
    }
  }
  return {id, name, eligible: [...new Set(eligible)], range: oneRange ? [...oneRange] : null};
}

// availability: 每局可上场的选手 id 列表；缺省为全队可上。
// forbiddenPairs: 可选禁配（同一局两人 id 组合，双向）。
export function teamSpec({id, name = id, players, availability = null, forbiddenPairs = []}) {
  if (!id || typeof id !== 'string') throw new Error('队伍 id 必须为非空字符串。');
  if (!Array.isArray(players) || players.length < 2) throw new Error(`队伍 ${id} 至少需要两名选手（含替补）。`);
  const ids = new Set(players.map(p => p.id));
  if (ids.size !== players.length) throw new Error(`队伍 ${id} 存在重复选手 id。`);
  const pairs = forbiddenPairs.map(pair => {
    if (!Array.isArray(pair) || pair.length !== 2 || !ids.has(pair[0]) || !ids.has(pair[1]) || pair[0] === pair[1]) {
      throw new Error(`队伍 ${id} 存在非法禁配：${JSON.stringify(pair)}`);
    }
    return [...pair].sort();
  });
  return {id, name, players, availability: availability ? availability.map(row => [...row]) : null, forbiddenPairs: pairs};
}

export function matchSpec({teams, ends, initialHammer, availability = null}) {
  if (!Number.isInteger(ends) || ends <= 0) throw new Error('总局数必须为正整数。');
  if (teams.length !== 2) throw new Error('六投双打为两队赛事。');
  if (!teams.some(t => t.id === initialHammer)) throw new Error('初始后手必须为参赛队之一。');
  const overlay = {};
  if (availability) {
    for (const [teamId, rows] of Object.entries(availability)) {
      if (!teams.some(t => t.id === teamId)) throw new Error(`缺席数据属于未知队伍：${teamId}`);
      if (rows.length !== ends) throw new Error(`队伍 ${teamId} 的缺席表局数不一致。`);
      overlay[teamId] = rows.map(row => [...row]);
    }
  }
  return {teams, ends, initialHammer, availability: overlay};
}

// 某队在某局（0 基）实际可用的选手 id 列表。
// overlay 为该队的逐局覆盖名单（赛单名单之外的局间缺席）：赛单有名册时取交集，否则直接采用。
export function availablePlayers(team, endIndex, overlay = null) {
  const base = team.availability?.[endIndex] ?? team.players.map(p => p.id);
  const extra = overlay?.[endIndex] ?? null;
  const pool = extra ? (team.availability ? base.filter(id => extra.includes(id)) : [...extra]) : base;
  return [...new Set(pool)];
}

export function endLineup(one, two) {
  if (one === two) throw new Error('一号与二号必须由不同选手担任。');
  return {one, two};
}

export function lineupCost(current, next) {
  return (current.one !== next.one ? 1 : 0) + (current.two !== next.two ? 1 : 0);
}

export function isForbidden(team, a, b) {
  const pair = [a, b].sort();
  return team.forbiddenPairs.some(p => p[0] === pair[0] && p[1] === pair[1]);
}
