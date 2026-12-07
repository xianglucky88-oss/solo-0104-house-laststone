// 物理与计分模拟层：复用 ../domain 的几何规则，不依赖浏览器或对局状态机。
import {destination} from '../domain/landing.js';
import {pointAt} from '../domain/aim.js';
import {obstruction} from '../domain/guards.js';
import {resolveContact} from '../domain/collision.js';
import {partition} from '../domain/removals.js';
import {scoring} from '../domain/scoring.js';
import {inHouse} from '../domain/house.js';
import {protectedDeliveries} from '../domain/rules.js';

// 一次投壶的确定性结果：返回场上壶、离场壶、接触壶、目标点。
export function simulate(stones, action, id, team) {
  const target = destination(action);
  const struck = obstruction(stones, target, action.turn);
  const arrival = {id, team, ...target};
  const result = struck
    ? resolveContact(stones, struck, {...arrival, ...pointAt(target, action.turn, struck.y)}, action)
    : {stones: [...stones, arrival], contacts: []};
  const part = partition(result.stones);
  return {active: part.active, off: part.off, contacts: result.contacts, target, struck: struck?.id ?? null};
}

// 保护期犯规判定（与 domain/protection.js 同规则），返回被犯规的对手壶 id 或 null。
export function protectionFoul(off, original, team, turn) {
  if (turn >= protectedDeliveries) return null;
  const hit = original.find(s => s.team !== team && s.y < 23 && !inHouse(s) && off.some(r => r.id === s.id));
  return hit ? hit.id : null;
}

// 应用一投：若保护期犯规则局面回滚（仅该投壶离场）。
export function applyShot(board, action, id, team, turn) {
  const sim = simulate(board, action, id, team);
  const foul = protectionFoul(sim.off, board, team, turn);
  if (foul !== null) {
    return {board, off: [id], contacts: [], foul, struck: null, target: sim.target};
  }
  return {board: sim.active, off: sim.off.map(s => s.id), contacts: sim.contacts, foul: null,
    struck: sim.struck, target: sim.target};
}

export {scoring};
