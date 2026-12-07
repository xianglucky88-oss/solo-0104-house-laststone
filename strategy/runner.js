// 实走执行器：在“真实盘”上按策略推进。
// 关键不变量：信念由 solver.advance 沿公开记录对所有候选盘同步维护，
// 随机抽样只吃公开记录（transcript），与真实盘无关，因此同一记录动作分布恒定。
import {Solver} from './solver.js';
import {scoring} from './sim.js';
import {insideWindow} from './order.js';
import {makeRng, sampleWeighted} from './rng.js';

export class Runner {
  constructor(order) {
    this.order = order;
    this.solver = new Solver(order);
    this.realPlateMap = Object.fromEntries(order.plates.map(p => [p.id, p]));
  }

  plan() {
    const root = this.solver.solveNode(this.solver.initialBelief());
    return {root, guarantee: root.guarantee, costPeak: root.costPeak, perPlate: root.perPlate};
  }

  run(realPlateId, onPrompt = null) {
    if (!this.realPlateMap[realPlateId]) throw new Error(`未知实际盘：${realPlateId}`);
    const real = this.realPlateMap[realPlateId];
    const hiddenId = real.hidden?.id ?? null;

    let belief = this.solver.initialBelief();
    const log = [];
    let budgetOk = true;

    while (belief.shotsLeft > 0) {
      const node = this.solver.solveNode(belief);
      if (node.terminal) break;

      const rng = makeRng(JSON.stringify(belief.transcript));
      const idx = sampleWeighted(rng, node.policy.probs);
      const chosen = node.options[idx];
      const override = onPrompt ? onPrompt({
        options: node.options, probs: node.policy.probs,
        chosenIndex: idx, chosen, guarantee: node.guarantee,
        spent: belief.spent, shotsLeft: belief.shotsLeft,
      }) : null;
      const pick = override && override.action ? this.findOption(node, override.action) : chosen;
      const pickIdx = node.options.indexOf(pick);

      if (pick.kind === 'ask') {
        const win = pick.window;
        if (belief.spent + win.cost > this.order.budget + 1e-9) {
          budgetOk = false;
          throw new Error('问窗超出筹码预算（策略不应产生此分支）。');
        }
        const answer = real.hidden !== null && insideWindow(real.hidden, win);
        log.push({type: 'ask', windowId: win.id, cost: win.cost, answer,
          distribution: [...node.policy.probs], picked: pickIdx});
        belief = this.solver.advance(belief, {type: 'ask', window: win.id, answer});
        if (!belief.active.includes(realPlateId)) {
          throw new Error('真实盘与公开答复不相容，工单数据矛盾。');
        }
        continue;
      }

      belief = this.solver.advance(belief, {type: 'shoot', actionIndex: pick.actionIndex});
      const trace = belief.traces[realPlateId];
      log.push({
        type: 'shoot', action: pick.action, actionIndex: pick.actionIndex,
        distribution: [...node.policy.probs], picked: pickIdx,
        contacts: trace.contacts, off: trace.off, foul: trace.foul, struck: trace.struck,
      });
    }

    const board = belief.boards[realPlateId];
    const finalScore = scoring(board);
    const net = finalScore.team
      ? (finalScore.team === this.order.team ? finalScore.points : -finalScore.points)
      : 0;
    if (belief.spent > this.order.budget + 1e-9) budgetOk = false;

    return {
      realPlateId,
      spent: belief.spent,
      withinBudget: budgetOk,
      shotsUsed: this.order.shotsLeft - belief.shotsLeft,
      final: {team: finalScore.team, points: finalScore.points, ids: finalScore.ids},
      netScore: net,
      log,
      transcript: belief.transcript,
      // 揭晓前：隐藏壶仍在场时只标 unrevealed，不额外泄露。
      publicBoard: board.map(s => (s.id === hiddenId ? {...s, unrevealed: true} : s)),
      revealedBoard: board,
    };
  }

  findOption(node, action) {
    const hit = node.options.find(o => o.kind === 'shoot'
      && o.action.kind === action.kind && o.action.turn === action.turn
      && Math.abs(o.action.x - action.x) < 1e-12
      && Math.abs(o.action.weight - action.weight) < 1e-12);
    if (!hit) throw new Error('偏离动作不在当前公开记录的可选项内。');
    return hit;
  }
}
