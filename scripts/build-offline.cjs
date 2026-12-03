"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const canonicalUrl = "https://4m3projects.github.io/vier4m3/";
const outputName = "Vier4M3-offline.html";
const staticScripts = ["theme.js", "rules.js", "rotation.js", "game.js"];

function inlineSafe(source, tag) {
  // Avoid accidentally ending the HTML element inside script/style text.
  if (new RegExp("<\\/" + tag + "\\b", "i").test(source)) {
    throw new Error("Offline-Build: unerwartetes schließendes " + tag + "-Tag im Quelltext");
  }
  return source;
}

function jsonLiteral(value) {
  return JSON.stringify(value).replace(/[<\u2028\u2029]/g, c =>
    ({ "<": "\\u003c", "\u2028": "\\u2028", "\u2029": "\\u2029" })[c]
  );
}

function workerBody(read) {
  // These imports are replaced by the two inline sources, in dependency order.
  const source = read("computer.js")
    .replace(/^importScripts\(["']rules\.js(?:\?[^"']*)?["']\);[ \t]*$/m, "")
    .replace(/^[ \t]*if\s*\(\s*typeof VierRotation\s*===\s*["']undefined["']\s*\)\s*importScripts\(["']rotation\.js(?:\?[^"']*)?["']\);[ \t]*$/m, "");
  if (/\bimportScripts\s*\(/.test(source)) throw new Error("Offline-Worker enthält einen nicht eingebetteten Import");
  return [read("rules.js"), read("rotation.js"), source].join("\n;\n");
}

function buildOffline(read = file => fs.readFileSync(path.join(root, file), "utf8")) {
  const links = new Map([
    ["../", "https://4m3projects.github.io/"],
    ["../infos/projekte/spiele/", "https://4m3projects.github.io/infos/projekte/spiele/"],
    ["../infos/projekte/hilfe/", "https://4m3projects.github.io/infos/projekte/hilfe/"],
  ]);
  let html = read("index.html");
  const help = JSON.parse(read("docs/help/topics.json"));
  const config = { canonicalUrl, help, workerSource: workerBody(read) };
  const assets = [];
  let cssCount = 0;
  html = html.replace(/<link\s+rel="stylesheet"\s+href="style\.css(?:\?[^"]*)?"\s*>/g, () => {
    cssCount++;
    const css = read("style.css");
    if (/@import\b|\burl\(\s*(?!["\']?data:)/i.test(css)) throw new Error("Offline-CSS würde Ressourcen nachladen");
    return "<style>\n" + inlineSafe(css, "style") + "\n</style>";
  });
  const scripts = [];
  html = html.replace(/<script\s+(defer\s+)?src="([a-z]+\.js)(?:\?[^"]*)?"\s*><\/script>/g, (_, defer, file) => {
    assets.push(file);
    const script = "<script>\n" + inlineSafe(read(file), "script") + "\n</script>";
    if (!defer) return script;
    // Inline scripts cannot be deferred. Put them after the DOM, keeping order.
    scripts.push(script);
    return "";
  });
  if (cssCount !== 1 || assets.join(",") !== staticScripts.join(",") || scripts.length !== 3 ||
      !html.includes("</head>") || !html.includes("</body>")) {
    throw new Error("Offline-Build: Unerwartete CSS-/Skriptstruktur im Spiel-HTML");
  }
  const assignment = "<script>\nglobalThis.VierOffline = Object.freeze(" + jsonLiteral(config) + ");\n</script>";
  html = html.replace("</head>", () => assignment + "\n</head>")
    .replace("</body>", () => scripts.join("\n") + "\n</body>")
    .replace(/(<a\b[^>]*\bhref=")(\.\.\/[^"]*)"/g, (original, prefix, href) => {
      if (!links.has(href)) throw new Error("Offline-Build: unbekannte 4M3-Navigation " + href);
      return prefix + links.get(href) + '"';
    });
  if (/<script\b[^>]*\bsrc\s*=|<link\b[^>]*\brel=["']stylesheet["']/i.test(html)) {
    throw new Error("Offline-Datei würde Ressourcen nachladen");
  }
  return html;
}

if (require.main === module) {
  const output = path.resolve(process.argv[2] || outputName);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, buildOffline(), "utf8");
}

module.exports = { buildOffline, workerBody, canonicalUrl, outputName };
