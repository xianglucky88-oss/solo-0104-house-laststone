import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulateShot} from '../physics.js';
import {evaluatePlan, guardFoul} from '../validate.js';

const baseOrder = {
  turn: 6,
  initialBoard: [
    {id: 11, team: 'amber', x: 6.0, y: 20.0},
    {id: 21, team: 'amber', x: 6.0, y: 29.0},
    {id: 31, team: 'teal', x: 3.2, y: 21.0},
  ],
  gates: {
    41: {a: {x: 5.2, y: 15.5}, b: {x: 6.8, y: 15.5}, dir: {x: 0, y: 1}},
    11: {a: {x: 5.3, y: 22.4}, b: {x: 6.7, y: 22.4}, dir: {x: 0, y: 1}},
  },
  requiredContacts: [11, 21],
  ownStayMax: 4.0,
};
const board = () => baseOrder.initialBoard.map(s => ({...s}));
const delivery = (aimX = 6, weight = 0.5) => ({id: 41, team: 'teal', aimX, weight});

test('合规两壶连打：依次过两门、首碰11连碰21、21出界、己壶41留营', () => {
  const trace = simulateShot(board(), delivery(6, 0.5), baseOrder);
  assert.equal(trace.ok, true);
  assert.deepEqual(trace.contacts.map(c => c.to), [11, 21]);
  assert.deepEqual(trace.off, [21]);
  const own = trace.finalStones.find(s => s.id === 41);
  assert.ok(Math.hypot(own.x - 6, own.y - 23) <= 4.0);
});

test('低投量无连碰时判失败', () => {
  const trace = simulateShot(board(), delivery(5.8, 0.4), baseOrder);
  assert.equal(trace.ok, false);
  assert.match(trace.foul.reason, /连碰/);
});

test('首碰对象错误被拒：横向偏移使路径先贴近他壶', () => {
  // 99 放在 y=17 的路径上（瞄点 5.4），先于 11(y=20) 成为首碰；放宽第一道门让路径通过。
  const moved = {
    ...baseOrder,
    initialBoard: [
      {id: 11, team: 'amber', x: 6.0, y: 20.0},
      {id: 21, team: 'amber', x: 6.0, y: 29.0},
      {id: 99, team: 'amber', x: 5.4, y: 17.0},
    ],
    gates: {
      ...baseOrder.gates,
      41: {a: {x: 4.8, y: 15.5}, b: {x: 6.8, y: 15.5}, dir: {x: 0, y: 1}},
    },
    requiredContacts: [11, 21],
  };
  const trace = simulateShot(moved.initialBoard, delivery(5.4, 0.6), moved);
  assert.equal(trace.ok, false);
  assert.match(trace.foul.reason, /首碰对象错误/);
  assert.equal(trace.struck, 99);
});

test('出手壶未过第一道门即犯规', () => {
  const order = {
    ...baseOrder,
    gates: {
      ...baseOrder.gates,
      41: {a: {x: 7.5, y: 15.5}, b: {x: 8.5, y: 15.5}, dir: {x: 0, y: 1}}, // 路径 x≈6 不经过
    },
  };
  const trace = simulateShot(board(), delivery(6, 0.6), order);
  assert.equal(trace.ok, false);
  assert.match(trace.foul.reason, /第一道门/);
});

test('第一壶未过第二道门即犯规', () => {
  const order = {
    ...baseOrder,
    gates: {
      ...baseOrder.gates,
      11: {a: {x: 7.0, y: 22.4}, b: {x: 8.0, y: 22.4}, dir: {x: 0, y: 1}}, // 被碰壶 x≈6 不经过
    },
  };
  const trace = simulateShot(board(), delivery(6, 0.6), order);
  assert.equal(trace.ok, false);
  assert.match(trace.foul.reason, /第一壶/);
});

test('反向门不被承认', () => {
  const order = {
    ...baseOrder,
    gates: {
      ...baseOrder.gates,
      41: {a: {x: 5.2, y: 15.5}, b: {x: 6.8, y: 15.5}, dir: {x: 0, y: -1}},
    },
  };
  const trace = simulateShot(board(), delivery(6, 0.6), order);
  assert.equal(trace.ok, false);
});

test('碰壶同刻过门无效：门置于首碰点同刻位置', () => {
  // 出手壶在 y=20 处发生首碰；把门也放在该位移段末端。
  const order = {
    ...baseOrder,
    gates: {
      ...baseOrder.gates,
      41: {a: {x: 5.1, y: 20.0}, b: {x: 6.9, y: 20.0}, dir: {x: 0, y: 1}},
    },
  };
  const trace = simulateShot(board(), delivery(6, 0.6), order);
  assert.equal(trace.ok, false);
  assert.match(trace.foul.reason, /同刻/);
});

test('保护期移除对手守壶判犯规（单元）', () => {
  const guard = {id: 11, team: 'amber', x: 11.3, y: 21.5}; // 营外、y<23
  const order = {turn: 0};
  const delivery = {id: 41, team: 'teal'};
  const trace = {off: [11]};
  assert.deepEqual(guardFoul(order, [guard], trace, delivery),
    {reason: '保护期移除对手守壶', id: 11});
});

test('保护期之后移除守壶不犯规', () => {
  const guard = {id: 11, team: 'amber', x: 11.3, y: 21.5};
  assert.equal(guardFoul({turn: 5}, [guard], {off: [11]}, {team: 'teal'}), null);
});

test('移除的是营内壶或己方守壶不犯规', () => {
  const inHouseStone = {id: 11, team: 'amber', x: 6, y: 22}; // 距 tee 1，营内
  assert.equal(guardFoul({turn: 0}, [inHouseStone], {off: [11]}, {team: 'teal'}), null);
  const own = {id: 12, team: 'teal', x: 11.3, y: 21.5};
  assert.equal(guardFoul({turn: 0}, [own], {off: [12]}, {team: 'teal'}), null);
});

test('整组合规且犯规复位耗投', () => {
  const plan = {deliveries: [delivery(6, 0.5)]};
  const r = evaluatePlan(baseOrder, plan);
  assert.equal(r.ok, true);
  assert.equal(r.shots[0].reset, false);
});

test('端到端犯规复位耗投：门移到路径外，场面恢复初盘', () => {
  const order = {
    ...baseOrder,
    gates: {
      ...baseOrder.gates,
      41: {a: {x: 7.6, y: 15.5}, b: {x: 8.6, y: 15.5}, dir: {x: 0, y: 1}},
    },
  };
  const before = order.initialBoard.map(s => ({...s}));
  const r = evaluatePlan(order, {deliveries: [delivery(6, 0.6)]});
  assert.equal(r.ok, false);
  assert.equal(r.shots[0].reset, true);
  assert.deepEqual(r.finalBoard, before); // 复位回初盘
});
