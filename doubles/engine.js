// 六投双打轮换赛：对局引擎。
//
// 投序为每队 前一、后一、后二、前二、前一、后一；双方按非后手先投交替。
// 中区预置前手壶 (6,18)、后手壶 (10,23)；后手队全场可一次把本方前手壶移到边区 (2,18)。
// 每队前两投若移动对方预置壶或使其出界，复位且该投照耗（犯规照计）；之后无普通五投保护。
import {
  EARLY_FOUL_LIMIT, EDGE_MOVES_PER_MATCH, EDGE_POSITION, EPS,
  PRESET_BACK, PRESET_FRONT, THROW_ORDER, TOTAL_DELIVERIES,
} from './constants.js';
import {rival} from '../domain/teams.js';
import {scoring as scoreBoard} from '../domain/scoring.js';
import {RuleViolationError} from './model.js';
import {replanSchedule} from './schedule.js';

function presetStone(team, kind, position) {
  return {id: `preset:${team}:${kind}`, team, kind, preset: true, x: position.x, y: position.y};
}

// 创建一局初始状态。edgeMove 声明哪支后手队使用全场唯一一次边区调动。
export function createEndState({index, hammer, lineups, edgeMove = null, edgeMoveUsed = {}}) {
  if (!lineups?.[hammer] || !lineups?.[rival(hammer)]) throw new Error('两队阵容均须齐备。');
  if (edgeMove && edgeMove !== hammer) throw new RuleViolationError('只有后手队可申请边区调动。');
  const used = {...edgeMoveUsed};
  const board = [];
  for (const team of Object.keys(lineups)) {
    const isHammer = team === hammer;
    const front = presetStone(team, 'front', isHammer && edgeMove === team ? EDGE_POSITION : PRESET_FRONT);
    const back = presetStone(team, 'back', PRESET_BACK);
    board.push(front, back);
  }
  if (edgeMove) {
    if ((used[edgeMove] ?? 0) >= EDGE_MOVES_PER_MATCH) throw new RuleViolationError('该队边区调动全场限一次。');
    used[edgeMove] = (used[edgeMove] ?? 0) + 1;
  }
  return {
    index,
    hammer,
    lineups,
    board,
    deliveries: [],
    closed: false,
    result: null,
    edgeMove: edgeMove ?? null,
    edgeMoveUsed: used,
  };
}

// 该投应由哪支队伍、哪位选手、哪个位置出手（0 基 deliveryIndex）。
export function expectedThrower(state, deliveryIndex) {
  if (!Number.isInteger(deliveryIndex) || deliveryIndex < 0 || deliveryIndex >= TOTAL_DELIVERIES) {
    throw new RuleViolationError('投次超出本局范围。');
  }
  const team = deliveryIndex % 2 === 0 ? rival(state.hammer) : state.hammer;
  const order = THROW_ORDER[Math.floor(deliveryIndex / 2)];
  const playerId = state.lineups[team][state.index][order.slot];
  return {team, playerId, slot: order.slot, position: order.position, teamThrowIndex: Math.floor(deliveryIndex / 2)};
}

function samePosition(a, b) {
  return Math.abs(a.x - b.x) <= EPS && Math.abs(a.y - b.y) <= EPS;
}

function findPreset(board, id) {
  return board.find(stone => stone.id === id);
}

// 前两投犯规：对方任一预置壶被移动或出界。
function detectPresetFoul(before, after, team) {
  for (const stone of before) {
    if (!stone.preset || stone.team === team) continue;
    const now = findPreset(after, stone.id);
    if (!now || !samePosition(now, stone)) return stone;
  }
  return null;
}

function validateOutcome(outcome, id, team, before) {
  if (!outcome || !Array.isArray(outcome.board)) throw new RuleViolationError('投壶结果必须给出完整场上壶位 board。');
  const known = new Set(before.map(stone => stone.id));
  known.add(id);
  for (const stone of outcome.board) {
    if (typeof stone.id !== 'string' || typeof stone.team !== 'string' ||
        !Number.isFinite(stone.x) || !Number.isFinite(stone.y)) {
      throw new RuleViolationError('场上壶位数据非法。');
    }
    if (!known.has(stone.id)) throw new RuleViolationError(`结果出现未知壶 id：${stone.id}`);
  }
  const thrown = outcome.board.find(stone => stone.id === id);
  if (thrown && thrown.team !== team) throw new RuleViolationError('新壶归属队伍错误。');
  return outcome.off ?? [];
}

// 执行一次投壶。outcome.board 为投壶结算后的完整在场壶位（出界壶不在其中）。
// 拒绝互换投手：playerId 与排阵公告不符即报错，不消耗投次。
export function applyDelivery(state, {playerId, outcome}) {
  if (state.closed) throw new RuleViolationError('本局已结束。');
  const deliveryIndex = state.deliveries.length;
  const expected = expectedThrower(state, deliveryIndex);
  if (playerId !== expected.playerId) {
    throw new RuleViolationError(
      `投手与排阵不符：第 ${deliveryIndex + 1} 投应为 ${expected.team} 队 ${expected.playerId}（${expected.position}手${expected.slot}号），实投 ${playerId}。`,
      {expected, actual: playerId},
    );
  }
  const id = `stone:${state.index}:${deliveryIndex + 1}`;
  const off = validateOutcome(outcome, id, expected.team, state.board);
  const before = state.board;
  let board = outcome.board.map(stone => ({...stone}));
  let foul = null;

  if (expected.teamThrowIndex < EARLY_FOUL_LIMIT) {
    foul = detectPresetFoul(before, board, expected.team);
    if (foul) {
      // 复位耗投：场面恢复到投壶前，新壶与被带离的其他壶全部作废，该投照计、犯规照计。
      board = before.map(stone => ({...stone}));
    }
  }

  const entry = {
    index: deliveryIndex,
    team: expected.team,
    playerId,
    slot: expected.slot,
    position: expected.position,
    teamThrowIndex: expected.teamThrowIndex,
    id,
    foul: foul ? foul.id : null,
    rawOutcome: {board: outcome.board.map(stone => ({...stone})), off: [...off]},
    off: foul ? [id, ...off.filter(value => value !== id)] : off,
    board: board.map(stone => ({...stone})),
  };
  const next = {
    ...state,
    board,
    deliveries: [...state.deliveries, entry],
  };
  return next.deliveries.length === TOTAL_DELIVERIES ? closeEnd(next) : next;
}

// 预置壶计分：与普通壶一同按壶心距离裁决。
export function closeEnd(state) {
  if (state.closed) return state;
  const points = scoreBoard(state.board);
  const result = {
    team: points.team,
    points: points.points,
    ids: points.ids,
    rows: points.rows,
  };
  return {...state, closed: true, result};
}

// 后手交接：有得分方时交给未得分队；空白局沿用原后手。
export function nextHammer(hammer, result) {
  if (!result.team) return hammer;
  return rival(result.team);
}

// 整场容器：赛单与全场排阵在此固定，局间调阵与边区使用留痕，供录像复验。
// schedules 为 {队伍 id: 逐局阵容数组}。
export function createMatch({spec, schedules, firstHammer = spec.initialHammer}) {
  for (const team of spec.teams) {
    if (!Array.isArray(schedules[team.id]) || schedules[team.id].length !== spec.ends) {
      throw new Error(`队伍 ${team.id} 缺少与总局数一致的全场排阵。`);
    }
  }
  return {
    spec,
    schedules: Object.fromEntries(Object.entries(schedules).map(([teamId, rows]) =>
      [teamId, rows.map(line => ({...line}))])),
    adjustments: [],
    edgeMoveUsed: {},
    hammer: firstHammer,
    ends: [],
    finished: false,
  };
}

// 局间缺席或换位：调用排阵器重排，返回更新后的整场对象与调阵记录。
// 已完局不得改写；犯规局实打局数已在排阵区间中照计。
export function applyAdjustment(match, {afterEnd, teamId, availability = null, fixed = null, reason = ''}) {
  const team = match.spec.teams.find(t => t.id === teamId);
  if (!team) throw new Error(`未知队伍：${teamId}`);
  const played = match.schedules[teamId].slice(0, afterEnd);
  const announced = match.schedules[teamId].map(line => ({...line}));
  const replanned = replanSchedule(team, match.spec.ends, played, {availability, fixed, announced});
  const before = match.schedules[teamId];
  const record = {
    afterEnd,
    teamId,
    reason,
    availability: availability ? availability.map(row => [...row]) : null,
    fixed: fixed ? Object.fromEntries(Object.entries(fixed).map(([k, v]) => [k, {...v}])) : null,
    before: before.map(line => ({...line})),
    after: replanned.lineups.map(line => ({...line})),
    changes: replanned.changes,
  };
  return {
    match: {
      ...match,
      schedules: {...match.schedules, [teamId]: replanned.lineups},
      adjustments: [...match.adjustments, record],
    },
    adjustment: record,
  };
}
