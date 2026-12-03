import {element} from './elements.js';
import {kinds} from '../domain/shots.js';
import {names} from '../domain/teams.js';
export function drawLog(node,state) {
  node.replaceChildren(...state.history.slice(-12).reverse().map(entry => {
    const note=entry.foul ? `保护壶 ${entry.foul} 离场，恢复原局面` : entry.contacts.length ? `接触 ${entry.contacts.join('、')}` : '未接触';
    return element('li',`第 ${entry.end} 局 · ${names[entry.team]}${kinds[entry.action.kind]} · ${note}`);
  }));
}
