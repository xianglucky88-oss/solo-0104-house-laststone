import {distance} from './distance.js';
import {limits} from './rink.js';
const tee = {x: limits.teeX, y: limits.teeY};
export function measure(stone) { return distance(stone, tee); }
export function inHouse(stone) { return measure(stone) <= limits.rings.at(-1) + 0.45; }
