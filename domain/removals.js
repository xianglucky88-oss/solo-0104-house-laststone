import {onSheet} from './rink.js';
export function partition(stones) {
  const active = [], off = [];
  for (const stone of stones) (onSheet(stone) ? active : off).push(stone);
  return {active, off};
}
