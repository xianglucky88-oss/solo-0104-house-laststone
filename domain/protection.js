import {inHouse} from './house.js';
import {protectedDeliveries} from './rules.js';
export function violation(off, original, team, turn) {
  if (turn >= protectedDeliveries) return null;
  return original.find(s => s.team !== team && s.y < 23 && !inHouse(s) && off.some(r => r.id === s.id)) ?? null;
}
