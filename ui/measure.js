import {element, definitionList} from './elements.js';
import {bounded} from './numbers.js';
import {names} from '../domain/teams.js';
import {units} from '../domain/measure.js';
export function installMeasure(form, session) {
  const key = (session?.stones ?? []).map(s => s.id).join(',');
  if (form.dataset.stones === key) return;
  form.dataset.stones = key;
  for (const name of ['stone', 'a', 'b']) {
    form.elements[name].replaceChildren(...(session?.stones ?? []).map(s => {
      const option = element('option', `${names[s.team]}壶 ${s.id}`);
      option.value = s.id;
      return option;
    }));
  }
}
export function readingOf(form) {
  const type = form.elements.type.value;
  const lo = bounded(form.elements.lo, type === 'abs' ? 0 : -999, 999, true);
  const hi = bounded(form.elements.hi, type === 'abs' ? 0 : -999, 999, true);
  if (lo > hi) throw new Error('读数区间下限不得大于上限。');
  if (type === 'abs') return {type, stone: Number(form.elements.stone.value), lo, hi};
  return {type, a: Number(form.elements.a.value), b: Number(form.elements.b.value), lo, hi};
}
export function measurePanel(node, state) {
  const session = state.measure;
  const rows = [['量尺', `${units[state.gauge.unit]} · 刻度 0–${state.gauge.cap}`]];
  if (session) {
    rows.push(['状态', '裁决待定，等待补测'],
      ['可计壶', session.stones.map(s => `${names[s.team]}壶 ${s.id}`).join('、') || '无'],
      ...session.readings.map((r, i) => [`读数 ${i + 1}`, format(r)]));
  } else {
    const record = [...state.ends].reverse().find(end => end.measure);
    rows.push(record
      ? ['上局裁决', `${record.points.team ? `${names[record.points.team]} ${record.points.points} 分` : '空白局'} · ${record.measure.readings.length} 条读数`]
      : ['状态', '末投后自动开量']);
  }
  node.replaceChildren(definitionList(rows));
}
function format(r) {
  return r.type === 'abs' ? `壶 ${r.stone} ∈ [${r.lo}, ${r.hi}]` : `壶 ${r.a} − 壶 ${r.b} ∈ [${r.lo}, ${r.hi}]`;
}
