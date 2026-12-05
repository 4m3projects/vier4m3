"use strict";

((root)=>{
  const R=typeof module==="undefined"?root.VierFourMe:require("./fourme-rules.js");
  const project="vier4m3",game="vier4m3",name="Vier4m3";
  const recordId=/^[a-z0-9-]{1,96}$/;
  function rebuild(snapshot){
    if(!snapshot||typeof snapshot!=="object")return null;
    const {frame:data,seat,redo,pending,sent,offered,showingSent}=snapshot;
    if(!Array.isArray(data)||!Array.isArray(data[5])||!Number.isInteger(seat)||seat<0||seat>4||
      ![redo,pending,sent,offered].every(Array.isArray)||
      redo.length+data[5].length>1800||seat&&redo.length||pending.length>16||pending.length>data[5].length||
      sent.length>16||offered.length>16||typeof showingSent!=="boolean")return null;
    const initial=data.slice();initial[5]=[];
    let pos=R.restore(initial),rebuilt=pos;
    if(!pos||seat&&!R.humans(pos.state.c).includes(seat)||!seat&&data[6])return null;
    const moveHistory=[],future=[],ownCodes=new Set();
    for(const [i,action] of [...data[5],...redo].entries()){
      if(typeof action!=="string")return null;
      const next=R.step(pos.state,action);
      if(!next)return null;
      const owner=R.owner(pos.state,action),computer=R.isComputer(pos.state.c,owner);
      const after={state:next,hash:R.checksum(action+";",pos.hash)};
      if(i<data[5].length){
        if(!seat)moveHistory.push({...pos,computer});
        else if(R.controller(pos.state.c,data[6]??0,owner)===seat)ownCodes.add(action+"-"+R.key(pos.hash,pos.state,action));
        rebuilt=after;
      }else future.push({...after,action,computer});
      pos=after;
    }
    if(![...pending,...sent].every(code=>ownCodes.has(code)))return null;
    const queue=pending.map(code=>({code})),previous=sent.map(code=>({code}));
    const copying=offered.map(code=>queue.find(item=>item.code===code)??previous.find(item=>item.code===code));
    if(copying.some(item=>!item))return null;
    return {rebuilt,moveHistory,redoHistory:future.reverse(),burst:queue,lastSent:previous,
      offered:copying,showingSent:showingSent&&!!previous.length};
  }
  function validate(value){
    if(value?.version!==1||!Number.isSafeInteger(value.revision)||value.revision<0)return null;
    const resumed=rebuild(value);
    if(!resumed)return null;
    // Keep only the public replay and display names. Never carry session tokens, profile data or arbitrary fields.
    const [version,id,starter,args,names,moves,host]=value.frame;
    const frame=[version,id,starter,args.slice(),names.slice(),moves.slice()];
    if(version===2)frame.push(host);
    const snapshot={version:1,revision:value.revision,frame,seat:value.seat,redo:value.redo.slice(),
      pending:value.pending.slice(),sent:value.sent.slice(),offered:value.offered.slice(),showingSent:value.showingSent};
    return {snapshot,resumed,finished:resumed.rebuilt.state.phase==="done",revision:value.revision};
  }
  function describe(snapshot,t){
    const c=R.create(snapshot.frame[3]).c;
    const names=snapshot.frame[4].filter(Boolean).join(" · ");
    return (c.kind==="cube"?t("Vier4m3 Würfel"):name)+" · "+c.count+" "+t("Spieler")+(names?" · "+names:"");
  }
  const openLink=id=>recordId.test(id)?"/vier4m3/spiel.html?saved="+encodeURIComponent(id):null;
  const api={project,game,name,validate,rebuild,describe,openLink};
  if(typeof module!=="undefined")module.exports=api;else root.VierFourMeSave=api;
})(globalThis);
