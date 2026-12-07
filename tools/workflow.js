import assert from 'node:assert/strict';
import {newMatch} from '../domain/match.js';
import {step} from '../domain/step.js';
import {awaitHuman,play} from '../domain/player-turn.js';
import {settle} from '../domain/settle.js';
import {scoring} from '../domain/scoring.js';
import {closeEnd} from '../domain/end.js';
import {encode,replay} from '../domain/replay.js';
import {readEntries,qualify} from '../domain/qualification.js';
import {seed,pairings,assignHammers,arrange,hammerCap} from '../domain/bracket.js';
import {schedule} from '../domain/scheduler.js';
const field=(id,team,x,y)=>({id,team,x,y});
const action=(kind='draw',x=6,weight=0.6,turn='straight')=>({kind,x,weight,turn});
// 以固定玩家动作与首局后手打完一场，导出普通录像（house-laststone/1）。
function playOut(openingHammer, humanActions=[action()]) {
  let state=awaitHuman(newMatch(openingHammer)); let i=0;
  while (!state.finished) {
    if (state.next==='amber') state=awaitHuman(step(state, humanActions[Math.min(i++, humanActions.length-1)]));
    else state=awaitHuman(state);
  }
  return encode(state);
}
const draw=action(), right=action('draw',5.5,0.62,'right'), guard=action('guard',6,0.54);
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
  qualification(){
    // 同编号同队色，队色或实投冲突即停排。
    const rows=[1,2,3,4,5,6,7,8].map((id,i)=>({id,color:i%2===0?'amber':'teal'}));
    const entries=readEntries(rows);
    assert.throws(()=>readEntries([...rows,{id:1,color:'teal'}]),/队色冲突/);
    const data=playOut('amber');
    const replays=[
      {...playOut('amber'),pair:[1,2],openingHammer:'amber'},
      {...playOut('amber',[right]),pair:[3,4],openingHammer:'amber'},
      {...playOut('amber',[guard,draw]),pair:[5,6],openingHammer:'amber'},
      {...playOut('teal'),pair:[7,8],openingHammer:'teal'},
    ];
    const q=qualify(entries,replays);
    assert.equal(q.standings.length,8);
    assert.ok(q.meetings.has('1|2')&&q.meetings.has('7|8'));
    for(const t of q.standings){assert.equal(t.played,1);assert.equal(t.wins+t.losses,1);assert.ok(t.hammers>=0&&t.hammers<=3);}
    // 未完赛不计成绩、后手或交手。
    const partial={format:'house-laststone/1',deliveries:data.deliveries.slice(0,7),pair:[1,2],openingHammer:'amber'};
    const q2=qualify(entries,[partial,...replays.slice(1)]);
    assert.equal(q2.meetings.has('1|2'),false);
    assert.equal(q2.standings.find(t=>t.id===1).played,0);
    // 共同投次实投冲突即停排；首局后手冲突即停排。
    const bad={format:'house-laststone/1',deliveries:data.deliveries.map((d,i)=>i===1?{...d,kind:'hit'}:d),pair:[1,2],openingHammer:'amber'};
    assert.throws(()=>qualify(entries,[{...data,pair:[1,2],openingHammer:'amber'},bad,...replays.slice(1)]),/实投不一致/);
    assert.throws(()=>qualify(entries,[{...data,pair:[1,2],openingHammer:'amber'},{...data,pair:[1,2],openingHammer:'teal'},...replays.slice(1)]),/首局后手不一致/);
    // 按最长合法录像重算：两份共同投次一致的完赛录像可并存且计入一次交手。
    const q3=qualify(entries,[{...data,pair:[1,2],openingHammer:'amber'},{...data,pair:[1,2],openingHammer:'amber'},...replays.slice(1)]);
    assert.ok(q3.meetings.has('1|2'));
  },
  bracket(){
    const rows=[1,2,3,4,5,6,7,8].map((id,i)=>({id,color:i%2===0?'amber':'teal'}));
    const entries=readEntries(rows);
    const replays=[
      {...playOut('amber'),pair:[1,2],openingHammer:'amber'},
      {...playOut('amber',[right]),pair:[3,4],openingHammer:'amber'},
      {...playOut('amber',[guard,draw]),pair:[5,6],openingHammer:'amber'},
      {...playOut('teal'),pair:[7,8],openingHammer:'teal'},
    ];
    const q=qualify(entries,replays);
    // 排名：胜场、净壶分降序、报名号升序；取偶数名额（2–16）。
    const seeded=seed(q.standings);
    assert.equal(seeded.length,8);
    assert.equal(seed(q.standings,5).length,4);
    for(let i=1;i<seeded.length;i++){const a=seeded[i-1],b=seeded[i];assert.equal(b.seed,a.seed+1);}
    // 上下半区一对一、避开已交手队、种子差平方和最小；无整轮解返回 null。
    const pairs=pairings(seeded,q.meetings);
    assert.deepEqual(pairs.flat().map(t=>t.id).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8]);
    for(const [hi,lo] of pairs){assert.ok(hi.seed<=4&&lo.seed>=5);assert.equal(q.meetings.has(hi.id<lo.id?`${hi.id}|${lo.id}`:`${lo.id}|${hi.id}`),false);}
    const four=seeded.slice(0,4),blocked=new Set();
    for(const hi of four.slice(0,2))for(const lo of four.slice(2))blocked.add(hi.id<lo.id?`${hi.id}|${lo.id}`:`${lo.id}|${hi.id}`);
    assert.equal(pairings(four,blocked),null);
    // 首局后手优先归资格赛后手严格较少者，且本轮逐局累计后手不超限；超限无整轮解。
    const mk=(id,seedNo,hammers)=>({id,seed:seedNo,color:seedNo%2?'amber':'teal',name:String(id),hammers});
    const ctrl=[[mk(10,1,0),mk(30,3,1)],[mk(20,2,1),mk(40,4,1)]];
    const ctrlDecision=assignHammers(ctrl,ctrl.flat(),(k,hammerId)=>[hammerId]);
    assert.equal(ctrlDecision.owners[0],10);
    assert.equal(ctrlDecision.metric.satisfied,1);
    // 构造本轮逐局轨迹：无论谁开锤都有一队持 3 局后手，超过上限 -> 无整轮解。
    const over=[[mk(10,1,0),mk(30,3,0)]];
    assert.equal(assignHammers(over,over.flat(),(k,hammerId)=>[hammerId,hammerId,hammerId]),null);
    // 完整编排：高种子琥珀、低种子青，按派定队色与后手以同一安排重开，前手先投。
    const replayOf=(hi,lo)=>replays.find(r=>{const p=r.pair;return (p[0]===hi&&p[1]===lo)||(p[0]===lo&&p[1]===hi);})??replays[0];
    const result=arrange(q.standings,q.meetings,replayOf);
    assert.equal(result.ties.length,4);
    const loads=new Map(q.standings.map(t=>[t.id,0]));
    for(const tie of result.ties){
      assert.deepEqual(tie.colors,{amber:tie.high,teal:tie.low});
      const st=tie.replay.state;
      assert.equal(st.finished,true);
      assert.equal(st.ends[0].hammer,tie.openingHammer);
      assert.equal(st.history[0].team,tie.openingHammer==='amber'?'teal':'amber');
      assert.deepEqual(st.history[0].action,replayOf(tie.high,tie.low).deliveries[0]);
      for(const end of st.ends)loads.set(end.hammer==='amber'?tie.high:tie.low,loads.get(end.hammer==='amber'?tie.high:tie.low)+1);
    }
    for(const value of loads.values())assert.ok(value<=hammerCap);
    // 兼容普通录像：默认琥珀后手、松石先投。
    assert.equal(replay(replays[0]).hammer,'amber');
    // 顶层入口：报名表 + 资格赛录像 -> 整轮安排，一场不落、队色与后手齐备。
    const whole=schedule(rows,replays);
    assert.equal(whole.entries.length,8);
    assert.equal(whole.ties.length,4);
    assert.deepEqual([...whole.meetings].sort(),['1|2','3|4','5|6','7|8']);
    assert.throws(()=>schedule([...rows,{id:1,color:'teal'}],replays),/队色冲突/);
  },
};

const ids=process.argv.length>2?process.argv.slice(2):Object.keys(checks);
for(const id of ids){
  if(!Object.hasOwn(checks,id))throw new Error(`未知流程：${id}`);
  checks[id]();
  console.log(`通过 ${id}`);
}
