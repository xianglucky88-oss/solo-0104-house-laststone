// 安全瞄点求解器。
// 输入工单（见 orders/*.json），输出：
//  - 完整误差带（横向 ±latErr、左右偏差 ±lrErr、投量偏差）内每个点都合规留营的瞄点；
//  - 满足精度、报点范围与正常可投范围；
//  - 可行的最低投量档；再窄的失败带也排除（候选须对误差带闭区间鲁棒，取最大内接球心）。
// 无解则返回 {solvable:false}，不推荐任何瞄点。
import {evaluatePlan} from './validate.js';
import {AIM_X_MIN, AIM_X_MAX, WEIGHT_MIN, WEIGHT_MAX, withinThrowRange} from './path.js';

const EPS = 1e-9;

// 误差带内必须实测的采样点：四角 + 各边中点 + 中心（闭区间，端点有效须显式覆盖）。
function errorSamples(aimX, weight, order) {
  const lx = order.lateral; // {min,max} 报点范围
  const le = order.lateralError;
  const we = order.weightError ?? 0;
  const lr = order.leftRightError ?? 0;
  const xs = [
    aimX - le - lr, aimX - le, aimX, aimX + le, aimX + le + lr,
  ];
  const ws = [weight - we, weight, weight + we];
  const out = [];
  for (const x of xs) for (const w of ws) out.push({aimX: x, weight: w});
  return out.filter(p => p.aimX >= lx.min - EPS && p.aimX <= lx.max + EPS
    && p.weight >= WEIGHT_MIN - EPS && p.weight <= WEIGHT_MAX + EPS);
}

function buildPlan(order, aimX, weight) {
  return {
    deliveries: order.deliveryTemplate.map((d, i) => ({
      id: d.id, team: d.team, aimX, weight,
    })),
  };
}

// 单点（误差带中心名义值）是否合规。
function nominalOk(order, aimX, weight) {
  return evaluatePlan(order, buildPlan(order, aimX, weight)).ok;
}

// 完整误差带鲁棒：带内所有采样点都合规，且名义点在正常可投内点。
function robustOk(order, aimX, weight) {
  if (!withinThrowRange(aimX, weight)) return false;
  for (const p of errorSamples(aimX, weight, order)) {
    if (!evaluatePlan(order, buildPlan(order, p.aimX, p.weight)).ok) return false;
  }
  return true;
}

// 细密布点复验：在误差带闭区间内以细网格逐点核验，任何失败点都使候选出局。
function fineBandVerify(order, aimX, weight) {
  const le = order.lateralError, lr = order.leftRightError ?? 0;
  const we = order.weightError ?? 0;
  const xLo = aimX - le - lr, xHi = aimX + le + lr;
  const wLo = weight - we, wHi = weight + we;
  const nx = 41, nw = 21;
  let failures = 0;
  for (let i = 0; i <= nx; i++) {
    const x = xLo + (xHi - xLo) * (i / nx);
    for (let j = 0; j <= nw; j++) {
      const w = wLo + (wHi - wLo) * (j / nw);
      if (!evaluatePlan(order, buildPlan(order, x, w)).ok) failures++;
    }
  }
  return {checked: (nx + 1) * (nw + 1), failures};
}

// 网格化扫描可行域。
function scan(order, xStep, wStep) {
  const lx = order.lateral;
  const feasible = [];
  for (let w = WEIGHT_MIN + wStep; w < WEIGHT_MAX - EPS; w += wStep) {
    for (let x = lx.min; x <= lx.max + EPS; x += xStep) {
      if (nominalOk(order, x, w)) feasible.push({aimX: x, weight: w});
    }
  }
  return feasible;
}

// 在可行名义点中，找出对完整误差带鲁棒的安全候选，并计算到最近失败点的裕度（内接球半径）。
function safeCandidates(order, feasible, xStep, wStep) {
  const safe = [];
  const key = (x, w) => `${x.toFixed(6)}|${w.toFixed(6)}`;
  const feasibleSet = new Set(feasible.map(p => key(p.aimX, p.weight)));
  for (const p of feasible) {
    if (!robustOk(order, p.aimX, p.weight)) continue;
    // 裕度：横向与投量方向上到最近非可行网格点的距离（按步长折算）。
    let marginX = Infinity, marginW = Infinity;
    for (const [dx, dw] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let nx = p.aimX + dx * xStep, nw = p.weight + dw * wStep, steps = 1;
      while (feasibleSet.has(key(nx, nw)) && steps < 1000) {
        nx += dx * xStep; nw += dw * wStep; steps++;
      }
      if (dx !== 0) marginX = Math.min(marginX, steps * xStep);
      else marginW = Math.min(marginW, steps * wStep);
    }
    safe.push({...p, marginX, marginW, clearance: Math.min(marginX, marginW)});
  }
  return safe;
}

// 报点精度：把瞄点量化到工单精度（小数位），并验证量化后仍鲁棒。
function quantize(value, decimals) {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

export function solve(order, opts = {}) {
  const xStep = opts.xStep ?? order.precision?.step ?? 0.05;
  const wStep = opts.wStep ?? 0.02;
  const decimals = order.precision?.decimals ?? 2;
  const lx = order.lateral;

  const feasible = scan(order, xStep, wStep);
  if (!feasible.length) return {solvable: false, reason: '名义可行域为空：任何报点/投量都无法完成合规两壶连打。'};

  const safe = safeCandidates(order, feasible, xStep, wStep);
  if (!safe.length) {
    return {solvable: false, reason: '不存在覆盖完整误差带的鲁棒瞄点：每个可行点的误差带内都含失败情形。'};
  }

  // 最低投量档：在安全候选中取最小 weight；同档取裕度最大者。
  const minWeight = Math.min(...safe.map(p => p.weight));
  const lowestBand = safe.filter(p => Math.abs(p.weight - minWeight) <= EPS);
  // 最大内接球心（clearance 最大，再按横向居中、贴近中线 6）。
  lowestBand.sort((a, b) =>
    (b.clearance - a.clearance) ||
    (Math.abs(a.aimX - 6) - Math.abs(b.aimX - 6)) ||
    (a.aimX - b.aimX));
  const chosen = lowestBand[0];

  // 量化到报点精度并复验。
  const qX = quantize(chosen.aimX, decimals);
  const qW = quantize(chosen.weight, decimals);
  if (!robustOk(order, qX, qW)) {
    return {solvable: false, reason: '量化到报点精度后瞄点失去鲁棒性，精度不足以安全签发。'};
  }

  // 误差带内细密布点复验：再窄的失败带也必须被排除。
  const fine = fineBandVerify(order, qX, qW);
  if (fine.failures > 0) {
    return {solvable: false, reason: `误差带细复验发现 ${fine.failures} 个失败点，存在被夹的失败带，不予签发。`};
  }

  const verify = evaluatePlan(order, buildPlan(order, qX, qW));
  return {
    solvable: true,
    recommendation: {
      aimX: qX,
      weight: qW,
      weightBand: minWeight,
      turn: 'straight',
      kind: 'hit',
      clearance: {lateral: chosen.marginX, weight: chosen.marginW},
    },
    errorBand: {
      lateral: [qX - order.lateralError, qX + order.lateralError],
      leftRight: [qX - order.lateralError - (order.leftRightError ?? 0),
        qX + order.lateralError + (order.leftRightError ?? 0)],
      weight: [qW - (order.weightError ?? 0), qW + (order.weightError ?? 0)],
    },
    fineBand: {checked: fine.checked, failures: fine.failures},
    feasibleCount: feasible.length,
    safeCount: safe.length,
    nominalVerification: verify,
  };
}
