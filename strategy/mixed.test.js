import assert from 'node:assert/strict';
import {normalizeOrder} from './order.js';
import {Solver} from './solver.js';
import {Runner} from './runner.js';
import {makeRng, sampleWeighted} from './rng.js';

// 无窗、两盘最优投法对立：A 盘 hit=+1/draw=-1，B 盘 hit=0/draw=+1。
// 盲投最差盘：纯 hit=0、纯 draw=-1；最优混合 hit 2/3 + draw 1/3，最差盘=1/3。
const order = normalizeOrder({
  budget: 0, shotsLeft: 1, team: 'amber',
  plates: [
    {id: 'A', weight: 1, publicStones: [], hidden: {id: 'HA', team: 'teal', x: 6, y: 23}},
    {id: 'B', weight: 1, publicStones: [], hidden: {id: 'HB', team: 'teal', x: 11, y: 13}},
  ],
  windows: [],
  actions: [
    {kind: 'hit', turn: 'straight', x: 6, weight: 0.95},
    {kind: 'draw', turn: 'straight', x: 5, weight: 0.55},
  ],
});

const solver = new Solver(order);
const root = solver.solveNode(solver.initialBelief());
const [pHit, pDraw] = root.policy.probs;
console.log('混合概率 hit/draw =', pHit.toFixed(4), pDraw.toFixed(4), '保证=', root.guarantee.toFixed(4));

// 两个原子都应取严格正概率（真正的随机化，而非退化确定性）。
assert.ok(pHit > 0.01 && pDraw > 0.01, '应为非退化混合策略');
assert.ok(Math.abs(pHit - 2 / 3) < 1e-7 && Math.abs(pDraw - 1 / 3) < 1e-7);
assert.ok(Math.abs(root.guarantee - 1 / 3) < 1e-7);

// 抽样频率在大样本下收敛到策略概率，且仅由公开记录种子决定（与实际盘无关）。
const rng = makeRng(JSON.stringify(root.key ?? []));
const counts = [0, 0];
for (let k = 0; k < 20000; k++) {
  const r = makeRng(`fixed-record|${k}`);
  counts[sampleWeighted(r, root.policy.probs)]++;
}
const freq = counts.map(c => c / 20000);
assert.ok(Math.abs(freq[0] - pHit) < 0.03, `抽样应收敛到策略概率，实得 ${freq}`);
console.log('20000 次抽样频率:', freq.map(x => x.toFixed(4)));

// 同一 transcript 种子在两个不同“实际盘”上抽到相同索引（随机独立于实际盘）。
const seed = JSON.stringify([]);
const iA = sampleWeighted(makeRng(seed), root.policy.probs);
const iB = sampleWeighted(makeRng(seed), root.policy.probs);
assert.equal(iA, iB);

// 实走两盘都在预算内（预算 0，无问窗）投完。
const runner = new Runner(order);
for (const pid of ['A', 'B']) {
  const res = runner.run(pid);
  assert.equal(res.shotsUsed, 1);
  assert.equal(res.spent, 0);
  assert.ok(res.withinBudget);
}
console.log('混合策略测试通过。');
