"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const R=require("./three-rules.js");
const args=(kind="2d",over={})=>{
  const c={kind,size:4,target:3,rotation:"off",angle:90,clear:false,goal:300,manual:false,...over};
  return [c.kind,c.size,c.target,c.rotation,c.angle,c.clear,c.goal,c.manual];
};
const moves=(s,...actions)=>actions.reduce((s,code)=>{
  const next=R.step(s,code);assert.ok(next,code+" rejected in "+s.phase);return next;
},s);

test("Dreierfolge startet auf Wunsch bei Spieler 3 und rotiert 3 → 1 → 2",()=>{
  const start=R.create(args(),3);
  assert.equal(start.turn,3);
  const a=moves(start,"1");assert.equal(a.turn,1);assert.equal(a.board[5][0],3);
  assert.equal(moves(a,"2").turn,2);
  assert.equal(moves(a,"2","3").turn,3);
});
test("Alle drei Rollen können auf Brett und Würfel gewinnen",()=>{
  for(const kind of ["2d","cube"])for(const p of R.players){
    const s=moves(R.create(args(kind),p),...(kind==="2d"?["1","2","3","1","2","3","1"]:["A1","B1","C1","A1","B1","C1","A1"]));
    assert.equal(s.winner,p);
    assert.equal(s.wins.length,3);
    assert.equal(R.step(s,kind==="2d"?"4":"D1"),null);
  }
});
test("Würfel prüft die Diagonale durch den Raum mit einem dritten Spieler",()=>{
  const s=R.create(args("cube"));
  for(const [x,y,z] of [[0,0,0],[1,1,1]])s.board[R.cube.index(4,x,y,z)]=3;
  s.turn=3;
  s.board[R.cube.index(4,2,0,2)]=1;s.board[R.cube.index(4,2,1,2)]=2;
  const won=moves(s,"C3");
  assert.equal(won.winner,3);assert.ok(won.wins.some(v=>v.join()==="2,2,2"));
});
test("Erforderliche Drehung gehört demselben Spieler, erst danach wechselt der Zug",()=>{
  for(const kind of ["2d","cube"])for(const angle of [90,180]){
    const dropped=moves(R.create(args(kind,{rotation:"required",angle}),3),kind==="2d"?"1":"A1");
    assert.equal(dropped.phase,"rotate");assert.equal(R.owner(dropped,"L"),3);
    assert.equal(R.step(dropped,kind==="2d"?"2":"B1"),null);
    const settled=moves(dropped,angle===180?"U":kind==="cube"?"F":"L");
    assert.equal(settled.phase,"drop");assert.equal(settled.turn,1);
    const contents=settled.board.flat().filter(Boolean);assert.deepEqual(contents,[3]);
  }
});
test("Optional drehen ohne Einwurf sowie anschließende Schwerkraft",()=>{
  const a=moves(R.create(args("2d",{rotation:"optional"})),"1","R");
  assert.equal(a.turn,3);assert.equal(a.columns,6);assert.equal(a.rows,7);
  assert.deepEqual(a.board.flat().filter(Boolean),[1]);
  const b=moves(R.create(args("cube",{rotation:"optional"})),"A1","L");
  assert.equal(b.turn,3);assert.deepEqual(b.board.filter(Boolean),[1]);
});
test("Räumphase markiert volle Reihe und zählt nur nach Bestätigung für alle Farben",()=>{
  const s=moves(R.create(args("2d",{clear:true})),"1","2","3","4","5","6","7");
  assert.equal(s.phase,"clear");assert.deepEqual(R.fullSlices(s),[5]);
  assert.deepEqual(s.scores,[0,0,0]);
  const after=moves(s,"C");
  assert.deepEqual(after.scores,[3,2,2]);assert.equal(after.turn,2);
  assert.equal(after.board.flat().filter(Boolean).length,0);
});
test("Ein Räumzug kann gewinnen, ein Gleichstand am Ziel nicht",()=>{
  let s=moves(R.create(args("2d",{clear:true,goal:3})),"1","2","3","4","5","6","7");
  assert.equal(moves(s,"C").wonBy,"points");
  s={...s,scores:[0,1,0]};
  assert.equal(moves(s,"C").winner,0);
});
test("Volle Ebene ohne Gewinn räumt und bewertet beide horizontalen Achsen ohne doppelt zu zählen",()=>{
  let s=R.create(args("cube",{size:3,clear:true,target:3,manual:true}));
  // A 2+1 run across three rows, including a vertical group on the plane.
  for(let z=0;z<3;z++)for(let x=0;x<3;x++)s.board[R.cube.index(3,x,0,z)]=x<2?1:2;
  s={...s,phase:"clear",after:"drop"};
  const a=moves(s,"C");assert.deepEqual(a.scores,[24,12,0]);
  assert.ok(a.board.every(x=>x===0));
  const b=moves({...s,c:{...s.c,goal:0}},"C");assert.deepEqual(b.scores,[0,0,0]);
});
test("Zwei gleichzeitige Gewinnreihen nach Drehung ergeben Unentschieden",()=>{
  let s=R.create(args("2d",{rotation:"optional",angle:180}));
  s.board[5]=[3,3,3,0,2,2,2];
  const a=moves(s,"U");
  assert.equal(a.draw,true);assert.equal(a.wonBy,"simultaneous");assert.equal(a.wins.length,6);
});
test("Manuelle Ansage gehört der Person, deren Aktion die Reihe ergeben hat",()=>{
  const a=moves(R.create(args("cube",{manual:true}),3),"A1","B1","C1","A1","B1","C1","A1");
  assert.equal(a.turn,1);assert.equal(a.winner,0);assert.equal(R.owner(a,"W"),3);
  assert.equal(moves(a,"W").winner,3);
});
test("Einladungszustand wird über dieselben Regeln samt Prüfsumme wiederhergestellt",()=>{
  const payload=[1,"testdata1234",2,args("cube",{rotation:"required",clear:true}),["Jens","A","B"],["A1","F","B1"]];
  const x=R.restore(payload);
  assert.equal(x.state.phase,"rotate");
  assert.equal(x.state.turn,3);
  const prefix=R.restore([...payload.slice(0,5),[]]);
  assert.notEqual(R.short(x.hash),R.short(prefix.hash));assert.equal(R.parse("A1-"+R.short(prefix.hash)).action,"A1");
  assert.equal(R.restore([...payload.slice(0,5),["C"]]),null);
  assert.equal(R.restore([...payload.slice(0,4),["X".repeat(25),"A","B"],[]]),null);
  assert.equal(R.restore([...payload.slice(0,3),["cube",3,5,"off",90,false,300,false],payload[4],[]]),null);
});

test("Die Codeprüfung bindet auch Aktion und Rolle",()=>{
  const r=R.restore([1,"idabcdefgh",1,args(),["","",""],[]]);
  assert.notEqual(R.key(r.hash,r.state,"1"),R.key(r.hash,r.state,"2"));
  assert.notEqual(R.key(r.hash,r.state,"1"),R.key(r.hash,{...r.state,turn:2},"1"));
  assert.notEqual(R.key(r.hash,r.state,"1"),R.key(r.hash+1,r.state,"1"));
});

test("Dreier-Revanche beginnt in gleicher Reihenfolge auf allen Geräten, mit getrennter Code-Kennung",()=>{
  const previous=[1,"testdata1234",1,args(),["Jens","A","B"],["1","2","3","1","2","3","1"]];
  const a=R.restore(previous);
  const b=R.restore(structuredClone(previous));
  assert.equal(R.replayId(a.hash),R.replayId(b.hash));
  assert.notEqual(R.replayId(a.hash),R.replayId(a.hash+1));
  const next=R.restore([1,R.replayId(a.hash),R.next(a.state.winner),previous[3],previous[4],[]]);
  assert.equal(next.state.turn,2);
  assert.ok(next.state.board.flat().every(p=>!p));
  assert.notEqual(R.key(next.hash,next.state,"1"),R.key(a.hash,a.state,"1"));
});
