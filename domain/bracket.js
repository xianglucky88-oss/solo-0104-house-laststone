import {replay} from './replay.js';

// 每队在本轮（常规三局）内逐局累计后手不得超过的局数上限。
export const hammerCap = 2;

// 按胜场、净壶分降序，报名号升序排名，并取 2–16 的偶数名额。
export function seed(standings, maxSlots = 16) {
  const ranked = [...standings].sort((a, b) =>
    b.wins - a.wins || b.difference - a.difference || a.id - b.id);
  const cap = Math.max(2, Math.min(16, maxSlots - (maxSlots % 2)));
  const count = Math.min(ranked.length, cap);
  const even = count % 2 === 0 ? count : count - 1;
  return ranked.slice(0, even).map((team, index) => ({...team, seed: index + 1}));
}

// 种子差平方和。
const gapScore = pairs => pairs.reduce((sum, [hi, lo]) => sum + (lo.seed - hi.seed) ** 2, 0);

// 上下半区一对一，避开已交手队，返回种子差平方和最小的整轮配对；解不出返回 null。
export function pairings(teams, meetings) {
  const half = teams.length / 2;
  const upper = teams.slice(0, half);
  const lower = teams.slice(half);
  const met = (a, b) => meetings.has(a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`);
  let best = null;
  const used = new Array(lower.length).fill(false);
  const chosen = [];
  function visit(row) {
    if (row === upper.length) {
      const candidate = chosen.map(([hi, lo]) => [hi, lo]);
      if (!best || gapScore(candidate) < gapScore(best)) best = candidate;
      return;
    }
    for (let j = 0; j < lower.length; j++) {
      if (used[j] || met(upper[row], lower[j])) continue;
      used[j] = true;
      chosen.push([upper[row], lower[j]]);
      visit(row + 1);
      chosen.pop();
      used[j] = false;
    }
  }
  visit(0);
  return best;
}

// 以某队持首局后手重开录像，逐局回报持后手的报名号序列（用于累计后手上限）。
export function hammerTrace(high, low, hammerId, data) {
  const openingHammer = hammerId === high.id ? 'amber' : 'teal';
  const state = replay(data, openingHammer);
  const colorToId = {amber: high.id, teal: low.id};
  return state.ends.map(end => colorToId[end.hammer]);
}

// 在固定配对下分配首局后手：
// 先让最多场的首局后手归资格赛后手严格较少者，再使种子差平方和最小，同优任选；
// 首局分配后，每队在本轮各局累计后手不得超过上限，整轮无解返回 null。
// traces(k, hammerId) 给出第 k 场在该首局后手下，逐局持后手的报名号序列。
export function assignHammers(pairs, standings, traces) {
  const info = new Map(standings.map(team => [team.id, team]));
  const n = pairs.length;

  // 偏好：资格赛后手严格较少者获得首局后手；严格相等时该场无偏好。
  const preference = ([hi, lo]) => {
    const a = info.get(hi.id).hammers, b = info.get(lo.id).hammers;
    if (a < b) return hi.id;
    if (b < a) return lo.id;
    return null;
  };
  const prefs = pairs.map(preference);
  const gap = gapScore(pairs);

  function evaluate(owners) {
    // 本轮逐局累计后手（不含资格赛；资格赛后手仅用于上面的“严格较少”偏好）。
    const loads = new Map(standings.map(team => [team.id, 0]));
    for (let k = 0; k < n; k++) {
      for (const id of traces(k, owners[k])) loads.set(id, loads.get(id) + 1);
    }
    if ([...loads.values()].some(value => value > hammerCap)) return null;
    let satisfied = 0;
    for (let k = 0; k < n; k++) if (prefs[k] !== null && owners[k] === prefs[k]) satisfied += 1;
    // 确定性同优键：高种子得后手的场数越少越靠前，再按报名号字典序，保证“同优任选”可复现。
    const highHammers = owners.reduce((sum, id, k) => sum + (id === pairs[k][0].id ? 1 : 0), 0);
    const order = owners.join('|');
    return {satisfied, gap, highHammers, order};
  }

  let best = null;
  const owners = new Array(n).fill(null);
  const better = (a, b) =>
    a.satisfied !== b.satisfied ? a.satisfied > b.satisfied
    : a.gap !== b.gap ? a.gap < b.gap
    : a.highHammers !== b.highHammers ? a.highHammers < b.highHammers
    : a.order < b.order;
  function visit(k) {
    if (k === n) {
      const metric = evaluate(owners);
      if (metric && (!best || better(metric, best.metric))) best = {owners: [...owners], metric};
      return;
    }
    for (const team of [pairs[k][0], pairs[k][1]]) {
      owners[k] = team.id;
      visit(k + 1);
    }
    owners[k] = null;
  }
  visit(0);
  return best;
}

// 高种子用琥珀、低种子用青；按派定队色与首局后手，以同一安排重开录像。
// 前手先投由引擎 newMatch 的 next=rival(hammer) 保证，正常计分和交接，兼容普通录像。
export function openTie(high, low, hammerId, data) {
  const openingHammer = hammerId === high.id ? 'amber' : 'teal';
  const state = replay(data, openingHammer);
  return {
    high: high.id, low: low.id,
    colors: {amber: high.id, teal: low.id},
    openingHammer, hammer: hammerId,
    state,
  };
}

// 完整编排入口：返回种子、配对、首局后手与每场重开信息；整轮解不开赛时抛错。
// replayOf(highId, lowId) 返回该场使用的普通录像（house-laststone/1）。
export function arrange(standings, meetings, replayOf) {
  const teams = seed(standings);
  if (teams.length < 2) throw new Error('合法名额不足偶数，无法开赛。');
  const pairs = pairings(teams, meetings);
  if (!pairs) throw new Error('无整轮解（上下半区无法避开已交手队），不开赛。');

  const traces = (k, hammerId) => {
    const [high, low] = pairs[k];
    const data = replayOf(high.id, low.id);
    return hammerTrace(high, low, hammerId, data);
  };
  const decision = assignHammers(pairs, standings, traces);
  if (!decision) throw new Error('无整轮解（后手累计超过上限），不开赛。');

  const ties = pairs.map(([high, low], k) => {
    const hammerId = decision.owners[k];
    const data = replayOf(high.id, low.id);
    return {
      high: high.id, low: low.id, seedGap: low.seed - high.seed,
      colors: {amber: high.id, teal: low.id},
      openingHammer: hammerId === high.id ? 'amber' : 'teal',
      hammer: hammerId,
      replay: openTie(high, low, hammerId, data),
    };
  });
  return {
    slots: teams.length,
    seeds: teams,
    pairs: pairs.map(([high, low]) => ({high: high.id, low: low.id})),
    ties,
    metric: decision.metric,
  };
}
