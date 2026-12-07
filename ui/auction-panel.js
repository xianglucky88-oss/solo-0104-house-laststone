import {element} from './elements.js';
import {names, rival} from '../domain/teams.js';
import {lockBids, reopenAuction, trainingTeams} from '../domain/auction.js';

function lockedText(locked) {
  return locked ? '已锁定' : '未锁定';
}

function teamBids(form, team, endCount, caps) {
  return Array.from({length: endCount}, (_, end) => {
    const input = form.querySelector(`[data-team="${team}"][data-end="${end}"]`);
    const value = input.value.trim();
    if (value === '') return null;
    const bid = Number(value);
    if (!Number.isInteger(bid) || bid < 0 || bid > caps[team][end]) throw new Error(`第 ${end + 1} 局报价必须是 0-${caps[team][end]} 的整数，或留空弃标。`);
    return bid;
  });
}

function configRow(state) {
  return state.config.groups.map((group, end) => element('li', `第 ${end + 1} 局 · ${group} · ${state.config.sheets[end]} · 上限 ${state.config.caps.amber[end]}/${state.config.caps.teal[end]}`));
}

function lockRow(form, state, team) {
  const button = element('button', `锁定${names[team]}整份报价`);
  button.type = 'button';
  button.disabled = state.training && state.locks[team];
  button.onclick = () => {
    const next = lockBids(state, team, teamBids(form, team, state.config.endCount, state.config.caps));
    form.onchange(next);
  };
  return button;
}

export function drawAuctionPanel(node, state, onStateChange) {
  if (!state.training) {
    node.hidden = true;
    node.replaceChildren();
    return;
  }
  node.hidden = false;
  const form = element('form');
  form.className = 'auction';
  form.addEventListener('input', event => event.stopPropagation());
  form.onchange = onStateChange;
  form.append(element('h2', '暗标训练赛'));
  form.append(element('p', `锁定状态：${names.amber} ${lockedText(state.locks.amber)} · ${names.teal} ${lockedText(state.locks.teal)}。交接设备只显示锁定，不显示对方报价。`));
  const plan = element('ul');
  plan.append(...configRow(state));
  form.append(plan);
  if (!state.revealed) {
    for (const team of trainingTeams) {
      const fieldset = element('fieldset');
      fieldset.append(element('legend', `${names[team]}密封报价（弃标留空）`));
      state.config.caps[team].forEach((cap, end) => {
        const label = element('label', `第 ${end + 1} 局 / 上限 ${cap}`);
        const input = document.createElement('input');
        input.type = 'number';
        input.min = '0';
        input.max = String(cap);
        input.step = '1';
        input.dataset.team = team;
        input.dataset.end = String(end);
        input.value = state.locks[team] ? '' : (state.bids[trainingTeams.indexOf(team)][end] ?? '');
        input.disabled = state.locks[team];
        label.append(input);
        fieldset.append(label);
      });
      fieldset.append(lockRow(form, state, team));
      form.append(fieldset);
    }
    const resetSealed = element('button', '未揭录像重开为未报价');
    resetSealed.type = 'button';
    resetSealed.onclick = () => onStateChange(reopenAuction(state));
    form.append(resetSealed);
  } else {
    const list = element('ol');
    state.assignment.forEach((team, end) => list.append(element('li', `第 ${end + 1} 局后手：${names[team]}，中标价 ${state.assignment.winningBids[end]}（计入${names[rival(team)]}账）`)));
    form.append(element('p', `排局已锁定，中标价总和 ${state.assignment.total}。同优选择已随录像固定。`), list);
    const reopen = element('button', '重开本训练赛（已揭，可从任意进度恢复）');
    reopen.type = 'button';
    reopen.onclick = () => onStateChange(reopenAuction(state));
    form.append(reopen);
  }
  node.replaceChildren(form);
}
