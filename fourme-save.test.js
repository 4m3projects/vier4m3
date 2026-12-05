"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const R=require("./fourme-rules.js");
const saves=require("./fourme-save.js");
const args=["2d",4,4,"off",90,false,0,false,"mint",2,0,3];
const snap=(moves=[],host=0,seat=0)=>({version:1,revision:33,frame:[2,"abcdefgh1234",1,args,["A","B"],moves,host],seat,redo:[],pending:[],sent:[],offered:[],showingSent:false});
test("Archiv und Sicherung rekonstruieren einen Spielstand, ohne zusätzliche Felder zu speichern",()=>{
 const value=snap(["1","2"]);value.token="must not survive";
 const validated=saves.validate(value);
 assert.equal(validated.resumed.rebuilt.state.turn,1);
 assert.equal(validated.finished,false);
 assert.equal("token" in validated.snapshot,false);
 assert.equal(saves.validate({...value,frame:[...value.frame.slice(0,5),["C"],0]}),null);
 assert.equal(saves.validate({...value,redo:["W"]}),null);
 assert.equal(saves.openLink("../../foo"),null);
 assert.equal(saves.openLink("kopie-123"),"/vier4m3/spiel.html?saved=kopie-123");
});
test("Siege und vorliegende Zugcodes werden beim Wiederaufbau erkannt",()=>{
 const done=snap(["1","2","1","2","1","2","1"]);
 assert.equal(saves.validate(done).finished,true);
 const remote=snap(["1"],1,1);
 const first=remote.frame.slice();first[5]=[];
 const initial=R.restore(first);
 remote.pending=["1-"+R.key(initial.hash,initial.state,"1")];
 assert.equal(saves.validate(remote).resumed.burst[0].code,remote.pending[0]);
 assert.equal(saves.validate({...remote,pending:["1-0000000"]}),null);
});
test("Unterschiedliche Computerstärken sind optional und werden am richtigen Platz verwendet",()=>{
 const many=["2d",4,3,"off",90,false,0,false,"mint",3,2,1];
 assert.equal(R.create(many,2).c.cpuLevels,undefined);
 assert.ok(R.restore([2,"abcdefgh1234",1,many,["A","",""],[],0]));
 const mixed=[...many,[1,5]];
 assert.deepEqual(R.create(mixed,3).c.cpuLevels,[1,5]);
 const weak=R.create(mixed,2);
 assert.equal(R.chooseComputer(weak,()=>0),R.actions(weak)[0]);
 assert.equal(R.create([...many,[1,6]],3),null);
 assert.equal(R.create([...many,[5,1]],3),null);
});
