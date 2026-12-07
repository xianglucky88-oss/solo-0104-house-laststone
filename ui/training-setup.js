import {element} from './elements.js';
import {newAuction} from '../domain/auction.js';
import {newMatch} from '../domain/match.js';
import {names} from '../domain/teams.js';

function integerValue(input, fallback) {
  const value = Number(input.value);
  return Number.isInteger(value) ? value : fallback;
}

export function drawTrainingSetup(node, onStateChange, visible = true) {
  node.hidden = !visible;
  if (!visible || node.childElementCount) return;
  const form = element('form');
  form.className = 'setup';
  form.addEventListener('input', event => event.stopPropagation());
  const endCount = element('select');
  for (const count of [2, 3, 4, 5, 6]) {
    const option = element('option', String(count));
    option.value = String(count);
    if (count === 3) option.selected = true;
    endCount.append(option);
  }
  const endLabel = element('label', '固定训练局数');
  endLabel.append(endCount);
  const preset = element('button', '生成暗标配置');
  preset.type = 'button';
  const standard = element('button', '切回普通赛');
  standard.type = 'button';
  const output = element('div');
  output.className = 'setup-grid';
  function buildConfig() {
    const count = Number(endCount.value);
    const config = {
      endCount: count,
      groups: Array.from({length: count}, (_, end) => `组别${String.fromCharCode(65 + end % 26)}`),
      sheets: Array.from({length: count}, (_, end) => `冰道${end + 1}`),
      caps: {
        amber: Array.from({length: count}, () => 10),
        teal: Array.from({length: count}, () => 10)
      },
      quotas: {amber: Math.ceil(count / 2), teal: Math.floor(count / 2)}
    };
    output.replaceChildren();
    const schedule = element('fieldset');
    schedule.append(element('legend', '固定组别与冰道'));
    config.groups.forEach((group, end) => {
      const groupLabel = element('label', `第 ${end + 1} 局组别`);
      const groupInput = document.createElement('input');
      groupInput.value = group;
      groupInput.dataset.group = String(end);
      groupLabel.append(groupInput);
      const sheetLabel = element('label', `第 ${end + 1} 局冰道`);
      const sheetInput = document.createElement('input');
      sheetInput.value = config.sheets[end];
      sheetInput.dataset.sheet = String(end);
      sheetLabel.append(sheetInput);
      schedule.append(groupLabel, sheetLabel);
    });
    output.append(schedule);
    for (const team of ['amber', 'teal']) {
      const fieldset = element('fieldset');
      fieldset.append(element('legend', `${names[team]}逐队后手上限`));
      config.caps[team].forEach((_, end) => {
        const label = element('label', `第 ${end + 1} 局`);
        const input = document.createElement('input');
        input.type = 'number';
        input.min = '1';
        input.step = '1';
        input.value = '10';
        input.dataset.team = team;
        input.dataset.end = String(end);
        label.append(input);
        fieldset.append(label);
      });
      output.append(fieldset);
    }
    const quota = element('fieldset');
    quota.append(element('legend', '两套后手总配额'));
    for (const team of ['amber', 'teal']) {
      const label = element('label', names[team]);
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.step = '1';
      input.value = String(config.quotas[team]);
      input.dataset.quota = team;
      label.append(input);
      quota.append(label);
    }
    output.append(quota);
    output.dataset.config = JSON.stringify(config);
  }
  function readConfig() {
    const config = JSON.parse(output.dataset.config);
    config.groups = Array.from(output.querySelectorAll('input[data-group]')).map((input, end) => input.value.trim() || `组别${end + 1}`);
    config.sheets = Array.from(output.querySelectorAll('input[data-sheet]')).map((input, end) => input.value.trim() || `冰道${end + 1}`);
    for (const input of output.querySelectorAll('input[data-team]')) {
      const cap = integerValue(input, 10);
      if (cap < 1) throw new Error('后手报价上限必须是正整数。');
      config.caps[input.dataset.team][Number(input.dataset.end)] = cap;
    }
    for (const input of output.querySelectorAll('input[data-quota]')) {
      const quota = integerValue(input, 0);
      if (quota < 0) throw new Error('后手配额不能为负。');
      config.quotas[input.dataset.quota] = quota;
    }
    if (config.quotas.amber + config.quotas.teal !== config.endCount) throw new Error('两套后手总配额之和必须等于训练局数。');
    return config;
  }
  preset.onclick = () => { buildConfig(); };
  standard.onclick = () => onStateChange(newMatch());
  form.onsubmit = event => {
    event.preventDefault();
    onStateChange(newAuction(readConfig()));
  };
  form.append(element('h2', '训练赛配置'), endLabel, preset, output, element('button', '开始密封报价'), standard);
  node.replaceChildren(form);
  buildConfig();
}
