import {definitionList} from './elements.js';
import {names} from '../domain/teams.js';
export function readings(node, points) {
  node.replaceChildren(definitionList([['暂时领先', points.team ? `${names[points.team]} ${points.points} 分` : '无人领先'],
    ...points.rows.slice(0,5).map(row => [`${names[row.team]}壶 ${row.id}`, `${row.distance.toFixed(2)} 米`])]));
}
