"use strict";

// Pages and workers load the same shared files with a cache-busting "?v=".
// Different numbers for one file let a browser keep an older cached copy for
// one page while another page already uses the new rules.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const sources = fs.readdirSync(root).filter(file => /\.(html|js)$/.test(file) && file !== "qr-reader.js");

test("Jede gemeinsam genutzte Datei hat überall dieselbe Cache-Version", () => {
  const versions = new Map();
  for (const source of sources) {
    const text = fs.readFileSync(path.join(root, source), "utf8");
    for (const [, file, version] of text.matchAll(/([a-z0-9-]+\.(?:js|css|json))\?v=(\d+)/g)) {
      if (!versions.has(file)) versions.set(file, new Map());
      const seen = versions.get(file);
      seen.set(version, [...(seen.get(version) ?? []), source]);
    }
  }
  assert.ok(versions.size > 10, "Versionsangaben gefunden");
  const conflicts = [...versions].filter(([, seen]) => seen.size > 1)
    .map(([file, seen]) => file + ": " + [...seen].map(([v, where]) => "v=" + v + " in " + where.join(", ")).join(" / "));
  assert.deepEqual(conflicts, []);
});

test("Alle referenzierten Skripte und Stylesheets existieren", () => {
  for (const source of sources.filter(file => file.endsWith(".html"))) {
    const text = fs.readFileSync(path.join(root, source), "utf8");
    for (const [, file] of text.matchAll(/(?:src|href)="(?:\.\/)?([a-z0-9-]+\.(?:js|css))(?:\?[^"]*)?"/g)) {
      assert.ok(fs.existsSync(path.join(root, file)), source + " verweist auf fehlende Datei " + file);
    }
  }
});

test("Vier4m3 bündelt die gemeinsamen Werkzeuge in der 4M3-Reihenfolge",()=>{
  const shell=fs.readFileSync(path.join(root,"spiel.html"),"utf8");
  const dock=shell.match(/<nav id="fourme-dock"[^]*?<\/nav>/)?.[0];
  const head=shell.match(/<nav id="fourme-focus-head"[^]*?<\/nav>/)?.[0];
  assert.ok(dock&&head);
  function ordered(markup,keys){
    const positions=keys.map(key=>markup.indexOf(key));
    assert.ok(positions.every((p,i)=>p>=0&&(i===0||p>positions[i-1])),JSON.stringify(keys));
  }
  ordered(dock,['id="fourme-home"','data-open="three-settings"','data-open="three-download"',
    'id="fourme-fullscreen"','id="fourme-dock-scan"','id="fourme-share-page"']);
  ordered(head,['id="three-end"','id="fourme-history"','id="fourme-fullscreen-exit"','data-open="three-help"']);
  assert.match(shell,/<button[^>]+id="fourme-share-qr-button"[^>]+aria-controls="fourme-share-qr"/);
  assert.match(shell,/<button[^>]+id="fourme-join-qr"/);
});

test("Vier4m3 hält den 2D-Kameraausschnitt beim Zoomen und Schieben begrenzt",()=>{
  const {fitPan,zoomToward}=require("../fourme-flat-camera.js");
  assert.deepEqual(fitPan(1,600,500,-30,70),{x:0,y:0,limitX:0,limitY:0});
  assert.deepEqual(fitPan(1.5,600,500,-300,900),{x:-150,y:125,limitX:150,limitY:125});
  const initial={zoom:1,x:0,y:0},anchor={x:100,y:-60};
  assert.deepEqual(zoomToward(initial,1.5,anchor),{zoom:1.5,x:-50,y:30});
  assert.deepEqual(zoomToward(initial,1.5,anchor,{x:120,y:-42}),{zoom:1.5,x:-30,y:48});
  assert.equal(zoomToward(initial,.5).zoom,1);
  assert.equal(zoomToward(initial,3).zoom,2.2);
  const offline=require("./build-offline.cjs").buildFourMeOffline();
  assert.match(offline,/root\.VierBoardCamera=api/);
  assert.match(offline,/id="fourme-flat-viewport"/);
});
