/* Local QR Model 2 encoder, byte mode, error correction M (ISO/IEC 18004). */
(function(root){
  "use strict";
  // Standard block groups: count, total codewords, data codewords.
  const blocks=[
    [1,26,16],[1,44,28],[1,70,44],[2,50,32],[2,67,43],
    [4,43,27],[4,49,31],[2,60,38,2,61,39],[3,58,36,2,59,37],[4,69,43,1,70,44],
    [1,80,50,4,81,51],[6,58,36,2,59,37],[8,59,37,1,60,38],[4,64,40,5,65,41],[5,65,41,5,66,42],
    [7,73,45,3,74,46],[10,74,46,1,75,47],[9,69,43,4,70,44],[3,70,44,11,71,45],[3,67,41,13,68,42],
    [17,68,42],[17,74,46],[4,75,47,14,76,48],[6,73,45,14,74,46],[8,75,47,13,76,48],
    [19,74,46,4,75,47],[22,73,45,3,74,46],[3,73,45,23,74,46],[21,73,45,7,74,46],[19,75,47,10,76,48],
    [2,74,46,29,75,47],[10,74,46,23,75,47],[14,74,46,21,75,47],[14,74,46,23,75,47],[12,75,47,26,76,48],
    [6,75,47,34,76,48],[29,74,46,14,75,47],[13,74,46,32,75,47],[40,75,47,7,76,48],[18,75,47,31,76,48],
  ];
  const alignments=[
    [],[6,18],[6,22],[6,26],[6,30],
    [6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],
    [6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],
    [6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],
    [6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],
    [6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],
    [6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],
    [6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170],
  ];
  function multiply(a,b){
    let out=0;
    for(;b;b>>>=1){
      if(b&1)out^=a;
      a=(a<<1)^((a&128)?285:0);
    }
    return out;
  }
  function parity(data,length){
    let poly=[1], alpha=1;
    for(let i=0;i<length;i++){
      const n=[...poly,0];
      poly.forEach((v,j)=>{n[j+1]^=multiply(v,alpha);});
      poly=n;alpha=multiply(alpha,2);
    }
    const rem=[...data,...Array(length).fill(0)];
    for(let i=0;i<data.length;i++){
      const lead=rem[i];
      if(lead)for(let j=1;j<poly.length;j++)rem[i+j]^=multiply(poly[j],lead);
    }
    return rem.slice(data.length);
  }
  function codewords(bytes,version,groups,capacity){
    const bits=[];
    function append(value,n){for(let i=n-1;i>=0;i--)bits.push((value>>>i)&1);}
    append(4,4);
    append(bytes.length,version<10?8:16);
    for(const b of bytes)append(b,8);
    append(0,Math.min(4,8*capacity-bits.length));
    while(bits.length%8)bits.push(0);
    const data=[];
    for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>(a<<1)|b,0));
    for(let i=0;data.length<capacity;i++)data.push(i%2?17:236);
    let offset=0;
    const chunks=[],checks=[];
    for(let i=0;i<groups.length;i+=3)for(let j=0;j<groups[i];j++){
      const size=groups[i+2],chunk=data.slice(offset,offset+size);
      offset+=size;
      chunks.push(chunk);checks.push(parity(chunk,groups[i+1]-size));
    }
    const out=[];
    const interleave=parts=>{
      for(let i=0;i<Math.max(...parts.map(p=>p.length));i++)
        for(const p of parts)if(i<p.length)out.push(p[i]);
    };
    interleave(chunks);interleave(checks);
    return out;
  }
  const masks=[
    (x,y)=>(x+y)%2===0, (x,y)=>y%2===0, (x,y)=>x%3===0,
    (x,y)=>(x+y)%3===0, (x,y)=>(Math.floor(y/2)+Math.floor(x/3))%2===0,
    (x,y)=>x*y%2+x*y%3===0, (x,y)=>(x*y%2+x*y%3)%2===0,
    (x,y)=>((x+y)%2+x*y%3)%2===0
  ];
  function penalty(m){
    const n=m.length;
    let score=0,dark=0;
    function line(values){
      let run=1;
      for(let i=1;i<=n;i++){
        if(i<n&&values[i]===values[i-1])run++;
        else{if(run>=5)score+=run-2;run=1;}
      }
      const padded="0000"+values.join("")+"0000";
      for(let i=0;i+11<=padded.length;i++){
        const token=padded.slice(i,i+11);
        if(token==="00001011101"||token==="10111010000")score+=40;
      }
    }
    for(let y=0;y<n;y++){
      line(m[y]);line(m.map(row=>row[y]));
      for(let x=0;x<n;x++){
        dark+=m[y][x];
        if(y&&x&&m[y][x]===m[y-1][x]&&m[y][x]===m[y][x-1]&&m[y][x]===m[y-1][x-1])score+=3;
      }
    }
    return score+10*Math.floor(Math.abs(dark*20-10*n*n)/(n*n));
  }
  function matrix(text){
    // Partielinks and move codes are ASCII. Avoid ambiguous byte-mode charset.
    if(typeof text!=="string"||!text.length||/[^\x20-\x7e]/.test(text))return null;
    const bytes=Array.from(text,c=>c.charCodeAt(0));
    const version=blocks.findIndex((g,i)=>4+(i<9?8:16)+bytes.length*8<=8*g.reduce((a,v,j)=>a+(j%3===2?v*g[j-2]:0),0))+1;
    if(!version)return null;
    const groups=blocks[version-1],capacity=groups.reduce((a,v,j)=>a+(j%3===2?v*groups[j-2]:0),0);
    const words=codewords(bytes,version,groups,capacity);
    const n=4*version+17,modules=Array.from({length:n},()=>new Uint8Array(n));
    const fixed=modules.map(()=>new Uint8Array(n));
    const bit=(v,i)=>(v>>>i)&1;
    function set(x,y,v){
      if(x>=0&&y>=0&&x<n&&y<n){modules[y][x]=Number(v);fixed[y][x]=1;}
    }
    for(let i=0;i<n;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
    for(const [x,y] of [[3,3],[n-4,3],[3,n-4]])
      for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
        const d=Math.max(Math.abs(dx),Math.abs(dy));
        set(x+dx,y+dy,d!==2&&d!==4);
      }
    const a=alignments[version-1],last=a.at(-1);
    for(const x of a)for(const y of a){
      if((x===6&&(y===6||y===last))||(x===last&&y===6))continue;
      for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++)
        set(x+dx,y+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
    }
    function format(mask){
      // Correction M uses format bits 00.
      let check=mask;
      for(let i=0;i<10;i++)check=(check<<1)^(bit(check,9)*0x537);
      const word=((mask<<10)|check)^0x5412;
      for(let i=0;i<6;i++)set(8,i,bit(word,i));
      set(8,7,bit(word,6));set(8,8,bit(word,7));set(7,8,bit(word,8));
      for(let i=9;i<15;i++)set(14-i,8,bit(word,i));
      for(let i=0;i<8;i++)set(n-1-i,8,bit(word,i));
      for(let i=8;i<15;i++)set(8,n-15+i,bit(word,i));
      set(8,n-8,1);
    }
    format(0);
    if(version>=7){
      let check=version;
      for(let i=0;i<12;i++)check=(check<<1)^(bit(check,11)*0x1f25);
      const word=version<<12|check;
      for(let i=0;i<18;i++){const x=n-11+i%3,y=Math.floor(i/3);set(x,y,bit(word,i));set(y,x,bit(word,i));}
    }
    const dataCells=[];
    for(let right=n-1,up=true;right>=1;right-=2,up=!up){
      if(right===6)right=5;
      for(let i=0;i<n;i++){
        const y=up?n-1-i:i;
        for(let x=right;x>=right-1;x--)if(!fixed[y][x])dataCells.push([x,y]);
      }
    }
    let best=null,low=Infinity;
    masks.forEach((mask,k)=>{
      format(k);
      dataCells.forEach(([x,y],i)=>{
        modules[y][x]=bit(words[i>>>3]??0,7-i%8)^Number(mask(x,y));
      });
      const score=penalty(modules);
      if(score<low){low=score;best=modules.map(row=>row.slice());}
    });
    return best;
  }
  const api=Object.freeze({matrix});
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.VierQr=api;
})(globalThis);
