// 复盘与保证值核验。
// - 可仅依据公开记录（问窗/答复/实投/公开画面）重放，不访问隐藏壶坐标。
// - 保证值由根节点 LP 给出，并通过对每个候选盘做蒙特卡洛重放独立交叉核验。
// - 发布物中隐藏壶在揭晓前一律脱敏；未揭晓交件不含隐藏壶身份/坐标。
import {Solver} from './solver.js';
import {Runner} from './runner.js';
import {scoring} from './sim.js';
import {plannedLine} from './line.js';

// 重新执行公开记录，得到当前仍相容候选盘的逐帧公开画面与终局计分。
// 问窗排除掉的盘不再推进/计分，避免用停滞局面给出误导分数。
export function replayTranscript(order, transcript) {
  const solver = new Solver(order);
  let belief = solver.initialBelief();
  const frames = [];
  for (const entry of transcript) {
    belief = solver.advance(belief, entry);
    if (entry.type === 'shoot') {
      frames.push({
        actionIndex: entry.actionIndex,
        boards: Object.fromEntries(belief.active.map(pid => [pid, belief.boards[pid]])),
        traces: belief.traces,
      });
    } else {
      frames.push({ask: entry.window, answer: entry.answer, spent: belief.spent,
        active: [...belief.active]});
    }
  }
  return {
    active: [...belief.active],
    frames,
    finalScores: Object.fromEntries(belief.active.map(pid => [pid, scoring(belief.boards[pid])])),
  };
}

// 保证值核验：
//  - 结构核验：每个实走分支都在预算内投完；
//  - 期望核验：对每个候选盘多次跟随策略重放，平均净营分不低于 LP 给出的该盘期望（容差内）；
//  - 最差盘：实测各盘期望的最小值对照 LP 根保证。
export function verifyGuarantee(order, {trials = 128} = {}) {
  const runner = new Runner(order);
  const plan = runner.plan();
  const perPlateMean = {};
  const perPlateChips = {};
  const violations = [];
  for (const pid of order.plates.map(p => p.id)) {
    let sumScore = 0; let peakChips = 0;
    for (let k = 0; k < trials; k++) {
      const result = runner.run(pid);
      sumScore += result.netScore;
      peakChips = Math.max(peakChips, result.spent);
      if (!result.withinBudget) violations.push(`盘 ${pid} 第 ${k} 次重放超预算`);
      if (result.shotsUsed !== order.shotsLeft) violations.push(`盘 ${pid} 第 ${k} 次未投完`);
    }
    perPlateMean[pid] = sumScore / trials;
    perPlateChips[pid] = peakChips;
  }
  const empiricalWorst = Math.min(...Object.values(perPlateMean));
  const lpWorst = plan.guarantee;
  // 蒙特卡洛误差容差（随次数收敛）；LP 是精确期望值，实测均值应贴近。
  const tol = 2 / Math.sqrt(trials);
  const expectationOk = order.plates.every(p =>
    perPlateMean[p.id] + tol >= (plan.perPlate[p.id]?.score ?? lpWorst) - 1e-9);
  return {
    ok: violations.length === 0 && expectationOk,
    violations,
    expectationOk,
    lpGuarantee: lpWorst,
    lpCostPeak: plan.costPeak,
    empiricalWorst,
    perPlateMean,
    perPlateChips,
    plan,
  };
}

// 生成可发布的策略交件：只含公开信息与动作分布，不含任何隐藏壶坐标。
export function publish(order) {
  const runner = new Runner(order);
  const plan = runner.plan();
  return {
    format: 'occluded-laststone/1',
    budget: order.budget,
    shotsLeft: order.shotsLeft,
    team: order.team,
    plateIds: order.plates.map(p => p.id),
    guarantee: plan.guarantee,
    costPeak: plan.costPeak,
    root: serializeNode(plan.root, order),
  };
}

function serializeNode(node, order) {
  if (node.terminal) {
    return {terminal: true, perPlate: node.perPlate};
  }
  return {
    terminal: false,
    guarantee: node.guarantee,
    costPeak: node.costPeak,
    distribution: node.options.map((o, i) => ({
      prob: Number(node.policy.probs[i].toFixed(9)),
      option: o.kind === 'ask'
        ? {kind: 'ask', windowId: o.window.id, cost: o.window.cost}
        : {kind: 'shoot', actionIndex: o.actionIndex, action: o.action,
          // 试投线只由公开投法参数导出，可随交件公开发布。
          trialLine: plannedLine(o.action)},
    })),
  };
}

// 脱敏检查：递归扫描发布物，确认不含隐藏壶的身份 id，也不含落在隐藏壶坐标上的
// “壶对象”（带 team 字段）。试投线路径点只有 {x,y} 且来自公开投法，不算泄露。
export function assertNoLeakage(published, order) {
  const hidden = order.plates.map(p => p.hidden).filter(Boolean);
  const ids = new Set(hidden.map(h => h.id));
  const walk = (node) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node && typeof node === 'object') {
      if (node.id !== undefined && ids.has(node.id)) {
        throw new Error(`发布物泄露隐藏壶 id：${node.id}`);
      }
      if (typeof node.team === 'string' && hidden.some(h =>
        Math.abs(h.x - node.x) <= 1e-12 && Math.abs(h.y - node.y) <= 1e-12)) {
        throw new Error(`发布物在隐藏壶坐标 (${node.x},${node.y}) 上携带壶身份。`);
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v);
    }
  };
  walk(published);
  return true;
}
