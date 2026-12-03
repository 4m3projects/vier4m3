"use strict";

((root)=>{
  const flat=typeof module==="undefined"?VierRules:require("./rules.js");
  const cube=typeof module==="undefined"?root.VierCube:require("./cube-rules.js");
  const players=[1,2,3], next=p=>p%3+1;
  const within=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  const dropCode=/^[1-7]$|^[A-G][1-7]$/;
  const actionCode=/^[1-7]$|^[A-G][1-7]$|^[LRUFBCWX]$/;
  const turnMap={L:-90,R:90,U:180};
  const tiltMap={L:"left",R:"right",F:"forward",B:"back",U:"over"};
  const defaultArgs=["2d",4,3,"off",90,false,300,false,"mint"];
  // Fixed schema; untrusted links never become HTML or add additional settings.
  function config(args=defaultArgs){
    if(!Array.isArray(args)||(args.length!==8&&args.length!==9))return null;
    const [kind,size,target,rotation,angle,clear,goal,manual,palette="mint"]=args;
    if(!["2d","cube"].includes(kind)||!within(size,3,7)||!within(target,3,5)||
       (kind==="cube"&&target>size)||!["off","optional","required"].includes(rotation)||
       ![90,180].includes(angle)||typeof clear!=="boolean"||
       !within(goal,0,9999)||typeof manual!=="boolean"||!["mint","sun","mono"].includes(palette))return null;
    return {kind,size,target,rotation,angle,clear,goal,manual,palette};
  }
  function create(args=defaultArgs,starter=1){
    const c=config(args);
    if(!c||!players.includes(starter))return null;
    const shape=c.kind==="2d"?flat.create({rows:6,columns:7,target:c.target}):cube.create({size:c.size,target:c.target,clearPlanes:c.clear});
    return {...shape,c,turn:starter,actor:0,phase:"drop",after:null,scores:[0,0,0],draw:false,wonBy:null,wins:[],last:null,actions:0};
  }
  function directions(s){
    if(s.c.rotation==="off")return [];
    return s.c.angle===180?["U"]:s.c.kind==="2d"?["L","R"]:["L","R","F","B"];
  }
  function landing(s,code){
    if(s.c.kind==="2d"&&/^[1-7]$/.test(code)){
      const col=Number(code)-1,row=flat.landing(s,col);
      return row<0?null:[row,col];
    }
    if(s.c.kind==="cube"&&/^[A-G][1-7]$/.test(code)){
      const x=code.charCodeAt(0)-65,z=Number(code[1])-1,y=cube.landing(s,x,z);
      return y<0?null:[x,y,z];
    }
    return null;
  }
  function hits(s){
    if(s.c.kind==="2d")return players.map(p=>flat.winningCells(s,p));
    const result=players.map(()=>new Set());
    for(const line of cube.geometry(s.size,s.c.target).lines){
      const p=s.board[line[0]];
      if(p&&line.every(i=>s.board[i]===p))for(const i of line)result[p-1].add(i);
    }
    return result.map(set=>[...set].map(i=>[i%s.size,Math.floor(i/s.size)%s.size,Math.floor(i/s.size**2)]));
  }
  function autoWin(s){
    if(s.c.manual)return null;
    const found=hits(s);
    const matches=players.filter(p=>found[p-1].length);
    if(!matches.length)return null;
    return {...s,phase:"done",winner:matches.length===1?matches[0]:0,draw:matches.length>1,wonBy:matches.length>1?"simultaneous":"line",wins:found.flat()};
  }
  function mayClaim(s){
    return s.c.manual&&s.phase!=="done"&&s.actor!==0;
  }
  function owner(s,action){
    return action==="W"||action==="X"?s.actor:s.turn;
  }
  function fullSlices(s){
    if(!s.c.clear)return [];
    if(s.c.kind==="2d")return s.board.flatMap((row,i)=>row.every(Boolean)?[i]:[]);
    return cube.clearFullPlanes(s)?.planes??[];
  }
  function sizeRun(line,p){
    let a=p,b=p;
    while(a>0&&line[a-1]===line[p])a--;
    while(b<line.length-1&&line[b+1]===line[p])b++;
    return b-a+1;
  }
  function clear(s){
    const slices=fullSlices(s),scores=[...s.scores];
    if(!slices.length)return null;
    if(s.c.kind==="2d"){
      if(s.c.goal)for(const y of slices){
        const row=s.board[y];
        row.forEach((p,i)=>{scores[p-1]+=2**(sizeRun(row,i)-1);});
      }
      const board=Array.from({length:slices.length},()=>Array(s.columns).fill(0)).concat(s.board.filter((_,i)=>!slices.includes(i)));
      return {...s,board,last:null,scores};
    }
    if(s.c.goal)for(const y of slices){
      const at=(x,z)=>cube.at(s,x,y,z);
      const axis=Array.from({length:s.size},(_,i)=>i);
      for(const z of axis)for(const x of axis){
        const run=Math.max(sizeRun(axis.map(i=>at(i,z)),x),sizeRun(axis.map(i=>at(x,i)),z));
        scores[at(x,z)-1]+=2**(run-1);
      }
    }
    return {...cube.clearFullPlanes(s).cleared,scores};
  }
  function checkPoints(s){
    const max=Math.max(...s.scores),ids=players.filter(p=>s.scores[p-1]===max);
    return s.c.goal&&max>=s.c.goal&&ids.length===1?
      {...s,phase:"done",winner:ids[0],wonBy:"points",wins:[]}:null;
  }
  function finishTurn(s){
    if(s.board.flat().every(Boolean)){
      return {...s,phase:s.c.manual?"final-claim":"done",draw:!s.c.manual,wonBy:s.c.manual?null:"full"};
    }
    return {...s,turn:next(s.turn),phase:"drop",after:null};
  }
  function afterBoard(s,after){
    const won=autoWin(s);
    if(won)return won;
    if(fullSlices(s).length)return {...s,phase:"clear",after};
    return after==="drop"&&s.c.rotation==="required"?{...s,phase:"rotate",after:null}:finishTurn(s);
  }
  function step(s,action){
    if(typeof action!=="string"||!actionCode.test(action)||s.phase==="done")return null;
    const a={...s,actions:s.actions+1};
    if(action==="W"){
      if(!mayClaim(s))return null;
      const wins=hits(s)[s.actor-1];
      return wins.length?{...a,phase:"done",winner:s.actor,wonBy:"line",wins}:null;
    }
    if(action==="X")return s.phase==="final-claim"?{...a,phase:"done",draw:true,wonBy:"full"}:null;
    if(action==="C"){
      if(s.phase!=="clear")return null;
      const b=clear(a);
      if(!b)return null;
      return autoWin(b)||checkPoints(b)||(s.after==="drop"&&s.c.rotation==="required"?
        {...b,phase:"rotate",after:null}:finishTurn(b));
    }
    if(dropCode.test(action)){
      if(s.phase!=="drop")return null;
      const pos=landing(s,action);
      if(!pos)return null;
      const [x,y,z]=pos;
      const board=s.c.kind==="2d"?s.board.map((row,i)=>i===x?row.map((p,j)=>j===y?s.turn:p):row):s.board.slice();
      if(s.c.kind==="cube")board[cube.index(s.size,x,y,z)]=s.turn;
      return afterBoard({...a,board,actor:s.turn,last:s.c.kind==="2d"?pos:{type:"drop",x,y,z,player:s.turn}},"drop");
    }
    if(!directions(s).includes(action)||!(s.phase==="rotate"||(s.phase==="drop"&&s.c.rotation==="optional")))return null;
    const b={...a,actor:s.turn};
    return afterBoard(s.c.kind==="2d"?flat.rotateAndSettle(b,turnMap[action]):cube.rotateBoard(b,tiltMap[action]),"rotate");
  }
  function parse(value){
    const m=/^([A-Z0-9]{1,2})(?:-([A-Z0-9]{7}))?$/.exec(value.trim().toUpperCase());
    return m&&actionCode.test(m[1])?{action:m[1],key:m[2]??null}:null;
  }
  function checksum(value, prior=2166136261){
    let n=prior|0;
    for(let i=0;i<value.length;i++)n=Math.imul(n^value.charCodeAt(i),16777619);
    return n>>>0;
  }
  const short=n=>n.toString(36).toUpperCase().padStart(7,"0");
  const replayId=hash=>("r"+short(checksum("replay",hash))+short(hash)).toLowerCase();
  const key=(hash,state,action)=>short(checksum(action+":"+owner(state,action),hash));
  function restore(value){
    if(!Array.isArray(value)||value.length!==6)return null;
    const [version,id,starter,args,names,moves]=value;
    if(version!==1||typeof id!=="string"||!/^[a-z0-9]{8,24}$/.test(id)||
       !Array.isArray(names)||names.length!==3||!names.every(n=>typeof n==="string"&&n.length<=24)||
       !Array.isArray(moves)||moves.length>1800)return null;
    let state=create(args,starter);
    if(!state)return null;
    let hash=checksum(JSON.stringify(value.slice(0,5)));
    for(const action of moves){
      state=step(state,action);
      if(!state)return null;
      hash=checksum(action+";",hash);
    }
    return {state,hash};
  }
  const api={players,next,defaultArgs,create,step,owner,mayClaim,parse,checksum,short,key,replayId,restore,landing,directions,fullSlices,cube};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.VierThree=api;
})(globalThis);
