"use strict";

((root)=>{
  const flat=typeof module==="undefined"?VierRules:require("./rules.js");
  const cube=typeof module==="undefined"?root.VierCube:require("./cube-rules.js");
  const players=[1,2,3,4], seats=n=>players.slice(0,n), next=(p,n=3)=>p%n+1;
  const within=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  const dropCode=/^[1-8]$|^[A-G][1-7]$/;
  const actionCode=/^[1-8]$|^[A-G][1-7]$|^[LRUFBCWX]$/;
  const turnMap={L:-90,R:90,U:180};
  const tiltMap={L:"left",R:"right",F:"forward",B:"back",U:"over"};
  const defaultArgs=["2d",4,4,"off",90,false,300,false,"mint",2,0,3];
  function targets(kind,count,size){
    if(kind==="2d")return count===2?[3,4,5]:[3];
    if(count===2)return [3,4,5].filter(n=>n<=size);
    if(count===3&&size>=5)return [3,4];
    return [3];
  }
  const computers=c=>seats(c.count).slice(c.count-c.cpu);
  const humans=c=>seats(c.count-c.cpu);
  const isComputer=(c,p)=>computers(c).includes(p);
  // Fixed schema; untrusted links never become HTML or add additional settings.
  function config(args=defaultArgs){
    if(!Array.isArray(args)||(![8,9,12,13].includes(args.length)))return null;
    const [kind,size,target,rotation,angle,clear,goal,manual,palette="mint",count=3,cpu=0,level=3,cpuLevels]=args;
    if(!["2d","cube"].includes(kind)||!within(size,3,7)||!within(target,3,5)||
       (kind==="cube"&&target>size)||!["off","optional","required"].includes(rotation)||
       ![90,180].includes(angle)||typeof clear!=="boolean"||
       !within(goal,0,9999)||typeof manual!=="boolean"||!within(count,2,4)||!within(cpu,0,count-1)||!within(level,1,5)||!["mint","sun","mono"].includes(palette))return null;
    if(args.length>=12&&!targets(kind,count,size).includes(target))return null;
    if(args.length===13&&(!Array.isArray(cpuLevels)||cpu<2||cpuLevels.length!==cpu||
      cpuLevels.some(x=>!within(x,1,5))||cpuLevels[0]!==level))return null;
    return {kind,size,target,rotation,angle,clear,goal,manual,palette,count,cpu,level,...(cpuLevels?{cpuLevels:[...cpuLevels]}:{})};
  }
  function create(args=defaultArgs,starter=1){
    const c=config(args);
    if(!c||!seats(c.count).includes(starter))return null;
    const large=c.target===5||c.count===4;
    const shape=c.kind==="2d"?flat.create({rows:large?7:6,columns:large?8:7,target:c.target}):cube.create({size:c.size,target:c.target,clearPlanes:c.clear});
    return {...shape,c,turn:starter,actor:0,phase:"drop",after:null,scores:seats(c.count).map(()=>0),draw:false,wonBy:null,wins:[],last:null,actions:0};
  }
  function directions(s){
    if(s.c.rotation==="off")return [];
    return s.c.angle===180?["U"]:s.c.kind==="2d"?["L","R"]:["L","R","F","B"];
  }
  function landing(s,code){
    if(s.c.kind==="2d"&&/^[1-8]$/.test(code)){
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
    if(s.c.kind==="2d")return seats(s.c.count).map(p=>flat.winningCells(s,p));
    const result=seats(s.c.count).map(()=>new Set());
    for(const line of cube.geometry(s.size,s.c.target).lines){
      const p=s.board[line[0]];
      if(p&&line.every(i=>s.board[i]===p))for(const i of line)result[p-1].add(i);
    }
    return result.map(set=>[...set].map(i=>[i%s.size,Math.floor(i/s.size)%s.size,Math.floor(i/s.size**2)]));
  }
  function autoWin(s){
    if(s.c.manual)return null;
    const found=hits(s);
    const matches=seats(s.c.count).filter(p=>found[p-1].length);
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
    const max=Math.max(...s.scores),ids=seats(s.c.count).filter(p=>s.scores[p-1]===max);
    return s.c.goal&&max>=s.c.goal&&ids.length===1?
      {...s,phase:"done",winner:ids[0],wonBy:"points",wins:[]}:null;
  }
  function finishTurn(s){
    if(s.board.flat().every(Boolean)){
      return {...s,phase:s.c.manual?"final-claim":"done",draw:!s.c.manual,wonBy:s.c.manual?null:"full"};
    }
    return {...s,turn:next(s.turn,s.c.count),phase:"drop",after:null};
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
    if(!Array.isArray(value)||![6,7].includes(value.length))return null;
    const [version,id,starter,args,names,moves,host=0]=value;
    if(![1,2].includes(version)||(version===1&&value.length!==6)||(version===2&&(value.length!==7||![12,13].includes(args?.length)))||
       typeof id!=="string"||!/^[a-z0-9]{8,24}$/.test(id)||
       !Array.isArray(names)||!names.every(n=>typeof n==="string"&&n.length<=(version===2?26:24))||
       !Array.isArray(moves)||moves.length>1800)return null;
    let state=create(args,starter);
    if(!state||names.length!==state.c.count||(host!==0&&(!humans(state.c).includes(host)||humans(state.c).length<2)))return null;
    let hash=checksum(JSON.stringify(version===1?value.slice(0,5):[...value.slice(0,5),host]));
    for(const action of moves){
      state=step(state,action);
      if(!state)return null;
      hash=checksum(action+";",hash);
    }
    return {state,hash};
  }
  function controller(c,host,player){return isComputer(c,player)?host:player;}

  function actions(s){
    if(s.phase==="done")return [];
    if(s.phase==="clear")return ["C"];
    if(s.phase==="rotate")return directions(s);
    if(s.phase==="final-claim")return ["X"];
    const list=[];
    if(s.c.kind==="2d"){
      for(let x=1;x<=s.columns;x++)if(landing(s,String(x)))list.push(String(x));
    }else{
      for(let z=1;z<=s.size;z++)for(let x=0;x<s.size;x++){
        const a=String.fromCharCode(65+x)+z;
        if(landing(s,a))list.push(a);
      }
    }
    if(s.c.rotation==="optional")list.push(...directions(s));
    return list;
  }
  const flatLines=new Map();
  function linesFor(s){
    if(s.c.kind==="cube")return cube.geometry(s.size,s.c.target).lines;
    const {rows,columns,target}=s,key=[rows,columns,target].join("x");
    if(!flatLines.has(key)){
      const lines=[];
      for(let y=0;y<rows;y++)for(let x=0;x<columns;x++)for(const [dy,dx] of [[0,1],[1,0],[1,1],[1,-1]]){
        const ey=y+(target-1)*dy,ex=x+(target-1)*dx;
        if(ey>=rows||ex<0||ex>=columns)continue;
        lines.push(Array.from({length:target},(_,i)=>(y+i*dy)*columns+x+i*dx));
      }
      flatLines.set(key,lines);
    }
    return flatLines.get(key);
  }

  const WIN=1e7;
  function utilities(s){
    const c=s.c,count=c.count;
    if(s.phase==="done"){
      return seats(count).map(p=>s.winner===p?WIN:s.winner?-WIN:0);
    }
    const isFlat=c.kind==="2d";
    const board=isFlat?s.board.flat():s.board;
    const raw=s.scores.map(value=>value*12+(c.goal&&value>=c.goal?150:0));
    const reachable=new Uint8Array(board.length);
    const center=isFlat?(s.columns-1)/2:(s.size-1)/2;
    if(isFlat){
      for(let x=0;x<s.columns;x++){
        const y=flat.landing(s,x);
        if(y>=0)reachable[y*s.columns+x]=1;
      }
      for(let y=0;y<s.rows;y++)for(let x=0;x<s.columns;x++){
        const p=board[y*s.columns+x];if(p)raw[p-1]+=1-.16*Math.abs(x-center);
      }
    }else{
      const n=s.size;
      for(let x=0;x<n;x++)for(let z=0;z<n;z++){
        const y=cube.landing(s,x,z);
        if(y>=0)reachable[cube.index(n,x,y,z)]=1;
        for(let i=0;i<n;i++){
          const p=board[cube.index(n,x,i,z)];
          if(p)raw[p-1]+=1-.12*(Math.abs(x-center)+Math.abs(z-center));
        }
      }
    }
    const threats=new Uint8Array(board.length);
    const unique=Array(count).fill(0);
    for(const line of linesFor(s)){
      let p=0,stones=0,available=0,gap=-1;
      for(const i of line){
        const stone=board[i];
        if(!stone){
          if(reachable[i]){available++;gap=i;}
        }else if(p&&stone!==p){p=0;break;}
        else{p=stone;stones++;}
      }
      if(!p)continue;
      if(stones===line.length-1&&available===1){
        // Count distinct drops, not lines. One move may close several lines.
        const bit=1<<(p-1);
        if(!(threats[gap]&bit)){threats[gap]|=bit;unique[p-1]++;}
      }else if(stones<line.length){
        raw[p-1]+=(stones===1?.37:stones===2?2.5:9)*(available?1.8:.35);
      }
    }
    for(const p of seats(count)){
      const n=unique[p-1];
      if(!n)continue;
      const wait=(p-s.turn+count)%count;
      // The next player can take their win immediately; a later seat's
      // playable threat still matters even with intervening players.
      raw[p-1]+=(wait===0?1400:wait===1?290:230)*n+(n>1?170:0);
    }
    return raw.map((own,i)=>{
      let strongest=0,total=0;
      for(let j=0;j<count;j++)if(j!==i){strongest=Math.max(strongest,raw[j]);total+=raw[j];}
      return own-.72*strongest-.12*total;
    });
  }

  function computerSearch(s,choices){
    const isFlat=s.c.kind==="2d",expensive=!isFlat&&s.c.size>=6;
    const chained=s.c.rotation==="required";
    const cache=new WeakMap();
    function value(position){
      if(!cache.has(position))cache.set(position,utilities(position));
      return cache.get(position);
    }
    // Complete mandatory phases with the same rule transitions used by the
    // board, using the active player's preference for the rotation direction.
    function settle(position,actor){
      if(position.phase==="done")return position;
      if(position.c.manual&&position.actor===actor&&mayClaim(position)){
        const won=step(position,"W");
        if(won)return won;
      }
      if(position.turn!==actor||position.phase==="drop")return position;
      let best=null,priority=-Infinity;
      for(const action of actions(position)){
        const result=settle(step(position,action),actor);
        const score=value(result)[actor-1];
        if(score>priority){priority=score;best=result;}
      }
      return best??position;
    }
    function rank(position,list=actions(position)){
      const actor=position.turn;
      return list.map(a=>{
        const after=settle(step(position,a),actor);
        return {a,after,scores:value(after)};
      }).sort((a,b)=>b.scores[actor-1]-a.scores[actor-1]);
    }
    function search(position,remaining,width){
      if(position.phase==="done"||remaining===0)return value(position);
      const actor=position.turn-1,ordered=rank(position);
      if(!ordered.length)return value(position);
      if(remaining===1||ordered[0].scores[actor]>=WIN)return ordered[0].scores;
      let best=null;
      for(const option of ordered.slice(0,width)){
        const scores=search(option.after,remaining-1,width);
        if(!best||scores[actor]>best[actor])best=scores;
      }
      return best;
    }
    const actor=s.turn-1, ordered=rank(s,choices);
    if(ordered[0].scores[actor]>=WIN)return ordered[0].a;
    const width=isFlat?ordered.length:expensive&&chained?4:6;
    const depth=isFlat?3:!expensive&&!chained?2:1;
    // Compare future positions for every shortlisted entry to the same depth.
    // The shallow score breaks ties, rather than systematically favouring
    // the first column. Draws and delayed losses remain below wins.
    let best=null;
    for(const option of ordered.slice(0,width)){
      const future=search(option.after,depth,isFlat?3:2)[actor];
      const shortTerm=option.scores[actor];
      const score=future+(Math.abs(future)<WIN?.09*shortTerm:0);
      if(!best||score>best.score)best={a:option.a,score};
    }
    return best.a;
  }
  function chooseComputer(s,random=Math.random){
    if(s.phase==="done")return null;
    if(s.c.manual&&isComputer(s.c,s.actor)&&mayClaim(s)&&step(s,"W"))return "W";
    if(!isComputer(s.c,s.turn))return null;
    const choices=actions(s);
    if(!choices.length)return null;
    if(choices.length===1)return choices[0];
    const level=s.c.cpuLevels?.[s.turn-(s.c.count-s.c.cpu)-1]??s.c.level;
    if(level===1)return choices[Math.floor(random()*choices.length)];
    // Use the original bounded classic solver where its two-player assumptions apply.
    if(s.c.count===2&&s.c.kind==="2d"&&s.c.target===4&&s.c.rotation==="off"&&!s.c.clear&&!s.c.manual&&s.phase==="drop"){
      const classic={...s,moves:s.actions,variant:"classic"};
      if(level>=4)return String(flat.deepComputer(classic,level===5?9:7)+1);
      return String(flat.computer(classic,level===3?4:2)+1);
    }
    // Away from the classic two-player solver, difficulty is the chance
    // of choosing the strongest available strategy instead of a random move.
    if(level<5&&random()>=(level-1)/4)return choices[Math.floor(random()*choices.length)];
    return computerSearch(s,choices);
  }
  const api={seats,next,targets,humans,computers,isComputer,controller,actions,chooseComputer,defaultArgs,create,step,owner,mayClaim,parse,checksum,short,key,replayId,restore,landing,directions,fullSlices,cube};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.VierFourMe=api;
})(globalThis);
