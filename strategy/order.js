// 工单的校验与规范化。所有几何口径与 ../domain 保持一致。
import {shot} from '../domain/shots.js';
import {limits} from '../domain/rink.js';

let plateSeq = 0;

// 隐藏壶：候选盘之间唯一允许不同的要素。team 取 amber|teal。
export function hiddenStone(value) {
  if (!value || typeof value.x !== 'number' || typeof value.y !== 'number') {
    throw new Error('隐藏壶需要数值坐标 x、y。');
  }
  return {id: value.id ?? `H${++plateSeq}`, team: value.team, x: value.x, y: value.y};
}

// 公开壶：所有候选盘一致的在场壶。
export function publicStone(value) {
  if (!value || !value.id || (value.team !== 'amber' && value.team !== 'teal')) {
    throw new Error('公开壶需要 id 与 team。');
  }
  return {id: value.id, team: value.team, x: value.x, y: value.y};
}

// 收费矩形观察窗：闭区间，含窗边。每窗一轮限问一次。
export function observationWindow(value) {
  const w = {
    id: value.id,
    x0: Math.min(value.x0, value.x1), x1: Math.max(value.x0, value.x1),
    y0: Math.min(value.y0, value.y1), y1: Math.max(value.y0, value.y1),
    cost: Math.max(0, value.cost ?? 0),
  };
  if (!Number.isFinite(w.x0) || !Number.isFinite(w.y0)) throw new Error('观察窗坐标非法。');
  return w;
}

export function insideWindow(stone, win) {
  return stone.x >= win.x0 - 1e-9 && stone.x <= win.x1 + 1e-9
      && stone.y >= win.y0 - 1e-9 && stone.y <= win.y1 + 1e-9;
}

// 候选盘：在公开壶之上叠加一个隐藏壶（hidden 可为 null 表示该盘无隐藏壶）。
export function plate(value) {
  const common = (value.publicStones ?? []).map(publicStone);
  const hidden = value.hidden === null || value.hidden === undefined ? null : hiddenStone(value.hidden);
  return {
    id: value.id,
    weight: Math.max(0, value.weight ?? 1),
    stones: hidden ? [...common, hidden] : [...common],
    hidden,
  };
}

// 原投法候选：合法性直接交给 domain/shots 的 shot() 校验。
export function candidateAction(value) {
  return shot(value);
}

export function normalizeOrder(input) {
  if (!input || !Array.isArray(input.plates) || input.plates.length === 0) {
    throw new Error('工单至少需要一个候选盘。');
  }
  const plates = input.plates.map(plate);
  const commonRef = JSON.stringify(plates[0].stones.map(s => ({id: s.id, team: s.team, x: s.x, y: s.y}))
    .filter(s => !plates[0].hidden || s.id !== plates[0].hidden.id));
  for (const p of plates) {
    const pub = JSON.stringify(p.stones.map(s => ({id: s.id, team: s.team, x: s.x, y: s.y}))
      .filter(s => !p.hidden || s.id !== p.hidden.id));
    if (pub !== commonRef) throw new Error(`候选盘 ${p.id} 的公开壶与其他盘不一致。`);
  }
  const actions = (input.actions ?? []).map(candidateAction);
  if (actions.length === 0) throw new Error('工单至少需要一个原投法候选。');
  const windows = (input.windows ?? []).map(observationWindow);
  const budget = Math.max(0, input.budget ?? 0);
  const shotsLeft = Math.max(0, input.shotsLeft ?? 1);
  const team = input.team ?? 'amber';
  if (team !== 'amber' && team !== 'teal') throw new Error('投壶方 team 非法。');
  const totalWeight = plates.reduce((s, p) => s + p.weight, 0);
  return {
    plates, actions, windows, budget, shotsLeft, team,
    prior: Object.fromEntries(plates.map(p => [p.id, p.weight / totalWeight])),
    actualIds: input.actualIds ?? plates.map(p => p.id),
  };
}

export {limits};
