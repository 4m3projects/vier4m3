"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const game=require("./rules.js");
const play=(moves, config)=>moves.reduce((s,c)=>{
  const next=game.play(s,c);assert.ok(next);return next;
},game.create(config));

test("steine fallen; der Zustand bleibt unverändert",()=>{
  const start=game.create();
  const next=game.play(start,3);
  assert.deepEqual(next.last,[5,3]);
  assert.equal(next.board[5][3],1);
  assert.equal(start.board[5][3],0);
  assert.equal(game.play(next,3).board[4][3],2);
});
test("volle und ungültige Spalten werden abgewiesen",()=>{
  const s=play([2,2,2,2,2,2]);
  for(const c of [-1,7,2,NaN]) assert.equal(game.play(s,c),null);
});
test("waagerecht, senkrecht und beide Diagonalen",()=>{
  const diagonal=[0,1,1,2,4,2,2,3,4,3,5,3,3];
  for(const moves of [[0,0,1,1,2,2,3],[0,1,0,1,0,1,0],diagonal,diagonal.map(c=>6-c)]) {
    const s=play(moves);
    assert.equal(s.winner,1);
    assert.equal(s.winning.length,4);
    assert.equal(game.play(s,6),null);
    assert.equal(game.computer(s),null);
  }
});
test("letzter Platz kann ein Unentschieden sein",()=>{
  const s=play([1,5,2,6,6,2,6,0,1,1,0,6,4,6,4,2,5,5,5,5,6,0,4,2,1,3,0,5,2,1,1,4,4,4,0,0,2,3,3,3,3,3]);
  assert.equal(s.moves,42);
  assert.equal(s.draws,true);
  assert.equal(s.winner,0);
  assert.equal(game.randomMove(s),null);
});
test("Regelwerk ist für weitere Feldgrößen erweiterbar",()=>{
  const s=play([0,1,0,1,0],{rows:4,columns:5,target:3});
  assert.equal(s.winner,1);
  assert.equal(s.winning.length,3);
});
test("Computer sieht unmittelbare Siege und blockt Niederlagen",()=>{
  const win=play([0,0,1,1,2,2]);
  const block=play([0,4,1,5,2]);
  for (const choose of [game.computer, game.deepComputer]) {
    assert.equal(choose(win,4),3);
    assert.equal(choose(block,4),3);
  }
});
test("Computer sucht nur laufende Partien und spielbare Spalten",()=>{
  const s=play([3,3,3,3,3,3]);
  for (const choose of [game.computer,game.deepComputer,game.randomMove]) {
    assert.ok(game.landing(s,choose(s))>=0);
  }
  assert.equal(game.deepComputer(game.create(),4),3);
  const late=play([1,5,2,6,6,2,6,0,1,1,0,6,4,6,4,2,5,5,5,5,6,0,4,2,1,3,0,5,2,1,1,4,4,4,0,0,2,3,3,3,3]);
  assert.equal(game.deepComputer(late,1),3);
});
test("fünf Stufen mischen Suche und gleichmäßigen Zufall",()=>{
  const thresholds=[0,.25,.5,.75,1];
  for(let i=0;i<5;i++){
    const count=Array.from({length:1000},(_,j)=>game.isStrategic(i+1,()=>(j+.5)/1000)).filter(Boolean).length;
    assert.equal(count,1000*thresholds[i]);
  }
  const s=play([3,3,3,3,3,3]);
  const counts=new Map();
  for(let i=0;i<600;i++){
    const c=game.randomMove(s,()=>(i+.5)/600);
    counts.set(c,(counts.get(c)||0)+1);
  }
  assert.equal(counts.size,6);
  assert.deepEqual(Array.from(counts.values()),Array(6).fill(100));
});

test("Drehvariante kehrt die Spalten samt Stapelreihenfolge um",()=>{
  const config={rows:4,columns:5,target:4};
  let s=game.create(config,"rotate");
  let turn=game.prepare(s,1);
  assert.deepEqual(turn.dropped.last,[3,1]);
  assert.deepEqual(turn.settled.last,[3,3]);
  assert.equal(turn.settled.orientation,180);
  turn=game.prepare(turn.settled,3);
  assert.deepEqual(turn.dropped.board.map(row=>row[3]),[0,0,2,1]);
  assert.deepEqual(turn.settled.board.map(row=>row[1]),[0,0,1,2]);
  assert.deepEqual(turn.settled.last,[3,1]);
  assert.equal(turn.settled.orientation,0);
  assert.equal(s.moves,0);
});
test("Sieg zuerst vor der Drehung, sonst erneut danach prüfen",()=>{
  let rotate=moves=>moves.reduce((s,c)=>game.play(s,c),game.create(game.CLASSIC,"rotate"));
  const before=game.prepare(rotate([2,6,3,0,4,0]),1);
  assert.equal(before.rotated,false);
  assert.equal(before.settled.winner,1);
  assert.equal(before.settled.orientation,0);
  const after=game.prepare(rotate([1,3,3,4,4,4]),2);
  assert.equal(after.rotated,true);
  assert.equal(after.dropped.winner,0);
  assert.equal(after.settled.winner,1);
  assert.equal(after.settled.orientation,180);
  assert.equal(game.deepComputer(rotate([1,3,3,4,4,4]),3),2);
});
test("Nach dem Drehen kann die andere Farbe gewinnen oder beide ein Remis auslösen",()=>{
  const fixture=lines=>{
    const board=lines.map(r=>Array.from(r,Number));
    return {...game.create(game.CLASSIC,"rotate"),board,moves:board.flat().filter(Boolean).length};
  };
  const other=game.play(fixture(["0020000","1021000","2012010","2012010","1121020","1221010"]),4);
  assert.equal(other.winner,2);
  assert.equal(other.draws,false);
  const both=game.play(fixture(["0000000","0002020","0001212","0002212","0101121","0222112"]),6);
  assert.equal(both.draws,true);
  assert.equal(both.drawReason,"both");
  assert.equal(both.winner,0);
  assert.ok(both.winning.length>=8);
  assert.equal(game.play(both,0),null);
});
test("Volles Drehfeld zählt erst nach dem Setzen und Drehen als unentschieden",()=>{
  const p={rows:1,columns:2,target:2};
  const turn=game.prepare(game.play(game.create(p,"rotate"),1),1);
  assert.equal(turn.dropped.draws,false);
  assert.equal(turn.settled.draws,true);
  assert.equal(turn.settled.drawReason,"full");
  assert.equal(turn.settled.orientation,0);
});

const rotation=require("./rotation.js");

function rotationPosition(prefix) {
  return prefix.reduce((s,c)=>game.play(s,c),game.create(game.CLASSIC,"rotate"));
}
test("Drehsuche entspricht dem Regelwerk über gepackte Brettgrenzen",()=>{
  let seed=193840123, transitions=0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296;};
  for(let i=0;i<60;i++){
    let state=rotationPosition([]);
    while(!state.winner&&!state.draws){
      const moves=rotation.createSearch(state).inspect();
      assert.equal(moves.length,Array.from({length:7},(_,c)=>game.landing(state,c)).filter(n=>n>=0).length);
      for(const m of moves){
        const reference=game.prepare(state,m.col), settle=reference.settled;
        const outcome=settle.winner===state.turn?(reference.rotated?"after":"before"):settle.winner?"gift":settle.drawReason||"continue";
        assert.equal(m.outcome,outcome);
        if(outcome==="continue")assert.deepEqual(m.board,settle.board);
        transitions++;
      }
      state=game.play(state,game.randomMove(state,random));
    }
  }
  assert.ok(transitions>5000);
});
test("Drehsuche erkennt sofortige Gewinne vor und nach dem Drehen",()=>{
  for(const [prefix,column,outcome] of [
    [[2,6,3,0,4,0],1,"before"],
    [[1,3,3,4,4,4],2,"after"]
  ]){
    const search=rotation.createSearch(rotationPosition(prefix));
    const moves=search.inspect();
    assert.equal(moves.find(m=>m.col===column).outcome,outcome);
    const best=search.at(3);
    assert.ok(best.solved);
    assert.ok(best.score>10000);
    assert.ok(["before","after"].includes(moves.find(m=>m.col===best.col).outcome));
  }
});
test("Suche im Drehmodus kann abbrechen und ein früheres Ergebnis bleibt gültig",()=>{
  const state=rotationPosition([3]);
  const search=rotation.createSearch(state);
  const completed=search.at(2);
  assert.ok(game.landing(state,completed.col)>=0);
  assert.equal(search.at(12,{maxNodes:0}),null);
  const deep=search.at(8);
  assert.equal(deep.solved,true);
  assert.ok(deep.score<0);
  assert.ok(game.landing(state,deep.col)>=0);
});
test("Array-Referenz belegt frühesten erzwingbaren Startvorteil im Drehmodus",()=>{
  const cache=new Map();
  function ref(state, remaining){
    if(state.winner||state.draws)return state.draws?0:state.winner===state.turn?1:-1;
    if(!remaining)return 0;
    const key=state.board.map(r=>r.join("")).join("")+"_"+remaining;
    if(cache.has(key))return cache.get(key);
    let best=-1;
    for(const c of [3,2,4,1,5,0,6]){
      const next=game.play(state,c);
      if(next)best=Math.max(best,-ref(next,remaining-1));
      if(best===1)break;
    }
    cache.set(key,best);
    return best;
  }
  const empty=rotationPosition([]);
  assert.equal(ref(empty,6),0);
  for(let col=0;col<7;col++)assert.equal(-ref(game.play(empty,col),6),1);
});

test("bei erzwungenem Verlust wählt die Drehsuche die engere Verteidigung",()=>{
  const state=rotationPosition([0]);
  assert.equal(game.computer(state,6),3);
  const result=rotation.createSearch(state).at(5);
  assert.equal(result.col,6);
  assert.equal(result.winningReplies,3);
  assert.ok(result.solved&&result.score<0);
});

function withRows(prefix,variant="classic",options={}){
  return prefix.reduce((state,col)=>{
    const next=game.play(state,col);assert.ok(next);return next;
  },game.create(game.CLASSIC,variant,true,options));
}
test("Volle Reihe: Einzelsteine, Paare und Dreiergruppen werden je Farbe gewertet",()=>{
  const state=withRows([0,3,1,4,2,6]);
  const step=game.prepare(state,5);
  assert.deepEqual(step.beforeClear,{count:1,points:[13,5],rows:[5]});
  assert.deepEqual(step.settled.scores,[13,5]);
  assert.equal(step.settled.stones,0);
  assert.equal(step.settled.moves,7);
  assert.equal(step.settled.winner,0);
  assert.ok(step.settled.board.flat().every(cell=>cell===0));
  assert.deepEqual(state.scores,[0,0]);
});
test("Reihen darüber rutschen genau um die Anzahl geräumter Reihen nach unten",()=>{
  const state=game.create(game.CLASSIC,"classic",true);
  state.board[5]=[1,1,1,2,2,0,2];
  state.board[4]=[2,0,0,1,0,0,0];
  state.stones=8;
  const step=game.prepare(state,5);
  assert.deepEqual(step.settled.board[5],[2,0,0,1,0,0,0]);
  assert.deepEqual(step.settled.board[4],Array(7).fill(0));
  assert.equal(step.settled.last,null);
  assert.equal(step.settled.stones,2);
});
test("Viererreihe schlägt auch bei voller Reihe einen Punktsieg",()=>{
  const state=withRows([0,4,1,5,2,6],"classic",{goal:1});
  const step=game.prepare(state,3);
  assert.equal(step.settled.winner,1);
  assert.equal(step.settled.finishReason,"drop");
  assert.equal(step.beforeClear,undefined);
  assert.ok(step.settled.board[5].every(Boolean));
  assert.deepEqual(step.settled.scores,[0,0]);
});
test("Wer das Ziel zuerst erreicht gewinnt, beide über Ziel: höhere Punktzahl oder weiterspielen",()=>{
  const options={goal:13};
  const start=[0,3,1,4,2,6];
  const state=withRows(start,"classic",options);
  const win=game.play(state,5);
  assert.equal(win.winner,1);
  assert.equal(win.finishReason,"points");
  const tied=game.play({...state,scores:[0,8]},5);
  assert.deepEqual(tied.scores,[13,13]);
  assert.equal(tied.winner,0);
  assert.equal(tied.draws,false);
  const opponent=game.play({...state,scores:[0,9]},5);
  assert.deepEqual(opponent.scores,[13,14]);
  assert.equal(opponent.winner,2);
});
test("Reihenabräumen wirkt vor der manuellen Drehung, Punkte sind optional",()=>{
  const prefix=[0,3,1,2,2,0];
  const state=withRows(prefix,"rotate");
  const step=game.prepare(state,5);
  assert.equal(step.rotated,true);
  assert.deepEqual(step.beforeClear.points,[13,5]);
  assert.deepEqual(step.dropped.scores,[13,5]);
  assert.equal(step.dropped.stones,0);
  assert.equal(step.settled.orientation,180);
  const early=game.prepare(withRows(prefix,"rotate",{goal:13}),5);
  assert.equal(early.rotated,false);
  assert.equal(early.settled.finishReason,"points");
  const noPoints=game.prepare(withRows(prefix,"rotate",{points:false,goal:1}),5);
  assert.equal(noPoints.rotated,true);
  assert.deepEqual(noPoints.settled.scores,[0,0]);
  assert.equal(noPoints.settled.pointLimit,null);
});
test("Abräum-KI nimmt den tatsächlichen Punktsieg klassisch und mit Drehung auch jenseits von 42 Zügen",()=>{
  for(const [variant,prefix,goal,column] of [["classic",[0,3,1,4,2,6],13,5],["rotate",[0,5,6,4,5,5,1,2],3,3]]){
    const state=withRows(prefix,variant,{goal});
    state.moves=72;
    const search=game.createClearSearch(state);
    const result=search.at(3);
    assert.equal(result.col,column);
    assert.equal(result.solved,true);
    assert.equal(game.play(state,result.col).finishReason,"points");
    assert.equal(search.at(4,{maxNodes:0}),null);
  }
});
test("Abräum-KI verschenkt keine sofortige Punktniederlage, wenn es eine Alternative gibt",()=>{
  const state=game.create(game.CLASSIC,"classic",true,{goal:13});
  state.board[5]=[2,2,2,1,0,1,2];state.stones=6;state.moves=6;
  assert.equal(game.play(state,4).winner,2);
  const choice=game.createClearSearch(state).at(2).col;
  assert.notEqual(choice,4);
  assert.ok(game.landing(state,choice)>=0);
});

test("Spielstart mit Farbe zwei bleibt in Klassik, Drehung und Abräumen regelkonform",()=>{
  for(const clear of [false,true])for(const variant of ["classic","rotate"]){
    const state=game.create(game.CLASSIC,variant,clear,{startingPlayer:2});
    assert.equal(state.turn,2);
    const opened=game.play(state,2);
    assert.equal(opened.turn,1);
    assert.equal(opened.board[5][variant==="rotate"?4:2],2);
    assert.equal(opened.moves,1);
    assert.equal(opened.winner,0);
  }
  assert.equal(game.create(game.CLASSIC,"classic",false,{startingPlayer:3}).turn,1);
});
test("Drehsuche erkennt den Startvorteil unabhängig von der Farbe",()=>{
  const state=game.create(game.CLASSIC,"rotate",false,{startingPlayer:2});
  const result=rotation.createSearch(state).at(6);
  assert.ok(result.solved&&result.score>10000);
  assert.ok(game.landing(state,result.col)>=0);
});

test("Nachbarspalte kann die übrige Lücke nicht räumen; erst echter Lückenwurf erzeugt Vorschau",()=>{
  const state=withRows([0,1,2,3,4,6]);
  const beside=game.prepare(state,4);
  assert.equal(beside.beforeClear,null);
  assert.equal(beside.beforeClearState,null);
  assert.deepEqual(beside.settled.board[5],[1,2,1,2,1,0,2]);
  assert.deepEqual(beside.settled.last,[4,4]);
  assert.deepEqual(beside.settled.scores,[0,0]);

  const lastGap=game.prepare(beside.settled,5);
  assert.deepEqual(lastGap.beforeClear,{count:1,points:[3,6],rows:[5]});
  assert.deepEqual(lastGap.beforeClearState.board[5],[1,2,1,2,1,2,2]);
  assert.deepEqual(lastGap.beforeClearState.scores,[0,0]);
  assert.equal(lastGap.beforeClearState.turn,2);
  assert.deepEqual(lastGap.settled.board[5],[0,0,0,0,1,0,0]);
  assert.deepEqual(lastGap.settled.scores,[3,6]);
});
test("Drehvariante bietet zuerst eine intakte volle Reihe, dann das geräumte Brett zum Drehen",()=>{
  const state=withRows([0,3,1,2,2,0],"rotate");
  const step=game.prepare(state,5);
  assert.equal(step.rotated,true);
  assert.deepEqual(step.beforeClearState.board[5],[1,1,1,2,2,1,2]);
  assert.deepEqual(step.beforeClearState.scores,[0,0]);
  assert.equal(step.beforeClearState.orientation,0);
  assert.deepEqual(step.dropped.scores,[13,5]);
  assert.equal(step.dropped.stones,0);
  assert.equal(step.dropped.orientation,0);
  assert.equal(step.settled.orientation,180);
});
test("Eine Drehung erzeugt in erreichbaren Abräumstellungen keine volle Reihe aus leeren Spalten",()=>{
  let seed=4444, checked=0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296;};
  for(let i=0;i<60;i++){
    let state=game.create(game.CLASSIC,"rotate",true,{points:false});
    for(let n=0;n<120&&!state.winner&&!state.draws;n++){
      const turn=game.prepare(state,game.randomMove(state,random));
      if(turn.rotated){
        assert.ok(Array.from({length:7},(_,c)=>turn.dropped.board.every(row=>!row[c])).some(Boolean));
        assert.ok(!turn.afterClear);
        checked++;
      }
      state=turn.settled;
    }
  }
  assert.ok(checked>200);
});

test("90° dreht in beide Richtungen, tauscht Maße und lässt Steine nach unten fallen",()=>{
  const state=game.create(game.CLASSIC,"rotate",false,{angle:90});
  for(const [direction,col,orientation] of [[90,0,90],[-90,5,270]]){
    const t=game.prepareAction(state,{type:"drop",col:0,direction});
    assert.equal(t.dropped.columns,7);
    assert.deepEqual(t.dropped.last,[5,0]);
    assert.deepEqual([t.settled.rows,t.settled.columns],[7,6]);
    assert.deepEqual(t.settled.last,[6,col]);
    assert.equal(t.settled.board[6][col],1);
    assert.equal(t.settled.stones,1);
    assert.equal(t.settled.orientation,orientation);
    assert.equal(t.settled.turn,2);
  }
  assert.equal(state.stones,0);
  assert.equal(game.prepareAction(state,{type:"rotate",direction:90}),null);
});
test("Drehen statt Werfen verbraucht eine Runde und behält alle Steine; Wiederholung bleibt erlaubt",()=>{
  const state=game.create(game.CLASSIC,"rotate",false,{angle:90,rotationPolicy:"optional"});
  const placed=game.prepareAction(state,{type:"drop",col:0});
  assert.equal(placed.rotated,false);
  assert.equal(placed.settled.orientation,0);
  assert.equal(placed.settled.turn,2);
  let current=placed.settled;
  for(let i=0;i<66;i++){
    const step=game.prepareAction(current,{type:"rotate",direction:i%2?90:-90});
    assert.ok(step.rotationOnly);
    current=step.settled;
    assert.equal(current.stones,1);
    assert.equal(current.winner,0);
    assert.equal(current.draws,false);
  }
  assert.equal(current.moves,67);
  assert.equal(current.turn,2);
  assert.deepEqual([current.rows,current.columns,current.orientation],[6,7,0]);
  assert.equal(current.board.flat().filter(Boolean).length,1);
  assert.equal(current.board[5].includes(1),true);
});
test("90° kann neu eine volle Reihe erzeugen: Vorschau, Abräumen und Punkte passen zu 6 Spalten",()=>{
  let state=game.create(game.CLASSIC,"rotate",true,{angle:90,rotationPolicy:"optional",goal:3});
  for(let i=0;i<6;i++)state=game.prepareAction(state,{type:"drop",col:0}).settled;
  const step=game.prepareAction(state,{type:"rotate",direction:90});
  assert.equal(step.rotationOnly,true);
  assert.deepEqual(step.afterClear,{count:1,points:[3,3],rows:[6]});
  assert.deepEqual(step.afterClearState.board[6],[1,2,1,2,1,2]);
  assert.deepEqual(step.afterClearState.scores,[0,0]);
  assert.deepEqual(step.settled.scores,[3,3]);
  assert.equal(step.settled.stones,0);
  assert.equal(step.settled.turn,2);
  assert.equal(step.settled.winner,0);
});
test("Aktionssuche unterscheidet 90°-Richtungen und kann ohne neuen Stein gewinnen",()=>{
  const drop=(col,direction)=>({type:"drop",col,...(direction==null?{}:{direction})});
  const rotate=direction=>({type:"rotate",direction});
  const required=[drop(4,-90),drop(0,90),drop(5,-90),drop(0,90),drop(0,90),drop(5,-90),drop(2,-90),drop(2,-90),drop(1,-90),drop(1,-90),drop(2,90),drop(4,90),drop(3,90)];
  const optional=[drop(3),drop(6),rotate(-90),drop(4),drop(5),rotate(-90),drop(6),drop(0),drop(2),drop(0),drop(0),rotate(90)];
  for(const [policy,path,win] of [["required",required,drop(1,90)],["optional",optional,rotate(90)]]){
    const state=path.reduce((s,a)=>game.prepareAction(s,a).settled,game.create(game.CLASSIC,"rotate",false,{angle:90,rotationPolicy:policy}));
    const choices=game.actions(state).filter(a=>game.prepareAction(state,a).settled.winner===state.turn);
    assert.deepEqual(choices,[win]);
    const search=game.createActionSearch(state);
    const result=search.at(2);
    assert.equal(result.solved,true);
    assert.deepEqual(result.action,win);
    assert.equal(search.at(4,{maxNodes:0}),null);
  }
});

test("Drei, vier und fünf Steine haben unterschiedliche Gewinnlängen auf demselben Brett",()=>{
  const short=[0,6,1,6,2];
  const long=[0,6,1,6,2,5,3,5,4];
  assert.equal(play(short,{rows:6,columns:7,target:3}).winner,1);
  assert.equal(play(short,{rows:6,columns:7,target:4}).winner,0);
  assert.equal(play(long.slice(0,-1),{rows:6,columns:7,target:5}).winner,0);
  const win=play(long,{rows:6,columns:7,target:5});
  assert.equal(win.winner,1);
  assert.equal(win.winning.length,5);
  assert.deepEqual([win.rows,win.columns],[6,7]);
});
test("Bei Ziel 5 darf eine Vierergruppe geräumt werden und bringt 32 Punkte",()=>{
  let state=game.create({rows:6,columns:7,target:5},"classic",true);
  for(const col of [0,4,1,5,2,6])state=game.play(state,col);
  const make=game.prepare(state,3);
  assert.deepEqual(make.beforeClearState.board[5],[1,1,1,1,2,2,2]);
  assert.deepEqual(make.beforeClearState.scores,[0,0]);
  assert.deepEqual(make.beforeClear,{count:1,points:[32,12],rows:[5]});
  assert.deepEqual(make.settled.scores,[32,12]);
  assert.equal(make.settled.winner,0);
  assert.equal(make.settled.stones,0);
});
test("Ziel bleibt beim Formatwechsel erhalten; Suche nimmt die gewählte Gewinnlänge",()=>{
  let turn=game.create({rows:6,columns:7,target:5},"rotate",false,{angle:90});
  turn=game.prepareAction(turn,{type:"drop",col:3,direction:90}).settled;
  assert.equal(turn.target,5);
  assert.deepEqual([turn.rows,turn.columns],[7,6]);
  for(const [target,path,col] of [[3,[0,6,1,6],2],[5,[0,6,1,6,2,5,3,5],4]]) {
    const state=play(path,{rows:6,columns:7,target});
    const result=game.createActionSearch(state).at(2);
    assert.deepEqual(result.action,{type:"drop",col});
    assert.equal(result.solved,true);
    assert.equal(game.prepareAction(state,result.action).settled.winning.length,target);
  }
});

test("manual claims reveal nothing until the current actor finds their own line",()=>{
  let state=game.create(undefined,"classic",false,{manualVictory:true});
  for(const c of [0,1,0,1,0,1,0]){
    state=game.play(state,c);
    assert.deepEqual(state.winning,[]);
    assert.equal(state.winner,0);
  }
  assert.equal(game.claimVictory(state,2),null);
  const own=game.claimVictory(state,1);
  assert.equal(own.finishReason,"claim");
  assert.equal(own.winner,1);
  assert.equal(own.winning.length,4);
  const continued=game.play(state,1);
  assert.equal(game.claimVictory(continued,1),null);
  assert.equal(game.claimVictory(continued,2).winner,2);
});
test("manual claim before clearing expires if the winning row disappears; point goals remain automatic",()=>{
  const reaches=opts=>[0,4,1,5,2,6].reduce((s,c)=>game.play(s,c),game.create(undefined,"classic",true,{manualVictory:true,...opts}));
  const move=game.prepare(reaches({goal:300}),3);
  assert.equal(move.beforeClear.count,1);
  assert.equal(game.claimVictory(move.beforeClearState,1).winner,1);
  assert.equal(game.claimVictory(move.settled,1),null);
  assert.equal(move.settled.winner,0);
  assert.deepEqual(move.settled.scores,[32,12]);
  const points=game.prepare(reaches({goal:30}),3).settled;
  assert.equal(points.winner,1);
  assert.equal(points.finishReason,"points");
  assert.deepEqual(points.winning,[]);
});
test("a manual declaration may refer to a still-visible line before or after a 180° rotation",()=>{
  const base=()=>game.create(undefined,"rotate",false,{manualVictory:true});
  const get=seq=>game.prepare(seq.slice(0,-1).reduce((s,c)=>game.play(s,c-1),base()),seq.at(-1)-1);
  const early=get([3,7,4,1,5,1,2]);
  assert.equal(early.rotated,true);
  assert.equal(game.claimVictory(early.dropped,1).winner,1);
  assert.equal(early.settled.winner,0);
  const late=get([2,4,4,5,5,5,3]);
  assert.equal(game.claimVictory(late.dropped,1),null);
  assert.equal(game.claimVictory(late.settled,1).winner,1);
});
test("manual search only expects declarations from the actor and sees pre-clear chances",()=>{
  const state=[0,4,1,5,2,6].reduce((s,c)=>game.play(s,c),game.create(undefined,"classic",true,{manualVictory:true,goal:300}));
  const searched=game.searchAction(state,{type:"drop",col:3});
  assert.equal(searched.winner,1);
  assert.deepEqual(searched.scores,[0,0]);
  assert.deepEqual(game.createActionSearch(state).at(1).action,{type:"drop",col:3});
  const other=[0,1,0,1,0,2,0].reduce((s,c)=>game.play(s,c),game.create(undefined,"classic",false,{manualVictory:true}));
  assert.equal(game.searchAction(other,{type:"drop",col:6}).winner,0);
});
test("a filled board retains the last valid claim before closure",()=>{
  let state=game.create({rows:2,columns:3,target:2},"classic",false,{manualVictory:true});
  for(const c of [0,1,0,1,2,2])state=game.play(state,c);
  assert.equal(state.draws,true);
  assert.equal(state.drawReason,"full");
  assert.equal(game.claimVictory(state,1),null);
  const win=game.claimVictory(state,2);
  assert.equal(win.winner,2);
  assert.equal(win.draws,false);
});

