import {laterally} from './distance.js';
import {pointAt} from './aim.js';
export function obstruction(stones, target, turn) {
  return [...stones].sort((a, b) => a.y - b.y || a.id - b.id).find(stone =>
    stone.y <= target.y && laterally(pointAt(target, turn, stone.y), stone) <= 0.9);
}
