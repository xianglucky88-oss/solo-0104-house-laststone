// 六投双打轮换赛：录像录制与复验。
//
// 录像须按实投手、调阵、犯规、边区和后手复验；互换投手的记录一律拒绝。
// 普通赛录像（house-laststone/1）交由既有回放器兼容处理。
import {LEGACY_RECORDING_FORMAT, RECORDING_FORMAT} from './constants.js';
import {createEndState, applyDelivery, closeEnd, expectedThrower, nextHammer} from './engine.js';
import {replanSchedule} from './schedule.js';
import {replay as legacyReplay} from '../domain/replay.js';

export class ReplayError extends Error {
  constructor(reason, details = undefined) {
    super(reason);
    this.name = 'ReplayError';
    this.details = details;
  }
}

const clone = value => JSON.parse(JSON.stringify(value));

// 录制器：跟随真实对局收集投壶、调阵与边区使用，导出可复验 JSON。
export class Recorder {
  constructor(match) {
    this.match = match;
    this.initialSchedules = clone(match.schedules);
    this.adjustments = [];
    this.ends = [];
    this.state = null;
    this.endInput = null;
  }

  startEnd({index, hammer, edgeMove = null, edgeMoveUsed = this.match.edgeMoveUsed}) {
    this.endInput = {index, hammer, edgeMove};
    this.state = createEndState({index, hammer, lineups: this.currentLineups(), edgeMove, edgeMoveUsed});
    if (edgeMove) this.match.edgeMoveUsed[edgeMove] = (this.match.edgeMoveUsed[edgeMove] ?? 0) + 1;
    return this.state;
  }

  currentLineups() {
    // 单局状态持有与整场一致的 {队伍 id: 逐局阵容数组}，引擎按局号取用。
    const lineups = {};
    for (const team of this.match.spec.teams) lineups[team.id] = this.match.schedules[team.id];
    return lineups;
  }

  deliver({playerId, outcome}) {
    this.state = applyDelivery(this.state, {playerId, outcome});
    return this.state;
  }

  recordAdjustment(record) {
    this.adjustments.push(clone(record));
  }

  finishEnd() {
    const closed = closeEnd(this.state);
    this.ends.push({
      ...this.endInput,
      deliveries: clone(closed.deliveries),
      result: clone(closed.result),
    });
    const hammer = nextHammer(closed.hammer, closed.result);
    this.state = null;
    this.endInput = null;
    return {hammer, result: closed.result};
  }

  encode() {
    return {
      format: RECORDING_FORMAT,
      spec: clone(this.match.spec),
      initialSchedules: this.initialSchedules,
      adjustments: clone(this.adjustments),
      edgeMoveUsed: clone(this.match.edgeMoveUsed),
      ends: clone(this.ends),
    };
  }
}

function assertLike(actual, expected, label, endIndex) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new ReplayError(`第 ${endIndex + 1} 局${label}与录像不一致。`, {actual, expected});
  }
}

// 严格复验六投双打录像，返回重建后的局结果与累计比分。
export function verifyRecording(data) {
  if (!data || typeof data !== 'object') throw new ReplayError('录像格式无效。');
  if (data.format === LEGACY_RECORDING_FORMAT) {
    // 兼容普通赛录像：沿用既有回放器，不套用双打专属约束。
    return {kind: 'legacy', state: legacyReplay(data)};
  }
  if (data.format !== RECORDING_FORMAT) throw new ReplayError(`不支持的录像格式：${data.format}`);

  const {spec} = data;
  if (!spec || !Array.isArray(spec.teams) || spec.teams.length !== 2) throw new ReplayError('赛单数据非法。');
  const teams = Object.fromEntries(spec.teams.map(team => [team.id, team]));
  const ends = data.ends ?? [];
  if (ends.length === 0) throw new ReplayError('录像不含任何局记录。');

  // 1) 开赛先排全场：录像初始排阵必须满足全部硬约束（允许是任一可行解）。
  const schedules = {};
  for (const team of spec.teams) {
    const recorded = data.initialSchedules?.[team.id];
    if (!recorded || recorded.length !== spec.ends) throw new ReplayError(`队伍 ${team.id} 缺少全场初始排阵。`);
    validateFullPlan(team, spec, recorded);
    schedules[team.id] = clone(recorded);
  }

  // 2) 调阵复验：每次调阵必须以当时已完局为固定前缀，且重排结果与录像一致。
  const adjustmentsByEnd = new Map();
  for (const record of data.adjustments ?? []) {
    if (!adjustmentsByEnd.has(record.afterEnd)) adjustmentsByEnd.set(record.afterEnd, []);
    adjustmentsByEnd.get(record.afterEnd).push(record);
    const team = teams[record.teamId];
    if (!team) throw new ReplayError(`调阵属于未知队伍：${record.teamId}`);
    const played = schedules[team.id].slice(0, record.afterEnd);
    const announced = schedules[team.id].map(line => ({...line}));
    const replanned = replanSchedule(team, spec.ends, played, {
      availability: record.availability ?? undefined,
      fixed: record.fixed ?? undefined,
      announced,
    });
    const after = record.after ?? replanned.lineups;
    assertLike(after, replanned.lineups, '调阵结果', record.afterEnd - 1);
    if (record.changes !== undefined && record.changes !== replanned.changes) {
      throw new ReplayError('调阵换人总数与录像不符。', {recorded: record.changes, replay: replanned.changes});
    }
    schedules[team.id] = clone(replanned.lineups);
  }

  // 3) 逐局按实投手、犯规、边区、后手复验。
  let hammer = spec.initialHammer;
  const edgeUsage = {};
  const totals = Object.fromEntries(spec.teams.map(team => [team.id, 0]));
  const summaries = [];
  for (let e = 0; e < ends.length; e += 1) {
    const recordedEnd = ends[e];
    if (recordedEnd.index !== e) throw new ReplayError(`第 ${e + 1} 局编号不连续。`);
    for (const record of adjustmentsByEnd.get(e) ?? []) {
      schedules[record.teamId] = clone(record.after);
    }
    if (recordedEnd.hammer !== hammer) {
      throw new ReplayError(`第 ${e + 1} 局后手复验失败：应为 ${hammer}，录像为 ${recordedEnd.hammer}。`);
    }
    // 单局状态持有逐局阵容数组，由引擎按当前局号取 {one, two}。
    const lineups = schedules;
    const edgeMove = recordedEnd.edgeMove ?? null;
    if (edgeMove && edgeMove !== hammer) {
      throw new ReplayError(`第 ${e + 1} 局边区调动只能由后手队申请。`);
    }
    if (edgeMove && (edgeUsage[edgeMove] ?? 0) >= 1) {
      throw new ReplayError(`队伍 ${edgeMove} 边区调动超出全场一次限制。`);
    }
    // createEndState 期望不含当前局的历史累计用量，当前局由其内部计入。
    let state = createEndState({index: e, hammer, lineups, edgeMove, edgeMoveUsed: {...edgeUsage}});
    if (edgeMove) {
      edgeUsage[edgeMove] = (edgeUsage[edgeMove] ?? 0) + 1;
      const moved = state.board.find(stone => stone.preset && stone.kind === 'front' && stone.team === hammer);
      if (moved.x !== 2 || moved.y !== 18) throw new ReplayError(`第 ${e + 1} 局边区预置壶位复验失败。`);
    }

    const deliveries = recordedEnd.deliveries ?? [];
    for (const entry of deliveries) {
      const expected = expectedThrower(state, entry.index);
      // 拒绝互换投手：实投手必须等于排阵公告选手。
      if (entry.playerId !== expected.playerId || entry.team !== expected.team) {
        throw new ReplayError(
          `第 ${e + 1} 局第 ${entry.index + 1} 投投手互换，拒绝录像。`,
          {expected, recorded: {team: entry.team, playerId: entry.playerId}},
        );
      }
      const before = state.board;
      // 录像记录的是结算后真实结果；犯规投用原始投壶结果触发引擎的复位裁决。
      const outcome = entry.rawOutcome ?? {board: entry.board, off: entry.off};
      state = applyDelivery(state, {playerId: entry.playerId, outcome});
      const actual = state.deliveries.at(-1);
      if (actual.foul !== (entry.foul ?? null)) {
        throw new ReplayError(`第 ${e + 1} 局第 ${entry.index + 1} 投犯规标记复验失败。`,
          {recorded: entry.foul ?? null, replay: actual.foul});
      }
      assertLike(actual.board, entry.board, `第 ${entry.index + 1} 投场上壶位`, e);
      assertLike(actual.off, entry.off ?? [], `第 ${entry.index + 1} 投出界壶`, e);
      if (actual.foul) {
        // 复位耗投：犯规后场面必须与该投前完全一致，且该投仍占用投次。
        assertLike(actual.board, before, `第 ${entry.index + 1} 投复位场面`, e);
      }
    }
    if (state.deliveries.length !== 12) throw new ReplayError(`第 ${e + 1} 局投壶数量不足。`);
    const closed = closeEnd(state);
    assertLike(closed.result, recordedEnd.result, '计分结果', e);
    if (closed.result.team) totals[closed.result.team] += closed.result.points;
    summaries.push({index: e, hammer, result: closed.result});
    hammer = nextHammer(hammer, closed.result);
  }

  // 边区累计使用量与录像声明交叉核对。
  const declared = data.edgeMoveUsed ?? {};
  for (const team of spec.teams) {
    if ((declared[team.id] ?? 0) !== (edgeUsage[team.id] ?? 0)) {
      throw new ReplayError(`队伍 ${team.id} 边区使用次数与逐局声明不一致。`,
        {declared: declared[team.id] ?? 0, replayed: edgeUsage[team.id] ?? 0});
    }
  }

  return {kind: 'sixstone', totals, hammer, ends: summaries, schedules, edgeUsage};
}

// 不依赖求解器最优性，独立校验一份全场排阵满足全部硬约束。
function validateFullPlan(team, spec, lineups) {
  const availability = spec.availability?.[team.id] ?? null;
  const counts = new Map();
  let previousOne = null;
  for (let i = 0; i < lineups.length; i += 1) {
    const line = lineups[i];
    const one = team.players.find(p => p.id === line.one);
    const two = team.players.find(p => p.id === line.two);
    if (!one || !two) throw new ReplayError(`队伍 ${team.id} 第 ${i + 1} 局排阵含未知选手。`);
    if (!one.eligible.includes('one') || !two.eligible.includes('two')) {
      throw new ReplayError(`队伍 ${team.id} 第 ${i + 1} 局位置资格不符。`);
    }
    const base = team.availability?.[i] ?? team.players.map(p => p.id);
    const extra = availability?.[i] ?? null;
    const effective = extra ? (team.availability ? base.filter(id => extra.includes(id)) : [...extra]) : base;
    if (!effective.includes(line.one) || !effective.includes(line.two)) {
      throw new ReplayError(`队伍 ${team.id} 第 ${i + 1} 局排阵违反可用名单。`);
    }
    if (line.one === previousOne) throw new ReplayError(`队伍 ${team.id} 第 ${i + 1} 局一号连任。`);
    previousOne = line.one;
    counts.set(line.one, (counts.get(line.one) ?? 0) + 1);
    const pair = [line.one, line.two].sort();
    if (team.forbiddenPairs.some(p => p[0] === pair[0] && p[1] === pair[1])) {
      throw new ReplayError(`队伍 ${team.id} 第 ${i + 1} 局触发禁配。`);
    }
  }
  for (const record of team.players) {
    if (!record.range) continue;
    const have = counts.get(record.id) ?? 0;
    if (have < record.range[0] || have > record.range[1]) {
      throw new ReplayError(`选手 ${record.id} 一号局数 ${have} 超出区间 [${record.range[0]}, ${record.range[1]}]。`);
    }
  }
}
