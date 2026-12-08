"use strict";
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const folder=process.argv[2]||"public";

function sharePreview(file){
  const source=fs.readFileSync(path.join(root,file),"utf8");
  const block=source.match(/<!-- 4M3:share-preview -->[\s\S]*?<!-- \/4M3:share-preview -->/);
  if(!block)throw new Error("Open-Graph-Angaben fehlen: "+file);
  return block[0];
}

function entry(mode,file){
  const literal=JSON.stringify(mode);
  return `<!doctype html>
<html lang="de">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vier4m3 | 4M3 Spiele</title>
<link rel="canonical" href="https://4m3projects.github.io/vier4m3/spiel.html">
${sharePreview(file)}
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
  fs.writeFileSync(path.join(folder,file),entry(mode,file));
}
for(const file of ["fourme-computer.js","zuschauen.html","game4m3-spectator.js","vier-spectator-projection.js","vier-spectator-view.js"]){
  fs.copyFileSync(path.join(root,file),path.join(folder,file));
}
