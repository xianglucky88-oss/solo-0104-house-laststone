import {element} from './elements.js';
import {names} from '../domain/teams.js';
export function scoreboard(node, state) {
  const title=element('strong',`${state.totals.amber}  :  ${state.totals.teal}`);
  const detail=state.finished ? `${names[state.totals.amber > state.totals.teal ? 'amber' : 'teal']}获胜`
    : state.measure ? `第 ${state.end} 局 · 量壶裁决待定`
    : `第 ${state.end} 局 · 剩 ${10-state.turn} 投 · ${names[state.hammer]}后手`;
  node.replaceChildren(element('span','琥珀 · 松石'),title,element('span',detail));
}
