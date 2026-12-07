// 两壶连打训练模拟器：严格复用领域代数规则，仅叠加方向门与训练裁决。
// 复用：landing.destination（击打落点）、aim.pointAt（直线路径）、
//       guards.obstruction（首碰，横向 0.9，同刻按 y 再按 id=入场顺序）、
//       collision.resolveContact（推移 power、连碰 power*0.45、连碰半径 1.4）、
//       removals.partition（onSheet 出界）。
import {obstruction} from '../domain/guards.js';
import {resolveContact} from '../domain/collision.js';
import {destination} from '../domain/landing.js';
import {pointAt} from '../domain/aim.js';
import {partition} from '../domain/removals.js';
import {crossesGate} from './geometry.js';

// 单次出手。delivery: {id, team, aimX, weight}
// order.gates: { [stoneId]: {a,b,dir} }，含出手壶门与第一壶门。
export function simulateShot(staticBoard, delivery, order) {
  const action = {kind: 'hit', turn: 'straight', x: delivery.aimX, weight: delivery.weight};
  const target = destination(action);
  const trace = {
    ok: true, foul: null, events: [], gateCrosses: [], contacts: [],
    off: [], finalStones: [], target, struck: null, chain: null,
  };

  // 首碰壶：obstruction 已按 y 升序、再按 id（入场顺序）排序，0.9 横向阈值。
  const struck = obstruction(staticBoard, target, 'straight');
  if (!struck) {
    trace.ok = false;
    trace.foul = {reason: '未发生首碰，无法构成两壶连打'};
    return finish(trace, staticBoard);
  }
  trace.struck = struck.id;

  // 出手壶在首碰壶 y 处的位置（直线路径）。
  const arriving = {id: delivery.id, team: delivery.team, ...pointAt(target, 'straight', struck.y)};

  // 出手壶过门：入场线 y=12 到首碰点之间，须沿规定方向过 G1。
  const shooterGate = order.gates?.[delivery.id] ?? null;
  if (shooterGate) {
    const entry = pointAt(target, 'straight', 12);
    const t = crossesGate(entry, arriving, shooterGate);
    if (t === null) {
      trace.ok = false;
      trace.foul = {reason: '出手壶未沿规定方向过第一道门', id: delivery.id};
      return finish(trace, staticBoard);
    }
    if (t >= 1 - 1e-9) {
      trace.ok = false;
      trace.foul = {reason: '碰壶同刻过门无效（出手壶门）', id: delivery.id};
      return finish(trace, staticBoard);
    }
    trace.gateCrosses.push({id: delivery.id, t});
  }

  // 首碰对象必须是工单指定的第一枚。
  const required = order.requiredContacts ?? [];
  if (required.length && struck.id !== required[0]) {
    trace.ok = false;
    trace.foul = {reason: '首碰对象错误', expected: required[0], got: struck.id};
    return finish(trace, staticBoard);
  }

  // 预演被碰壶推移位置，用于第一壶门 G2 判定（与 collision.js 同式）。
  const power = 6 + delivery.weight * 4;
  const bumped = {
    x: struck.x + (struck.x - arriving.x) * 1.4,
    y: struck.y + power,
  };

  // 第一壶门：被碰壶位移段 struck→bumped 须沿规定方向过门，且严格早于其连碰/停下。
  const firstGate = order.gates?.[struck.id] ?? null;
  if (firstGate) {
    const t = crossesGate(struck, bumped, firstGate);
    if (t === null) {
      trace.ok = false;
      trace.foul = {reason: '第一壶未沿规定方向过门即停下或连碰', id: struck.id};
      return finish(trace, staticBoard);
    }
    if (t >= 1 - 1e-9) {
      trace.ok = false;
      trace.foul = {reason: '碰壶同刻过门无效（第一壶门）', id: struck.id};
      return finish(trace, staticBoard);
    }
    trace.gateCrosses.push({id: struck.id, t});
  }

  // 领域碰撞：推移 + 1.4 半径内连碰（second 按 y 再按 id 排序，体现入场顺序）。
  const result = resolveContact(staticBoard, struck, arriving, action);
  trace.contacts = result.contacts.map((id, i) => ({
    from: i === 0 ? delivery.id : struck.id, to: id, first: i === 0,
  }));
  trace.chain = result.contacts.length > 1 ? result.contacts[1] : null;

  if (required.length > 1 && trace.chain !== required[1]) {
    trace.ok = false;
    trace.foul = {reason: '连碰对象错误或未形成连碰', expected: required[1], got: trace.chain};
    return finish(trace, result.stones);
  }

  const {active, off} = partition(result.stones);
  trace.off = off.map(s => s.id);
  trace.events.push({kind: 'contact', ids: result.contacts});
  return finish(trace, active);
}

function finish(trace, stones) {
  trace.finalStones = stones.map(s => ({id: s.id, team: s.team, x: s.x, y: s.y}));
  return trace;
}
