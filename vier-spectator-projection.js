(function(root,factory){
  "use strict";
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.VierSpectatorProjection=api;
})(globalThis,()=>{
  "use strict";
  const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
  const phases=["drop","rotate","clear","final-claim","claim","done"];
  const results=["line","points","full","simultaneous"];
  const palettes=["mint","sun","mono"];
  const keys=["v","kind","width","height","slots","palette","cells","wins","phase","turn","winner","result","scores"];
  function make(state,{claim=false}={}){
    const kind=state.c.kind, cube=kind==="cube",width=cube?state.size:state.columns,height=cube?state.size:state.rows;
    const wins=state.wins.map(([x,y,z])=>cube?x+state.size*y+state.size**2*z:y+x*width);
    const done=state.phase==="done";
    const view={v:1,kind,width,height,slots:state.c.count,palette:state.c.palette,
      cells:[...state.board.flat()],wins:[...new Set(wins)],
      phase:claim?"claim":state.phase,turn:done?0:claim||state.phase==="final-claim"?state.actor:state.turn,
      winner:done?(state.winner||0):null,result:done?state.wonBy:null,
      scores:state.c.clear&&state.c.goal?[...state.scores]:null};
    if(!valid(view))throw new Error("vier_invalid_spectator_projection");
    return view;
  }
  function valid(s){
    if(!s||typeof s!=="object"||Object.keys(s).length!==keys.length||keys.some(k=>!Object.hasOwn(s,k))||
      s.v!==1||!["2d","cube"].includes(s.kind)||!palettes.includes(s.palette)||!int(s.slots,2,4)||
      !phases.includes(s.phase))return false;
    if(s.kind==="cube"?(!int(s.width,3,7)||s.width!==s.height):
      (!int(s.width,6,8)||!int(s.height,6,8)||!(s.width===7&&s.height===6||s.width===6&&s.height===7||s.width===8&&s.height===7||s.width===7&&s.height===8)))return false;
    const length=s.kind==="cube"?s.width**3:s.width*s.height;
    if(!Array.isArray(s.cells)||s.cells.length!==length||s.cells.some(p=>!int(p,0,s.slots))||
      !Array.isArray(s.wins)||s.wins.length>length||new Set(s.wins).size!==s.wins.length||
      s.wins.some(i=>!int(i,0,length-1)||s.cells[i]===0))return false;
    if(s.phase==="done"){
      if(s.turn!==0||!int(s.winner,0,s.slots)||!results.includes(s.result)||
        (["full","simultaneous"].includes(s.result))!==(s.winner===0))return false;
    }else if(!int(s.turn,1,s.slots)||s.winner!==null||s.result!==null||s.wins.length)return false;
    return s.scores===null||Array.isArray(s.scores)&&s.scores.length===s.slots&&s.scores.every(n=>int(n,0,10000000));
  }
  return Object.freeze({make,valid});
});
