import {reach, inHouse} from './house.js';
import {closeEnd} from './end.js';

export const units = Object.freeze({m: '米', dm: '分米', cm: '厘米'});
const perMeter = {m: 1, dm: 10, cm: 100};

export function gaugeFor(unit, cap) {
  if (!Object.hasOwn(units, unit)) throw new Error('量尺单位无效。');
  const limit = cap ?? Math.floor(reach * perMeter[unit] + 1e-9);
  if (!Number.isInteger(limit) || limit < 0 || limit > 100000) throw new Error('量壶刻度上限无效。');
  return {unit, cap: limit};
}

export function conclude(state) {
  if (!state.gauge) return closeEnd(state);
  const stones = state.board.filter(inHouse).map(s => ({id: s.id, team: s.team})).sort((a, b) => a.id - b.id);
  return evaluate({...state, measure: {stones, readings: []}});
}

export function addReading(state, reading) {
  const session = state.measure;
  if (!session) throw new Error('当前没有进行中的量壶。');
  const readings = [...session.readings, normalize(session, state.gauge, reading)];
  if (!feasible(constraints(session.stones, state.gauge.cap, readings).edges, session.stones.length + 2))
    throw new Error('量壶读数与已有记录矛盾。');
  return evaluate({...state, measure: {...session, readings}});
}

function evaluate(state) {
  const outcome = adjudicate(state.measure.stones, state.gauge.cap, state.measure.readings);
  if (!outcome) return state;
  const points = {team: outcome.team, points: outcome.ids.length, ids: outcome.ids};
  return closeEnd(state, points, {unit: state.gauge.unit, cap: state.gauge.cap, readings: state.measure.readings});
}

function normalize(session, gauge, reading) {
  if (!reading || typeof reading !== 'object') throw new Error('量壶读数无效。');
  const counted = id => session.stones.some(s => s.id === id);
  const tick = value => {
    if (!Number.isInteger(value)) throw new Error('量壶读数须为整数刻度。');
    return value;
  };
  const span = (lo, hi, floor) => {
    lo = Math.max(floor, tick(lo)); hi = Math.min(gauge.cap, tick(hi));
    if (lo > hi) throw new Error('量壶读数与已有记录矛盾。');
    return [lo, hi];
  };
  if (reading.type === 'abs') {
    if (!counted(reading.stone)) throw new Error('读数指向的壶不在可计壶中。');
    const [lo, hi] = span(reading.lo, reading.hi, 0);
    return {type: 'abs', stone: reading.stone, lo, hi};
  }
  if (reading.type === 'diff') {
    if (!counted(reading.a) || !counted(reading.b) || reading.a === reading.b)
      throw new Error('差值读数需选择两枚不同的可计壶。');
    const [lo, hi] = span(reading.lo, reading.hi, -gauge.cap);
    return {type: 'diff', a: reading.a, b: reading.b, lo, hi};
  }
  throw new Error('量壶读数类型无效。');
}

// 差约束系统：边 [u, v, w] 表示 x_v - x_u <= w。节点 0 为零点，1..n 为可计壶，n+1 为参照刻度。
function constraints(stones, cap, readings) {
  const node = new Map(stones.map((s, i) => [s.id, i + 1]));
  const edges = [];
  for (const s of stones) edges.push([0, node.get(s.id), cap], [node.get(s.id), 0, 0]);
  for (const r of readings) {
    if (r.type === 'abs') edges.push([0, node.get(r.stone), r.hi], [node.get(r.stone), 0, -r.lo]);
    else edges.push([node.get(r.b), node.get(r.a), r.hi], [node.get(r.a), node.get(r.b), -r.lo]);
  }
  return {edges, node};
}

function feasible(edges, nodes) {
  const dist = new Array(nodes).fill(0);
  for (let round = 0; round < nodes; round++) {
    let changed = false;
    for (const [u, v, w] of edges) {
      if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; changed = true; }
    }
    if (!changed) return true;
  }
  return false;
}

function adjudicate(stones, cap, readings) {
  const system = constraints(stones, cap, readings);
  const nodes = stones.length + 2, mark = stones.length + 1;
  const base = system.edges;
  const ids = idx => stones[idx - 1].id;
  const amber = [], teal = [];
  stones.forEach((s, i) => (s.team === 'amber' ? amber : teal).push(i + 1));
  const outcomes = [];
  if (!stones.length) outcomes.push({team: null, ids: []});
  else {
    const frame = [[0, mark, cap], [mark, 0, 0]];
    if (amber.length && teal.length) {
      const tied = amber.some(a => teal.some(t => feasible([...base, ...frame,
        [mark, a, 0], [a, mark, 0], [mark, t, 0], [t, mark, 0],
        ...stones.map((_, i) => [i + 1, mark, 0])], nodes)));
      if (tied) outcomes.push({team: null, ids: []});
    }
    for (const [team, own, opp] of [['amber', amber, teal], ['teal', teal, amber]]) {
      if (!own.length) continue;
      if (!opp.length) { outcomes.push({team, ids: own.map(ids).sort((a, b) => a - b)}); continue; }
      for (let mask = 1; mask < (1 << own.length); mask++) {
        const scoring = own.filter((_, k) => mask & (1 << k));
        const rest = own.filter((_, k) => !(mask & (1 << k)));
        const viable = opp.some(t => feasible([...base, ...frame,
          ...opp.map(o => [o, mark, 0]), [mark, t, 0], [t, mark, 0],
          ...scoring.map(s => [mark, s, -1]), ...rest.map(s => [s, mark, 0])], nodes));
        if (viable) outcomes.push({team, ids: scoring.map(ids).sort((a, b) => a - b)});
      }
    }
  }
  return outcomes.length === 1 ? outcomes[0] : null;
}
