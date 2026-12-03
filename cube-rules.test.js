"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const Cube=require("./cube-computer.js");
const drop=(x,z)=>({type:"drop",x,z});
const tilt=direction=>({type:"tilt",direction});
function moves(state,actions) {
  return actions.reduce((s,a)=>{
    const next=Cube.play(s,Array.isArray(a)?drop(...a):typeof a==="string"?tilt(a):a);
    assert.notEqual(next,s,"fixture action must be legal");
    return next;
  },state);
}
const filled=state=>state.board.filter(Boolean).length;

test("sizes 3–7, goals 3–5 fit cube, standard defaults and CPU can start",()=>{
  assert.equal(Cube.create().size,4);
  assert.equal(Cube.create().target,4);
  for(let size=3;size<=7;size++) for(let target=3;target<=5;target++) {
    const s=Cube.create({size,target,starter:2});
    assert.equal(s.board.length,size**3);
    assert.equal(s.target,Math.min(size,target));
    assert.equal(Cube.legalActions(s).length,size**2);
    const n=Cube.play(s,drop(size-1,size-1));
    assert.equal(Cube.at(n,size-1,0,size-1),2);
    assert.equal(n.turn,1);
    assert.equal(Cube.at(s,size-1,0,size-1),0);
  }
  assert.equal(Cube.create({size:0,target:0,starter:3,variant:"invalid"}).variant,"classic");
});

test("gravity and invalid or full columns do not consume turns",()=>{
  let s=Cube.create({size:3,target:3});
  for(let y=0;y<3;y++) {
    s=Cube.play(s,drop(0,0)); assert.equal(s.last.y,y);
  }
  for(const a of [drop(0,0),drop(0.5,2),drop(-1,0),drop(0,3),tilt("left"),null]) assert.equal(Cube.play(s,a),s);
  assert.equal(Cube.legalActions(s).length,8);
});

test("all 13 line directions including y and three-axis geometry",()=>{
  const n=5,k=3;
  const geometry=Cube.geometry(n,k);
  const vectors=new Set(geometry.lines.map(line=>line.slice(0,2).map(i=>[i%n,Math.floor(i/n)%n,Math.floor(i/n**2)]))
    .map(([a,b])=>b.map((v,i)=>v-a[i]).join(",")));
  assert.equal(vectors.size,13);
  assert.equal(Cube.geometry(4,4).lines.length,76);
  for(const vector of vectors) {
    const [dx,dy,dz]=vector.split(",").map(Number);
    const start=[dx<0?2:0,dy<0?2:0,dz<0?2:0], path=[];
    for(let i=0;i<k;i++) path.push({x:start[0]+i*dx,y:start[1]+i*dy,z:start[2]+i*dz});
    const last=path.reduce((p,q)=>q.y>p.y?q:p);
    const s=Cube.create({size:n,target:k});
    for(const p of path.filter(p=>p!==last)) s.board[Cube.index(n,p.x,p.y,p.z)]=1;
    // Use this test only for the line detector. Fill the support below the
    // test drop with checker colors; real gravity is tested separately.
    for(let y=0;y<last.y;y++) {
      const i=Cube.index(n,last.x,y,last.z);
      if(!s.board[i]) s.board[i]=2;
    }
    const result=Cube.play(s,drop(last.x,last.z));
    assert.equal(result.winner,1,vector);
    for(const p of path) assert.ok(result.winning.some(q=>q.x===p.x&&q.y===p.y&&q.z===p.z),vector);
  }
});

test("goals 3/4/5 stop at the right length, no midgame score or board mutation",()=>{
  for(const target of [3,4,5]) {
    const n=5;
    let s=Cube.create({size:n,target});
    for(let x=0;x<target;x++) {
      assert.equal(s.winner,0);
      s=Cube.play(s,drop(x,0));
      if(x<target-1) s=Cube.play(s,drop(x%2,4));
    }
    assert.equal(s.winner,1);
    assert.equal(s.winning.length,target);
    assert.deepEqual(Cube.legalActions(s),[]);
    assert.equal(Cube.play(s,drop(0,1)),s);
  }
});

test("all four tilt vectors use a whole turn, preserve colors and settle columns",()=>{
  const s=moves(Cube.create({variant:"tilt"}),[[1,2],[1,2]]);
  const fixtures={
    left:[[3,0,2,1],[2,0,2,2]],right:[[0,0,2,1],[1,0,2,2]],
    forward:[[1,0,3,1],[1,0,2,2]],back:[[1,0,0,1],[1,0,1,2]]
  };
  assert.equal(Cube.legalActions(s).filter(a=>a.type==="tilt").length,4);
  for(const [direction,checks] of Object.entries(fixtures)) {
    const result=Cube.play(s,tilt(direction));
    assert.equal(result.turns,3);
    assert.equal(result.turn,2);
    assert.equal(filled(result),2);
    for(const [x,y,z,owner] of checks) assert.equal(Cube.at(result,x,y,z),owner,direction);
  }
  assert.equal(Cube.play(s,tilt("unknown")),s);
  assert.equal(filled(s),2);
});

const tiltWinSequence=[[2,0],[0,1],"forward","right",[1,0],[2,2],"left","forward",[2,1],"left",[1,1],[1,0]];
test("tilt can win for either player or draw with both lines",()=>{
  const s=moves(Cube.create({size:3,target:3,variant:"tilt"}),tiltWinSequence);
  const gift=Cube.play(s,tilt("right"));
  assert.equal(gift.winner,2);
  assert.equal(gift.draw,false);
  assert.equal(gift.winning.length,3);
  const mine=moves(s,["back","right"]);
  assert.equal(mine.winner,2);
  assert.equal(mine.last.player,2);
  const both=moves(Cube.create({size:3,target:3,variant:"tilt"}),[[0,1],[0,2],[2,0],[2,1],[1,0],[1,2],"forward"]);
  assert.equal(both.winner,0);
  assert.equal(both.draw,true);
  assert.equal(both.winning.length,6);
});

test("full legal cube without a line is a draw",()=>{
  const sequence=[[0,3],[3,1],[2,3],[3,2],[1,0],[1,0],[1,2],[2,0],[1,1],[0,3],[1,0],[3,2],[0,1],[3,0],[2,0],[0,2],[2,1],[1,3],[3,3],[2,2],[2,1],[3,3],[3,0],[2,2],[1,2],[1,0],[2,0],[0,0],[0,1],[3,0],[0,1],[2,2],[1,3],[0,2],[3,0],[0,0],[0,3],[3,2],[1,1],[3,1],[2,3],[3,3],[1,3],[0,2],[3,2],[1,3],[3,3],[1,1],[1,1],[0,1],[0,0],[0,3],[2,0],[2,1],[1,2],[2,3],[2,1],[0,0],[2,2],[2,3],[0,2],[1,2],[3,1],[3,1]];
  const result=moves(Cube.create({variant:"tilt"}),sequence);
  assert.equal(result.turns,64);
  assert.equal(result.winner,0);
  assert.equal(result.draw,true);
  assert.deepEqual(Cube.legalActions(result),[]);
});

test("CPU takes a direct win, blocks the sole losing column, and can win by tilt",()=>{
  const winning=moves(Cube.create(),[[0,0],[0,3],[1,0],[0,3],[2,0],[1,3]]);
  assert.deepEqual(Cube.choose(winning,5,{timeMs:1}),drop(3,0));
  const blocking=moves(Cube.create(),[[0,0],[0,3],[1,0],[1,3],[2,0]]);
  assert.deepEqual(Cube.choose(blocking,5,{timeMs:1}),drop(3,0));
  const rolling=moves(Cube.create({size:3,target:3,variant:"tilt"}),[...tiltWinSequence,"back"]);
  const action=Cube.choose(rolling,5,{timeMs:1});
  assert.equal(Cube.play(rolling,action).winner,2);
  // A move may win by drop as well; explicitly exercise the tilt-only method.
  assert.equal(Cube.play(rolling,tilt("right")).winner,2);
});

test("CPU odds and cutoff always return legal actions for 3–7",()=>{
  for(const size of [3,4,5,6,7]) {
    const s=Cube.create({size,variant:"tilt"});
    const actions=Cube.legalActions(s);
    assert.deepEqual(Cube.choose(s,1,{random:()=>0.999}),actions.at(-1));
    assert.deepEqual(Cube.choose(s,4,{random:()=>0.999}),actions.at(-1));
    const a=Cube.choose(s,5,{timeMs:1});
    assert.notEqual(Cube.play(s,a),s);
  }
  assert.equal(Cube.choose({...Cube.create(),draw:true},5),null);
});


test("manual play keeps completed rows secret and only the last actor can claim",()=>{
  let s=Cube.create({manualWin:true});
  for(let i=0;i<3;i++) s=moves(s,[[0,0],[1,0]]);
  assert.equal(Cube.claim(s,2),s);
  s=Cube.play(s,drop(0,0));
  assert.equal(s.winner,0);
  assert.deepEqual(s.winning,[]);
  assert.equal(Cube.claim(s,2),s);
  assert.equal(Cube.claim(s,1).winner,1);
  assert.equal(Cube.play(s,drop(-1,0)),s);
  s=Cube.play(s,drop(1,0));
  assert.equal(Cube.claim(s,1),s);
  assert.equal(Cube.claim(s,2).winner,2);
  assert.equal(Cube.claim(s,2).winning.length,4);
});

test("in manual mode either direction on tilt is checked only upon own claim",()=>{
  const s=moves(Cube.create({size:3,target:3,variant:"tilt",manualWin:true}),tiltWinSequence);
  const gift=Cube.play(s,tilt("right"));
  assert.equal(gift.winner,0);
  assert.equal(Cube.claim(gift,1),gift); // Actor cannot claim their opponent's row.
  assert.equal(Cube.claim(gift,2),gift); // Opponent was not the actor.
  const mine=moves(s,["back","right"]);
  assert.equal(Cube.claim(mine,2).winner,2);
  assert.deepEqual(mine.winning,[]);
  const both=moves(Cube.create({size:3,target:3,variant:"tilt",manualWin:true}),[[0,1],[0,2],[2,0],[2,1],[1,0],[1,2],"forward"]);
  assert.equal(both.draw,false);
  assert.equal(Cube.claim(both,1).winner,1);
  assert.equal(Cube.claim(both,2),both);
});

test("full manual cube waits for last claim or dismissal before ending",()=>{
  const s=Cube.create({size:3,target:3,manualWin:true});
  s.board.fill(1);
  assert.equal(Cube.legalActions(s).length,0);
  const filled={...s,actor:1,last:{player:1}};
  assert.equal(Cube.claim(filled,1).winner,1);
  assert.equal(Cube.finishBoard(filled).draw,true);
  assert.equal(Cube.finishBoard(Cube.claim(filled,1)).draw,false);
});

test("the manual-mode solver finds its own winning throw without implicitly ending play",()=>{
  const setup=moves(Cube.create({manualWin:true,starter:2}),[[0,0],[0,3],[1,0],[0,3],[2,0],[1,3]]);
  const action=Cube.choose(setup,5,{timeMs:1});
  assert.deepEqual(action,drop(3,0));
  const result=Cube.play(setup,action);
  assert.equal(result.winner,0);
  assert.equal(Cube.claim(result,2).winner,2);
});

test("clears only a full horizontal plane, after preview, and shifts higher stones down",()=>{
  const base=Cube.create({size:3,target:3,clearPlanes:true});
  const firstEight=[[0,0],[1,0],[2,0],[2,1],[0,1],[0,2],[1,1],[2,2]];
  const position=moves(base,firstEight);
  const extra=Cube.prepare(position,drop(0,0));
  assert.equal(extra.beforeClear,null);
  assert.equal(Cube.at(extra.settled,0,1,0),1);
  const withTop=Cube.play(extra.settled,drop(2,0));
  const result=Cube.prepare(withTop,drop(1,2));
  assert.deepEqual(result.beforeClear.planes,[0]);
  assert.equal(filled(withTop),10);
  assert.equal(filled(result.dropped),11);
  assert.equal(Cube.play(result.beforeClear.state,drop(1,2)),result.beforeClear.state);
  assert.equal(filled(result.settled),2);
  assert.equal(Cube.at(result.settled,0,0,0),1);
  assert.equal(Cube.at(result.settled,2,0,0),2);
  assert.equal(result.settled.last,null);
  assert.equal(result.settled.actor,1);
  assert.equal(result.settled.turn,2);
});
test("a line wins before any full plane or compulsory tilt, except with self-declaration",()=>{
  const make=manualWin=>Cube.create({size:3,target:3,clearPlanes:true,manualWin,variant:"tilt",tiltPolicy:"required",tiltAngle:180});
  // Ongoing position arranged with x=2,z=0 still missing; through the
  // final stone P1 has the only line on the test move.
  const seeded=opts=>({...make(opts),turns:8,board:[1,1,0,0,0,0,0,0,0,2,1,2,0,0,0,0,0,0,1,2,2,0,0,0,0,0,0]});
  const automatic=Cube.prepare(seeded(false),{...drop(2,0),direction:"over"});
  assert.equal(automatic.settled.winner,1);
  assert.equal(automatic.beforeClear,null);
  assert.equal(automatic.afterTilt,null);
  assert.equal(filled(automatic.settled),9);
  const manual=Cube.prepare(seeded(true),{...drop(2,0),direction:"over"});
  assert.deepEqual(manual.beforeClear.planes,[0]);
  assert.equal(manual.dropped.winner,0);
  assert.equal(Cube.claim(manual.dropped,1).winner,1);
  assert.equal(Cube.claim(manual.beforeClear.cleared,1).winner,0);
  assert.equal(filled(manual.settled),0);
});
test("a half turn mirrors front/back, reverses a stack, and consumes one whole optional turn",()=>{
  const s=moves(Cube.create({size:3,target:3,variant:"tilt",tiltAngle:180}),[[1,0],[1,0]]);
  assert.deepEqual(Cube.tiltDirections(s),["over"]);
  assert.equal(Cube.legalActions(s).filter(a=>a.type==="tilt").length,1);
  assert.equal(Cube.play(s,tilt("left")),s);
  const result=Cube.prepare(s,tilt("over"));
  assert.equal(result.dropped,null);
  assert.equal(filled(result.settled),2);
  assert.equal(Cube.at(result.settled,1,0,2),2);
  assert.equal(Cube.at(result.settled,1,1,2),1);
  assert.equal(result.settled.turn,2);
  assert.equal(result.settled.turns,3);
  assert.equal(result.afterTilt.stage,"tilted");
});
test("a mandatory drop and its selected rotation use a single turn; marker follows the stone",()=>{
  const s=Cube.create({variant:"tilt",tiltPolicy:"required"});
  const legal=Cube.legalActions(s);
  assert.equal(legal.length,64);
  assert.ok(legal.every(a=>a.type==="drop"&&typeof a.direction==="string"));
  assert.equal(Cube.prepare(s,tilt("left")),null);
  const right=Cube.prepare(s,{...drop(0,0),direction:"right"});
  const left=Cube.prepare(s,{...drop(0,0),direction:"left"});
  assert.equal(right.dropped.turn,1);
  assert.equal(right.dropped.stage,"dropped");
  assert.equal(right.afterTilt.turn,1);
  assert.equal(right.settled.turn,2);
  assert.equal(right.settled.turns,1);
  assert.equal(left.settled.turns,1);
  assert.notDeepEqual(right.settled.board,left.settled.board);
  for(const tx of [left,right]) {
    const {x,y,z,player}=tx.settled.last;
    assert.equal(Cube.at(tx.settled,x,y,z),player);
    assert.equal(filled(tx.settled),1);
  }
  const half=Cube.prepare(Cube.create({variant:"tilt",tiltPolicy:"required",tiltAngle:180}),drop(2,1));
  assert.equal(half.direction,"over");
});
test("filling a plane only after required tilt exposes a separate exact pause",()=>{
  const a=(x,z,direction)=>({...drop(x,z),direction});
  const base=Cube.create({size:3,target:3,variant:"tilt",tiltPolicy:"required",clearPlanes:true});
  const s=moves(base,[a(2,0,"right"),a(2,1,"left"),a(0,2,"left"),a(2,1,"back"),a(0,1,"left"),a(1,0,"back"),a(0,1,"right"),a(2,2,"right"),a(1,2,"forward")]);
  const result=Cube.prepare(s,a(2,2,"forward"));
  assert.equal(result.beforeClear,null);
  assert.deepEqual(result.afterClear.planes,[0]);
  assert.equal(filled(result.afterTilt),10);
  assert.equal(filled(result.settled),1);
  assert.equal(result.settled.turns,10);
});
test("3D search knows the winning line appears only after mandatory tilt",()=>{
  const a=(x,z,direction)=>({...drop(x,z),direction});
  for(const manualWin of [false,true]){
    const base=Cube.create({size:3,target:3,variant:"tilt",tiltPolicy:"required",clearPlanes:true,manualWin});
    const s=moves(base,[a(2,1,"right"),a(0,2,"right"),a(0,0,"left"),a(0,0,"back")]);
    const move=Cube.choose(s,5,{timeMs:1,maxDepth:1});
    const tx=Cube.prepare(s,move);
    assert.ok(tx.afterTilt && tx.direction);
    assert.equal(Cube.searchPlay(s,move).winner,1);
    if(manualWin)assert.equal(Cube.claim(tx.dropped,1).winner,0);
  }
});

