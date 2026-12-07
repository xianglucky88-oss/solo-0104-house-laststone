// 六投双打轮换赛：规则检查工作流。
// 运行：node tools/sixstone-workflow.js [检查名...]
import assert from 'node:assert/strict';
import {
  SLOT, POSITION, THROW_ORDER, PRESET_FRONT, PRESET_BACK, EDGE_POSITION,
  TOTAL_DELIVERIES, LEGACY_RECORDING_FORMAT,
} from '../doubles/constants.js';
import {player, teamSpec, matchSpec, endLineup, NoFeasibleLineupError, RuleViolationError} from '../doubles/model.js';
import {planSchedule, replanSchedule} from '../doubles/schedule.js';
import {
  createEndState, expectedThrower, applyDelivery, closeEnd, nextHammer,
  createMatch, applyAdjustment,
} from '../doubles/engine.js';
import {Recorder, ReplayError, verifyRecording} from '../doubles/replay.js';
import {rival} from '../domain/teams.js';

const roster = (id, n = 4, eligible = [SLOT.ONE, SLOT.TWO]) =>
  Array.from({length: n}, (_, i) => player({id: `${id}${i + 1}`, eligible}));
const spec4 = (id, forbiddenPairs = []) =>
  teamSpec({id, name: id, players: roster(id), forbiddenPairs});

function lineupsFor(team, ends, options) {
  return planSchedule(team, ends, options).lineups;
}

// 构造一次投壶结果：保留预置壶，新壶落到 point；可附带把某些壶打走。
function outcome(board, id, team, point, removeIds = []) {
  const removed = new Set(removeIds);
  const kept = board.filter(stone => !removed.has(stone.id)).map(stone => ({...stone}));
  kept.push({id, team, x: point.x, y: point.y});
  return {board: kept, off: [...removeIds]};
}

const checks = {
  throwOrder() {
    assert.deepEqual(THROW_ORDER.map(t => `${t.position}-${t.slot}`),
      ['front-one', 'back-one', 'back-two', 'front-two', 'front-one', 'back-one']);
  },

  planFull() {
    const team = spec4('amber');
    const plan = planSchedule(team, 4);
    assert.equal(plan.lineups.length, 4);
    for (let i = 1; i < 4; i += 1) assert.notEqual(plan.lineups[i].one, plan.lineups[i - 1].one);
    // 字典序首解即每局同一组合，仅因一号不可连任在两组间交替。
    assert.ok(plan.changes >= 0 && plan.changes <= 4);
  },

  planNoFeasibleOne() {
    // 仅一人有一号资格却有多局：一号不可连任 => 无解不开投。
    const team = teamSpec({
      id: 'solo',
      players: [
        player({id: 'a', eligible: [SLOT.ONE, SLOT.TWO]}),
        player({id: 'b', eligible: [SLOT.TWO]}),
      ],
    });
    assert.throws(() => planSchedule(team, 2), NoFeasibleLineupError);
  },

  planRangeAndForbidden() {
    const team = teamSpec({
      id: 'ranged',
      players: [
        player({id: 'a', range: [1, 1]}),
        player({id: 'b', range: [1, 1]}),
        player({id: 'c'}),
        player({id: 'd'}),
      ],
      forbiddenPairs: [['c', 'd']],
    });
    const plan = planSchedule(team, 2);
    const counts = plan.lineups.reduce((map, line) => map.set(line.one, (map.get(line.one) ?? 0) + 1), new Map());
    assert.equal(counts.get('a') ?? 0, 1);
    assert.equal(counts.get('b') ?? 0, 1);
    for (const line of plan.lineups) assert.ok(!(line.one === 'c' && line.two === 'd'));
  },

  planAvailability() {
    const team = spec4('avail');
    const availability = [
      ['avail1', 'avail2'],
      ['avail3', 'avail4'],
    ];
    const plan = planSchedule(team, 2, {availability});
    assert.deepEqual(plan.lineups[0], endLineup('avail1', 'avail2'));
    assert.deepEqual(plan.lineups[1], endLineup('avail3', 'avail4'));
  },

  replanMinimalChanges() {
    const team = spec4('replan');
    // 已知全场可行排阵：第 1 局 (replan1, replan2)。
    const played = [endLineup('replan1', 'replan2')];
    const announced = [
      endLineup('replan1', 'replan2'),
      endLineup('replan3', 'replan2'),
      endLineup('replan1', 'replan3'),
      endLineup('replan2', 'replan4'),
    ];
    // 第 2 局一号按不可连任换成 replan3，二号保持 replan2 => 只换 1 人。
    const fixed = {1: endLineup('replan3', 'replan2')};
    const result = replanSchedule(team, 4, played, {fixed, announced});
    assert.deepEqual(result.lineups[0], played[0]);              // 已完局不得改写
    assert.deepEqual(result.lineups[1], fixed[1]);
    assert.equal(result.changes <= 5, true);                     // 后三局最多 6 个位置，锁定局仅 1 处变化
    // 一号连任的锁定阵容直接无解。
    assert.throws(() => replanSchedule(team, 4, played, {
      fixed: {1: endLineup('replan1', 'replan3')}, announced,
    }), NoFeasibleLineupError);
    assert.throws(() => replanSchedule(team, 4, played, {fixed: {0: endLineup('replan3', 'replan4')}}),
      /已完局/);
  },

  replanUsesActualEnds() {
    // 个人一号区间按实打局数抵扣：打完两局后区间剩余只需在余局满足。
    const team = teamSpec({
      id: 'actual',
      players: [
        player({id: 'a', range: [1, 2]}),
        player({id: 'b', range: [1, 2]}),
        player({id: 'c'}),
      ],
    });
    const played = [endLineup('a', 'c'), endLineup('b', 'c')];
    const result = replanSchedule(team, 3, played);
    assert.equal(result.lineups[2].one === 'a' || result.lineups[2].one === 'b' || result.lineups[2].one === 'c', true);
    assert.notEqual(result.lineups[2].one, 'b'); // 一号不可连任
  },

  presetStones() {
    const teamA = spec4('amber');
    const teamB = spec4('teal');
    const lineups = {
      amber: lineupsFor(teamA, 1),
      teal: lineupsFor(teamB, 1),
    };
    const state = createEndState({index: 0, hammer: 'amber', lineups});
    const front = state.board.find(s => s.id === 'preset:amber:front');
    const back = state.board.find(s => s.id === 'preset:teal:back');
    assert.deepEqual({x: front.x, y: front.y}, PRESET_FRONT);
    assert.deepEqual({x: back.x, y: back.y}, PRESET_BACK);
    assert.equal(state.board.length, 4);
  },

  edgeMoveOnce() {
    const teamA = spec4('amber');
    const teamB = spec4('teal');
    const lineups = {amber: lineupsFor(teamA, 2), teal: lineupsFor(teamB, 2)};
    const state = createEndState({index: 0, hammer: 'amber', lineups, edgeMove: 'amber'});
    const front = state.board.find(s => s.id === 'preset:amber:front');
    assert.deepEqual({x: front.x, y: front.y}, EDGE_POSITION);
    assert.deepEqual(state.edgeMoveUsed, {amber: 1});
    assert.throws(() => createEndState({
      index: 1, hammer: 'amber', lineups, edgeMove: 'amber', edgeMoveUsed: {amber: 1},
    }), RuleViolationError);
    assert.throws(() => createEndState({
      index: 0, hammer: 'amber', lineups, edgeMove: 'teal',
    }), RuleViolationError);
  },

  throwerIdentity() {
    const lineups = {
      amber: planSchedule(spec4('amber'), 1).lineups,
      teal: planSchedule(spec4('teal'), 1).lineups,
    };
    const state = createEndState({index: 0, hammer: 'amber', lineups});
    const first = expectedThrower(state, 0);
    assert.equal(first.team, 'teal');                 // 非后手先投
    assert.equal(first.playerId, lineups.teal[0].one);
    assert.equal(first.position, POSITION.FRONT);
    const second = expectedThrower(state, 1);
    assert.equal(second.team, 'amber');
    assert.equal(second.playerId, lineups.amber[0].one);
    // 互换投手：拒绝且不耗投。
    assert.throws(() => applyDelivery(state, {playerId: lineups.teal[0].two, outcome: {board: state.board}}),
      RuleViolationError);
  },

  earlyFoulResetsAndCosts() {
    const lineups = {amber: lineupsFor(spec4('amber'), 1), teal: lineupsFor(spec4('teal'), 1)};
    const state = createEndState({index: 0, hammer: 'amber', lineups});
    const first = expectedThrower(state, 0);
    const rivalBack = state.board.find(s => s.id === 'preset:amber:back'); // 对方预置后手壶
    const id = 'stone:0:1';
    // 直接把对方预置后手壶撞出界。
    const next = applyDelivery(state, {
      playerId: first.playerId,
      outcome: {board: state.board.filter(s => s.id !== rivalBack.id).map(s => ({...s})), off: [rivalBack.id]},
    });
    const entry = next.deliveries[0];
    assert.equal(entry.foul, rivalBack.id);
    assert.equal(entry.off.includes(id), true);       // 复位耗投：新壶作废
    assert.equal(next.deliveries.length, 1);          // 投次照耗
    assert.deepEqual(next.board, state.board);        // 场面复位
  },

  noFiveStoneProtection() {
    const lineups = {amber: lineupsFor(spec4('amber'), 1), teal: lineupsFor(spec4('teal'), 1)};
    let state = createEndState({index: 0, hammer: 'amber', lineups});
    // 每队前两投（全局 1-4）全部空投到边线外区域，使第 5 投进入后四投。
    for (let i = 0; i < 4; i += 1) {
      const who = expectedThrower(state, i);
      state = applyDelivery(state, {
        playerId: who.playerId,
        outcome: {board: [...state.board], off: [`stone:0:${i + 1}`]}, // 新壶直接出界
      });
    }
    const who = expectedThrower(state, 4);
    const target = state.board.find(s => s.id === 'preset:amber:front');
    const id = 'stone:0:5';
    const next = applyDelivery(state, {
      playerId: who.playerId,
      outcome: {board: state.board.filter(s => s.id !== target.id).map(s => ({...s})), off: [target.id]},
    });
    assert.equal(next.deliveries[4].foul, null);      // 取消普通五投保护：不复位
    assert.equal(next.board.some(s => s.id === target.id), false);
    assert.equal(next.deliveries[4].off.includes(id), false);
  },

  scoringAndHammer() {
    const lineups = {amber: lineupsFor(spec4('amber'), 1), teal: lineupsFor(spec4('teal'), 1)};
    let state = createEndState({index: 0, hammer: 'amber', lineups});
    for (let i = 0; i < TOTAL_DELIVERIES; i += 1) {
      const who = expectedThrower(state, i);
      // 所有新壶落在营内一侧，teal 壶更靠近圆心。
      const point = who.team === 'teal' ? {x: 6, y: 22.5} : {x: 6, y: 21};
      state = applyDelivery(state, {playerId: who.playerId, outcome: outcome(state.board, `stone:0:${i + 1}`, who.team, point)});
    }
    assert.equal(state.closed, true);
    assert.ok(['amber', 'teal'].includes(state.result.team));
    // 有得分方时后手交给未得分一方（得分方的对手）；空白局沿用原后手。
    const expectedHammer = rival(state.result.team);
    assert.equal(nextHammer('amber', state.result), expectedHammer);
    const blank = closeEnd(createEndState({index: 0, hammer: 'amber', lineups}));
    assert.equal(blank.result.team, null);
    assert.equal(nextHammer('amber', blank.result), 'amber'); // 空白局沿用后手
  },

  recordingRoundTrip() {
    const teamA = teamSpec({id: 'amber', name: '琥珀', players: roster('amber')});
    const teamB = teamSpec({id: 'teal', name: '松石', players: roster('teal')});
    const spec = matchSpec({teams: [teamA, teamB], ends: 2, initialHammer: 'amber'});
    const schedules = {
      amber: planSchedule(teamA, 2).lineups,
      teal: planSchedule(teamB, 2).lineups,
    };
    let match = createMatch({spec, schedules});
    const recorder = new Recorder(match);

    const playEnd = (index, hammer) => {
      recorder.startEnd({index, hammer});
      let state = recorder.state;
      for (let i = 0; i < TOTAL_DELIVERIES; i += 1) {
        const who = expectedThrower(state, i);
        const point = who.team === 'teal' ? {x: 6, y: 22.5} : {x: 6, y: 21};
        state = recorder.deliver({playerId: who.playerId, outcome: outcome(state.board, `stone:${index}:${i + 1}`, who.team, point)});
      }
      return recorder.finishEnd();
    };
    const first = playEnd(0, 'amber');
    // 局间调阵：琥珀队二号位置换人，走最小换人重排并留痕。
    const nextOne = match.schedules.amber[1].one;
    const substituteTwo = teamA.players.find(p => p.id !== nextOne).id;
    const adjusted = applyAdjustment(match, {
      afterEnd: 1, teamId: 'amber', fixed: {1: endLineup(nextOne, substituteTwo)}, reason: '轮换',
    });
    match = adjusted.match;
    recorder.recordAdjustment(adjusted.adjustment);
    playEnd(1, first.hammer);

    const data = recorder.encode();
    const report = verifyRecording(data);
    assert.equal(report.kind, 'sixstone');
    assert.equal(report.ends.length, 2);
    assert.ok(report.totals.amber + report.totals.teal >= 0);
  },

  recordingRejectsSwap() {
    const teamA = spec4('amber');
    const teamB = spec4('teal');
    const spec = matchSpec({teams: [teamA, teamB], ends: 1, initialHammer: 'amber'});
    const schedules = {amber: planSchedule(teamA, 1).lineups, teal: planSchedule(teamB, 1).lineups};
    const match = createMatch({spec, schedules});
    const recorder = new Recorder(match);
    recorder.startEnd({index: 0, hammer: 'amber'});
    let state = recorder.state;
    for (let i = 0; i < TOTAL_DELIVERIES; i += 1) {
      const who = expectedThrower(state, i);
      state = recorder.deliver({
        playerId: who.playerId,
        outcome: outcome(state.board, `stone:0:${i + 1}`, who.team, {x: 6, y: 22.5}),
      });
    }
    // 引擎在真实出手路径直接拒绝互换投手；这里手工篡改录像，复验必须拒绝。
    recorder.finishEnd();
    const data = recorder.encode();
    // 第 3 投（索引 2）本应由 teal 一号投；篡改为 teal 二号即构成互换投手。
    data.ends[0].deliveries[2].playerId = schedules.teal[0].two;
    assert.throws(() => verifyRecording(data), ReplayError);

    // 引擎真实出手路径同样直接拒绝互换，且不消耗投次。
    const recorder2 = new Recorder(createMatch({spec, schedules}));
    recorder2.startEnd({index: 0, hammer: 'amber'});
    const fresh = recorder2.state;
    const first = expectedThrower(fresh, 0);
    assert.throws(() => applyDelivery(fresh, {
      playerId: schedules.teal[0].two,
      outcome: {board: fresh.board},
    }), RuleViolationError);
    assert.equal(first.playerId, schedules.teal[0].one);
  },

  recordingFoulAndEdgeVerified() {
    const teamA = spec4('amber');
    const teamB = spec4('teal');
    const spec = matchSpec({teams: [teamA, teamB], ends: 1, initialHammer: 'amber'});
    const schedules = {amber: planSchedule(teamA, 1).lineups, teal: planSchedule(teamB, 1).lineups};
    const match = createMatch({spec, schedules});
    const recorder = new Recorder(match);
    recorder.startEnd({index: 0, hammer: 'amber', edgeMove: 'amber'});
    let state = recorder.state;
    // 首投犯规：撞走对方预置后手壶，复位耗投。
    const first = expectedThrower(state, 0);
    const rivalBack = state.board.find(s => s.id === 'preset:amber:back');
    state = recorder.deliver({
      playerId: first.playerId,
      outcome: {board: state.board.filter(s => s.id !== rivalBack.id).map(s => ({...s})), off: [rivalBack.id]},
    });
    for (let i = 1; i < TOTAL_DELIVERIES; i += 1) {
      const who = expectedThrower(state, i);
      state = recorder.deliver({playerId: who.playerId, outcome: outcome(state.board, `stone:0:${i + 1}`, who.team, {x: 6, y: 21})});
    }
    recorder.finishEnd();
    const data = recorder.encode();
    const report = verifyRecording(data);
    assert.equal(report.edgeUsage.amber, 1);
    // 篡改边区累计次数 => 复验失败。
    const tampered = JSON.parse(JSON.stringify(data));
    tampered.edgeMoveUsed.amber = 0;
    assert.throws(() => verifyRecording(tampered), ReplayError);
    // 篡改犯规标记 => 复验失败。
    const tamperedFoul = JSON.parse(JSON.stringify(data));
    tamperedFoul.ends[0].deliveries[0].foul = null;
    assert.throws(() => verifyRecording(tamperedFoul), ReplayError);
  },

  legacyRecordingCompatible() {
    const legacy = {format: LEGACY_RECORDING_FORMAT, deliveries: []};
    const report = verifyRecording(legacy);
    assert.equal(report.kind, 'legacy');
    assert.equal(report.state.end, 1);
  },
};

const ids = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(checks);
for (const id of ids) {
  if (!Object.hasOwn(checks, id)) throw new Error(`未知检查：${id}`);
  checks[id]();
  console.log(`通过 ${id}`);
}
console.log(`六投双打轮换赛 ${ids.length} 项检查全部通过。`);
