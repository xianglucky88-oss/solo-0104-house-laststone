import {newMatch} from './domain/match.js';
import {awaitHuman,play} from './domain/player-turn.js';
import {scoring} from './domain/scoring.js';
import {destination} from './domain/landing.js';
import {drawBoard} from './ui/board.js';
import {decision,install} from './ui/controls.js';
import {scoreboard} from './ui/score.js';
import {drawLog} from './ui/log.js';
import {readings} from './ui/readings.js';
import {openMatch,downloadMatch} from './ui/replay-file.js';
import {handle,show} from './ui/notice.js';
import {schedule} from './domain/scheduler.js';
const $=id=>document.getElementById(id);
const form=$('throw'), notice=$('notice');
let state=awaitHuman(newMatch());
install(form);
function paint() {
  const points=scoring(state.board);
  scoreboard($('score'),state); drawLog($('log'),state); readings($('readings'),points);
  drawBoard($('sheet'),state.board,points.ids,state.finished ? null : destination(decision(form)));
  $('deliver').disabled=state.finished;
}
form.addEventListener('input',handle(notice,paint));
form.addEventListener('submit',handle(notice,event=>{event.preventDefault();state=play(state,decision(form));paint();show(notice,'投壶已裁决。');}));
$('reset').onclick=()=>{state=awaitHuman(newMatch());paint();show(notice,'新比赛已开始。');};
$('save').onclick=()=>downloadMatch(state);
$('load').onchange=handle(notice,async event=>{state=awaitHuman(await openMatch(event.target.files[0]));paint();show(notice,'录像已恢复。');});
paint();
