"use strict";
const assert=require("node:assert/strict"),test=require("node:test");
const R=require("./fourme-rules.js"),P=require("./vier-spectator-projection.js"),S=require("./game4m3-spectator.js");

const flat=["2d",4,4,"off",90,false,0,false,"mint",2,0,3];
const cube=["cube",7,3,"optional",90,true,300,false,"sun",4,0,3];
test("Vier4m3 projects only board, seat numbers, phase and permitted result",()=>{
  let state={...R.create(flat,1),privateName:"Private Name",profile:{name:"Private Name"},watchKey:"forbidden"};
  for(const a of ["1","2","1","2","1","2","1"])state=R.step(state,a);
  const projection=P.make(state);
  assert.equal(projection.kind,"2d");assert.equal(projection.winner,1);
  assert.equal(projection.result,"line");assert.equal(projection.phase,"done");assert.equal(projection.turn,0);
  assert.equal(projection.wins.length,4);assert(!JSON.stringify(projection).includes("Private"));
  assert.equal(P.valid({...projection, profile:"forbidden"}),false);
  assert.equal(P.valid({...projection,wins:[-1]}),false);
});
test("3D projection keeps all maximum-size cube layers and reveals no settings/history",()=>{
  let state=R.create(cube,1);
  state=R.step(state,"B2");
  const projection=P.make(state);
  assert.equal(projection.width,7);assert.equal(projection.cells.length,343);
  assert.equal(projection.cells[50],1);assert.equal(projection.turn,2);
  assert.equal(projection.scores.length,4);assert.equal(projection.palette,"sun");
  assert.equal(P.valid({...projection,slots:1}),false);
  assert.equal(P.valid({...projection,cells:projection.cells.slice(1)}),false);
  assert.equal(P.valid({...projection,cells:[5,...projection.cells.slice(1)]}),false);
});
test("viewer receives independently encrypted snapshot, ignores raw relay and only reads",async()=>{
  const game="vier",gameId="1234567890",token="a".repeat(64),watchKey="b".repeat(64),secret=S.newKey();
  const projection=P.make(R.step(R.create(cube,1),"B2"));
  let snapshot;const calls=[];
  const fetchImpl=async(url,options)=>{
    const q=JSON.parse(options.body);calls.push(q.action);
    if(q.action==="snapshot"){
      assert.equal(options.headers["X-Game4M3-Token"],token);
      assert.match(q.data,/^G4W1:[A-Za-z0-9_-]+$/);assert(!q.data.includes(secret));assert(!q.data.includes(watchKey));
      snapshot={through:q.through,data:q.data};
      return Response.json({through:q.through});
    }
    assert.equal(q.watchKey,watchKey);assert.equal(options.headers["X-Game4M3-Token"],undefined);
    assert.deepEqual(Object.keys(q).sort(),["action","after","gameId","watchKey"]);
    return Response.json({gameId,ready:true,players:4,joined:4,spectator:true,snapshot,messages:[{id:2,from:1,data:"V4M1:B2-SYNTHET"}],next:2,behind:false});
  };
  await S.host({game,gameId,token,secret,fetchImpl}).publish(2,projection);
  const viewer=S.viewer({game,gameId,watchKey,secret,fetchImpl,validate:P.valid});
  assert.deepEqual((await viewer.read()).snapshot,projection);
  assert.deepEqual(calls,["snapshot","watch"]);
  assert.equal((await viewer.read()).updated,false);
  await assert.rejects(S.viewer({game,gameId,watchKey,secret:S.newKey(),fetchImpl,validate:P.valid}).read(),
    {code:"spectator_invalid_payload"});
});
