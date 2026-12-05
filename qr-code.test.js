"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {matrix}=require("./shared/qr-code.js");
const read=require("./shared/qr-reader.js");

function decode(modules){
  const scale=4,size=(modules.length+8)*scale;
  const pixels=new Uint8ClampedArray(size*size*4).fill(255);
  for(let y=0;y<modules.length;y++)for(let x=0;x<modules.length;x++){
    if(!modules[y][x])continue;
    for(let i=0;i<scale;i++)for(let j=0;j<scale;j++){
      const p=4*(((y+4)*scale+i)*size+(x+4)*scale+j);
      pixels[p]=pixels[p+1]=pixels[p+2]=0;
    }
  }
  return read(pixels,size,size,{inversionAttempts:"dontInvert"})?.data;
}
test("QR-Kurzcode, Partielink und Zugpaket werden wortgetreu gelesen",()=>{
  for(const payload of ["VIER4M3:A1-0123456", "https://4m3projects.github.io/vier4m3/spiel.html?seat=3#partie4="+"Ab0_-".repeat(75),
      "VIER4M3:"+Array.from({length:16},(_,i)=>"D4-"+String(i).padStart(7,"0")).join(" ")]){
    assert.equal(decode(matrix(payload)),payload);
  }
});
test("QR-Kapazitätsgrenzen, Format und Versionen",()=>{
  assert.equal(matrix("a".repeat(14)).length,21);
  assert.equal(matrix("a".repeat(15)).length,25);
  assert.equal(matrix("a".repeat(2331)).length,177);
  assert.equal(matrix("a".repeat(2332)),null);
  assert.equal(matrix(""),null);
  assert.equal(matrix("ä"),null);
});
