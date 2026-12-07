# 六投双打轮换赛

普通赛（`domain/`）之外的双打变体。每队每局两人分任一、二号位（可带替补），共投 6 壶；模块全部为纯函数 ESM，复用普通赛的冰面边界、壶营计分与后手交接语义。

## 规则与落点

| 规则 | 实现位置 |
| --- | --- |
| 每队每局排一、二号，可带替补；投序 前一、后一、后二、前二、前一、后一 | `constants.js` 的 `THROW_ORDER`，一号 4 壶、二号 2 壶 |
| 中区预置前手壶 `(6,18)`、后手壶 `(10,23)` | `engine.js#createEndState`，预置壶带 `preset:true` 并参与计分 |
| 后手可把本方前手壶移至边区 `(2,18)`，每队全场限一次 | `createEndState(edgeMove)` 与 `EDGE_MOVES_PER_MATCH`，录像逐局累计复验 |
| 每队前两投移动对方预置壶或使其出界：复位耗投，犯规照计 | `engine.js#applyDelivery` 的 `detectPresetFoul`，场面回滚、新壶进 `off`、投次仍占用 |
| 后四投正常，取消普通五投保护 | 仅 `teamThrowIndex < 2` 才判预置壶犯规；之后任意壶可被合法带走 |
| 预置壶计分，后手交接沿用普通赛 | 复用 `domain/scoring.js`；`nextHammer`：得分方的对手拿后手，空白局沿用 |
| 逐局可用人选、位置资格、个人一号局数区间、可选禁配 | `model.js` + `schedule.js` 回溯求解与剪枝 |
| 一号不可连任 | 求解器硬约束，违例候选直接剪枝 |
| 开赛先排全场，无解不开投 | `planSchedule`，无解抛 `NoFeasibleLineupError` |
| 局间缺席/换位用实打局数抵扣（犯规照计），已完局不得改写 | `replanSchedule`：固定前缀 + 区间按已打局累计，改写已完局直接报错 |
| 余局已公告位置换人总数最少 | 以重排前公告阵容为基线，叶节点统计逐位置变化人次，分支下界剪枝，字典序兜底 |
| 录像按实投手、调阵、犯规、边区、后手复验，拒绝互换投手 | `replay.js#verifyRecording` |
| 兼容普通赛录像 | `house-laststone/1` 委托 `domain/replay.js` 回放 |

## 排阵数据结构

```jsonc
{
  "ends": 4,
  "initialHammer": "amber",
  "teams": [
    {
      "id": "amber",
      "players": [
        {"id": "amber1", "eligible": ["one", "two"], "range": [1, 3]},
        {"id": "amber3", "eligible": ["two"]}
      ],
      "availability": [["amber1", "amber2"], ["amber2", "amber3"]],
      "forbiddenPairs": [["amber3", "amber4"]]
    }
  ]
}
```

- `eligible`：位置资格，缺省两个位置均可。
- `range`：个人担任一号的局数闭区间，缺省不限。
- `availability`：赛单逐局可用名单；局间另有缺席时通过重排的 `availability` 覆盖取交集。
- `forbiddenPairs`：同局不可搭档的两人 id（双向、无序）。

## 录像格式（`sixstone-doubles/1`）

```jsonc
{
  "format": "sixstone-doubles/1",
  "spec": { /* 赛单 */ },
  "initialSchedules": {"amber": [{"one": "...", "two": "..."}]},
  "adjustments": [{"afterEnd": 1, "teamId": "amber", "fixed": {}, "before": [], "after": [], "changes": 0}],
  "edgeMoveUsed": {"amber": 1},
  "ends": [{
    "index": 0, "hammer": "amber", "edgeMove": null,
    "deliveries": [{
      "index": 0, "team": "teal", "playerId": "teal1",
      "slot": "one", "position": "front", "teamThrowIndex": 0,
      "foul": null,
      "rawOutcome": {"board": [], "off": []},
      "board": [], "off": []
    }],
    "result": {"team": "teal", "points": 2, "ids": []}
  }]
}
```

复验会重建每局壶位并核对：实投手与排阵一致（互换投手直接拒绝）、调阵重算结果与换人总数、犯规标记与复位场面、边区累计不超过一次、每局后手与计分结果。

## 命令行与检查

```sh
npm run check:sixstone                                   # 17 项规则检查
node tools/sixstone-cli.js plan examples/sixstone-spec.json
node tools/sixstone-cli.js verify examples/sixstone-recording.json
```

`plan` 无解时退出码 2；`verify` 拒绝录像时退出码 3。普通赛 `npm run check` 与 `npm run build` 不受本目录影响。
