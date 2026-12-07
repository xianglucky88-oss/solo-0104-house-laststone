import {replay} from './replay.js';

// 读取报名表：同一报名号在所有记录里必须使用同一队色，冲突即停排。
export function readEntries(rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('报名表为空，无法编排。');
  const entries = new Map();
  for (const row of rows) {
    const id = Number(row?.id ?? row?.number);
    const color = row?.color;
    if (!Number.isInteger(id) || id <= 0) throw new Error('报名号无效，编排停止。');
    if (color !== 'amber' && color !== 'teal') throw new Error(`报名号 ${id} 的队色无效，编排停止。`);
    const known = entries.get(id);
    if (known && known.color !== color) throw new Error(`报名号 ${id} 出现队色冲突（${known.color} 与 ${color}），编排停止。`);
    if (!known) entries.set(id, {id, color, name: row?.name ?? String(id)});
  }
  return [...entries.values()];
}

// 单条录像按其声明的首局后手重放，校验格式、完赛与投次。
function inspect(candidate) {
  const openingHammer = candidate?.openingHammer === 'teal' ? 'teal' : 'amber';
  const state = replay(candidate, openingHammer);
  return {
    candidate, openingHammer, state,
    deliveries: state.history.length,
    legal: state.finished,
    reason: state.finished ? null : '未完赛',
  };
}

const sameAction = (a, b) => a.kind === b.kind && a.turn === b.turn && a.x === b.x && a.weight === b.weight;

// 汇总两支报名队之间的全部录像：共同投次须同实投，按最长合法录像重算一次成绩。
// 无任何完赛（合法）录像时返回 null，视为该对阵不计成绩、后手或交手。
export function resolveMatchup(aId, bId, candidates, entries) {
  const inspected = candidates.map(inspect);
  const legal = inspected.filter(item => item.legal);
  if (legal.length === 0) return null;

  // 各合法录像的共同投次必须是同一实投（投法、旋向、横向、投量逐项一致）。
  for (let i = 1; i < legal.length; i++) {
    const earlier = legal[i - 1].state.history, current = legal[i].state.history;
    const shared = Math.min(earlier.length, current.length);
    for (let k = 0; k < shared; k++) {
      if (!sameAction(earlier[k].action, current[k].action)) {
        throw new Error(`报名号 ${aId} 与 ${bId} 的合法录像在第 ${k + 1} 投实投不一致，编排停止。`);
      }
    }
  }

  // 共同首局后手须相同。
  const openingHammer = legal[0].openingHammer;
  if (legal.some(item => item.openingHammer !== openingHammer)) {
    throw new Error(`报名号 ${aId} 与 ${bId} 的合法录像首局后手不一致，编排停止。`);
  }

  // 报名号与队色必须恰好对应琥珀、松石双方。
  const colorOf = new Map(entries.map(entry => [entry.id, entry.color]));
  const pairColors = [colorOf.get(aId), colorOf.get(bId)];
  if (!pairColors.includes('amber') || !pairColors.includes('teal')) {
    throw new Error(`报名号 ${aId} 与 ${bId} 未能对应琥珀、松石双方，编排停止。`);
  }
  const amberId = colorOf.get(aId) === 'amber' ? aId : bId;
  const tealId = amberId === aId ? bId : aId;

  // 按最长合法录像（投次最多，平手取较早者）重算一次胜负、局分及首局后手。
  legal.sort((p, q) => q.deliveries - p.deliveries);
  const chosen = legal[0];
  const state = replay(chosen.candidate, openingHammer);
  const winnerColor = state.totals.amber > state.totals.teal ? 'amber' : 'teal';
  const winner = winnerColor === 'amber' ? amberId : tealId;
  const loser = winner === amberId ? tealId : amberId;
  const hammerId = openingHammer === 'amber' ? amberId : tealId;

  // 资格赛后手次数：逐局统计该队持有后手的局数。
  const hammers = {[aId]: 0, [bId]: 0};
  for (const end of state.ends) hammers[end.hammer === 'amber' ? amberId : tealId] += 1;

  return {
    aId, bId, amberId, tealId, openingHammer, hammerId,
    score: {[amberId]: state.totals.amber, [tealId]: state.totals.teal},
    ends: state.ends.map(end => ({
      index: end.index,
      hammer: end.hammer === 'amber' ? amberId : tealId,
      team: end.points.team ? (end.points.team === 'amber' ? amberId : tealId) : null,
      points: end.points.points,
    })),
    winner, loser,
    hammers,
    deliveries: state.history.length,
    state,
  };
}

// 汇总全部资格赛：未完赛不计成绩、后手或交手；队色或实投冲突直接抛出停排。
export function qualify(entries, replays) {
  const ids = new Set(entries.map(entry => entry.id));
  const groups = new Map();
  for (const item of replays) {
    const pair = item.pair ?? item.matchup;
    if (!Array.isArray(pair) || pair.length !== 2) throw new Error('录像缺少对阵双方编号，编排停止。');
    const aId = Number(pair[0]), bId = Number(pair[1]);
    if (!ids.has(aId) || !ids.has(bId)) throw new Error(`录像对阵 ${aId}-${bId} 含未报名编号，编排停止。`);
    if (aId === bId) throw new Error(`报名号 ${aId} 不能与自身对阵，编排停止。`);
    const [lo, hi] = aId < bId ? [aId, bId] : [bId, aId];
    const key = `${lo}|${hi}`;
    if (!groups.has(key)) groups.set(key, {aId: lo, bId: hi, candidates: []});
    groups.get(key).candidates.push(item.replay ?? item);
  }

  const table = new Map(entries.map(entry => [entry.id, {
    id: entry.id, color: entry.color, name: entry.name,
    wins: 0, losses: 0, scored: 0, conceded: 0, difference: 0, hammers: 0, played: 0,
  }]));
  const meetings = new Set();
  const matchups = [];
  for (const {aId, bId, candidates} of groups.values()) {
    const result = resolveMatchup(aId, bId, candidates, entries);
    if (!result) continue; // 全部未完赛：不计成绩、后手或交手
    matchups.push(result);
    meetings.add(`${aId}|${bId}`);
    const {winner, loser, amberId, tealId, score, hammers} = result;
    for (const id of [aId, bId]) {
      const row = table.get(id);
      const other = id === amberId ? tealId : amberId;
      row.played += 1;
      row.wins += winner === id ? 1 : 0;
      row.losses += loser === id ? 1 : 0;
      row.scored += score[id];
      row.conceded += score[other];
      row.difference = row.scored - row.conceded;
      row.hammers += hammers[id];
    }
  }
  return {standings: [...table.values()], meetings, matchups};
}
