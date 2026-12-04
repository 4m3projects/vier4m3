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
