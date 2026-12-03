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
