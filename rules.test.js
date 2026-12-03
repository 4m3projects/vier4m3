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
