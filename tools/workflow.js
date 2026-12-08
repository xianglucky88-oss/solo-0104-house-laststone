import assert from 'node:assert/strict';
import {newMatch} from '../domain/match.js';
import {step} from '../domain/step.js';
import {awaitHuman,play} from '../domain/player-turn.js';
import {settle} from '../domain/settle.js';
import {scoring} from '../domain/scoring.js';
import {closeEnd} from '../domain/end.js';
import {encode,replay} from '../domain/replay.js';
import {adjustedTarget,wearOffset} from '../domain/wear.js';
import {findStone,availableStones,allowedFor,currentSkaterIndex} from '../domain/training-stones.js';
import {inspectBoth,planThrow,withdrawStone,shortageMessage} from '../domain/bench.js';
const field=(id,team,x,y,stone='A1')=>({id,team,x,y,stone});
const action=(kind='draw',x=6,weight=0.6,turn='straight',stone='A1')=>({kind,x,weight,turn,stone});
// 为当前投手挑一枚投法相容的授权壶。
function pick(state, team, kind) {
  const stone = availableStones(state, team).find(item => allowedFor(item, kind));
  assert.ok(stone, '测试前置：当前投手应有可用壶。');
  return stone.id;
}
const checks={
  opening(){const state=awaitHuman(newMatch());assert.equal(state.history.length,1);assert.equal(state.history[0].team,'teal');assert.equal(state.next,'amber');assert.equal(state.thrown.teal,1);assert.equal(state.thrown.amber,0);},
  draw(){const start={...newMatch(),next:'amber'};const stone=pick(start,'amber','draw');const state=step(start,action('draw',6,0.6,'straight',stone));assert.deepEqual(scoring(state.board).ids,[1]);assert.equal(findStone(state,'amber',stone).used,true);},
  takeout(){const state={...newMatch(),turn:5,board:[field(9,'amber',6,25)]};const stone=pick(state,'teal','hit');const next=step(state,action('hit',6,1,'straight',stone));assert.deepEqual(next.history[0].off,[9]);assert.equal(next.board[0].team,'teal');},
  protection(){const state={...newMatch(),board:[field(9,'amber',0.55,22)]};const stone=pick(state,'teal','hit');const next=step(state,action('hit',0,1,'left',stone));assert.equal(next.history[0].foul,9);assert.deepEqual(next.board,state.board);assert.equal(findStone(next,'teal',stone).used,true);},
  curled(){const board=[field(9,'amber',6,16)];const straight=availableStones(newMatch(),'teal')[0];assert.deepEqual(settle(board,action('draw',6,0.6,'straight',straight.id),2,'teal',straight).contacts,[9]);const right={...straight,wear:0.5};assert.deepEqual(settle(board,action('draw',6,0.6,'right',right.id),2,'teal',right).contacts,[]);},
  scoring(){const state={...newMatch(),board:[field(7,'amber',6,23),field(8,'amber',7,23),field(9,'teal',8,23),field(10,'amber',9,23)]};assert.equal(closeEnd(state).totals.amber,2);},
  hammer(){const state={...newMatch(),board:[field(7,'amber',6,23)]};assert.equal(closeEnd(state).hammer,'teal');assert.equal(closeEnd(newMatch()).hammer,'amber');},
  regulation(){const empty={...newMatch(),end:3,turn:9};assert.equal(step(empty,action('draw',0)).end,4);const later={...empty,end:4,board:[field(9,'amber',6,23)]};assert.equal(step(later,action('draw',0)).finished,true);},
  replay(){const opened=awaitHuman(newMatch());const a=play(opened,action('draw',6,0.6,'straight',pick(opened,'amber','draw')));const restored=replay(encode(a));assert.deepEqual(restored,a);assert.throws(()=>replay({format:'house-laststone/2',events:[{type:'delivery',action:action('invalid')}]}));},
  tie(){const state={...newMatch(),end:3,board:[field(7,'amber',5,23),field(8,'teal',7,23)]};assert.equal(scoring(state.board).points,0);assert.equal(closeEnd(state).end,4);},
  wear(){const stone={id:'T9',skater:0,wear:0.5,kinds:[],used:false,withdrawn:false};const straight=adjustedTarget(stone,{kind:'draw',turn:'straight',x:6,weight:0.6});assert.equal(straight.x,6);assert.equal(straight.y,23-1.2);const left=adjustedTarget(stone,{kind:'draw',turn:'left',x:6,weight:0.6});assert.equal(left.x,6-0.6);assert.equal(wearOffset(stone,{turn:'right'}).x,0.6);},
  rosterCycle(){const state=awaitHuman(newMatch());assert.equal(currentSkaterIndex(state,'amber'),0);const stone=pick(state,'amber','guard');const after=step(state,action('guard',6,0.54,'straight',stone));assert.equal(currentSkaterIndex(after,'amber'),1);},
  kindLimit(){const state={...newMatch(),next:'amber'};const limited=state.roster.amber.find(stone=>stone.kinds.length>0);assert.throws(()=>planThrow(state,'amber',limited.id,limited.kinds.includes('hit')?'draw':'hit'),/限定投法/);},
  withdraw(){const state=newMatch();const spare=state.roster.teal.find(stone=>stone.skater===2);const next=withdrawStone(state,'teal',spare.id);assert.equal(findStone(next,'teal',spare.id).withdrawn,true);assert.equal(next.withdrawals.length,1);assert.equal(next.turn,0);assert.throws(()=>withdrawStone(next,'teal',spare.id),/已撤下/);},
  shortage(){const state=newMatch();const target=state.roster.teal.filter(stone=>stone.skater===1);const after=withdrawStone(state,'teal',target[1].id);assert.throws(()=>withdrawStone(after,'teal',target[0].id),/共用壶不足/);const report=inspectBoth(after,null,null,'teal',target[0].id);assert.equal(report[0].team,'teal');assert.match(shortageMessage(report),/副将/);},
  fullEndReusesRoster(){let state=awaitHuman(newMatch());while(state.end===1){const team=state.next;const stone=pick(state,team,'draw');state=awaitHuman(step(state,action('draw',6,0.6,'straight',stone)));}assert.equal(state.history.length,10);assert.equal(state.end,2);assert.equal(state.thrown.amber,0);assert.equal(state.roster.amber.every(stone=>!stone.used&&!stone.withdrawn),true);},
  replayWithWithdrawal(){const state=withdrawStone(newMatch(),'teal','C1');const played=awaitHuman(step(state,{...action('draw',6,0.6,'straight',pick(state,'teal','draw'))}));const restored=replay(encode(played));assert.deepEqual(restored,played);assert.equal(restored.withdrawals.length,1);assert.equal(findStone(restored,'teal','C1').withdrawn,true);},
  legacyReplay(){const legacy={format:'house-laststone/1',deliveries:[action(),action('guard',6,0.54)]};const restored=replay(legacy);assert.equal(restored.history.length,2);assert.equal(restored.history[0].action.stone,'A1');},
};

const ids=process.argv.length>2?process.argv.slice(2):Object.keys(checks);
for(const id of ids){
  if(!Object.hasOwn(checks,id))throw new Error(`未知流程：${id}`);
  checks[id]();
  console.log(`通过 ${id}`);
}
