import {
  currentSkaterIndex, findStone, remainingSlots, skaters, teamLabel,
} from './training-stones.js';

// 检查一队余下各投次是否仍能各配一枚同投手的可用壶。
// consumeId 表示拟确认的本投用壶：当前投次同时出队，其余投次再按投手分组核数。
// withdrawId 表示场务拟撤的未用壶：投次不变，只从可用池扣除。
export function inspectTeam(state, team, consumeId = null, withdrawId = null) {
  const slots = remainingSlots(state, team);
  const blocked = new Set();
  if (consumeId) {
    blocked.add(consumeId);
    slots.shift(); // 当前投次已由 consumeId 承担
  }
  if (withdrawId) blocked.add(withdrawId);
  const shortages = [];
  for (const skater of new Set(slots)) {
    const need = slots.filter(index => index === skater).length;
    const pool = state.roster[team].filter(stone =>
      stone.skater === skater && !stone.used && !stone.withdrawn && !blocked.has(stone.id));
    if (pool.length < need) {
      shortages.push({team, skater, slots: slotNumbers(slots, skater), need, have: pool.length});
    }
  }
  return shortages;
}

function slotNumbers(slots, skater) {
  const numbers = [];
  slots.forEach((value, position) => {
    if (value === skater) numbers.push(position + 1);
  });
  return numbers;
}

// 同时复核两队：throwingTeam 是拟出手/拟确认的一队，另一队只核自身余量。
export function inspectBoth(state, throwingTeam = null, consumeId = null, withdrawTeam = null, withdrawId = null) {
  const shortages = [];
  for (const team of ['amber', 'teal']) {
    shortages.push(...inspectTeam(
      state, team,
      team === throwingTeam ? consumeId : null,
      team === withdrawTeam ? withdrawId : null,
    ));
  }
  return shortages;
}

export function shortageMessage(shortages) {
  return shortages.map(item =>
    `${teamLabel(item.team)}队投手「${skaters[item.skater]}」的第 ${item.slots.join('、')} 投次共用壶不足：需 ${item.need} 枚，可用仅 ${item.have} 枚。`).join(' ');
}

// 拟确认一投：校验授权壶、投法限定，并预占后复核两队配壶。
export function planThrow(state, team, stoneId, kind) {
  if (state.finished) throw new Error('比赛已结束。');
  if (state.next !== team) throw new Error('当前轮次不属于该队。');
  const stone = findStone(state, team, stoneId);
  if (!stone) throw new Error('该壶不属于本队授权名册。');
  if (stone.skater !== currentSkaterIndex(state, team)) throw new Error(`${stone.id} 不属于当前投手「${skaters[stone.skater]}」。`);
  if (stone.used) throw new Error(`${stone.id} 已在本局投出（出界或判掉也算已用），不能再投。`);
  if (stone.withdrawn) throw new Error(`${stone.id} 已被场务撤下。`);
  if (stone.kinds.length && !stone.kinds.includes(kind)) throw new Error(`${stone.id} 限定投法：${stone.kinds.join('、')}。`);
  const shortages = inspectBoth(state, team, stoneId);
  if (shortages.length) throw new Error(shortageMessage(shortages) + ' 当前投手保留，未消耗任何壶。');
  return stone;
}

// 场务撤下未用壶；撤壶不推进投次，但须保证双方余下投次仍可配齐。
export function withdrawStone(state, team, stoneId) {
  const stone = findStone(state, team, stoneId);
  if (!stone) throw new Error('该壶不属于本队授权名册。');
  if (stone.used) throw new Error(`${stone.id} 已投出，场务只能撤未用壶。`);
  if (stone.withdrawn) throw new Error(`${stone.id} 已撤下。`);
  const shortages = inspectBoth(state, null, null, team, stoneId);
  if (shortages.length) throw new Error(shortageMessage(shortages) + ' 撤壶被拒绝，当前投手保留。');
  const roster = {
    ...state.roster,
    [team]: state.roster[team].map(item => item.id === stoneId ? {...item, withdrawn: true} : item),
  };
  const withdrawal = {seq: state.seq, type: 'withdrawal', team, stoneId, end: state.end};
  return {...state, roster, seq: state.seq + 1, withdrawals: [...state.withdrawals, withdrawal]};
}
