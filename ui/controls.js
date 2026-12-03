import {bounded} from './numbers.js';
import {element} from './elements.js';
import {kinds, turns} from '../domain/shots.js';
export function install(form) {
  for (const [field, values] of [['kind',kinds],['turn',turns]]) {
    for (const [value, label] of Object.entries(values)) {
      const option=element('option',label); option.value=value; form.elements[field].append(option);
    }
  }
}
export function decision(form) {
  return {kind:form.elements.kind.value,turn:form.elements.turn.value,
    x:bounded(form.elements.x,0,12),weight:bounded(form.elements.weight,0,1)};
}
