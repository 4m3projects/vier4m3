"use strict";
importScripts("rules.js?v=9");
self.onmessage = event => {
  const state = event.data;
  if(state.manualVictory||VierRules.advancedRotation(state)||state.target!==4) {
    const search=VierRules.createActionSearch(state);
    const deadline=performance.now()+700;
    let last=null;
    for(let d=1;d<=10;d++){
      const result=search.at(d,{deadline});
      if(!result)break;
      last=result;
      self.postMessage({...result,done:result.solved});
      if(result.solved)return;
    }
    self.postMessage({action:last?.action??VierRules.actions(state)[0],done:true});
    return;
  }
  if(state.clearRows) {
    const search=VierRules.createClearSearch(state);
    const deadline=performance.now()+710;
    let last=null;
    for(let d=1;d<=12;d++){
      const result=search.at(d,{deadline});
      if(!result)break;
      last=result;
      self.postMessage({...result,done:result.solved});
      if(result.solved)return;
    }
    self.postMessage({col:last?.col??VierRules.computer(state,2),done:true});
    return;
  }
  if (state.variant==="rotate" && state.rows===6 && state.columns===7 && state.target===4) {
    if(typeof VierRotation==="undefined") importScripts("rotation.js?v=1");
    const search=VierRotation.createSearch(state);
    const deadline=performance.now()+720;
    const empty=42-state.moves;
    let last=null;
    for(let depth=Math.min(2,empty);depth<=empty;depth++) {
      const result=search.at(depth,{deadline});
      if(!result)break;
      last=result;
      self.postMessage({...result,done:result.solved});
      if(result.solved)return;
    }
    self.postMessage({col:last?.col??VierRules.computer(state,2),done:true});
    return;
  }
  const maxDepth = Math.min(state.rows*state.columns-state.moves, state.variant==="rotate"?6:12);
  for (let depth = Math.min(state.variant==="rotate"?2:4, maxDepth); depth <= maxDepth; depth++) {
    const col = VierRules.deepComputer(state, depth);
    self.postMessage({ col, done: depth===maxDepth || (!state.moves && state.variant!=="rotate") });
    if (!state.moves && state.variant!=="rotate") break;
  }
};
