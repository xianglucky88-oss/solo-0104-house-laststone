import {bounded} from './numbers.js';
import {element} from './elements.js';
import {kinds, turns} from '../domain/shots.js';
import {allowedFor, availableStones, currentSkater, stoneLabel} from '../domain/training-stones.js';
export function install(form) {
  for (const [field, values] of [['kind',kinds],['turn',turns]]) {
    for (const [value, label] of Object.entries(values)) {
      const option=element('option',label); option.value=value; form.elements[field].append(option);
    }
  }
}
// 用壶名单随当前投手与所选投法联动；无可用壶时保留空选项并由领域层拒绝。
export function refreshStones(form, state) {
  const select = form.elements.stone;
  const kind = form.elements.kind.value;
  const previous = select.value;
  const options = state.finished ? []
    : availableStones(state, state.next).filter(stone => allowedFor(stone, kind));
  select.replaceChildren(...options.map(stone => {
    const option = element('option', stoneLabel(stone));
    option.value = stone.id;
    return option;
  }));
  if (options.some(stone => stone.id === previous)) select.value = previous;
  return options;
}
export function decision(form) {
  return {kind:form.elements.kind.value,turn:form.elements.turn.value,
    stone:form.elements.stone.value,
    x:bounded(form.elements.x,0,12),weight:bounded(form.elements.weight,0,1)};
}
export function turnTitle(state) {
  return state.finished ? '比赛结束'
    : `下一投 · ${state.next === 'amber' ? '琥珀（玩家）' : '松石（电脑）'} · 投手：${currentSkater(state, state.next)}`;
}
