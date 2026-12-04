"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const Codec = require("./share-state.js");
const Board = require("./rules.js");
const Cube = require("./cube-rules.js");

const prefix = "#partie=";
const settings = { palette: "sun", starter: 2 };
const success = (kind, state) => {
  const hash = Codec.encode({ kind, state, settings });
  assert.match(hash, /^#partie=[A-Za-z0-9_-]+$/);
  const position = Codec.decode(hash);
  assert.ok(position);
  assert.equal(position.kind, kind);
  assert.deepEqual(position.settings, settings);
  assert.equal(Codec.encode(position), hash);
  const sort = points => points.map(p => Array.isArray(p) ? p.join(",") : [p.x,p.y,p.z].join(",")).sort();
  assert.deepEqual(sort(position.state.winning), sort(state.winning));
  assert.deepEqual({...position.state,winning:[]}, {...state,winning:[]});
  assert.ok(("https://4m3projects.github.io/vier4m3/wuerfel.html" + hash).length < 2000);
  return { hash, state: position.state };
};
const unbox = hash => JSON.parse(Buffer.from(hash.slice(prefix.length), "base64url").toString("utf8"));
const wire = value => prefix + Buffer.from(JSON.stringify(value)).toString("base64url");
const drop = (x,z) => ({type:"drop",x,z});
const tilt = direction => ({type:"tilt",direction});

test("2D: Teilbare Einstellungen, Vierteldrehung und nächster legaler Zug", () => {
  let s = Board.create({rows:6,columns:7,target:5}, "rotate", true, {angle:90,rotationPolicy:"optional",goal:300,startingPlayer:2,manualVictory:true});
  s = Board.prepareAction(s, {type:"drop",col:3}).settled;
  s = Board.prepareAction(s, {type:"rotate",direction:-90}).settled;
  s = {...s,actor:0};
  const restored = success("2d",s).state;
  assert.equal(restored.orientation,270);
  assert.deepEqual([restored.rows,restored.columns,restored.turn,restored.stones,restored.moves,restored.target],[7,6,2,1,2,5]);
  assert.deepEqual(Board.actions(restored), Board.actions(s));
  assert.equal(Board.claimVictory(restored,1),null);
  const next = Board.prepareAction(restored, {type:"drop",col:0}).settled;
  success("2d",next);
});

test("2D: gemischte Partien behalten Gewinn, Punkte und alle Dreh-Einstellungen", () => {
  let seed = 1153;
  const rand = () => { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed/2**32; };
  for (const variant of ["classic","rotate"]) for (const angle of [90,180]) {
    for (const rotationPolicy of ["optional","required"]) for (const clearRows of [false,true]) {
      let state = Board.create(undefined,variant,clearRows,{angle,rotationPolicy,goal:12});
      for (let i=0; i<70; i++) {
        success("2d",state);
        const actions = Board.actions(state);
        if (!actions.length) break;
        state = Board.prepareAction(state,actions[Math.floor(rand()*actions.length)]).settled;
      }
    }
  }
});

test("2D: angesagter Sieg bleibt auch ohne privaten Verlauf erhalten", () => {
  let s = Board.create(undefined,"classic",false,{manualVictory:true});
  for(const col of [0,6,1,6,2,6,3]) s=Board.prepareAction(s,{type:"drop",col}).settled;
  assert.equal(s.winner,0);
  const win=Board.claimVictory(s,1);
  assert.equal(success("2d",win).state.finishReason,"claim");
});

test("3D: Classic und Kippvariante auf dem größten Würfel übersetzen", () => {
  let state = Cube.create({size:7,target:5,variant:"tilt",starter:2,manualWin:true});
  assert.ok(success("cube",state).hash.length < 570);
  state = Cube.play(state,drop(0,0));
  state = Cube.play(state,tilt("back"));
  assert.deepEqual(success("cube",state).state.last,{type:"tilt",direction:"back",player:1});
  const restored = success("cube",{...state,last:null}).state;
  assert.notEqual(Cube.play(restored,drop(0,0)),restored);
  assert.equal(Cube.claim(restored,1),restored);
  assert.equal(restored.board.filter(Boolean).length,1);
  assert.equal(restored.turns,2);
  let classic=Cube.create({size:4});
  for(let i=0;i<3;i++){classic=Cube.play(classic,drop(i,0));classic=Cube.play(classic,drop(i,1));}
  classic=Cube.play(classic,drop(3,0));
  assert.equal(success("cube",classic).state.winner,1);
});

test("Unvollständige, manipulierbare und unverhältnismäßig große Eingaben fallen sicher zurück", () => {
  const base = success("cube",Cube.create({size:7})).hash;
  for (const hash of ["", "#anderes", "#partie=", "#partie=☃", base+"=", base+"&test=1", prefix+"A".repeat(1500),
    prefix+Buffer.from("Sehr ungültiges JSON").toString("base64url"), wire({v:1,__proto__:{polluted:true}}),
    wire([77,0,0,1,[]]), wire([1,1,3,1,[]]), wire([1,1,0,3,[]])]) {
    assert.equal(Codec.decode(hash),null);
  }
  for(const [index,value] of [[0,8],[1,999],[2,"network"],[5,-1],[7,1],[10,"0".repeat(342)],[10,"0".repeat(342)+"3"],
      [10,"0".repeat(7)+"1"+"0".repeat(335)],[11,"1".repeat(343)]]) {
    const data=unbox(base);
    data[4][index]=value;
    assert.equal(Codec.decode(wire(data)),null);
  }
  assert.equal(Codec.encode({kind:"cube",state:Cube.create(),settings:{palette:"evil"}}),null);
  const flattened = Codec.decode(base);
  assert.doesNotThrow(() => flattened.state.board.push(0));
  assert.equal(Codec.decode(base).state.board.length,343);
  assert.equal({}.polluted,undefined);
});

test("Browser-Klassikscript funktioniert portabel, ohne Dokument oder Netz", () => {
  const context = {btoa,atob};
  vm.runInNewContext(fs.readFileSync(require.resolve("./share-state.js"),"utf8"),context);
  assert.equal(typeof context.VierShareState.encode,"function");
  const input={kind:"2d",state:Board.create(),settings};
  assert.equal(context.VierShareState.encode(input),Codec.encode(input));
  assert.ok(context.VierShareState.hasSharedState(Codec.encode(input)));
});


test("Würfelsieg braucht eine echte Reihe und selbst der volle größte Würfel bleibt kurz", () => {
  const size=7, total=size**3;
  const full=Cube.create({size,target:5,manualWin:true});
  // Dense boundary fixture intended to exercise URL size and restorable marks.
  full.board.fill(1);
  full.turns=total;
  full.winner=1;
  full.winning = full.board.map((_, i) => ({x:i%size,y:Math.floor(i/size)%size,z:Math.floor(i/size**2)}));
  const result=success("cube",full);
  assert.ok(result.hash.length < 1100, "Größter Spielstand ist unnötig lang");
  const invalid=unbox(result.hash);
  invalid[4][11]=Array.from({length:total},(_,i)=>i%8===0?"1":"0").join("");
  assert.equal(Codec.decode(wire(invalid)),null);
});



test("Alte Würfel-Links öffnen sich mit den ursprünglichen Standardregeln", () => {
  const size=4, board="1"+"0".repeat(63);
  const old=wire([1,1,2,2,[size,4,0,1,2,1,0,0,0,1,board,""]]);
  const decoded=Codec.decode(old);
  assert.ok(decoded);
  assert.equal(decoded.kind,"cube");
  assert.deepEqual(decoded.settings,{palette:"mono",starter:2});
  assert.equal(decoded.state.board[0],1);
  assert.deepEqual(decoded.state.last,{type:"drop",x:0,y:0,z:0,player:1});
  assert.deepEqual(
    [decoded.state.clearPlanes,decoded.state.tiltAngle,decoded.state.tiltPolicy,decoded.state.stage,decoded.state.drawReason,decoded.state.actor],
    [false,90,"optional","settled",null,0]
  );
  assert.equal(unbox(Codec.encode(decoded))[0],2);
  assert.equal(unbox(success("2d",Board.create()).hash)[0],1);
});

test("Neue Kippregeln, geräumte Ebenen und keine Spielereignisse im Link", () => {
  const base=Cube.create({size:4,target:4,variant:"tilt",manualWin:true,clearPlanes:true,tiltAngle:180,tiltPolicy:"required"});
  const settled={...base,turn:2,turns:16,actor:1,last:null};
  const restored=success("cube",settled).state;
  assert.equal(restored.board.filter(Boolean).length,0);
  assert.deepEqual([restored.tiltAngle,restored.tiltPolicy,restored.clearPlanes],[180,"required",true]);
  for (const stage of ["dropped","tilted","cleared","pending","animated"]) {
    assert.equal(Codec.encode({kind:"cube",settings,state:{...settled,stage}}),null);
  }
  const withRequiredTiltComplete=Codec.decode(Codec.encode({kind:"cube",settings,state:{...settled,actor:0}}));
  assert.equal(withRequiredTiltComplete.state.actor,0);
  const optional={...settled,tiltPolicy:"optional",last:{type:"tilt",direction:"over",player:1}};
  assert.deepEqual(success("cube",optional).state.last,optional.last);
  for (const override of [{tiltAngle:45},{tiltPolicy:"always"},{actor:7},{clearPlanes:"yes"},{tiltAngle:90},{drawReason:"unknown"}]) {
    assert.equal(Codec.encode({kind:"cube",settings,state:{...optional,...override}}),null);
  }
  const fullBase={...base,turns:16,board:base.board.map((_,i)=>Math.floor(i/4)%4===0?(i%2)+1:0)};
  assert.equal(Codec.encode({kind:"cube",settings,state:fullBase}),null);
  const old=unbox(success("cube",optional).hash);
  for (const [index,value] of [[12,2],[13,-1],[14,"required"],[15,"1"],[16,2]]) {
    const data=structuredClone(old);
    data[4][index]=value;
    assert.equal(Codec.decode(wire(data)),null);
  }
});


// Small deterministic generator, so a failing random game can be replayed.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

test("Jeder in echten 2D-Partien erreichte fertige Stand lässt sich als Link teilen", () => {
  const random = seeded(42);
  for (const target of [3, 4, 5]) for (const variant of ["classic", "rotate"]) for (const angle of [90, 180])
  for (const rotationPolicy of ["required", "optional"]) for (const clearRows of [false, true]) for (const manualVictory of [false, true]) {
    let state = Board.create({ rows: 6, columns: 7, target }, variant, clearRows, { angle, rotationPolicy, goal: 40, manualVictory });
    for (let i = 0; i < 120 && !state.winner && !state.draws; i++) {
      const choices = Board.actions(state);
      state = Board.prepareAction(state, choices[Math.floor(random() * choices.length)]).settled;
      if (manualVictory && random() < .3) state = Board.claimVictory(state, state.actor) ?? state;
      // The UI ends an unclaimed full manual game first (actor 0) before sharing it.
      const shared = manualVictory && state.drawReason === "full" ? { ...state, actor: 0 } : state;
      const link = Codec.encode({ kind: "2d", state: shared, settings });
      assert.ok(link, `Kein Link für ${JSON.stringify({ target, variant, angle, rotationPolicy, clearRows, manualVictory, moves: state.moves })}`);
      assert.deepEqual(Codec.decode(link).state.board, shared.board);
    }
  }
});

test("Jeder in echten Würfelpartien erreichte fertige Stand lässt sich als Link teilen", () => {
  const random = seeded(7);
  for (const size of [3, 4]) for (const variant of ["classic", "tilt"]) for (const tiltAngle of [90, 180])
  for (const tiltPolicy of ["optional", "required"]) for (const clearPlanes of [false, true]) for (const manualWin of [false, true]) {
    let state = Cube.create({ size, target: 3, variant, tiltAngle, tiltPolicy, clearPlanes, manualWin });
    for (let i = 0; i < 100 && !state.winner && !state.draw; i++) {
      const choices = Cube.legalActions(state);
      if (!choices.length) break;
      state = Cube.prepare(state, choices[Math.floor(random() * choices.length)]).settled;
      if (manualWin && random() < .3) state = Cube.claim(state, state.actor);
      if (manualWin) state = Cube.finishBoard(state);
      const link = Codec.encode({ kind: "cube", state, settings });
      assert.ok(link, `Kein Link für ${JSON.stringify({ size, variant, tiltAngle, tiltPolicy, clearPlanes, manualWin, turns: state.turns })}`);
      assert.deepEqual(Codec.decode(link).state.board, state.board);
    }
  }
});
