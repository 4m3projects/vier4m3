"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const path = require("node:path");
const fs = require("node:fs");
const { buildOffline, canonicalUrl, buildCubeOffline, cubeCanonicalUrl } = require("./build-offline.cjs");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const rules = require("../rules.js");

test("ein HTML-Dokument ohne nachzuladende Spielressourcen", () => {
  const html = buildOffline();
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /<style>/i);
  assert.doesNotMatch(html, /<script[^>]+src=|rel="stylesheet"/i);
  assert.match(html, /href="https:\/\/4m3projects\.github\.io\/infos\/projekte\/spiele\/"/);
  assert.match(html, /href="https:\/\/4m3projects\.github\.io\/infos\/projekte\/hilfe\/"/);
  assert.ok(html.indexOf("globalThis.VierOffline") < html.indexOf("</head>"));
  assert.ok(html.indexOf("const VierRules", html.indexOf("</head>")) < html.indexOf("</body>"));
  // A raw HTML closing sequence in help text must not end the script element.
  const hostile = buildOffline(file => file === "docs/help/topics.json" ? '{"text":"</script><img src=x>"}' : read(file));
  assert.doesNotMatch(hostile, /<img src=x>/i);
  assert.match(hostile, /\\u003c\/script>/i);
});

test("eingebettete Hilfe und CPU arbeiten ohne importScripts oder Netzwerk", () => {
  const html = buildOffline();
  const bootstrap = html.match(/<script>\n(globalThis\.VierOffline = .*?;)\n<\/script>/s);
  assert.ok(bootstrap);
  const { VierOffline: config } = vm.runInNewContext(bootstrap[1] + "\nglobalThis");
  assert.equal(config.canonicalUrl, canonicalUrl);
  assert.deepEqual(JSON.parse(JSON.stringify(config.help)), JSON.parse(read("docs/help/topics.json")));
  assert.deepEqual(JSON.parse(JSON.stringify(config.helpEn)), JSON.parse(read("docs/help/topics-en.json")));
  for (const [variant, flags] of [["classic",{}],["rotate",{}],["rotate",{angle:90,rotationPolicy:"optional"}],["classic",{clearRows:true}]]) {
    const replies = [];
    const scope = {
      performance: { now: () => { tick += 4; return tick; } },
      self: { postMessage: value => replies.push(value) },
    };
    let tick = 0;
    vm.runInNewContext(config.workerSource, scope);
    const state = rules.create(undefined, variant, flags.clearRows === true, flags);
    scope.self.onmessage({ data: state });
    const final = replies.at(-1);
    assert.ok(final?.done);
    if (final.action) assert.ok(rules.actions(state).some(action => JSON.stringify(action) === JSON.stringify(final.action)));
    else assert.ok(rules.landing(state, final.col) >= 0, "legaler CPU-Zug fehlt");
  }
});


test("Würfel steckt samt beiden Styles, Hilfe und Navigation in einer Offline-Datei", () => {
  const html = buildCubeOffline();
  assert.match(html, /<!doctype html>/i);
  assert.equal((html.match(/<style>/gi) || []).length, 2);
  assert.doesNotMatch(html, /<script[^>]+src=|rel="stylesheet"/i);
  assert.match(html, /<dialog\b[^>]*id="cube-help"/);
  assert.match(html, /href="https:\/\/4m3projects\.github\.io\/vier4m3\/">2D-[^<]+/);
  assert.match(html, /href="#" aria-current="page">3D-Würfel/);
  assert.match(buildOffline(file => file === "index.html"
    ? read(file).replace("</body>", '<a href="./wuerfel.html">3D-Würfel</a></body>')
    : read(file)), /href="https:\/\/4m3projects\.github\.io\/vier4m3\/wuerfel\.html">3D-Würfel/);
  const bootstrap = html.match(/<script>\n(globalThis\.VierOffline = .*?;)\n<\/script>/s);
  assert.ok(bootstrap);
  const { VierOffline: config } = vm.runInNewContext(bootstrap[1] + "\nglobalThis");
  assert.equal(config.canonicalUrl, cubeCanonicalUrl);
  assert.doesNotMatch(config.workerSource, /\bimportScripts\s*\(/);
  // A new runtime import would be unavailable in the downloaded HTML.
  assert.throws(() => buildCubeOffline(file => file === "cube-computer.js"
    ? read(file) + "\nimportScripts('unbekannt.js');" : read(file)), /nicht eingebetteten Import/);
});


test("Würfel-CPU im eingebetteten Worker macht einen legalen Zug in beiden Varianten", () => {
  const script = buildCubeOffline().match(/<script>\n(globalThis\.VierOffline = .*?;)\n<\/script>/s);
  const { VierOffline: config } = vm.runInNewContext(script[1] + "\nglobalThis");
  for (const variant of ["classic", "tilt"]) {
    let ms = 0;
    const replies = [];
    const scope = {
      WorkerGlobalScope: { [Symbol.hasInstance]: () => true },
      performance: { now: () => { ms += 16; return ms; } },
      postMessage: value => replies.push(value),
    };
    vm.runInNewContext(config.workerSource, scope);
    assert.equal(typeof scope.onmessage, "function");
    const state = scope.VierCube.create({ size: 4, target: 4, variant });
    scope.onmessage({ data: { state, level: 5, id: "cube-test" } });
    assert.equal(replies[0]?.id, "cube-test");
    assert.ok(scope.VierCube.legalActions(state).some(action => JSON.stringify(action) === JSON.stringify(replies[0].action)));
  }
});

test("Spielton und Lautstärkeregler sind in beide Offline-Versionen eingebaut", () => {
  for (const html of [buildOffline(), buildCubeOffline()]) {
    assert.doesNotMatch(html.match(/<header[\s\S]*?<\/header>/)[0], /id="sound-toggle"/);
    assert.match(html, /<dialog id="(?:settings-dialog|cube-settings)"[\s\S]*?<fieldset id="sound-control"[\s\S]*?id="sound-toggle"/);
    assert.match(html, /id="sound-volume" type="range"/);
    assert.ok(html.includes('globalThis.VierSound = {drop}'));
    assert.ok(html.indexOf('globalThis.VierSound = {drop}') < html.indexOf('globalThis.VierSound?.drop()'));
  }
});

test("Jeder Offline-Dialog hat einen benannten Kopf mit X und einen separaten Inhalt", () => {
  for (const html of [buildOffline(), buildCubeOffline()]) {
    const dialogs = [...html.matchAll(/<dialog([^>]*)>([\s\S]*?)<\/dialog>/g)];
    assert.equal(dialogs.length, 4);
    for (const [, attributes, body] of dialogs) {
      assert.match(attributes, /aria-labelledby="/);
      assert.match(body, /<div class="dialog-head">[\s\S]*?<form method="dialog">[\s\S]*?<button[^>]+aria-label="Schließen"[^>]*>×<\/button>/);
      assert.match(body, /<div class="dialog-body">/);
    }
  }
});

test("Dreierspiel hat einen eingebetteten Aufbau ohne benötigte Netzressourcen",()=>{
  const {buildThreeOffline}=require("./build-offline.cjs");
  const html=buildThreeOffline();
  assert.match(html,/id="three-setup"/);
  assert.match(html,/id="three-cube"/);
  assert.match(html,/root\.VierThree=api/);
  assert.match(html,/class="game-view-switch"/);
  assert.doesNotMatch(html,/<script[^>]+src=|rel="stylesheet"/i);
});

test("4 for Me enthält die einheitliche Einrichtung sowie Brett, Würfel und Computer ohne nachzuladende Quellen",()=>{
  const {buildFourMeOffline}=require("./build-offline.cjs");
  const html=buildFourMeOffline();
  assert.match(html,/id="fourme-count"/);
  assert.match(html,/id="fourme-cpu"/);
  assert.match(html,/id="fourme-2d"/);
  assert.match(html,/id="fourme-3d"/);
  assert.doesNotMatch(html,/id="fourme-online-|data-online-only|api\.game4m3\.net|Game4M3Relay/);
  assert.match(html,/id="three-cube"/);
  assert.doesNotMatch(html,/<script[^>]+src=|rel="stylesheet"/i);
});

test("Vier4m3 berechnet Computerzüge im eingebetteten Worker ohne Netzimport",()=>{
  const {buildFourMeOffline}=require("./build-offline.cjs");
  const bootstrap=buildFourMeOffline().match(/<script>\n(globalThis\.VierOffline = .*?;)\n<\/script>/s);
  const scope={postMessage:action=>{scope.action=action;}};
  vm.createContext(scope);
  const {VierOffline}=vm.runInContext(bootstrap[1]+"\nglobalThis",scope);
  assert.doesNotMatch(VierOffline.fourMeWorkerSource,/importScripts\(/);
  scope.self=scope;
  vm.runInContext(VierOffline.fourMeWorkerSource,scope);
  for(const kind of ["2d","cube"]){
    const R=scope.VierFourMe;
    const state=R.create([kind,4,3,"off",90,false,0,false,"mint",3,2,5],2);
    scope.onmessage({data:state});
    assert.ok(R.actions(state).includes(scope.action));
  }
});
