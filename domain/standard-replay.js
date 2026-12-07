import {newMatch} from './match.js';
import {step} from './step.js';

export function encodeStandard(state) {
  return {format: 'house-laststone/1', deliveries: state.history.map(entry => entry.action)};
}

export function replayStandard(data) {
  if (!Array.isArray(data.deliveries) || data.deliveries.length > 3000) throw new Error('录像格式无效。');
  return data.deliveries.reduce(step, newMatch());
}
