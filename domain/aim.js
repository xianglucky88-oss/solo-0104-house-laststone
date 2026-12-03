const curl = {left: -2.2, straight: 0, right: 2.2};
export function pointAt(target, turn, y) {
  const phase = Math.max(0, Math.min(1, y / target.y));
  return {x: 6 + (target.x - 6) * phase + curl[turn] * Math.sin(Math.PI * phase), y};
}
