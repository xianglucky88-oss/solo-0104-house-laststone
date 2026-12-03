import {distance} from './distance.js';
export function resolveContact(stones, struck, arriving, action) {
  const power = (action.kind === 'hit' ? 6 : 1.1) + action.weight * 4;
  const bumped = {...struck, x: struck.x + (struck.x - arriving.x) * 1.4, y: struck.y + power};
  const second = stones.filter(s => s.id !== struck.id && s.y > struck.y)
    .sort((a, b) => a.y - b.y || a.id - b.id)
    .find(s => distance(s, bumped) < 1.4);
  const delta = second ? {...second, y: second.y + power * 0.45} : null;
  const movedFirst = second ? {...bumped, y: second.y - 0.95} : bumped;
  const retained = stones.map(s => s.id === struck.id ? movedFirst : s.id === second?.id ? delta : s);
  return {stones: [...retained, {...arriving, y: struck.y - 0.95}], contacts: delta ? [struck.id, second.id] : [struck.id]};
}
