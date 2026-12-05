"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const R=require("./fourme-rules.js");
const P=require("./vier-online-protocol.js");
const {webcrypto}=require("node:crypto");
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const args=(kind="2d",manual=false,count=2,cpu=0)=>[kind,4,count===2?4:3,"off",180,false,0,manual,"mint",count,cpu,3];
const session={gameId:"8202517650",joinKey:"a".repeat(64),token:"b".repeat(64)};
const mk=(kind,manual,count,cpu)=>R.restore(P.initialFrame(session.gameId,P.options(args(kind,manual,count,cpu),1)));
test("Einladungen nehmen Regeln, Beitrittschlüssel und separaten Profilschlüssel mit, aber keine persönlichen Tokens oder Profile",()=>{
  const rules=P.options(args("cube",false,4,1),2),roomKey=P.newRoomKey();
  const link=P.link(session,rules,roomKey);
  const u=new URL(link);
  assert.deepEqual(P.parse(u.hash),{gameId:session.gameId,joinKey:session.joinKey,rules,roomKey});
  assert.deepEqual(P.scan(link),P.parse(u.hash));
  assert.equal(P.scan(link.replace("4m3projects.github.io","other.invalid")),null);
  assert.equal(P.scan(link.replace("spiel.html","index.html")),null);
  assert.equal(P.parse(u.hash+"!"),null);
  assert.equal(P.parse(u.hash.replace("vier-online","partie4")),null);
  assert.ok(!link.includes(session.token));
  const frame=P.initialFrame(session.gameId,rules);
  assert.deepEqual(frame[4],["","","",""]);
  assert.equal(R.restore(frame).state.turn,2);
});
test("Online-Start verlangt zwei menschliche Plätze; vorzeitiger Start behält Computer und gültige Regeln",()=>{
  assert.equal(P.options(args("2d",false,3,2),1),null);
  const rules=P.options(args("cube",false,4,1),1);
  assert.equal(rules.humans,3);
  assert.equal(P.changeCount(rules,1),null);
  assert.equal(P.changeCount(rules,4),null);
  assert.deepEqual(P.changeCount(rules,2),P.options(args("cube",false,3,1),1));
});
test("2D- und 3D-Zugnachrichten binden Platz, Aktion und Position",()=>{
  for(const [kind,action] of [["2d","4"],["cube","A1"]]){
    const {state,hash}=mk(kind);
    const msg=P.actionMessage(state,hash,action);
    const validated=P.validateMove(msg,1,state,hash,null);
    assert.deepEqual(validated.next,R.step(state,action));
    assert.equal(P.validateMove(msg,2,state,hash,null),null);
    assert.equal(P.validateMove(msg,1,validated.next,validated.hash,null),null);
    assert.equal(P.validateMove(msg+"0",1,state,hash,null),null);
    assert.equal(P.validateMove(msg.toLowerCase(),1,state,hash,null),null);
  }
  const pos=R.create(args("2d",false,3,1),3),code=P.actionMessage(pos,10,"4");
  assert.ok(P.validateMove(code,1,pos,10,null));
  assert.equal(P.validateMove(code,2,pos,10,null),null);
});
test("Die vorherige Rolle schließt bei manueller Siegansage ihren Zug zuerst ab",()=>{
  let {state,hash}=mk("2d",true);
  ({next:state,hash}=P.validateMove(P.actionMessage(state,hash,"1"),1,state,hash,null));
  assert.equal(state.turn,2);
  assert.ok(P.claimWindow(state,null));
  const code=P.actionMessage(state,hash,"2");
  assert.equal(P.validateMove(code,2,state,hash,null),null);
  assert.ok(P.validateMove(code,2,state,hash,state.actions));
  assert.equal(P.validateMove(P.actionMessage(state,hash,"W"),1,state,hash,state.actions),null);
});
test("Game4M3-Profil enthält verschlüsselt nur Namen/Figur und ist an Partie und Spielerplatz gebunden",async()=>{
  const key=P.newRoomKey(),profile={name:"Jens",figure:"jens",email:"not-shared@example.com"};
  const wire=await P.sealProfile(key,session.gameId,1,profile);
  assert.match(wire,/^V4P1:/);
  assert.doesNotMatch(wire,/Jens|example/);
  assert.deepEqual(await P.openProfile(key,session.gameId,1,wire),{name:"Jens",figure:"jens"});
  assert.equal(await P.openProfile(key,session.gameId,2,wire),null);
  assert.equal(await P.openProfile(key,"8202517651",1,wire),null);
  assert.equal(await P.openProfile(P.newRoomKey(),session.gameId,1,wire),null);
});
