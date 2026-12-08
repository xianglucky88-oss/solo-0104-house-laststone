import {newMatch} from './domain/match.js';
import {awaitHuman,play} from './domain/player-turn.js';
import {scoring} from './domain/scoring.js';
import {findStone} from './domain/training-stones.js';
import {adjustedTarget} from './domain/wear.js';
import {withdrawStone} from './domain/bench.js';
import {drawBoard} from './ui/board.js';
import {decision,install,refreshStones,turnTitle} from './ui/controls.js';
import {drawBenches} from './ui/bench.js';
import {scoreboard} from './ui/score.js';
import {drawLog} from './ui/log.js';
import {readings} from './ui/readings.js';
import {openMatch,downloadMatch} from './ui/replay-file.js';
import {handle,show} from './ui/notice.js';
const $=id=>document.getElementById(id);
const form=$('throw'), notice=$('notice');
let state=awaitHuman(newMatch());
install(form);
function preview() {
  if (state.finished || state.next !== 'amber') return null;
  const action = decision(form);
  const stone = findStone(state, 'amber', action.stone);
  return stone ? adjustedTarget(stone, action) : null;
}
function paint() {
  const points=scoring(state.board);
  refreshStones(form,state);
  $('turn-title').textContent=turnTitle(state);
  scoreboard($('score'),state); drawLog($('log'),state); readings($('readings'),points);
  drawBenches($('benches'),state,(team,stoneId)=>{state=withdrawStone(state,team,stoneId);paint();show(notice,`${stoneId} 已撤下，未实投不计局分。`);});
  drawBoard($('sheet'),state.board,points.ids,preview());
  $('deliver').disabled=state.finished || state.next !== 'amber' || form.elements.stone.options.length === 0;
}
form.addEventListener('input',handle(notice,paint));
form.addEventListener('submit',handle(notice,event=>{event.preventDefault();state=play(state,decision(form));paint();show(notice,'投壶已裁决。');}));
$('reset').onclick=()=>{state=awaitHuman(newMatch());paint();show(notice,'新比赛已开始。');};
$('save').onclick=()=>downloadMatch(state);
$('load').onchange=handle(notice,async event=>{state=awaitHuman(await openMatch(event.target.files[0]));event.target.value='';paint();show(notice,'录像已恢复，可继续换壶及投完。');});
paint();
