import {element} from './elements.js';
import {kinds} from '../domain/shots.js';
import {names} from '../domain/teams.js';
function deliveryLine(entry) {
  const note=entry.foul ? `保护壶 ${entry.foul} 离场，恢复原局面` : entry.contacts.length ? `接触 ${entry.contacts.join('、')}` : '未接触';
  return element('li',`第 ${entry.end} 局 · ${names[entry.team]}用 ${entry.stone} 投${kinds[entry.action.kind]} · ${note}`);
}
function withdrawalLine(entry) {
  return element('li',`第 ${entry.end} 局 · 场务撤下 ${names[entry.team]}队 ${entry.stoneId}（未实投，不计局分）`);
}
export function drawLog(node,state) {
  const entries = [
    ...state.history.map(entry => ({seq: entry.seq, render: () => deliveryLine(entry)})),
    ...state.withdrawals.map(entry => ({seq: entry.seq, render: () => withdrawalLine(entry)})),
  ].sort((a, b) => b.seq - a.seq).slice(0, 14);
  node.replaceChildren(...entries.map(entry => entry.render()));
}
