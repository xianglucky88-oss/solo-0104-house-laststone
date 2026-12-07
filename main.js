import {newMatch} from './domain/match.js';
import {awaitHuman,play} from './domain/player-turn.js';
import {scoring} from './domain/scoring.js';
import {destination} from './domain/landing.js';
import {addReading,gaugeFor,units} from './domain/measure.js';
import {drawBoard} from './ui/board.js';
import {decision,install} from './ui/controls.js';
import {element} from './ui/elements.js';
import {scoreboard} from './ui/score.js';
import {drawLog} from './ui/log.js';
import {readings} from './ui/readings.js';
import {installMeasure,measurePanel,readingOf} from './ui/measure.js';
import {openMatch,downloadMatch} from './ui/replay-file.js';
import {handle,show} from './ui/notice.js';
const $=id=>document.getElementById(id);
const form=$('throw'), notice=$('notice'), measureForm=$('measure');
const unitSelect=$('unit');
for (const [value,label] of Object.entries(units)) {
  const option=element('option',label); option.value=value; unitSelect.append(option);
}
let state=awaitHuman(newMatch());
install(form);
function paint() {
  const points=scoring(state.board);
  scoreboard($('score'),state); drawLog($('log'),state); readings($('readings'),points);
  $('measure-panel').hidden=!state.gauge;
  if (state.gauge) { measurePanel($('measure-status'),state); installMeasure(measureForm,state.measure); }
  measureForm.hidden=!state.measure;
  drawBoard($('sheet'),state.board,points.ids,state.finished||state.measure ? null : destination(decision(form)));
  $('deliver').disabled=state.finished||Boolean(state.measure);
}
form.addEventListener('input',handle(notice,paint));
form.addEventListener('submit',handle(notice,event=>{event.preventDefault();state=play(state,decision(form));paint();show(notice,'投壶已裁决。');}));
measureForm.elements.type.addEventListener('change',()=>{measureForm.dataset.mode=measureForm.elements.type.value;});
measureForm.addEventListener('submit',handle(notice,event=>{
  event.preventDefault();
  state=awaitHuman(addReading(state,readingOf(measureForm)));
  paint();
  show(notice,state.measure ? '补测已记录，裁决仍待定。' : '量壶裁决已确认。');
}));
$('reset').onclick=()=>{
  const gauge=$('gauge').checked ? gaugeFor(unitSelect.value) : null;
  state=awaitHuman(newMatch({gauge}));
  paint();
  show(notice,gauge ? '新比赛已开始，量壶制启用。' : '新比赛已开始。');
};
$('save').onclick=()=>downloadMatch(state);
$('load').onchange=handle(notice,async event=>{state=awaitHuman(await openMatch(event.target.files[0]));paint();show(notice,'录像已恢复。');});
paint();
