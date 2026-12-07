import assert from 'node:assert/strict';
import {newMatch} from '../domain/match.js';
import {step} from '../domain/step.js';
import {awaitHuman,play} from '../domain/player-turn.js';
import {settle} from '../domain/settle.js';
import {scoring} from '../domain/scoring.js';
import {closeEnd} from '../domain/end.js';
import {encode,replay} from '../domain/replay.js';
import {addReading,gaugeFor} from '../domain/measure.js';
const field=(id,team,x,y)=>({id,team,x,y});
const action=(kind='draw',x=6,weight=0.6,turn='straight')=>({kind,x,weight,turn});
const checks={
  opening(){const state=awaitHuman(newMatch());assert.equal(state.history.length,1);assert.equal(state.history[0].team,'teal');assert.equal(state.next,'amber');},
  draw(){const state=step(newMatch(),action());assert.equal(state.board[0].y,23);assert.deepEqual(scoring(state.board).ids,[1]);},
  takeout(){const state={...newMatch(),turn:5,board:[field(9,'amber',6,25)]};const next=step(state,action('hit',6,1));assert.deepEqual(next.history[0].off,[9]);assert.equal(next.board[0].team,'teal');},
  protection(){const state={...newMatch(),board:[field(9,'amber',0.55,22)]};const next=step(state,action('hit',0,1,'left'));assert.equal(next.history[0].foul,9);assert.deepEqual(next.board,state.board);},
  curled(){const board=[field(9,'amber',6,16)];assert.deepEqual(settle(board,action(),2,'teal').contacts,[9]);assert.deepEqual(settle(board,action('draw',6,0.6,'right'),2,'teal').contacts,[]);},
  scoring(){const state={...newMatch(),board:[field(7,'amber',6,23),field(8,'amber',7,23),field(9,'teal',8,23),field(10,'amber',9,23)]};assert.equal(closeEnd(state).totals.amber,2);},
  hammer(){const state={...newMatch(),board:[field(7,'amber',6,23)]};assert.equal(closeEnd(state).hammer,'teal');assert.equal(closeEnd(newMatch()).hammer,'amber');},
  regulation(){const empty={...newMatch(),end:3,turn:9};assert.equal(step(empty,action('draw',0)).end,4);const later={...empty,end:4,board:[field(9,'amber',6,23)]};assert.equal(step(later,action('draw',0)).finished,true);},
  replay(){const a=play(awaitHuman(newMatch()),action());assert.deepEqual(replay(encode(a)),a);assert.throws(()=>replay({format:'house-laststone/1',deliveries:[action('invalid')]}));},
  tie(){const state={...newMatch(),end:3,board:[field(7,'amber',5,23),field(8,'teal',7,23)]};assert.equal(scoring(state.board).points,0);assert.equal(closeEnd(state).end,4);},
  measure(){
    const gauge=gaugeFor('m');assert.deepEqual(gauge,{unit:'m',cap:5});assert.equal(gaugeFor('dm').cap,52);assert.equal(gaugeFor('cm').cap,525);
    const blank=step({...newMatch({gauge}),turn:9,board:[]},action('draw',0));assert.equal(blank.measure,null);assert.equal(blank.end,2);
    const pending=step({...newMatch({gauge}),turn:9,board:[field(7,'amber',6,23),field(8,'teal',7,23)]},action('draw',0));
    assert.equal(pending.end,1);assert.equal(pending.totals.amber,0);assert.deepEqual(pending.measure.stones.map(s=>s.id),[7,8]);
    assert.throws(()=>step(pending,action()),/量壶/);
    let last={...newMatch({gauge}),end:3,turn:9,totals:{amber:1,teal:0},board:[field(7,'amber',6,23),field(8,'teal',7,23)]};
    last=step(last,action('draw',0));assert(last.measure);
    last=addReading(last,{type:'abs',stone:7,lo:0,hi:0});assert(last.measure);
    last=addReading(last,{type:'abs',stone:8,lo:1,hi:5});
    assert.equal(last.finished,true);assert.equal(last.totals.amber,2);
  },
  absolute(){
    let state={...newMatch({gauge:gaugeFor('m')}),turn:9,board:[field(7,'amber',6,23),field(8,'teal',7,23)]};
    state=step(state,action('draw',0));
    state=addReading(state,{type:'abs',stone:7,lo:0,hi:9});assert.equal(state.measure.readings[0].hi,5);
    state=addReading(state,{type:'abs',stone:8,lo:2,hi:5});
    assert(state.measure);assert.equal(state.totals.amber,0);assert.equal(state.end,1);
    state=addReading(state,{type:'abs',stone:7,lo:0,hi:1});
    assert.equal(state.measure,null);assert.equal(state.totals.amber,1);assert.equal(state.hammer,'teal');assert.equal(state.end,2);
    assert.equal(state.ends[0].measure.readings.length,3);assert.deepEqual(state.ends[0].points.ids,[7]);
  },
  difference(){
    let state={...newMatch({gauge:gaugeFor('dm')}),turn:9,board:[field(7,'amber',6,23),field(8,'teal',6.5,23),field(9,'amber',7,23)]};
    state=step(state,action('draw',0));
    state=addReading(state,{type:'diff',a:7,b:8,lo:-99,hi:-1});assert.equal(state.measure.readings[0].lo,-52);
    assert(state.measure);
    state=addReading(state,{type:'diff',a:9,b:8,lo:0,hi:99});
    assert.equal(state.measure,null);assert.equal(state.totals.amber,1);assert.deepEqual(state.ends[0].points.ids,[7]);
  },
  contradict(){
    let state={...newMatch({gauge:gaugeFor('m')}),turn:9,board:[field(7,'amber',6,23),field(8,'teal',7,23),field(9,'teal',8,23)]};
    state=step(state,action('draw',0));
    state=addReading(state,{type:'abs',stone:7,lo:0,hi:0});
    state=addReading(state,{type:'abs',stone:8,lo:3,hi:3});assert(state.measure);
    assert.throws(()=>addReading(state,{type:'abs',stone:8,lo:0,hi:0}),/矛盾/);
    assert.throws(()=>addReading(state,{type:'diff',a:7,b:7,lo:0,hi:1}),/两枚/);
    assert.throws(()=>addReading(state,{type:'abs',stone:11,lo:0,hi:1}),/可计壶/);
    state=addReading(state,{type:'abs',stone:9,lo:1,hi:5});
    assert.equal(state.measure,null);assert.equal(state.totals.amber,1);
    assert.throws(()=>addReading(state,{type:'abs',stone:7,lo:5,hi:5}),/没有进行中的量壶/);
    assert.equal(state.totals.amber,1);
  },
  measurereplay(){
    const misses=[0.5,2,3.5,5,6.5,8,9.5,11].map(x=>action('draw',x,0));
    const open=()=>[action('draw',6,0.6),action('draw',7.5,0.6),...misses].reduce(step,newMatch({gauge:gaugeFor('m')}));
    const pending=addReading(open(),{type:'abs',stone:1,lo:0,hi:0});assert(pending.measure);
    const restored=replay(encode(pending));assert.deepEqual(restored,pending);
    const confirm=s=>addReading(s,{type:'abs',stone:2,lo:1,hi:5});
    assert.deepEqual(confirm(restored),confirm(pending));
    const done=confirm(pending);
    assert.equal(done.totals.teal,1);assert.equal(done.ends[0].measure.readings.length,2);
    assert.deepEqual(replay(encode(done)),done);
    const r1={type:'abs',stone:1,lo:0,hi:0},r2={type:'abs',stone:2,lo:1,hi:5};
    const s1=addReading(addReading(open(),r1),r2),s2=addReading(addReading(open(),r2),r1);
    assert.deepEqual(s1.ends[0].points,s2.ends[0].points);assert.equal(s1.next,s2.next);assert.equal(s1.hammer,s2.hammer);
  },
};

const ids=process.argv.length>2?process.argv.slice(2):Object.keys(checks);
for(const id of ids){
  if(!Object.hasOwn(checks,id))throw new Error(`未知流程：${id}`);
  checks[id]();
  console.log(`通过 ${id}`);
}
