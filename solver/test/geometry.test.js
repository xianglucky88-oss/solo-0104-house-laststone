import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  segmentsIntersect, crossesGate, firstCircleHit, pointSegmentDistance,
} from '../geometry.js';

const up = {x: 0, y: 1};
const gate = (y, x1 = 5, x2 = 7) => ({a: {x: x1, y}, b: {x: x2, y}, dir: up});

test('门端点有效：恰落在端点的闭合相交成立', () => {
  const g = gate(15);
  assert.equal(segmentsIntersect({x: 5, y: 12}, {x: 5, y: 18}, g.a, g.b), true);
  assert.notEqual(crossesGate({x: 5, y: 12}, {x: 5, y: 18}, g), null);
});

test('反向穿越门被拒绝（规定方向）', () => {
  const g = gate(15);
  // 从上往下，切向与 dir 点积为负。
  assert.equal(crossesGate({x: 6, y: 18}, {x: 6, y: 12}, g), null);
});

test('未相交返回 null', () => {
  const g = gate(15, 5.2, 6.8);
  assert.equal(crossesGate({x: 8, y: 12}, {x: 8, y: 18}, g), null);
});

test('圆轨迹最早接触参数', () => {
  // 沿 y 轴从 (6,12) 到 (6,25)，静态壶 (6,20)，半径 0.9。
  const t = firstCircleHit({x: 6, y: 12}, {x: 6, y: 25}, {x: 6, y: 20}, 0.9);
  const hitY = 12 + (25 - 12) * t;
  assert.ok(Math.abs(hitY - (20 - 0.9)) < 1e-9);
});

test('点到线段距离', () => {
  assert.ok(Math.abs(pointSegmentDistance({x: 7, y: 15}, {x: 6, y: 12}, {x: 6, y: 18}) - 1) < 1e-9);
});
