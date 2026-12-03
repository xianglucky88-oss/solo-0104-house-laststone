import {inHouse, measure} from './house.js';
export function scoring(stones) {
  const rows = stones.filter(inHouse).map(stone => ({...stone, distance: measure(stone)}))
    .sort((a, b) => a.distance - b.distance || a.id - b.id);
  const first = rows[0];
  const opposition = rows.find(stone => stone.team !== first?.team);
  const distance = opposition?.distance ?? Infinity;
  const counted = first ? rows.filter(stone => stone.team === first.team && stone.distance < distance - 1e-8) : [];
  return {team: counted.length ? first.team : null, points: counted.length, ids: counted.map(s => s.id), rows};
}
