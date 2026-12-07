import {element} from './elements.js';
import {names} from '../domain/teams.js';
export function scoreboard(node, state) {
  const title=element('strong',`${state.totals.amber}  :  ${state.totals.teal}`);
  let detail;
  if (state.finished) {
    detail = state.result === 'draw' ? '平分记平' : `${names[state.result]}获胜`;
  } else if (state.training && !state.revealed) {
    detail = `暗标训练赛 · 等待双方锁定（${state.locks.amber ? '琥珀已锁' : '琥珀未锁'} / ${state.locks.teal ? '松石已锁' : '松石未锁'}）`;
  } else {
    const hammer = state.training ? state.assignment[state.end - 1] : state.hammer;
    detail = `第 ${state.end} 局 · 剩 ${10-state.turn} 投 · ${names[hammer]}后手`;
  }
  const mode = element('span', state.training ? '暗标训练赛 · 琥珀 · 松石' : '普通赛 · 琥珀 · 松石');
  const scoreTypes = state.training
    ? element('span', `局分 ${state.stoneTotals.amber}:${state.stoneTotals.teal} · 中标账 ${state.paymentTotals.amber}:${state.paymentTotals.teal}`)
    : element('span', '局分总分');
  node.replaceChildren(mode,title,element('span',detail),scoreTypes);
}
