// 出手壶路径与落点：严格沿用领域 landing.js / aim.js 的直线击打档公式。
import {pointAt} from '../domain/aim.js';
import {destination} from '../domain/landing.js';

export const HIT_BASE_Y = 25;                 // landing.js 中 hit 基准
export const WEIGHT_SPAN = 10;                // (weight-0.5)*10
export const AIM_X_MIN = 0, AIM_X_MAX = 12;   // shots.js 合法横向范围
export const WEIGHT_MIN = 0, WEIGHT_MAX = 1;  // shots.js 合法投量范围

export function hitLanding(aimX, weight) {
  return destination({kind: 'hit', turn: 'straight', x: aimX, weight});
}

// 直线档路径点（aim.js: phase 线性，straight 无 curl）
export function pathPoint(aimX, weight, y) {
  const target = hitLanding(aimX, weight);
  return pointAt(target, 'straight', y);
}

export function straightPath(aimX, weight) {
  const target = hitLanding(aimX, weight);
  return {from: {x: 6, y: 0}, to: target, target};
}

// 正常可投范围：把 UI/规则的闭区间收紧为内点，避免贴边参数。
export function withinThrowRange(aimX, weight, margin = 1e-6) {
  return aimX > AIM_X_MIN + margin && aimX < AIM_X_MAX - margin
      && weight > WEIGHT_MIN + margin && weight < WEIGHT_MAX - margin;
}
