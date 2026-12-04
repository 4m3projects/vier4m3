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

test("Computer auf Stufe 5 verteidigen früh, auch wenn erst der übernächste Spieler droht",()=>{
  const s=play(R.create(args({count:3,cpu:2,target:3,level:5})),..."6513776");
  assert.equal(s.turn,2);
  // Spieler 1 hat zwei benachbarte Steine. Ohne Block wäre Spalte 6 spielbar.
  const ignored=R.step(s,"4");
  assert.equal(R.step({...ignored,turn:1},"6").winner,1);
  assert.equal(R.chooseComputer(s,()=>.5),"6");
  const next=R.step(s,"6");
  assert.equal(next.turn,3);
  assert.ok(R.actions(next).includes(R.chooseComputer(next,()=>.5)));
});

test("Starker Computer blockiert im Würfel auch am Rand, statt die Mitte zu bevorzugen",()=>{
  const s=play(R.create(args({kind:"cube",count:3,cpu:2,target:3,level:5})),
    "C2","C3","B4","C3","C1","D1","B3","B1");
  assert.equal(s.turn,3);
  assert.equal(R.step(R.step(s,"B2"),"A4").winner,1);
  assert.equal(R.chooseComputer(s,()=>.5),"A4");
});

test("Der Computer sieht eigene Gewinne und gefährliche Kippantworten nach einem Pflichtkippen",()=>{
  const s=play(R.create(args({kind:"cube",count:3,cpu:2,target:3,level:5,rotation:"required",clear:true})),
    "C2","R","C4","R","C4","L","B3","B","A4","L");
  function outcomes(after){
    if(after.phase==="drop"||after.phase==="done")return [after];
    return R.actions(after).flatMap(a=>outcomes(R.step(after,a)));
  }
  function allowsImmediateWin(move){
    return outcomes(R.step(s,move)).every(after=>after.winner===1||(
      after.turn===1&&R.actions(after).some(a=>outcomes(R.step(after,a)).some(w=>w.winner===1))
    ));
  }
  assert.equal(s.turn,3);
  assert.ok(allowsImmediateWin("D2"));
  assert.equal(allowsImmediateWin(R.chooseComputer(s,()=>.5)),false);
  const win=play(R.create(args({kind:"cube",count:4,cpu:3,target:3,level:5}),4),"A1","D1","D2","D3","A1","D1","D2","D3");
  assert.equal(win.turn,4);
  assert.equal(R.chooseComputer(win,()=>.5),"A1");
  assert.equal(R.step(win,"A1").winner,4);
});

test("Starker Computer spielt in Brett und Würfel auf den Punktsieg nach dem Räumen",()=>{
  for(const [kind,moves] of [["2d",[..."1754647556724"]],["cube",["B2","B1","B3","A2","A2","A2","B1","C2","B2","B1","A3","A1","C1"]]]){
    const s=play(R.create(args({kind,size:3,count:3,cpu:2,target:3,level:5,clear:true,goal:3})),...moves);
    const move=R.chooseComputer(s,()=>.5);
    const pending=R.step(s,move);
    assert.equal(pending.phase,"clear",kind);
    assert.equal(R.chooseComputer(pending,()=>.5),"C",kind);
    const end=R.step(pending,"C");
    assert.equal(end.wonBy,"points",kind);
    assert.equal(end.winner,s.turn,kind);
  }
});

test("Schwierigkeit mischt in Varianten zufällige und starke Züge; Stufe 5 verzichtet darauf",()=>{
  const start=(level)=>play(R.create(args({count:3,cpu:2,target:3,level})),..."6513776");
  const randomExpected=R.actions(start(1)).at(-1);
  assert.notEqual(randomExpected,"6");
  assert.equal(R.chooseComputer(start(1),()=>.999),randomExpected);
  for(const level of [2,3,4]){
    assert.equal(R.chooseComputer(start(level),()=>.999),randomExpected);
    assert.equal(R.chooseComputer(start(level),()=>0),"6");
  }
  assert.equal(R.chooseComputer(start(5),()=>.999),"6");
});

test("Klassisches 2D-Vier-gewinnt mit zwei Spielern verwendet weiter den ursprünglichen Solver",()=>{
  const flat=require("./rules.js");
  const s=play(R.create(args({cpu:1,level:5})),..."4453");
  const p=R.step(s,"2");
  assert.equal(R.chooseComputer(p,()=>.999),String(flat.deepComputer({...p,moves:p.actions,variant:"classic"},9)+1));
});

test("Zwei Computer auf Stufe 5 lassen den ersten Spieler nicht ungestört am Rand stapeln",()=>{
  for(const kind of ["2d","cube"]){
    let s=R.create(args({kind,count:3,cpu:2,target:3,level:5}));
    for(let i=0;i<30&&s.phase!=="done";i++){
      const move=s.turn===1?R.actions(s)[0]:R.chooseComputer(s,()=>{throw new Error("Stufe 5 ist nicht zufällig");});
      s=play(s,move);
    }
    assert.equal(s.phase,"done",kind);
    assert.ok(s.winner===2||s.winner===3,kind);
  }
});

test("Zufällige Partien in allen Regelkombinationen bleiben spielbar und enden",()=>{
  let seed=99;
  const random=()=>((seed=Math.imul(seed^(seed>>>15),2654435761)+12345|0)>>>0)/4294967296;
  for(const kind of ["2d","cube"])for(const count of [2,3,4])for(const rotation of ["off","optional","required"])
  for(const angle of [90,180])for(const clear of [false,true])for(const manual of [false,true]){
    const size=4,target=R.targets(kind,count,size)[0];
    let s=R.create(args({kind,size,target,rotation,angle,clear,goal:clear?40:0,manual,count}),1);
    for(let i=0;i<1500&&s.phase!=="done";i++){
      const choices=R.actions(s);
      assert.ok(choices.length,`Keine Aktion in Phase ${s.phase}`);
      const action=manual&&R.mayClaim(s)&&random()<.3&&R.step(s,"W")?"W":choices[Math.floor(random()*choices.length)];
      const next=R.step(s,action);
      assert.ok(next,`Angebotene Aktion ${action} wurde abgelehnt`);
      s=next;
    }
    assert.equal(s.phase,"done",JSON.stringify({kind,count,rotation,angle,clear,manual}));
  }
});

test("Neue Partien übernehmen 26 Zeichen aus den gemeinsamen Namensvorgaben",()=>{
  const data=[2,"examplehost",1,args(),["a".repeat(26),"B"],[],0];
  assert.ok(R.restore(data));
  assert.equal(R.restore([...data.slice(0,4),["a".repeat(27),"B"],[],0]),null);
});
