import {destination} from './landing.js';

const lateralCurl = Object.freeze({left: -1, straight: 0, right: 1});

// 磨损越重，旋向横偏越明显，纵距衰减越大。直线壶只承受纵距修正。
export function wearOffset(stone, action) {
  const lateral = lateralCurl[action.turn] * stone.wear * 1.2;
  const longitudinal = -stone.wear * 2.4;
  return {x: lateral, y: longitudinal};
}

// 先按原投法与旋向求目标，再叠加训练壶的横偏与纵距修正。
export function adjustedTarget(stone, action) {
  const base = destination(action);
  const offset = wearOffset(stone, action);
  return {x: base.x + offset.x, y: base.y + offset.y};
}
