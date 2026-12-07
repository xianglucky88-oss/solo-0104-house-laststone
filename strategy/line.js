// 试投线：由投法参数（公开信息）导出规划轨迹与落点，供提示与发布使用。
// 完全复用 domain 的 destination / pointAt，不读取任何隐藏壶，故可安全公开。
import {destination} from '../domain/landing.js';
import {pointAt} from '../domain/aim.js';
import {obstruction} from '../domain/guards.js';
import {limits} from '../domain/rink.js';

// 沿出手方向在若干 y 断面采样规划路径点（不含碰撞后的物理推移）。
export function plannedLine(action, samples = 12) {
  const target = destination(action);
  const startY = 12; // rink.onSheet 的下界，作为出手断面
  const endY = target.y;
  const pts = [];
  for (let k = 0; k <= samples; k++) {
    const y = startY + (endY - startY) * (k / samples);
    pts.push(pointAt(target, action.turn, y));
  }
  return {target, points: pts};
}

// 基于“当前公开壶”（不含隐藏壶身份）给出提示：规划线上是否会碰到公开挡壶。
// 这里只反映公开画面；若真实挡壶是隐藏壶，提示不得断言其存在，只报公开部分。
export function publicHint(action, publicStones) {
  const target = destination(action);
  const struck = obstruction(publicStones, target, action.turn);
  return {
    target,
    line: plannedLine(action).points,
    publicObstruction: struck ? {id: struck.id, x: struck.x, y: struck.y} : null,
  };
}

export {limits};
