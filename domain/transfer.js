import {rival} from './teams.js';
export function nextHammer(hammer, points) { return points.team ? rival(points.team) : hammer; }
