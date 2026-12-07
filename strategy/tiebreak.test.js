import assert from 'node:assert/strict';
import {normalizeOrder} from './order.js';
import {Solver} from './solver.js';

// 词典序第二阶段：问窗不改变最优投法（两盘都该 draw），问窗只多花筹码。
// 第一阶段价值相同时，第二阶段必须把问窗概率压到 0、最高期望耗筹降到 0。
const order = normalizeOrder({
  budget: 3, shotsLeft: 1, team: 'amber',
  plates: [
    {id: 'A', weight: 1, publicStones: [], hidden: {id: 'HA', team: 'teal', x: 2, y: 13}},
    {id: 'B', weight: 1, publicStones: [], hidden: {id: 'HB', team: 'teal', x: 11, y: 13}},
  ],
  windows: [{id: 'W', x0: 4, x1: 8, y0: 21, y1: 25, cost: 1}],
  actions: [{kind: 'draw', turn: 'straight', x: 6, weight: 0.6}],
});

const solver = new Solver(order);
const root = solver.solveNode(solver.initialBelief());
const askIdx = root.options.findIndex(o => o.kind === 'ask');
const shootIdx = root.options.findIndex(o => o.kind === 'shoot');

assert.ok(root.policy.probs[askIdx] < 1e-7, '无用问窗应被第二阶段剔除');
assert.ok(Math.abs(root.policy.probs[shootIdx] - 1) < 1e-7, '应确定选择投法');
assert.ok(Math.abs(root.costPeak) < 1e-9, '最高期望耗筹应为 0');
console.log('同分省筹 tie-break 正确：问窗 p =', root.policy.probs[askIdx],
  '，C =', root.costPeak);

// 反向对照：问窗确实能提升最差盘时，应愿意支付筹码（见 window.test.js）。
console.log('词典序 tie-break 测试通过。');
