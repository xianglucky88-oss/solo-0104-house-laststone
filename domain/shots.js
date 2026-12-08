export const kinds = Object.freeze({draw: '入营', guard: '守位', hit: '击打'});
export const turns = Object.freeze({left: '左旋', straight: '直线', right: '右旋'});
export function shot(value) {
  if (!value || !Object.hasOwn(kinds, value.kind) || !Object.hasOwn(turns, value.turn)
      || !Number.isFinite(value.x) || value.x < 0 || value.x > 12
      || !Number.isFinite(value.weight) || value.weight < 0 || value.weight > 1
      || typeof value.stone !== 'string' || !/^[A-C][1-9]\d*$/.test(value.stone)) {
    throw new Error('投壶参数超出规则范围。');
  }
  return {kind: value.kind, turn: value.turn, x: value.x, weight: value.weight, stone: value.stone};
}
