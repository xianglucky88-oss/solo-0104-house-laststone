import assert from 'node:assert/strict';
import {newMatch} from '../domain/match.js';
import {step} from '../domain/step.js';
import {awaitHuman,play} from '../domain/player-turn.js';
import {settle} from '../domain/settle.js';
import {scoring} from '../domain/scoring.js';
import {closeEnd} from '../domain/end.js';
import {encode,replay} from '../domain/replay.js';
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
};

const ids=process.argv.length>2?process.argv.slice(2):Object.keys(checks);
for(const id of ids){
  if(!Object.hasOwn(checks,id))throw new Error(`未知流程：${id}`);
  checks[id]();
  console.log(`通过 ${id}`);
}
