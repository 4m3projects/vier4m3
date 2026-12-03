"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const R=require("./fourme-rules.js");
const args=(opts={})=>{
  const c={kind:"2d",size:4,target:4,rotation:"off",angle:90,clear:false,goal:300,manual:false,palette:"mint",count:2,cpu:0,level:3,...opts};
  return [c.kind,c.size,c.target,c.rotation,c.angle,c.clear,c.goal,c.manual,c.palette,c.count,c.cpu,c.level];
};
const play=(s,...moves)=>moves.reduce((p,a)=>{const n=R.step(p,a);assert.ok(n,a+" in "+p.phase);return n;},s);

test("Die Auswahl begrenzt Siegziele, Spielerzahl und Anzahl Computer",()=>{
  assert.deepEqual(R.targets("2d",2,4),[3,4,5]);
  assert.deepEqual(R.targets("2d",3,4),[3]);
  assert.deepEqual(R.targets("cube",3,4),[3]);
  assert.deepEqual(R.targets("cube",3,5),[3,4]);
  assert.deepEqual(R.targets("cube",4,7),[3]);
  assert.equal(R.create(args({count:4,cpu:4,target:3})),null);
  assert.equal(R.create(args({count:3,target:4})),null);
  assert.equal(R.create(args({kind:"cube",target:5})),null);
  assert.deepEqual(R.humans(R.create(args({count:4,cpu:2,target:3})).c),[1,2]);
});

test("Reihum für vier Rollen auf Brett und Würfel",()=>{
  for(const kind of ["2d","cube"]){
    const s=R.create(args({kind,count:4,target:3}),4);
    const a=play(s,...(kind==="2d"?["8","2","3","4"]:["A1","B1","C1","D1"]));
    assert.equal(a.turn,4);assert.deepEqual(a.board.flat().filter(Boolean).sort(),[1,2,3,4]);
    const b=play(a,...(kind==="2d"?["8","2","3","4","8"]:["A1","B1","C1","D1","A1"]));
    assert.equal(b.winner,4);
  }
});

test("Rotation bei vier Spielern, auch mit Computerrollen",()=>{
  for(const kind of ["2d","cube"]){
    const a=R.create(args({kind,count:4,cpu:2,target:3,rotation:"required",angle:90,clear:true}),4);
    const b=play(a,kind==="2d"?"8":"A1");
    assert.equal(b.phase,"rotate");assert.equal(b.turn,4);
    assert.ok(R.actions(b).includes(R.chooseComputer(b,()=>.5)));
    const c=play(b,R.chooseComputer(b,()=>.5));
    assert.equal(c.turn,1);assert.deepEqual(c.board.flat().filter(Boolean),[4]);
  }
});

test("Räumwertung für vier Farben, gewinnt nach Punkten, zählt keine Steine doppelt",()=>{
  const s=play(R.create(args({count:4,target:3,clear:true,goal:3})),..."12345678");
  assert.deepEqual(s.scores,[0,0,0,0]);assert.equal(s.phase,"clear");
  const a=play(s,"C");assert.deepEqual(a.scores,[2,2,2,2]);assert.equal(a.winner,0);
  assert.ok(a.board.flat().every(p=>p===0));
});

test("Gruppenlinks erhalten den Spielleiter und dieselbe Prüfsumme über Computeraktionen",()=>{
  const c=args({count:4,cpu:2,target:3});
  const data=[2,"examplehost",3,c,["Jens","Mitspieler","",""],["1","2"],2];
  const a=R.restore(data),b=R.restore(structuredClone(data));
  assert.equal(a.hash,b.hash);assert.equal(a.state.turn,1);
  assert.equal(R.controller(a.state.c,data[6],3),2);
  assert.equal(R.controller(a.state.c,data[6],4),2);
  assert.equal(R.controller(a.state.c,data[6],1),1);
  assert.equal(R.restore([...data.slice(0,6),4]),null);
  assert.notEqual(a.hash,R.restore([...data.slice(0,6),1]).hash);
});

test("Dreierlinks aus der früheren Spielansicht bleiben lesbar",()=>{
  const old=[1,"testdata1234",1,["2d",4,3,"off",90,false,300,false,"mint"],["A","B","C"],["1","2","3"]];
  const s=R.restore(old);
  assert.equal(s.state.turn,1);assert.equal(s.state.c.count,3);
  assert.equal(s.hash,require("./three-rules.js").restore(old).hash);
});
