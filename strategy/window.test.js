import assert from 'node:assert/strict';
import {normalizeOrder} from './order.js';
import {Solver} from './solver.js';
import {Runner} from './runner.js';

// 问窗有严格增益的工单：
// 盘 A 窗内有对手营内近壶 -> 击打清出得 +1，draw 撞上留对手近壶得 -1；
// 盘 B 窗内无壶（隐藏壶在窗外）-> draw 占位得 +1，击打空手得 0。
// 盲投任一投法最差盘都是 0；先问窗再据答复选投，最差盘升到 +1。
function buildOrder() {
  return normalizeOrder({
    budget: 2,
    shotsLeft: 1,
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

const order = buildOrder();
const solver = new Solver(order);
const root = solver.solveNode(solver.initialBelief());

root.options.forEach((o, i) => {
  const label = o.kind === 'ask' ? `问窗 ${o.window.id}(耗${o.window.cost})` : `投法${i}(${o.action.kind})`;
  console.log(`${label}: p=${root.policy.probs[i].toFixed(4)}`);
});
console.log('最差盘保证净营分:', root.guarantee);

// 问窗选项存在，且两盘答复相反。
const askIdx = root.options.findIndex(o => o.kind === 'ask');
assert.ok(askIdx >= 0, '应包含问窗选项');
const askOutcome = root.optionOutcomes[askIdx];
assert.equal(askOutcome.outcomes.A.answer, true);
assert.equal(askOutcome.outcomes.B.answer, false);

// 关键断言：问窗分支的最差盘价值严格高于每个盲投分支的最差盘价值。
const blindWorst = root.options.map((o, i) => o.kind === 'shoot'
  ? Math.min(...Object.values(root.optionOutcomes[i].outcomes).map(x => x.value))
  : Infinity);
const askWorst = Math.min(...Object.values(askOutcome.outcomes).map(x => x.value));
console.log('各盲投最差盘:', blindWorst, '问窗后最差盘:', askWorst);
assert.ok(askWorst > Math.min(...blindWorst) + 1e-9, '问窗应严格提升最差盘');
// 因此最优策略应以正概率（此处为 1）选择问窗。
assert.ok(root.policy.probs[askIdx] > 0.999, '最优策略应问窗');
assert.ok(Math.abs(root.guarantee - askWorst) < 1e-9);

// 实走两盘：答复不同 → 后续投法不同；都在预算内投完。
const runner = new Runner(order);
const runs = {};
for (const pid of ['A', 'B']) {
  const res = runner.run(pid);
  runs[pid] = res;
  assert.ok(res.withinBudget, `盘 ${pid} 在预算内`);
  assert.equal(res.shotsUsed, 1, `盘 ${pid} 投完`);
  const ask = res.log.find(e => e.type === 'ask');
  const shoot = res.log.find(e => e.type === 'shoot');
  console.log(`盘 ${pid}: 答复=${ask.answer} 选用=${shoot.action.kind} 净营分=${res.netScore} 耗筹=${res.spent}`);
}
assert.equal(runs.A.log.find(e => e.type === 'ask').answer, true);
assert.equal(runs.B.log.find(e => e.type === 'ask').answer, false);
assert.equal(runs.A.log.find(e => e.type === 'shoot').action.kind, 'hit');
assert.equal(runs.B.log.find(e => e.type === 'shoot').action.kind, 'draw');
// 两盘都达到 +1，即问窗策略兑现了最差盘保证。
assert.equal(runs.A.netScore, 1);
assert.equal(runs.B.netScore, 1);

// 信息一致性：相同公开记录 → 相同分布。
assert.deepEqual(solver.solveNode(solver.initialBelief()).policy.probs, root.policy.probs);

console.log('问窗自适应分支测试通过。');
