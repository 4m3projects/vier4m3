"use strict";
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const folder=process.argv[2]||"public";

function entry(mode){
  const literal=JSON.stringify(mode);
  return `<!doctype html>
<html lang="de">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vier4m3 | 4M3 Spiele</title>
<link rel="canonical" href="https://4m3projects.github.io/vier4m3/spiel.html">
<script>
"use strict";
const mode=${literal};
const legacy=location.hash.startsWith("#partie=");
const url=new URL(legacy?(mode==="3d"?"./wuerfel-klassisch.html":"./klassisch.html"):"./spiel.html",location.href);
url.search=location.search;
url.hash=location.hash;
if(!legacy&&mode==="3d")url.searchParams.set("ansicht","3d");
if(!legacy&&mode==="three")url.searchParams.set("spieler","3");
location.replace(url);
</script>
</head><body><p><a href="./spiel.html">Vier4m3 öffnen</a></p></body></html>\n`;
}
for(const [file,mode,legacy] of [["index.html","2d","klassisch.html"],["wuerfel.html","3d","wuerfel-klassisch.html"],["zu-dritt.html","three","zu-dritt-klassisch.html"]]){
  fs.copyFileSync(path.join(root,file),path.join(folder,legacy));
  fs.writeFileSync(path.join(folder,file),entry(mode));
}
fs.copyFileSync(path.join(root,"fourme-computer.js"),path.join(folder,"fourme-computer.js"));
