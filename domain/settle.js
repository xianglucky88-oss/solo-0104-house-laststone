import {obstruction} from './guards.js';
import {adjustedTarget} from './wear.js';
import {pointAt} from './aim.js';
import {resolveContact} from './collision.js';
import {partition} from './removals.js';
export function settle(stones, action, id, team, stone) {
  const target = adjustedTarget(stone, action);
  const struck = obstruction(stones, target, action.turn);
  const arrival = {id, team, stone: stone.id, ...target};
  const result = struck ? resolveContact(stones, struck, {...arrival, ...pointAt(target, action.turn, struck.y)}, action)
    : {stones: [...stones, arrival], contacts: []};
  return {...partition(result.stones), contacts: result.contacts, target};
}
