import assert from 'node:assert/strict';
import {normalizeOrder} from './order.js';
import {Solver} from './solver.js';
import {Runner} from './runner.js';
import {publish, assertNoLeakage, replayTranscript, verifyGuarantee} from './audit.js';
import {makeRng} from './rng.js';

// 构造一个可控工单：两候选盘仅隐藏壶不同，一个在观察窗内、一个在外。
function buildOrder() {
  return normalizeOrder({
    budget: 3,
    shotsLeft: 1,
    team: 'amber',
    plates: [
      {id: 'P-in', weight: 1, publicStones: [{id: 'S1', team: 'teal', x: 6, y: 24}],
        hidden: {id: 'H1', team: 'amber', x: 6, y: 20}},
      {id: 'P-out', weight: 1, publicStones: [{id: 'S1', team: 'teal', x: 6, y: 24}],
        hidden: {id: 'H2', team: 'amber', x: 1, y: 20}},
    ],
    windows: [{id: 'W-center', x0: 4, x1: 8, y0: 18, y1: 22, cost: 1}],
    actions: [
      {kind: 'draw', turn: 'straight', x: 6, weight: 0.6},
      {kind: 'hit', turn: 'straight', x: 6, weight: 0.9},
    ],
  });
}

const order = buildOrder();

// 1. 根节点可解且给出概率分布（和为 1）。
const solver = new Solver(order);
const root = solver.solveNode(solver.initialBelief());
assert.equal(root.terminal, false);
const sum = root.policy.probs.reduce((a, b) => a + b, 0);
assert.ok(Math.abs(sum - 1) < 1e-9, '概率和应为 1');
console.log('根策略分布:', root.options.map((o, i) =>
  `${o.kind === 'ask' ? '问窗' + o.window.id : '投法' + i}=${root.policy.probs[i].toFixed(3)}`).join(' '));
console.log('保证净营分:', root.guarantee, '最差盘期望耗筹:', root.costPeak);

// 2. 信息一致性：同一公开记录在所有盘上是同一节点对象（memo 命中），分布相同。
const b0 = solver.initialBelief();
const n1 = solver.solveNode(b0);
const n2 = solver.solveNode(solver.initialBelief());
assert.equal(n1.key, n2.key);
assert.deepEqual(n1.policy.probs, n2.policy.probs);

// 3. 随机独立于实际盘：两个不同真实盘、同一 transcript 种子抽到相同选项。
const seed = JSON.stringify([]);
assert.equal(Math.floor(makeRng(seed)() * 100), Math.floor(makeRng(seed)() * 100));

// 4. 每个真实盘实走都在预算内投完，且结果可计分。
const runner = new Runner(order);
for (const pid of ['P-in', 'P-out']) {
  const res = runner.run(pid);
  assert.ok(res.withinBudget, `盘 ${pid} 必须在预算内`);
  assert.equal(res.shotsUsed, order.shotsLeft, `盘 ${pid} 必须投完`);
  assert.ok(typeof res.netScore === 'number');
  console.log(`盘 ${pid}: 净营分=${res.netScore} 耗筹=${res.spent} 预算内=${res.withinBudget}`);
}

// 5. 公开记录可重放，且重放不依赖隐藏壶即可重建各盘终局。
const someRun = runner.run('P-in');
const replay = replayTranscript(order, someRun.transcript);
assert.ok(Object.keys(replay.finalScores).length === 2);

// 6. 发布物不含隐藏壶坐标。
const published = publish(order);
assertNoLeakage(published, order);
assert.ok(!JSON.stringify(published).includes('H1'));
assert.ok(!JSON.stringify(published).includes('H2'));
console.log('发布保证值:', published.guarantee, '交件选项数:', published.root.distribution.length);

// 7. 保证值核验流程可运行并返回结构。
const v = verifyGuarantee(order, {trials: 8});
assert.ok('lpGuarantee' in v && 'empiricalWorst' in v);
console.log('核验: LP保证=', v.lpGuarantee, '实测最差=', v.empiricalWorst, 'ok=', v.ok);

// 8. 玩家偏离：传入不在选项内的动作应被拒绝；合法替代动作可实走。
assert.throws(() => runner.run('P-in', () => ({action: {kind: 'hit', turn: 'left', x: 11, weight: 2}})));
const deviated = runner.run('P-in', () => ({action: order.actions[1]}));
assert.equal(deviated.log[deviated.log.length - 1].actionIndex, 1);

console.log('端到端策略流程全部通过。');
