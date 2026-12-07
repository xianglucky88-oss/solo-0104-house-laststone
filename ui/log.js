import {element} from './elements.js';
import {kinds} from '../domain/shots.js';
import {names} from '../domain/teams.js';
export function drawLog(node,state) {
  const items=[];
  for (const record of state.ends.slice(-3).reverse()) {
    const pointText=record.points.team ? `${names[record.points.team]} ${record.points.points} 局分` : '空白局';
    const payment=record.payment ? ` · 中标 ${record.payment.bid} 记给${names[record.payment.team]}` : '';
    items.push(element('li',`第 ${record.index} 局结算 · ${pointText}${payment}`));
  }
  items.push(...state.history.slice(-12).reverse().map(entry => {
    const note=entry.foul ? `保护壶 ${entry.foul} 离场，恢复原局面` : entry.contacts.length ? `接触 ${entry.contacts.join('、')}` : '未接触';
    return element('li',`第 ${entry.end} 局 · ${names[entry.team]}${kinds[entry.action.kind]} · ${note}`);
  }));
  node.replaceChildren(...items);
}
