import {step} from './step.js';
import {opponent} from './opponent.js';
export function awaitHuman(state) {
  return !state.training && !state.finished && state.next === 'teal' ? step(state, opponent(state)) : state;
}
export function play(state, action) {
  if (state.finished) throw new Error('当前不能投壶。');
  if (!state.training && state.next !== 'amber') throw new Error('当前不能投壶。');
  return awaitHuman(step(state, action));
}
