// 六投双打轮换赛：排阵求解。
//
// 开赛先排全场：一号不可连任、个人一号局数区间、位置资格、逐局可用名单、可选禁配。
// 局间重排：已完局不得改写，缺席/换位以实打局数抵扣区间，让余局已公告位置的换人总数最少。
import {SLOT} from './constants.js';
import {availablePlayers, endLineup, isForbidden, NoFeasibleLineupError} from './model.js';

// 某一局的候选阵容，按 (one, two) 字典序输出，保证多解时结果确定。
function candidates(team, endIndex, overlay) {
  const pool = availablePlayers(team, endIndex, overlay);
  const ones = team.players.filter(p => pool.includes(p.id) && p.eligible.includes(SLOT.ONE));
  const twos = team.players.filter(p => pool.includes(p.id) && p.eligible.includes(SLOT.TWO));
  const rows = [];
  for (const one of ones) {
    for (const two of twos) {
      if (one.id === two.id || isForbidden(team, one.id, two.id)) continue;
      rows.push(endLineup(one.id, two.id));
    }
  }
  return rows;
}

// 从 fromIndex 起，某选手还能担任一号的局数（区间剪枝用）。
function remainingOneChances(lookup, playerId, fromIndex, ends) {
  let count = 0;
  for (let i = fromIndex; i < ends; i += 1) {
    if (lookup[i].some(line => line.one === playerId)) count += 1;
  }
  return count;
}

function rangeFeasible(team, counts, lookup, index, ends) {
  for (const record of team.players) {
    if (!record.range) continue;
    const [lo, hi] = record.range;
    const have = counts.get(record.id) ?? 0;
    if (have > hi) return false;
    if (have + remainingOneChances(lookup, record.id, index, ends) < lo) return false;
  }
  return true;
}

function lexSmaller(a, b) {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].one !== b[i].one) return a[i].one < b[i].one;
    if (a[i].two !== b[i].two) return a[i].two < b[i].two;
  }
  return false;
}

// 换人总数：余局每个位置相对重排前已公告阵容发生变化的人次（已完局不参与）。
function totalChanges(answer, baseline, fromIndex, ends) {
  if (!baseline) return 0;
  let total = 0;
  for (let i = fromIndex; i < ends; i += 1) {
    if (!baseline[i]) continue;
    if (answer[i].one !== baseline[i].one) total += 1;
    if (answer[i].two !== baseline[i].two) total += 1;
  }
  return total;
}

function solve(team, ends, {
  overlay = null,
  fixed = null,
  startIndex = 0,
  baseline = null,
  minCostOnly = false,
} = {}) {
  const lookup = [];
  for (let i = 0; i < ends; i += 1) lookup.push(candidates(team, i, overlay));
  if (lookup.some(row => row.length === 0)) {
    throw new NoFeasibleLineupError(`队伍 ${team.name} 存在无可用阵容的局次。`);
  }
  for (let i = startIndex; i < ends; i += 1) {
    const locked = fixed?.[i];
    if (locked && !lookup[i].some(line => line.one === locked.one && line.two === locked.two)) {
      throw new NoFeasibleLineupError(`队伍 ${team.name} 第 ${i + 1} 局锁定阵容在当前可用名单下无法成立。`);
    }
  }

  const counts = new Map();   // 选手已担任一号的局数（实打局数照计，含犯规局）
  const answer = new Array(ends).fill(null);
  let best = null;
  let bestCost = Infinity;

  // 已完/已公告的固定局不可改写，但仍参与一号不可连任与个人区间。
  for (let i = 0; i < startIndex; i += 1) {
    const line = fixed[i];
    answer[i] = {...line};
    counts.set(line.one, (counts.get(line.one) ?? 0) + 1);
  }
  if (!rangeFeasible(team, counts, lookup, startIndex, ends)) {
    throw new NoFeasibleLineupError(`队伍 ${team.name} 个人一号局数区间无解。`);
  }

  function visit(index, previousOne) {
    if (index >= ends) {
      const cost = totalChanges(answer, baseline, startIndex, ends);
      if (best === null || cost < bestCost || (cost === bestCost && lexSmaller(answer, best))) {
        best = answer.map(line => ({...line}));
        bestCost = cost;
      }
      return;
    }

    const locked = fixed?.[index] ?? null;
    const rows = locked ? [locked] : lookup[index];
    for (const line of rows) {
      if (line.one === previousOne) continue;             // 一号不可连任
      answer[index] = line;
      counts.set(line.one, (counts.get(line.one) ?? 0) + 1);
      // 选完本局后，用剩余局（index+1 起）的机会做区间剪枝。
      if (rangeFeasible(team, counts, lookup, index + 1, ends)) {
        if (!minCostOnly || best === null || lowerBound(answer, baseline, startIndex, index + 1) <= bestCost) {
          visit(index + 1, line.one);
        }
      }
      counts.set(line.one, counts.get(line.one) - 1);
      answer[index] = null;
    }
  }

  // 已确定前缀相对公告阵容的换人量，作为最终代价的下界（未决策局代价非负）。
  function lowerBound(prefix, base, from, until) {
    if (!base) return 0;
    let total = 0;
    for (let i = from; i < until; i += 1) {
      if (!base[i]) continue;
      if (prefix[i].one !== base[i].one) total += 1;
      if (prefix[i].two !== base[i].two) total += 1;
    }
    return total;
  }

  const previousOne = startIndex > 0 ? answer[startIndex - 1].one : null;
  visit(startIndex, previousOne);
  if (best === null) throw new NoFeasibleLineupError(`队伍 ${team.name} 在当前约束下无解，不开投。`);
  return {lineups: best, changes: bestCost};
}

// 开赛先排全场。无公告基线时，换人总数记 0，返回字典序最小的可行全场排阵。
export function planSchedule(team, ends, {availability = null} = {}) {
  return solve(team, ends, {overlay: availability});
}

// 局间重排。
// played: 已完局阵容（含犯规局，实打局数照计）。
// announced: 重排前已公告的全场阵容（缺席/换位前），用于逐位置计算换人总数。
// fixed: 余局已公告/要求锁定的阵容（缺席顶替或换位请求）。
// availability: 最新逐局可用名单覆盖。
// 返回换人总数最少的全场方案；已完局原样保留，不得改写。
export function replanSchedule(team, ends, played, {
  availability = null,
  fixed = null,
  announced = null,
} = {}) {
  if (!Array.isArray(played) || played.length > ends) throw new Error('已完局数据非法。');
  const mergedFixed = {};
  played.forEach((line, i) => { mergedFixed[i] = {...line}; });
  if (fixed) {
    for (const [key, line] of Object.entries(fixed)) {
      const i = Number(key);
      if (i < played.length) throw new Error('已完局不得改写。');
      mergedFixed[i] = {...line};
    }
  }
  const baseline = announced ?? null;
  const result = solve(team, ends, {
    overlay: availability,
    fixed: mergedFixed,
    startIndex: played.length,
    baseline,
    minCostOnly: true,
  });
  played.forEach((line, i) => { result.lineups[i] = {...line}; });
  return result;
}
