import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {solve} from '../solve.js';
import {evaluatePlan} from '../validate.js';

const order = JSON.parse(readFileSync(new URL('../../orders/example-order.json', import.meta.url)));

test('示例工单可解，给出最低投量档且在精度/报点/可投范围内', () => {
  const r = solve(order);
  assert.equal(r.solvable, true);
  const {aimX, weight, turn, kind} = r.recommendation;
  assert.equal(turn, 'straight');
  assert.equal(kind, 'hit');
  assert.ok(aimX >= order.lateral.min && aimX <= order.lateral.max);
  assert.ok(weight > 0 && weight < 1);
  // 报点精度为两位小数。
  assert.equal(Math.round(aimX * 100) / 100, aimX);
  assert.equal(r.fineBand.failures, 0);
});

test('签发瞄点在完整误差带每个角点都合规留营', () => {
  const r = solve(order);
  const {aimX, weight} = r.recommendation;
  const le = order.lateralError, lr = order.leftRightError, we = order.weightError;
  for (const dx of [-le - lr, -le, 0, le, le + lr]) {
    for (const dw of [-we, 0, we]) {
      const plan = {deliveries: [{id: 41, team: 'teal', aimX: aimX + dx, weight: weight + dw}]};
      assert.equal(evaluatePlan(order, plan).ok, true,
        `误差点 dx=${dx} dw=${dw} 必须合规`);
    }
  }
});

test('无解不推荐：误差带大到覆盖失败区时返回 solvable:false', () => {
  const impossible = {...order, lateralError: 2.0}; // 误差带 4.0–8.0 必然含未连碰/越界点
  const r = solve(impossible);
  assert.equal(r.solvable, false);
  assert.equal(r.recommendation, undefined);
});

test('几何本身不可行时不推荐', () => {
  const impossible = {
    ...order,
    initialBoard: [
      {id: 11, team: 'amber', x: 6.0, y: 20.0},
      {id: 21, team: 'amber', x: 6.0, y: 31.5}, // 推移后最近也在 1.4 连碰半径外
      {id: 31, team: 'teal', x: 3.2, y: 21.0},
    ],
  };
  const r = solve(impossible);
  assert.equal(r.solvable, false);
});

test('留营上限过紧时不推荐', () => {
  const impossible = {...order, ownStayMax: 0.2};
  const r = solve(impossible);
  assert.equal(r.solvable, false);
});
