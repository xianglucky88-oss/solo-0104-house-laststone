import assert from 'node:assert/strict';
import {normalizeOrder} from './order.js';
import {Solver} from './solver.js';
import {Runner} from './runner.js';
import {verifyGuarantee, replayTranscript, publish, assertNoLeakage} from './audit.js';

// 多投数 + 紧预算：2 投、预算只够问一次窗。验证：
// 1) 树深度随投数增长，所有实走分支投完且不超预算；
// 2) 问窗每窗一轮限问一次（asked 集合生效，重复窗不再成为选项）；
// 3) 预算不足时问窗选项自动消失；
// 4) 混合策略概率合法；同一公开记录分布恒定。
function buildOrder(budget) {
  return normalizeOrder({
    budget,
    shotsLeft: 2,
    team: 'amber',
    plates: [
      {id: 'A', weight: 1, publicStones: [], hidden: {id: 'HA', team: 'teal', x: 6, y: 23}},
      {id: 'B', weight: 1, publicStones: [], hidden: {id: 'HB', team: 'teal', x: 11, y: 13}},
    ],
    windows: [{id: 'W', x0: 4, x1: 8, y0: 21, y1: 25, cost: 1}],
    actions: [
      {kind: 'hit', turn: 'straight', x: 6, weight: 0.95},
      {kind: 'draw', turn: 'straight', x: 5, weight: 0.55},
    ],
  });
}

// --- 预算 1：够问一次 ---
const order = buildOrder(1);
const solver = new Solver(order);
const root = solver.solveNode(solver.initialBelief());
assert.equal(root.terminal, false);
const probs = root.policy.probs;
probs.forEach(p => assert.ok(p >= -1e-12 && p <= 1 + 1e-12));
assert.ok(Math.abs(probs.reduce((a, b) => a + b, 0) - 1) < 1e-9);

const runner = new Runner(order);
for (const pid of ['A', 'B']) {
  const res = runner.run(pid);
  assert.equal(res.shotsUsed, 2, `${pid} 必须投满 2 投`);
  assert.ok(res.withinBudget, `${pid} 不超预算`);
  assert.ok(res.spent <= 1, `${pid} 最多问一次窗`);
  // 问窗至多出现一次。
  assert.ok(res.log.filter(e => e.type === 'ask').length <= 1);
}

// 问窗后的子节点选项里不再包含同一扇窗（每窗一轮限问一次）。
{
  const belief0 = solver.initialBelief();
  const win = order.windows[0];
  const after = solver.afterAsk(belief0, win, true);
  const child = solver.solveNode(after);
  assert.ok(!child.options.some(o => o.kind === 'ask' && o.window.id === 'W'),
    '已问过的窗不得再次出现');
}

// --- 预算 0：问窗选项必须消失，只剩投法 ---
const noAskOrder = buildOrder(0);
const noAskSolver = new Solver(noAskOrder);
const noAskRoot = noAskSolver.solveNode(noAskSolver.initialBelief());
assert.ok(noAskRoot.options.every(o => o.kind === 'shoot'), '预算 0 时不得出现问窗');

// --- 保证值核验 ---
const v = verifyGuarantee(order, {trials: 64});
assert.ok(v.ok, `核验应通过：${JSON.stringify(v.violations)} expectOk=${v.expectationOk}`);
console.log('LP 根保证:', v.lpGuarantee, '实测各盘期望:', v.perPlateMean, '耗筹峰值:', v.perPlateChips);

// --- 复盘可由公开记录重放 ---
const sample = runner.run('A');
const replay = replayTranscript(order, sample.transcript);
assert.ok(sample.transcript.length >= 2);
assert.ok(Object.keys(replay.finalScores).length >= 1);

// --- 发布物脱敏 ---
const pub = publish(order);
assertNoLeakage(pub, order);
assert.ok(!JSON.stringify(pub).includes('HA') && !JSON.stringify(pub).includes('HB'));

// --- 同一公开记录 → 同一分布（信息一致性）---
const b1 = solver.initialBelief();
const b2 = solver.initialBelief();
assert.deepEqual(solver.solveNode(b1).policy.probs, solver.solveNode(b2).policy.probs);

console.log('多投数 / 预算 / 限问测试通过。');
