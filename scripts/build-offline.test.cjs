"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const path = require("node:path");
const fs = require("node:fs");
const { buildOffline, canonicalUrl } = require("./build-offline.cjs");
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
