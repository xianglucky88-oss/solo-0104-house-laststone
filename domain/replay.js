import {newMatch} from './match.js';
import {step} from './step.js';
import {withdrawStone} from './bench.js';
import {currentSkaterIndex} from './training-stones.js';

const format = 'house-laststone/2';
const legacyFormat = 'house-laststone/1';

// 录像保留用壶、撤壶和盘面：事件按统一序号交错，重开可继续换壶及投完。
export function encode(state) {
  const events = [
    ...state.history.map(entry => ({seq: entry.seq, type: 'delivery', action: entry.action})),
    ...state.withdrawals.map(entry => ({seq: entry.seq, type: 'withdrawal', team: entry.team, stone: entry.stoneId})),
  ].sort((a, b) => a.seq - b.seq).map(({seq, ...event}) => event);
  return {
    format,
    rosters: {
      amber: state.roster.amber.map(stripStone),
      teal: state.roster.teal.map(stripStone),
    },
    events,
  };
}

function stripStone(stone) {
  return {id: stone.id, skater: stone.skater, wear: stone.wear, kinds: [...stone.kinds]};
}

function validRoster(roster) {
  return Array.isArray(roster) && roster.length > 0 && roster.every(stone =>
    stone && typeof stone.id === 'string' && Number.isInteger(stone.skater) && stone.skater >= 0
    && Number.isFinite(stone.wear) && stone.wear >= 0 && stone.wear <= 1
    && Array.isArray(stone.kinds) && stone.kinds.every(kind => typeof kind === 'string'));
}

function applyEvent(state, event) {
  if (event?.type === 'withdrawal') {
    if (typeof event.team !== 'string' || typeof event.stone !== 'string') throw new Error('撤壶记录无效。');
    return withdrawStone(state, event.team, event.stone);
  }
  if (event?.type === 'delivery') return step(state, event.action);
  throw new Error('录像事件类型非法。');
}

export function replay(data) {
  if (data?.format === legacyFormat) return replayLegacy(data);
  if (!data || data.format !== format || !Array.isArray(data.events) || data.events.length > 6000
      || !validRoster(data.rosters?.amber) || !validRoster(data.rosters?.teal)) {
    throw new Error('录像格式无效。');
  }
  const state = newMatch();
  state.roster = {
    amber: data.rosters.amber.map(stone => ({...stone, kinds: [...stone.kinds], used: false, withdrawn: false})),
    teal: data.rosters.teal.map(stone => ({...stone, kinds: [...stone.kinds], used: false, withdrawn: false})),
  };
  return data.events.reduce(applyEvent, state);
}

// 旧版录像没有训练壶信息，按默认名册自动配壶后继续。
function replayLegacy(data) {
  if (!Array.isArray(data.deliveries) || data.deliveries.length > 3000) throw new Error('录像格式无效。');
  let state = newMatch();
  for (const legacy of data.deliveries) {
    const stone = autoStone(state, state.next, legacy.kind);
    state = step(state, {...legacy, stone});
  }
  return state;
}

function autoStone(state, team, kind) {
  const skater = currentSkaterIndex(state, team);
  const stone = state.roster[team].find(item =>
    item.skater === skater && !item.used && !item.withdrawn
    && (!item.kinds.length || item.kinds.includes(kind)));
  if (!stone) throw new Error('旧录像无法配壶。');
  return stone.id;
}
