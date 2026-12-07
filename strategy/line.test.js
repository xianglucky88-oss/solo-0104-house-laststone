import assert from 'node:assert/strict';
import {plannedLine, publicHint} from './line.js';
import {normalizeOrder} from './order.js';

const order = normalizeOrder({
  budget: 0, shotsLeft: 1, team: 'amber',
  plates: [{id: 'A', publicStones: [{id: 'G', team: 'teal', x: 6, y: 16}],
    hidden: {id: 'SECRET', team: 'teal', x: 6, y: 20}}],
  windows: [],
  actions: [
    {kind: 'draw', turn: 'straight', x: 6, weight: 0.6},
    {kind: 'draw', turn: 'right', x: 6, weight: 0.6},
  ],
});

// 试投线只由投法参数决定：两种旋向给出不同路径，终点一致。
const straight = plannedLine(order.actions[0]);
const right = plannedLine(order.actions[1]);
assert.equal(straight.points.length, right.points.length);
assert.deepEqual(straight.target, right.target);
const diverged = straight.points.some((p, i) => Math.abs(p.x - right.points[i].x) > 1e-9);
assert.ok(diverged, '右旋轨迹应与直线不同');
console.log('直线起点/终点:', straight.points[0], straight.target);

// 公开提示只吃公开壶：能看到公开挡壶 G，但绝不会引用隐藏壶 SECRET。
const pub = order.plates[0].stones.filter(s => s.id !== 'SECRET');
const hint = publicHint(order.actions[0], pub);
assert.equal(hint.publicObstruction?.id, 'G');
const serialized = JSON.stringify(hint);
assert.ok(!serialized.includes('SECRET'), '提示不得泄露隐藏壶');
console.log('公开挡壶提示:', hint.publicObstruction, '（不含隐藏壶）');

// 右旋绕开公开挡壶时提示为无阻挡（与 domain 的 curled 用例一致）。
const hintRight = publicHint(order.actions[1], pub);
assert.equal(hintRight.publicObstruction, null);
console.log('右旋公开提示: 无公开挡壶');

console.log('试投线/提示测试通过。');
