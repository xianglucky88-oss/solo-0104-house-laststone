# 两壶连打安全瞄点求解器

在既有冰壶领域模型（`../domain`）之上，为「两壶连打训练」签发**安全瞄点**。
求解器不复制规则，而是直接复用领域模块，保证与游戏内裁决一致：

| 规则要素 | 复用的领域实现 |
| --- | --- |
| 击打落点（投量→y） | `domain/landing.js` `destination`（hit 基准 25，投量 ±5） |
| 直线路径 | `domain/aim.js` `pointAt`（straight，无 curl） |
| 首碰（横向 0.9，同刻按 y→id 即入场顺序） | `domain/guards.js` `obstruction` |
| 击打推移与连碰量、连碰半径 1.4 | `domain/collision.js` `resolveContact` |
| 出界/在场 | `domain/removals.js` `partition` + `domain/rink.js` `onSheet` |
| 营内判定、壶心距 | `domain/house.js` `inHouse`/`measure` |
| 守壶保护（保护期、营外 y<23） | 与 `domain/protection.js` 同条件 |

训练新增的**方向门**与**误差带**规则在本目录实现：

- `geometry.js`：向量、闭合线段相交（**门端点有效**）、有向过门、圆轨迹最早接触（0.9/1.4）。
- `physics.js`：单次出手裁决。出手壶、第一壶须**依次沿规定方向**过各自门，才可首碰下一壶并停下；
  **碰壶同刻过门无效**；首碰对象与连碰对象必须命中工单指定两枚壶。
- `validate.js`：过门、指定碰撞、两壶连打链、**己壶留营距离上限**、守壶保护；**犯规复位、耗投**。
- `solve.js`：在横向×投量空间扫描，先找名义可行点，再以**完整误差带四角/边/中点 + 细密全网格复验**
  筛选鲁棒瞄点；取**最低投量档**下内接裕度最大的点，量化到报点精度后再次复验。
  任何更窄的失败带都会被细网格捕获；**无解返回 `solvable:false`，不推荐瞄点**。

## 工单模式（`orders/*.json`）

```jsonc
{
  "turn": 6,                       // 当前投序号，<5 触发守壶保护
  "initialBoard": [ {"id":11,"team":"amber","x":6,"y":20}, ... ],
  "gates": {                       // 有限宽方向门，dir 为规定方向（单位向量）
    "41": { "a":{"x":5.2,"y":15.5}, "b":{"x":6.8,"y":15.5}, "dir":{"x":0,"y":1} },
    "11": { "a":{"x":5.3,"y":22.4}, "b":{"x":6.7,"y":22.4}, "dir":{"x":0,"y":1} }
  },
  "requiredContacts": [11, 21],    // 指定首碰壶、连碰壶
  "ownStayMax": 4.0,               // 己壶留营壶心距上限
  "lateral": {"min":4.5,"max":7.5},// 横向报点范围
  "lateralError": 0.15,            // 横向误差
  "leftRightError": 0.08,          // 左右误差（叠加在横向误差外侧）
  "weightError": 0.03,             // 投量误差
  "precision": {"decimals":2,"step":0.05},
  "deliveryTemplate": [ {"id":41,"team":"teal"} ]
}
```

## 运行

```sh
npm run test:drill                 # 22 项求解器测试
npm run solve:example              # 对示例工单签发瞄点
node solver/cli.mjs <工单.json>                    # 求解
node solver/cli.mjs <工单.json> --verify <x> <w>   # 带内/带外实投复验（从初盘重放）
```

实投复验从初盘重建，输出过门、首碰/连碰、犯规复位与留营裁决；裁判结果只读，不被篡改。
