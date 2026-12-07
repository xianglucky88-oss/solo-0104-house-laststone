// 工单合规裁决：在出手模拟结果上核对工单全部硬性条件。
import {simulateShot} from './physics.js';
import {inHouse, measure} from '../domain/house.js';

// 顺序模拟 plan 中的各次出手；犯规则复位、耗投（场面恢复到该投之前）。
export function runDrill(order, plan) {
  let board = order.initialBoard.map(s => ({...s}));
  const shots = [];
  for (const d of plan.deliveries) {
    const delivery = {id: d.id, team: d.team, aimX: d.aimX, weight: d.weight};
    const trace = simulateShot(board, delivery, order);
    const reset = trace.foul !== null;
    shots.push({delivery, trace, reset});
    if (!reset) board = trace.finalStones.map(s => ({...s}));
  }
  return {board, shots};
}

// 守壶保护：保护期（turn<5）移除对手守壶（y<23 且不在营）即犯规复位。
export function guardFoul(order, beforeBoard, trace, delivery) {
  if (order.turn >= 5) return null;
  const removed = new Set(trace.off);
  const victim = beforeBoard.find(s => s.team !== delivery.team && s.y < 23 &&
    !inHouse(s) && removed.has(s.id));
  return victim ? {reason: '保护期移除对手守壶', id: victim.id} : null;
}

// 单次出手的工单合规性。
export function evaluateShot(order, beforeBoard, delivery, trace) {
  const failures = [];
  if (trace.foul) failures.push(trace.foul);
  const gf = guardFoul(order, beforeBoard, trace, delivery);
  if (gf) failures.push(gf);

  // 两个门都必须实际通过（physics 已强校验，这里复核记录）。
  for (const id of Object.keys(order.gates ?? {}).map(Number)) {
    if (!trace.gateCrosses.some(g => g.id === id)) {
      failures.push({reason: '未过规定方向门', id});
    }
  }

  // 两壶连打链：工单要求两枚指定碰撞壶时，必须真实形成至少两次接触。
  const required = order.requiredContacts ?? [];
  const hitIds = trace.contacts.map(c => c.to);
  for (const req of required) {
    if (!hitIds.includes(req)) failures.push({reason: '未碰撞指定壶', id: req});
  }
  if (required.length >= 2 && trace.contacts.length < 2) {
    failures.push({reason: '未形成两壶连打链', contacts: trace.contacts.length});
  }

  // 己壶留营距离上限：仍在场的己壶须在营内，且壶心到 tee 距离不超过上限。
  const own = trace.finalStones.filter(s => s.team === delivery.team);
  for (const s of own) {
    const d = measure(s);
    if (!inHouse(s)) failures.push({reason: '己壶未留营', id: s.id, distance: d});
    else if (d > order.ownStayMax + 1e-9) {
      failures.push({reason: '己壶留营距离超上限', id: s.id, distance: d, max: order.ownStayMax});
    }
  }

  return {ok: failures.length === 0, failures, contacts: trace.contacts, off: trace.off, own};
}

// 整组训练合规。
export function evaluatePlan(order, plan) {
  const {board, shots} = runDrill(order, plan);
  const allFailures = [];
  let cursor = order.initialBoard.map(s => ({...s}));
  for (const {delivery, trace, reset} of shots) {
    const r = evaluateShot(order, cursor, delivery, trace);
    if (!r.ok) allFailures.push({delivery: delivery.id, failures: r.failures});
    if (!reset) cursor = trace.finalStones.map(s => ({...s}));
  }
  return {
    ok: allFailures.length === 0,
    failures: allFailures,
    finalBoard: board,
    shots: shots.map(({delivery, trace, reset}) => ({
      id: delivery.id, aimX: delivery.aimX, weight: delivery.weight,
      contacts: trace.contacts, off: trace.off, gateCrosses: trace.gateCrosses,
      foul: trace.foul, reset: !!reset, finalStones: trace.finalStones,
    })),
  };
}
