// 两阶段单纯形求解器（无第三方依赖，纯 max 约定）。
// 最小化问题在入口把目标系数取反转为最大化，解出后再翻回。
// 表约定：约束行右端恒非负、基变量为单位列；目标行 z - Σ c_j x_j = RHS。
// 进基 = 目标行最负系数列；离基 = 该列系数严格为正的行中 b/a 最小者。
const EPS = 1e-10;

export function solveLP(input) {
  const {variables, free = [], constraints} = input;
  const minMode = input.objective.dir === 'min';
  const flip = minMode ? -1 : 1;
  const coef0 = input.objective.coef;
  const c = (name) => (coef0[name] ?? 0) * flip; // 最大化形式系数

  // ---- 列展开：自由变量拆 + / - 两列 ----
  const cols = []; // {name, sign} sign: +1 普通/正列，-1 负列
  const pair = new Map();
  for (const name of variables) {
    if (free.includes(name)) {
      pair.set(name, [cols.length, cols.length + 1]);
      cols.push({name, sign: 1}, {name, sign: -1});
    } else {
      cols.push({name, sign: 1});
    }
  }
  const colCoef = (j) => c(cols[j].name) * cols[j].sign;
  const conCoef = (con, j) => (con.coef[cols[j].name] ?? 0) * cols[j].sign;

  // ---- 约束行标准化（负 RHS 反号），再加松弛/剩余/人工变量 ----
  const data = constraints.map(con => {
    let rhs = con.rhs;
    let op = con.op;
    const sign = rhs < 0 ? -1 : 1;
    if (rhs < 0) { rhs = -rhs; op = op === '>=' ? '<=' : op === '<=' ? '>=' : '='; }
    return {con, rhs, op, sign};
  });
  const basis = [];
  for (const d of data) {
    if (d.op === '<=') {
      d.basis = cols.length;
      cols.push({name: `__slack_${d.basis}`, sign: 1, internal: true});
    } else if (d.op === '>=') {
      d.surplus = cols.length;
      cols.push({name: `__surplus_${d.surplus}`, sign: 1, internal: true});
      d.basis = cols.length;
      cols.push({name: `__art_${d.basis}`, sign: 1, internal: true, art: true});
    } else {
      d.basis = cols.length;
      cols.push({name: `__art_${d.basis}`, sign: 1, internal: true, art: true});
    }
    basis.push(d.basis);
  }
  const n = cols.length;
  const width = n + 1;
  const artSet = new Set(cols.map((x, j) => x.art ? j : -1).filter(j => j >= 0));

  const build = () => data.map(d => {
    const row = new Float64Array(width);
    for (let j = 0; j < n; j++) if (!cols[j].internal) row[j] = d.sign * conCoef(d.con, j);
    if (d.op === '<=') row[d.basis] = 1;
    if (d.op === '>=') { row[d.surplus] = -1; row[d.basis] = 1; }
    if (d.op === '=') row[d.basis] = 1;
    row[n] = d.rhs;
    return row;
  });
  const tidy = (v) => (Math.abs(v) < 1e-9 ? 0 : v);
  const pivot = (t, r, e) => {
    const p = t[r][e];
    const nr = Float64Array.from(t[r], v => tidy(v / p));
    t[r] = nr;
    for (let i = 0; i < t.length; i++) {
      if (i === r) continue;
      const f = t[i][e];
      if (Math.abs(f) < EPS) continue;
      const cur = t[i];
      t[i] = Float64Array.from(cur, (v, k) => tidy(v - f * nr[k]));
    }
  };
  // 以下辅助函数显式接收 rhsCol（右端列下标 = 变量列数），避免闭包捕获过期的 n。
  const enter = (obj, rhsCol) => {
    let e = -1; let best = 0;
    for (let j = 0; j < rhsCol; j++) if (obj[j] < best - EPS) { best = obj[j]; e = j; }
    return e;
  };
  const leave = (t, e, rhsCol) => {
    let r = -1; let bestRatio = Infinity; let bestBasis = Infinity;
    for (let i = 0; i < t.length - 1; i++) {
      const a = t[i][e];
      if (a <= EPS) continue;
      let rhs = t[i][rhsCol];
      if (rhs < 0 && rhs > -1e-8) rhs = 0;
      if (rhs < 0) continue;
      const ratio = rhs / a;
      const bv = basis[i];
      if (ratio < bestRatio - EPS ||
          (Math.abs(ratio - bestRatio) <= EPS && bv < bestBasis)) {
        r = i; bestRatio = ratio; bestBasis = bv;
      }
    }
    return r;
  };
  // 安装最大化目标行：z - Σ c_j x_j = 0，再消去基变量列。
  const install = (t, coefFn, rhsCol) => {
    const obj = new Float64Array(rhsCol + 1);
    for (let j = 0; j < rhsCol; j++) obj[j] = -coefFn(j);
    for (let i = 0; i < basis.length; i++) {
      const b = basis[i];
      const f = obj[b];
      if (Math.abs(f) < EPS) continue;
      for (let k = 0; k <= rhsCol; k++) obj[k] = tidy(obj[k] - f * t[i][k]);
    }
    t[t.length - 1] = obj;
  };
  const run = (t, rhsCol) => {
    const oi = t.length - 1;
    for (let guard = 0; guard < 50000; guard++) {
      const e = enter(t[oi], rhsCol);
      if (e < 0) return 'optimal';
      const r = leave(t, e, rhsCol);
      if (r < 0) return 'unbounded';
      pivot(t, r, e);
      basis[r] = e;
    }
    throw new Error('单纯形迭代超限。');
  };

  // ---- 第一阶段：max w = -Σ人工变量 ----
  let t = build();
  t.push(new Float64Array(width));
  if (artSet.size > 0) {
    install(t, (j) => artSet.has(j) ? -1 : 0, n);
    if (run(t, n) === 'unbounded') throw new Error('第一阶段不应无界。');
    if (t[t.length - 1][n] < -1e-7) return {status: 'infeasible'};
    // 人工变量仍在基（零值）：退化 pivot 到非人工列。
    for (let i = 0; i < basis.length; i++) {
      if (!artSet.has(basis[i])) continue;
      let e = -1;
      for (let j = 0; j < n; j++) if (!artSet.has(j) && Math.abs(t[i][j]) > EPS) { e = j; break; }
      if (e >= 0) { pivot(t, i, e); basis[i] = e; }
    }
  }

  // ---- 丢人工列，第二阶段 ----
  const keep = [];
  for (let j = 0; j < n; j++) if (!artSet.has(j)) keep.push(j);
  keep.push(n);
  t = t.map(row => Float64Array.from(keep, (_, k) => row[keep[k]]));
  const remap = new Map(keep.slice(0, -1).map((oldJ, k) => [oldJ, k]));
  for (let i = 0; i < basis.length; i++) basis[i] = remap.get(basis[i]);
  const w2 = width - artSet.size;

  const obj = new Float64Array(w2);
  for (let k = 0; k < w2 - 1; k++) obj[k] = -colCoef(keep[k]);
  for (let i = 0; i < basis.length; i++) {
    const b = basis[i];
    const f = obj[b];
    if (Math.abs(f) < EPS) continue;
    for (let k = 0; k < w2; k++) obj[k] = tidy(obj[k] - f * t[i][k]);
  }
  t.push(obj);
  const rhsCol2 = w2 - 1;
  if (run(t, rhsCol2) === 'unbounded') return {status: 'unbounded'};

  // ---- 还原原始变量 ----
  const primal = new Array(n).fill(0);
  for (let i = 0; i < basis.length; i++) {
    const b = basis[i];
    if (b >= 0) primal[keep[b]] = t[i][w2 - 1];
  }
  const assignment = {};
  for (const name of variables) {
    if (!pair.has(name)) {
      const j = cols.findIndex(x => x.name === name);
      assignment[name] = primal[j] ?? 0;
    } else {
      const [jp, jm] = pair.get(name);
      assignment[name] = (primal[jp] ?? 0) - (primal[jm] ?? 0);
    }
  }
  let maxValue = 0;
  for (const name of variables) maxValue += c(name) * assignment[name];
  const value = flip * maxValue;
  for (const k of Object.keys(assignment)) if (Math.abs(assignment[k]) < 1e-9) assignment[k] = 0;
  return {status: 'optimal', value, assignment};
}
