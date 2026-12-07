import {step} from './step.js';
import {opponent} from './opponent.js';
export function awaitHuman(state) {
  return !state.finished && !state.measure && state.next === 'teal' ? step(state, opponent(state)) : state;
}
export function play(state, action) {
  if (state.next !== 'amber' || state.finished) throw new Error('当前不能投壶。');
  return awaitHuman(step(state, action));
}
