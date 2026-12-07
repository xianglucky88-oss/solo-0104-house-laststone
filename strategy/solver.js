// 遮挡末投策略求解器（POMDP 信念树 + 每节点两阶段 LP）。
//
// 信念 = 与全部公开问答相容的候选盘集合 active，加上各盘当前局面、耗筹、投数、问窗记录。
// 问窗只回答“有无隐藏壶（含窗边）”，答复后 active 收缩到答案一致的盘；
// 未执行的分支不借用其答复；同一公开记录（同一信念）给出同一动作分布；
// 随机抽样只由公开记录决定，独立于实际盘。
//
// 每个决策节点解两阶段 LP：先最大化最差相容盘的期望净营分 V，
// 再在 V 锁定下最小化各相容盘期望耗筹的最大值 C（词典序）。
import {solveLP} from './lp.js';
import {applyShot, scoring} from './sim.js';
import {insideWindow} from './order.js';

const vShot = (i) => `q${i}`;
const vVal = 'V';
const vCost = 'C';

function publicTrace(trace, hiddenId) {
  const mask = (id) => (id === hiddenId ? '__hidden__' : id);
  return {
    ...trace,
    off: trace.off.map(mask),
    contacts: trace.contacts.map(mask),
    struck: trace.struck === hiddenId ? '__hidden__' : trace.struck,
  };
}

function netScore(stoneBoard, team) {
  const r = scoring(stoneBoard);
  if (!r.team) return 0;
  return r.team === team ? r.points : -r.points;
}

export class Solver {
  constructor(order) {
    this.order = order;
    this.plateMap = Object.fromEntries(order.plates.map(p => [p.id, p]));
    this.plateIds = order.plates.map(p => p.id);
    this.team = order.team;
    this.memo = new Map();
  }

  initialBelief() {
    const boards = Object.fromEntries(this.plateIds.map(pid => [pid, this.plateMap[pid].stones]));
    return {
      active: [...this.plateIds],
      boards, spent: 0, shotsLeft: this.order.shotsLeft,
      asked: new Set(), transcript: [],
    };
  }

  nodeKey(b) {
    return JSON.stringify([[...b.active].sort(), b.boards, b.spent, b.shotsLeft, [...b.asked].sort()]);
  }

  solveNode(belief) {
    const key = this.nodeKey(belief);
    if (this.memo.has(key)) return this.memo.get(key);
    const node = belief.shotsLeft <= 0 || belief.active.length === 0
      ? this.terminal(belief) : this.computeNode(belief, key);
    this.memo.set(key, node);
    return node;
  }

  terminal(belief) {
    const perPlate = {};
    for (const pid of belief.active) {
      perPlate[pid] = {score: netScore(belief.boards[pid], this.team), chips: belief.spent};
    }
    const scores = Object.values(perPlate).map(x => x.score);
    const chips = Object.values(perPlate).map(x => x.chips);
    return {
      terminal: true, perPlate, active: [...belief.active],
      guarantee: scores.length ? Math.min(...scores) : 0,
      costPeak: chips.length ? Math.min(...chips) : belief.spent,
      policy: {probs: []},
    };
  }

  computeNode(belief, key) {
    const options = [];
    for (const win of this.order.windows) {
      if (belief.asked.has(win.id)) continue;
      if (belief.spent + win.cost > this.order.budget + 1e-9) continue;
      options.push({kind: 'ask', window: win});
    }
    for (let i = 0; i < this.order.actions.length; i++) {
      options.push({kind: 'shoot', actionIndex: i, action: this.order.actions[i]});
    }
    if (options.length === 0) return this.terminal(belief);

    const optionOutcomes = options.map((opt) => this.evaluateOption(belief, opt));
    const policy = this.solvePolicyLP(belief.active, optionOutcomes);
    return {
      terminal: false, key, active: [...belief.active], options, optionOutcomes, policy,
      guarantee: policy.guarantee, costPeak: policy.costPeak, perPlate: policy.perPlate,
    };
  }

  evaluateOption(belief, opt) {
    const outcomes = {};
    for (const pid of belief.active) {
      if (opt.kind === 'ask') {
        const present = this.plateMap[pid].hidden !== null
          && insideWindow(this.plateMap[pid].hidden, opt.window);
        const child = this.solveNode(this.afterAsk(belief, opt.window, present));
        outcomes[pid] = {
          answer: present,
          value: child.perPlate[pid]?.score ?? child.guarantee,
          chips: child.perPlate[pid]?.chips ?? child.costPeak,
          childKey: child.key,
        };
      } else {
        const plate = this.plateMap[pid];
        const hiddenId = plate.hidden?.id ?? null;
        const turnIndex = this.order.shotsLeft - belief.shotsLeft;
        const id = 5000 + turnIndex + 1;
        const trace = applyShot(belief.boards[pid], opt.action, id, this.team, turnIndex);
        const child = this.solveNode(this.afterShoot(belief, opt, trace.board, pid));
        outcomes[pid] = {
          value: child.perPlate[pid].score,
          chips: child.perPlate[pid].chips,
          childKey: child.key,
          trace: publicTrace(trace, hiddenId),
        };
      }
    }
    return {opt, outcomes};
  }

  // 问窗：active 收缩到答复一致的盘；不动物理局面，仅累计筹码与公开记录。
  afterAsk(belief, win, present) {
    const active = belief.active.filter(pid => {
      const h = this.plateMap[pid].hidden;
      const has = h !== null && insideWindow(h, win);
      return has === present;
    });
    const asked = new Set(belief.asked); asked.add(win.id);
    return {
      active,
      boards: belief.boards,
      spent: belief.spent + win.cost,
      shotsLeft: belief.shotsLeft,
      asked,
      transcript: [...belief.transcript, {type: 'ask', window: win.id, answer: present}],
    };
  }

  afterShoot(belief, opt, nextBoard, pid) {
    const boards = {...belief.boards, [pid]: nextBoard};
    return {
      active: [...belief.active],
      boards,
      spent: belief.spent,
      shotsLeft: belief.shotsLeft - 1,
      asked: new Set(belief.asked),
      transcript: [...belief.transcript, {type: 'shoot', actionIndex: opt.actionIndex}],
    };
  }

  // 沿外部真实公开记录推进（实走/复盘用），对当前 active 内所有盘同步模拟。
  advance(belief, entry) {
    if (entry.type === 'ask') {
      const win = this.order.windows.find(w => w.id === entry.window);
      return this.afterAsk(belief, win, entry.answer);
    }
    const opt = {actionIndex: entry.actionIndex, action: this.order.actions[entry.actionIndex]};
    const turnIndex = this.order.shotsLeft - belief.shotsLeft;
    const boards = {...belief.boards};
    const traces = {};
    for (const pid of belief.active) {
      const plate = this.plateMap[pid];
      const hiddenId = plate.hidden?.id ?? null;
      const id = 6000 + turnIndex + 1;
      const trace = applyShot(belief.boards[pid], opt.action, id, this.team, turnIndex);
      boards[pid] = trace.board;
      traces[pid] = publicTrace(trace, hiddenId);
    }
    return {
      active: [...belief.active], boards,
      spent: belief.spent,
      shotsLeft: belief.shotsLeft - 1,
      asked: new Set(belief.asked),
      transcript: [...belief.transcript, {type: 'shoot', actionIndex: entry.actionIndex}],
      traces,
    };
  }

  solvePolicyLP(active, optionOutcomes) {
    const qNames = optionOutcomes.map((_, oi) => vShot(oi));
    const sumOne = {coef: Object.fromEntries(qNames.map(q => [q, 1])), op: '=', rhs: 1};
    const valueRows = () => active.map(pid => {
      const coef = Object.fromEntries(optionOutcomes.map((o, oi) => [vShot(oi), o.outcomes[pid].value]));
      coef[vVal] = -1;
      return {coef, op: '>=', rhs: 0};
    });

    const first = solveLP({
      variables: [...qNames, vVal], free: [vVal],
      objective: {dir: 'max', coef: {[vVal]: 1}},
      constraints: [sumOne, ...valueRows()],
    });
    if (first.status !== 'optimal') throw new Error(`策略 LP 第一阶段失败：${first.status}`);
    const Vstar = first.value;

    const costRows = active.map(pid => {
      const coef = Object.fromEntries(optionOutcomes.map((o, oi) => [vShot(oi), o.outcomes[pid].chips]));
      coef[vCost] = -1;
      return {coef, op: '<=', rhs: 0};
    });
    const second = solveLP({
      variables: [...qNames, vVal, vCost], free: [vVal, vCost],
      objective: {dir: 'min', coef: {[vCost]: 1}},
      constraints: [
        sumOne, ...valueRows(),
        {coef: {[vVal]: 1}, op: '>=', rhs: Vstar - 1e-7},
        ...costRows,
      ],
    });
    if (second.status !== 'optimal') throw new Error(`策略 LP 第二阶段失败：${second.status}`);

    const weights = qNames.map(q => Math.max(0, second.assignment[q]));
    const wsum = weights.reduce((a, b) => a + b, 0) || 1;
    const probs = weights.map(w => w / wsum);

    const perPlate = {};
    for (const pid of active) {
      perPlate[pid] = {
        score: probs.reduce((s, q, oi) => s + q * optionOutcomes[oi].outcomes[pid].value, 0),
        chips: probs.reduce((s, q, oi) => s + q * optionOutcomes[oi].outcomes[pid].chips, 0),
      };
    }
    return {probs, Vstar, guarantee: Vstar, costPeak: Object.is(second.value, -0) ? 0 : second.value, perPlate};
  }
}
