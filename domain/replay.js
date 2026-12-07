import {newMatch} from './match.js';
import {step} from './step.js';
import {addReading, gaugeFor} from './measure.js';
export function encode(state) {
  const deliveries = new Map();
  for (const entry of state.history) {
    if (!deliveries.has(entry.end)) deliveries.set(entry.end, []);
    deliveries.get(entry.end).push(entry.action);
  }
  const records = new Map(state.ends.map(end => [end.index, end]));
  const events = [];
  for (const [index, actions] of [...deliveries].sort((a, b) => a[0] - b[0])) {
    for (const action of actions) events.push({delivery: action});
    for (const reading of records.get(index)?.measure?.readings ?? []) events.push({reading});
  }
  for (const reading of state.measure?.readings ?? []) events.push({reading});
  return {format: 'house-laststone/2', gauge: state.gauge, events};
}
export function replay(data) {
  if (data?.format === 'house-laststone/1') {
    if (!Array.isArray(data.deliveries) || data.deliveries.length > 3000) throw new Error('录像格式无效。');
    return data.deliveries.reduce(step, newMatch());
  }
  if (data?.format !== 'house-laststone/2' || !Array.isArray(data.events) || data.events.length > 6000
      || (data.gauge !== null && typeof data.gauge !== 'object')) throw new Error('录像格式无效。');
  let state = newMatch({gauge: data.gauge ? gaugeFor(data.gauge.unit, data.gauge.cap) : null});
  for (const event of data.events) {
    if (!event || typeof event !== 'object' || Boolean(event.delivery) === Boolean(event.reading))
      throw new Error('录像格式无效。');
    state = event.delivery ? step(state, event.delivery) : addReading(state, event.reading);
  }
  return state;
}
