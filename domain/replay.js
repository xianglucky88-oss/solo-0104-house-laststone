import {newMatch} from './match.js';
import {step} from './step.js';
export function encode(state) { return {format: 'house-laststone/1', deliveries: state.history.map(entry => entry.action)}; }
export function replay(data, openingHammer = 'amber') {
  if (data?.format !== 'house-laststone/1' || !Array.isArray(data.deliveries) || data.deliveries.length > 3000) throw new Error('录像格式无效。');
  return data.deliveries.reduce(step, newMatch(openingHammer));
}
