import {element} from './elements.js';
import {names} from '../domain/teams.js';
import {
  currentSkaterIndex, skaters, stoneLabel,
} from '../domain/training-stones.js';

function statusOf(stone) {
  if (stone.withdrawn) return '已撤';
  if (stone.used) return '已用';
  return '可用';
}

// 两队壶架分别渲染；场务只能对未用壶执行撤壶。
export function drawBenches(node, state, onWithdraw) {
  node.replaceChildren(...['amber', 'teal'].map(team => {
    const active = currentSkaterIndex(state, team);
    const title = element('h3', `${names[team]}队 · 当前投手：${skaters[active]}`);
    const list = element('ul');
    list.append(...state.roster[team].map(stone => {
      const row = element('li');
      row.classList.toggle('is-current', stone.skater === active && !stone.used && !stone.withdrawn);
      row.append(element('span', `${stoneLabel(stone)} · ${statusOf(stone)}`));
      if (!stone.used && !stone.withdrawn && !state.finished) {
        const button = element('button', '撤壶');
        button.type = 'button';
        button.onclick = () => onWithdraw(team, stone.id);
        row.append(button);
      }
      return row;
    }));
    const card = element('section');
    card.className = `bench-card bench-${team}`;
    card.append(title, list);
    return card;
  }));
}
