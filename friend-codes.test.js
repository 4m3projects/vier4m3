"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {parse,positionKey}=require("./friend-codes.js");
const board=require("./rules.js");
const cube=require("./cube-rules.js");
const share=require("./share-state.js");

test("Kurzcodes, kopierte Codes und ungültige Eingaben",()=>{
  assert.deepEqual(parse("  a1 "),{action:"A1",check:null});
  assert.deepEqual(parse(" 4-a000000 "),{action:"4",check:"A000000"});
  assert.deepEqual(parse("L"),{action:"L",check:null});
  for(const s of ["", "8","1 2","H1","A8","4-22","a1-abc123!","<a>"])assert.equal(parse(s),null);
});

test("Die Positionsprüfung ist nach einem Partielink für 2D und 3D gleich",()=>{
  for(const [kind,state] of [
    ["2d",board.prepare(board.create(),3).settled],
    ["cube",cube.prepare(cube.create(),{type:"drop",x:0,z:0}).settled]
  ]){
    const imported=share.decode(share.encode({kind,state,settings:{palette:"mint",starter:1}}));
    assert.equal(positionKey(kind,state), positionKey(kind,imported.state));
    for(const delta of [{turn:1},{variant:"other"},{target:3}])
      assert.notEqual(positionKey(kind,state),positionKey(kind,{...state,...delta}));
    assert.notEqual(positionKey(kind,state),positionKey(kind,state,"cut"));
  }
});

test("Falscher Ausgangsspielstand und falsches Spiel ergeben andere Kennungen",()=>{
  const state=board.create();
  const next=board.prepare(state,3).settled;
  assert.notEqual(positionKey("2d",state),positionKey("2d",next));
  const other=board.prepare(state,2).settled;
  assert.notEqual(positionKey("2d",other),positionKey("2d",next));
  assert.notEqual(positionKey("2d",state),positionKey("cube",state));
});

test("Einladungen weisen den angegebenen Sitz zu, nicht den nächsten Zug",()=>{
  const {incomingRole}=require("./friend-codes.js");
  assert.equal(incomingRole("?play=friend&seat=2",1),2);
  assert.equal(incomingRole("?play=friend&seat=1",2),1);
  assert.equal(incomingRole("?play=friend",2),2);
  assert.equal(incomingRole("?seat=2",1),0);
});

test("Räum- und Kippbestätigung gehören dem begonnenen Zug, Ansagen dem letzten Spieler",()=>{
  const {actionPlayer}=require("./friend-codes.js");
  const ready={state:{turn:2,actor:1}};
  assert.equal(actionPlayer(ready,"4"),2);
  assert.equal(actionPlayer(ready,"W"),1);
  assert.equal(actionPlayer(ready,"X"),1);
  assert.equal(actionPlayer({...ready,phasePlayer:1},"C"),1);
  assert.equal(actionPlayer({...ready,phasePlayer:1},"R"),1);
});

test("Prüfkennung aktueller Einladungen bindet Position, Aktion, Spieler und Partie",()=>{
  const {matchKey}=require("./friend-codes.js");
  const base=matchKey("ABC","4",1,"partieeins");
  assert.notEqual(base,matchKey("ABC","3",1,"partieeins"));
  assert.notEqual(base,matchKey("ABC","4",2,"partieeins"));
  assert.notEqual(base,matchKey("ABC","4",1,"partiezwei"));
  assert.notEqual(base,matchKey("ZZZ","4",1,"partieeins"));
});

test("Revanche-kennung ist auf beiden Geräten deterministisch und trennt aufeinanderfolgende Partien",()=>{
  const {replayKey}=require("./friend-codes.js");
  const next=replayKey("ABC","vorher");
  assert.match(next,/^[a-z0-9]{8,24}$/);
  assert.equal(next,replayKey("ABC","vorher"));
  assert.notEqual(next,replayKey("ABC",next));
  assert.notEqual(next,replayKey("XYZ","vorher"));
});
