const base = {guard: 16, draw: 22, hit: 25};
export function destination(shot) {
  return {x: shot.x, y: base[shot.kind] + (shot.weight - 0.5) * 10};
}
