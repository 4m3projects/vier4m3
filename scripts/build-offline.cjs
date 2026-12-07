"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const canonicalUrl = "https://4m3projects.github.io/vier4m3/";
const outputName = "Vier4M3-offline.html";
const cubeCanonicalUrl = canonicalUrl + "wuerfel.html";
const fourMeCanonicalUrl=canonicalUrl+"spiel.html";
const fourMeOutputName="4-for-Me-offline.html";
const threeCanonicalUrl=canonicalUrl+"zu-dritt.html";
const threeOutputName="Vier4M3-Zu-dritt-offline.html";
const cubeOutputName = "Vier4M3-Wuerfel-offline.html";
const readAsset = file => fs.readFileSync(path.join(root, file), "utf8");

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

function cubeWorkerBody(read) {
  // The rules precede the classic worker. Replace only its known same-site import;
  // an unexpected additional dependency must fail the build instead of going online.
  const source = read("cube-computer.js").replace(
    /\bimportScripts\(\s*["'](?:\.\/)?cube-rules\.js(?:\?[^"']*)?["']\s*\);?/g, "void 0;"
  );
  if (/\bimportScripts\s*\(|\bimport\s*[(\s"'{]/.test(source)) {
    throw new Error("Offline-Würfel-Worker enthält einen nicht eingebetteten Import");
  }
  return [read("cube-rules.js"), source].join("\n;\n");
}

function buildPage(read, page) {
  const links = new Map([
    ["../", "https://4m3projects.github.io/"],
    ["../infos/projekte/spiele/", "https://4m3projects.github.io/infos/projekte/spiele/"],
    ["../infos/projekte/hilfe/", "https://4m3projects.github.io/infos/projekte/hilfe/"],
    ["./", (page.currentIsCube||page.currentIsThree) ? canonicalUrl : "#"],
    ["./index.html", (page.currentIsCube||page.currentIsThree) ? canonicalUrl : "#"],
    ["./zu-dritt.html", page.currentIsThree ? "#" : threeCanonicalUrl],
    ["./"+fourMeOutputName, canonicalUrl+fourMeOutputName],
    ["./"+threeOutputName, canonicalUrl+threeOutputName],
    ["./wuerfel.html", page.currentIsCube ? "#" : cubeCanonicalUrl],
    ["./" + outputName, canonicalUrl + outputName],
    ["./" + cubeOutputName, canonicalUrl + cubeOutputName],
  ]);
  // Strip online-only controls and dependencies completely from the offline file.
  let html = read(page.html).replace(/^  <dialog data-online-only\b[^>]*>[^]*?^  <\/dialog>\r?\n/gm,"")
    .replace(/^([ \t]*)<div data-online-only\b[^>]*>[^]*?^\1<\/div>\r?\n/gm,"")
    .replace(/^[ \t]*<[^\n]*\bdata-online-only\b[^\n]*\r?\n/gm,"");
  if (page.html === "spiel.html") html = html.replace("<html ", "<html data-offline ");
  const styles = [];
  html = html.replace(/<link\s+rel="stylesheet"\s+href="([a-z-]+\.css)(?:\?[^"]*)?"\s*>/g, (_, file) => {
    styles.push(file);
    const css = read(file);
    if (/@import\b|\burl\(\s*(?!["\']?data:)/i.test(css)) throw new Error("Offline-CSS würde Ressourcen nachladen");
    return "<style>\n" + inlineSafe(css, "style") + "\n</style>";
  });
  const assets = [];
  const scripts = [];
  html = html.replace(/<script\s+(defer\s+)?src="((?:shared\/)?[a-z0-9-]+\.js)(?:\?[^"]*)?"\s*><\/script>/g, (_, defer, file) => {
    assets.push(file);
    const script = "<script>\n" + inlineSafe(read(file), "script") + "\n</script>";
    if (!defer) return script;
    // Inline scripts cannot be deferred. Put them after the DOM, keeping order.
    scripts.push(script);
    return "";
  });
  if (styles.join(",") !== page.styles.join(",") || assets.join(",") !== page.scripts.join(",") ||
      scripts.length !== page.scripts.length - 1 || !html.includes("</head>") || !html.includes("</body>")) {
    throw new Error("Offline-Build: Unerwartete CSS-/Skriptstruktur im Spiel-HTML: " + page.html);
  }
  const assignment = "<script>\nglobalThis.VierOffline = Object.freeze(" + jsonLiteral(page.config) + ");\n</script>";
  html = html.replace("</head>", () => assignment + "\n</head>")
    .replace("</body>", () => scripts.join("\n") + "\n</body>")
    .replace(/(<a\b[^>]*\shref=")(\.\.?\/[^"]*)"/g, (_, prefix, href) => {
      if (!links.has(href)) throw new Error("Offline-Build: unbekannte 4M3-Navigation " + href);
      return prefix + links.get(href) + '"';
    });
  if (/<script\b[^>]*\bsrc\s*=|<link\b[^>]*\brel=["']stylesheet["']/i.test(html)) {
    throw new Error("Offline-Datei würde Ressourcen nachladen");
  }
  return html;
}

function buildOffline(read = readAsset) {
  return buildPage(read, {
    html: "index.html",
    styles: ["style.css"],
    scripts: ["theme.js", "rules.js", "rotation.js", "share-state.js", "focus-actions.js", "language.js", "sound.js", "friend-codes.js", "round-view.js", "game.js", "shared/dock-start.js"],
    config: { canonicalUrl, help: JSON.parse(read("docs/help/topics.json")), helpEn: JSON.parse(read("docs/help/topics-en.json")), workerSource: workerBody(read) },
    currentIsCube: false,
  });
}

function buildCubeOffline(read = readAsset) {
  return buildPage(read, {
    html: "wuerfel.html",
    styles: ["style.css", "cube.css"],
    scripts: ["theme.js", "cube-rules.js", "cube-computer.js", "share-state.js", "focus-actions.js", "language.js", "sound.js", "friend-codes.js", "round-view.js", "cube.js", "shared/dock-start.js"],
    config: { canonicalUrl: cubeCanonicalUrl, workerSource: cubeWorkerBody(read) },
    currentIsCube: true,
  });
}

function buildThreeOffline(read=readAsset) {
  return buildPage(read,{
    html:"zu-dritt.html",
    styles:["style.css","three.css"],
    scripts:["theme.js","rules.js","cube-rules.js","language.js","sound.js","round-view.js","three-rules.js","three.js","shared/dock-start.js"],
    config:{canonicalUrl:threeCanonicalUrl},
    currentIsThree:true,
  });
}

function fourMeWorkerBody(read){
  const imports=["rules.js","cube-rules.js","fourme-rules.js"];
  const source=read("fourme-computer.js").replace(
    /^importScripts\("rules\.js(?:\?[^"]*)?", "cube-rules\.js(?:\?[^"]*)?", "fourme-rules\.js(?:\?[^"]*)?"\);$/m,""
  );
  if(/importScripts\s*\(|import\s*[(\s"'{]/.test(source)){
    throw new Error("Offline-Vier4m3-Worker enthält einen nicht eingebetteten Import");
  }
  return [...imports.map(file=>read(file)),source].join("\n;\n");
}

function buildFourMeOffline(read=readAsset) {
  return buildPage(read,{
    html:"spiel.html",
    styles:["style.css","three.css"],
    scripts:["theme.js","rules.js","cube-rules.js","language.js","sound.js","round-view.js","fourme-rules.js","shared/qr-code.js","shared/saved-games.js","shared/local-players.js","fourme-save.js","fourme-flat-camera.js","fourme.js","shared/dock-start.js"],
    config:{canonicalUrl:fourMeCanonicalUrl,fourMeWorkerSource:fourMeWorkerBody(read),qrReaderSource:read("shared/qr-reader.js")},
  });
}

if (require.main === module) {
  const [first, second] = process.argv.slice(2);
  const cube = first === "--cube", three=first === "--three", fourMe=first==="--fourme";
  const output = path.resolve(((cube||three||fourMe) ? second : first) || (cube ? cubeOutputName : three ? threeOutputName : fourMe ? fourMeOutputName : outputName));
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, cube ? buildCubeOffline() : three ? buildThreeOffline() : fourMe ? buildFourMeOffline() : buildOffline(), "utf8");
}

module.exports = { buildOffline, workerBody, canonicalUrl, outputName, buildCubeOffline, cubeWorkerBody, cubeCanonicalUrl, cubeOutputName, buildThreeOffline, buildFourMeOffline };
