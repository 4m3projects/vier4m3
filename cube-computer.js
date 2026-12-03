(function(root) {
  "use strict";
  if (!root.VierCube && typeof importScripts==="function") {
    importScripts("./cube-rules.js?v=3");
  }
  const api=typeof module!=="undefined" && module.exports ? require("./cube-rules.js") : root.VierCube;
  const {geometry,index,landing,legalActions,searchPlay,countThreats}=api;
  const MATE=1_000_000;
  const weights=[0,3,18,95,480,2500];
  const clock=()=>typeof performance!=="undefined" ? performance.now() : Date.now();

  function score(state,player) {
    const n=state.size, k=state.target, other=3-player, board=state.board;
    const floor=Array(n*n).fill(-1);
    let value=0, center=(n-1)/2;
    for (let z=0;z<n;z++) for (let x=0;x<n;x++) {
      const row=landing(state,x,z);
      if (row!==-1) floor[z*n+x]=index(n,x,row,z);
      const bonus=2*n-Math.abs(x-center)-Math.abs(z-center);
      for (let y=0;y<(row===-1?n:row);y++) {
        const owner=board[index(n,x,y,z)];
        value+=(owner===player?1:-1)*bonus;
      }
    }
    const reachable=new Set(floor);
    for (const line of geometry(n,k).lines) {
      let own=0,opposing=0,drops=0;
      for (const i of line) {
        if (board[i]===player) own++;
        else if (board[i]===other) opposing++;
        else if (reachable.has(i)) drops++;
        if (own && opposing) break;
      }
      if (own && opposing || !own && !opposing) continue;
      const occupied=own||opposing, base=weights[occupied];
      const potential=base*(drops?2:1)+(occupied===k-1 && drops ? base*5 : 0);
      value+=(own ? potential : -potential);
    }
    return Math.max(-MATE/4,Math.min(MATE/4,value));
  }

  function ratedMoves(state,actions,check,guard) {
    const player=state.turn, result=[];
    for (const action of actions) {
      if (check) check();
      const next=searchPlay(state,action);
      if (next.winner===player) return [{action,next,win:true,rank:MATE}];
      if (next.winner) result.push({action,next,rank:-MATE});
      else if (next.draw) result.push({action,next,rank:0});
      else {
        const danger=guard ? countThreats(next,next.turn,2) : 0;
        const forks=guard && !danger ? countThreats(next,player,2) : 0;
        const rank=score(next,player) - danger*(MATE/3) + forks*1100;
        result.push({action,next,rank,danger});
      }
    }
    return result.sort((a,b)=>b.rank-a.rank);
  }

  function choose(state,level=5,options={}) {
    const actions=legalActions(state);
    if (!actions.length) return null;
    const rng=typeof options.random==="function"?options.random:Math.random;
    const strength=Number.isInteger(level)?Math.max(1,Math.min(5,level)):5;
    if (strength===1 || strength<5 && rng()>=(strength-1)/4) {
      return actions[Math.max(0,Math.min(actions.length-1,Math.floor(rng()*actions.length)))];
    }
    const now=typeof options.now==="function"?options.now:clock;
    const budget=Number.isFinite(options.timeMs)?Math.max(0,Math.min(options.timeMs,2000)):600;
    const deadline=now()+budget;
    const maxDepth=Number.isInteger(options.maxDepth)?Math.min(7,Math.max(1,options.maxDepth)):5;
    const stop=Symbol("cube search deadline");
    const check=()=>{if(now()>=deadline) throw stop;};
    const root=state.turn;
    // The full first tactical pass never omits a column, including on 7³:
    // a win or a unique safe move must not be hidden by the search beam.
    const complex=state.clearPlanes||state.variant==="tilt"&&state.tiltPolicy==="required";
    let rated=ratedMoves(state,actions,null,!complex);
    if(rated[0]?.win)return rated[0].action;
    if(complex){
      // A 7-cube can expose 196 distinct drop+quarter-turn actions. Always
      // scan each own immediate win; bound the opponent reply scan, preferring
      // an examined safe action over an unexamined one when time runs out.
      const examined=[];
      for(const item of rated){
        if(item.next.winner || item.next.draw){examined.push(item);continue;}
        try {
          check();
          const danger=countThreats(item.next,item.next.turn,2,check);
          examined.push({...item,danger,rank:item.rank-danger*(MATE/3)});
        }catch(error){
          if(error!==stop)throw error;
          break;
        }
      }
      const safe=examined.filter(item=>item.rank>-MATE && !item.danger);
      if(safe.length)rated=safe.sort((a,b)=>b.rank-a.rank);
      else if(examined.length===rated.length)rated=examined.sort((a,b)=>b.rank-a.rank);
      else if(examined.length)rated=rated.slice(examined.length).concat(examined.sort((a,b)=>b.rank-a.rank));
    }
    if(maxDepth===1)return rated[0]?.action??null;
    const safe=rated.filter(item=>item.rank>-MATE && !item.danger);
    if (safe.length===1) return safe[0].action;
    if (safe.length) rated=safe;
    let best=rated[0], nodes=0;
    const nodeLimit=12000, width=state.size<=4?12:8;
    function search(node,depth,ply,alpha,beta) {
      if (++nodes>=nodeLimit) throw stop;
      check();
      if (node.winner) return node.winner===root ? MATE-ply : -MATE+ply;
      if (node.draw) return 0;
      if (depth===0) return score(node,root);
      const ordered=ratedMoves(node,legalActions(node),check,false);
      if (ordered[0]?.win) return node.turn===root ? MATE-ply-1 : -MATE+ply+1;
      if (node.turn===root) {
        let v=-Infinity;
        for (const item of ordered.slice(0,width)) {
          v=Math.max(v,search(item.next,depth-1,ply+1,alpha,beta));
          alpha=Math.max(alpha,v);
          if (alpha>=beta) break;
        }
        return v;
      }
      let v=Infinity;
      for (const item of ordered.slice(0,width)) {
        v=Math.min(v,search(item.next,depth-1,ply+1,alpha,beta));
        beta=Math.min(beta,v);
        if (alpha>=beta) break;
      }
      return v;
    }
    try {
      for (let depth=2;depth<=maxDepth;depth++) {
        let iterationBest=rated[0], value=-Infinity;
        for (const item of rated.slice(0,depth===2?width+4:width)) {
          const v=search(item.next,depth-1,1,value,Infinity);
          if (v>value) {value=v;iterationBest=item;}
        }
        best=iterationBest;
        if (value>MATE/2) break;
        rated=[best,...rated.filter(item=>item!==best)];
      }
    } catch (error) {
      if (error!==stop) throw error;
    }
    return best.action;
  }

  api.choose=choose;
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  if (typeof WorkerGlobalScope!=="undefined" && root instanceof WorkerGlobalScope) {
    root.onmessage=({data})=>{
      const {state,level,id}=data||{};
      root.postMessage({id,action:state?choose(state,level):null});
    };
  }
})(globalThis);


