# 遮挡末投策略引擎

在“多个可摆盘 + 实际盘未知、原投法候选、收费矩形观察窗、筹码预算”的工单上，
求解**只依赖公开问答**的末投策略，并给出可核验的最差盘期望净营分保证。

几何、接触、出界、保护期、计分规则全部复用 `../domain`，策略层不另造物理口径。

## 约束如何被满足

| 工单要求 | 实现位置与做法 |
| --- | --- |
| 候选盘仅隐藏壶可异，其余一致 | `order.js` 规范化时校验各盘公开壶完全相同，拒绝不一致工单 |
| 问窗只答有无隐藏壶、含窗边、每窗一轮限问一次 | `insideWindow` 闭区间判定；`asked` 集合使问过的窗不再成为选项 |
| 策略/试投线/提示只依公开问答 | 决策节点由信念（相容盘集合 + 公开记录）索引，见 `solver.js` |
| 未执行分支不得借答复 | 问窗答复后才收缩相容盘集合 `active`；树中每个答案是独立分支，各自求解 |
| 同一公开记录 → 相同动作分布 | 节点记忆化（`nodeKey`）；同信念必命中同一节点、同一 LP 解 |
| 随机独立于实际盘 | `rng.js` 仅以公开 `transcript` 为种子，实走器不把真实盘喂给随机源 |
| 每条实走分支预算内投完 | 问窗选项在付不起时消失；`runner.js` 守卫并在结果里给 `withinBudget`；测试逐盘核验 |
| 最大化最差盘期望净营分 | 每节点 LP 第一阶段 `max V`，对每个相容盘约束期望净营分 ≥ V |
| 同分最小化各盘最高期望耗筹 | 第二阶段锁定 V 后 `min C`，约束 C ≥ 各盘期望耗筹 |
| 发布可核保证值、玩家可偏离 | `audit.js` 的 `publish`/`verifyGuarantee`；`runner` 支持 `onPrompt` 覆盖动作 |
| 复盘可重放、不泄露隐藏壶 | `replayTranscript` 仅吃公开记录；公开画面把在场隐藏壶标 `unrevealed`，发布物脱敏校验 |

## 算法

1. **信念 MDP**。信念状态 = 与所有问窗答复相容的候选盘集合 `active`、各盘当前局面、
   已耗筹码、剩余投数、已问窗集合。问窗把 `active` 收缩到答案一致的盘；实投对每个
   相容盘分别用 `domain` 物理规则模拟，但选择哪个投法是所有盘共用的一个分布。
2. **每节点两阶段线性规划**（`lp.js`，自带两阶段单纯形，无第三方依赖）。
   变量为各选项概率 `q_o ≥ 0`、`Σq=1`，自由变量 V（最差盘价值）、C（最高盘耗筹）：
   - 阶段一 `max V`，约束 `Σ_o q_o·价值(o,盘) ≥ V` 对每个相容盘；
   - 阶段二在 `V ≥ V*` 下 `min C`，约束 `C ≥ Σ_o q_o·耗筹(o,盘)`。
   词典序正好对应“先最差盘净营分、再最高盘耗筹”。
3. **记忆化递归**。终端节点按各盘真实 `scoring` 结算投壶方净营分（对手得分为负）。
4. **确定性抽样**。实走时用公开记录种子在节点分布上抽样，因此同记录同选择，与真实盘无关。

## 文件

- `lp.js` — 两阶段单纯形（max/min、自由变量、等式/不等式、退化与人工列处理）。
- `order.js` — 工单校验与规范化、观察窗闭区间判定。
- `sim.js` — 复用 domain 的一投模拟、保护期犯规、计分。
- `rng.js` — 公开记录种子的确定性随机与加权抽样。
- `line.js` — 由公开投法参数导出试投线/落点与公开挡壶提示（复用 domain 轨迹，不读隐藏壶）。
- `solver.js` — 信念树 + 两阶段 LP 策略求解。
- `runner.js` — 单条真实盘实走，支持玩家偏离，产出可复盘记录。
- `audit.js` — 保证值核验、公开重放、发布物生成与脱敏检查。
- `*.test.js` — LP、端到端、问窗自适应、多投/预算、混合策略五类测试。

## 使用

```js
import {normalizeOrder} from './order.js';
import {Runner} from './runner.js';
import {publish, verifyGuarantee} from './audit.js';

const order = normalizeOrder({
  budget: 2, shotsLeft: 1, team: 'amber',
  plates: [
    {id: 'A', publicStones: [], hidden: {team: 'teal', x: 6, y: 23}},
    {id: 'B', publicStones: [], hidden: {team: 'teal', x: 11, y: 13}},
  ],
  windows: [{id: 'W', x0: 4, x1: 8, y0: 21, y1: 25, cost: 1}],
  actions: [
    {kind: 'hit', turn: 'straight', x: 6, weight: 0.95},
    {kind: 'draw', turn: 'straight', x: 5, weight: 0.55},
  ],
});

const runner = new Runner(order);
console.log(runner.plan().guarantee); // 最差盘期望净营分
const result = runner.run('A');                 // 指定真实盘实走
const published = publish(order);               // 不含隐藏壶的可发布交件
const check = verifyGuarantee(order, {trials: 128});
```

玩家偏离建议时，向 `run(pid, onPrompt)` 传入回调，返回 `{action}` 替换当前抽中投法；
偏离后的对局按真实盘与实投计分，LP 保证值仅对遵循建议的分支成立。

## 测试

```sh
npm run check:strategy
```
