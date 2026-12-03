(function (root) {
  "use strict";
  // A column is (x,z); y=0 is the floor. All boards are plain arrays,
  // so a completed state can safely be snapshotted and sent to a Worker.
  const directions = [];
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (dz > 0 || (dz === 0 && dy > 0) || (dz === 0 && dy === 0 && dx > 0)) directions.push([dx,dy,dz]);
  }
  const quarterDirections = Object.freeze(["left","right","forward","back"]);
  const halfDirections = Object.freeze(["over"]);
  const cached = new Map();
  const index = (n,x,y,z) => (z*n+y)*n+x;
  function coordinates(n,i) {
    return {x:i%n,y:Math.floor(i/n)%n,z:Math.floor(i/(n*n))};
  }
  function inside(n,x,y,z) {
    return Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z) &&
      x >= 0 && y >= 0 && z >= 0 && x < n && y < n && z < n;
  }
  function geometry(n,k) {
    const key = n*10+k;
    if (cached.has(key)) return cached.get(key);
    const lines = [], through = Array.from({length:n*n*n},()=>[]);
    for (let z=0;z<n;z++) for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      for (const [dx,dy,dz] of directions) {
        if (!inside(n,x+(k-1)*dx,y+(k-1)*dy,z+(k-1)*dz)) continue;
        const line = [];
        for (let i=0;i<k;i++) line.push(index(n,x+i*dx,y+i*dy,z+i*dz));
        lines.push(line);
        for (const pos of line) through[pos].push(line);
      }
    }
    const result = {lines,through};
    cached.set(key,result);
    return result;
  }
  function create(options={}) {
    const {size=4,target=4,variant="classic",starter=1,manualWin=false,clearPlanes=false,tiltAngle=90,tiltPolicy="optional"} = options;
    const validSize = Number.isInteger(size) && size >= 3 && size <= 7 ? size : 4;
    const validTarget = Number.isInteger(target) && target >=3 && target <=5 ? target : 4;
    return {
      size:validSize,manualWin:manualWin===true,target:Math.min(validSize,validTarget),variant:variant==="tilt"?"tilt":"classic",
      clearPlanes:clearPlanes===true,tiltAngle:tiltAngle===180?180:90,tiltPolicy:tiltPolicy==="required"?"required":"optional",
      board:Array(validSize**3).fill(0),turn:starter===2?2:1,actor:0,stage:"settled",winner:0,draw:false,drawReason:null,winning:[],last:null,turns:0
    };
  }
  function at(state,x,y,z) {
    return inside(state.size,x,y,z) ? state.board[index(state.size,x,y,z)] : 0;
  }
  function landing(state,x,z) {
    const n=state.size;
    if (!inside(n,x,0,z)) return -1;
    for (let y=0;y<n;y++) if (!state.board[index(n,x,y,z)]) return y;
    return -1;
  }
  function tiltDirections(state) {
    return state.tiltAngle===180 ? halfDirections : quarterDirections;
  }
  function needsTilt(state) {
    return state.variant==="tilt" && state.tiltPolicy==="required";
  }
  function available(state) {
    return (!state.stage || state.stage==="settled") && !state.winner && !state.draw && !state.board.every(Boolean);
  }
  function legalActions(state) {
    if (!available(state)) return [];
    const moves=[], n=state.size;
    for (let z=0;z<n;z++) for (let x=0;x<n;x++) if (!at(state,x,n-1,z)) moves.push({type:"drop",x,z});
    if (needsTilt(state)) return moves.flatMap(move=>tiltDirections(state).map(direction=>({...move,direction})));
    if (state.variant==="tilt") for (const direction of tiltDirections(state)) moves.push({type:"tilt",direction});
    return moves;
  }
  function rotateBoard(state,direction) {
    const n=state.size, q=n-1, rotated=Array(n**3).fill(0);
    const map=(x,y,z)=>direction==="left" ? [q-y,x,z] : direction==="right" ? [y,q-x,z] :
      direction==="forward" ? [x,z,q-y] : direction==="back" ? [x,q-z,y] : [x,q-y,q-z];
    const prior=state.last?.type==="drop"?map(state.last.x,state.last.y,state.last.z):null;
    for (let z=0;z<n;z++) for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      const owner=state.board[index(n,x,y,z)];
      if(owner)rotated[index(n,...map(x,y,z))]=owner;
    }
    const settled=Array(n**3).fill(0);
    let last=state.last;
    for (let z=0;z<n;z++) for (let x=0;x<n;x++) {
      let bottom=0;
      for (let y=0;y<n;y++) {
        const owner=rotated[index(n,x,y,z)];
        if (!owner) continue;
        if(prior?.[0]===x && prior[1]===y && prior[2]===z)last={...last,x,y:bottom,z};
        settled[index(n,x,bottom++,z)]=owner;
      }
    }
    return {...state,board:settled,last,stage:"tilted"};
  }
  function clearFullPlanes(state) {
    if(!state.clearPlanes)return null;
    const n=state.size, planes=[];
    for(let y=0;y<n;y++) {
      let full=true;
      for(let z=0;z<n&&full;z++)for(let x=0;x<n;x++)if(!state.board[index(n,x,y,z)]){full=false;break;}
      if(full)planes.push(y);
    }
    if(!planes.length)return null;
    const board=Array(n**3).fill(0);
    let nextY=0,last=state.last;
    const cleared=new Set(planes);
    for(let y=0;y<n;y++) {
      if(cleared.has(y)){
        if(last?.type==="drop"&&last.y===y)last=null;
        continue;
      }
      for(let z=0;z<n;z++)for(let x=0;x<n;x++)board[index(n,x,nextY,z)]=state.board[index(n,x,y,z)];
      nextY++;
    }
    if(last?.type==="drop")last={...last,y:last.y-planes.filter(y=>y<last.y).length};
    return {planes,state,cleared:{...state,board,last,stage:"cleared"}};
  }
  function winningLines(board,lines) {
    const winners=[null,new Set(),new Set()];
    for (const line of lines) {
      const owner=board[line[0]];
      if (owner && line.every(i=>board[i]===owner)) for (const i of line) winners[owner].add(i);
    }
    return winners;
  }
  function resolveLines(state, lines=geometry(state.size,state.target).lines) {
    if(state.manualWin)return null;
    const [,one,two]=winningLines(state.board,lines);
    if(!one.size&&!two.size)return null;
    const winner=one.size&&!two.size?1:two.size&&!one.size?2:0;
    const winning=(winner?Array.from(winner===1?one:two):[...one,...two]).map(i=>coordinates(state.size,i));
    return {...state,winner,draw:!winner,drawReason:winner?null:"both",winning,stage:"settled"};
  }

  function prepare(state,action) {
    if(!action||!available(state))return null;
    const n=state.size, player=state.turn, geo=geometry(n,state.target);
    let next={...state,actor:player,turns:state.turns+1};
    const tx={player,direction:null,dropped:null,beforeClear:null,afterTilt:null,afterClear:null,settled:null};
    const done=terminal=>{tx.settled=terminal;return tx;};
    if(action.type==="drop") {
      const {x,z}=action,y=landing(state,x,z);
      if(y<0)return null;
      if(needsTilt(state)){
        const dirs=tiltDirections(state), direction=action.direction??dirs[0];
        if(!dirs.includes(direction))return null;
        tx.direction=direction;
      }
      const pos=index(n,x,y,z), board=state.board.slice();
      board[pos]=player;
      next={...next,board,last:{type:"drop",x,y,z,player},stage:"dropped"};
      tx.dropped=next;
      const won=resolveLines(next,geo.through[pos]);
      if(won){tx.direction=null;return done(won);}
      tx.beforeClear=clearFullPlanes(next);
      if(tx.beforeClear){
        next=tx.beforeClear.cleared;
        const wonByClear=resolveLines(next);
        if(wonByClear){tx.direction=null;return done(wonByClear);}
      }
    }else if(action.type==="tilt" && state.variant==="tilt" && !needsTilt(state) && tiltDirections(state).includes(action.direction)){
      tx.direction=action.direction;
      next={...next,last:{type:"tilt",direction:action.direction,player}};
    }else return null;

    if(tx.direction){
      next=rotateBoard(next,tx.direction);
      tx.afterTilt=next;
      const won=resolveLines(next);
      if(won)return done(won);
      tx.afterClear=clearFullPlanes(next);
      if(tx.afterClear){
        next=tx.afterClear.cleared;
        const wonByClear=resolveLines(next);
        if(wonByClear)return done(wonByClear);
      }
    }
    const draw=!state.manualWin && next.board.every(Boolean);
    return done({...next,turn:draw?player:3-player,draw,drawReason:draw?"full":null,stage:"settled"});
  }
  function play(state,action) {
    return prepare(state,action)?.settled??state;
  }
  function searchPlay(state,action) {
    const tx=prepare(state,action);
    if(!tx)return state;
    if(!state.manualWin)return tx.settled;
    for(const phase of [tx.dropped,tx.beforeClear?.cleared,tx.afterTilt,tx.afterClear?.cleared,tx.settled]) {
      if(!phase)continue;
      const won=claim(phase,tx.player);
      if(won!==phase)return won;
    }
    return finishBoard(tx.settled);
  }

  function ownLine(state,player) {
    if (player!==1 && player!==2) return [];
    const indices=new Set();
    for (const line of geometry(state.size,state.target).lines) {
      if (line.every(i=>state.board[i]===player)) for (const i of line) indices.add(i);
    }
    return [...indices];
  }

  function claim(state,player) {
    if (!state.manualWin || state.winner || state.draw || (state.actor??state.last?.player)!==player) return state;
    const line=ownLine(state,player);
    if (!line.length) return state;
    return {...state,winner:player,turn:player,stage:"settled",winning:line.map(i=>coordinates(state.size,i))};
  }

  function finishBoard(state) {
    if (!state.manualWin || state.winner || state.draw || (state.stage&&state.stage!=="settled") || !state.board.every(Boolean)) return state;
    return {...state,draw:true,drawReason:"full",actor:0};
  }

  function dropWins(state,x,z,player,y=landing(state,x,z)) {
    if (y<0) return false;
    const i=index(state.size,x,y,z);
    return geometry(state.size,state.target).through[i].some(line=>line.every(pos=>pos===i || state.board[pos]===player));
  }

  function countThreats(state,player,limit=Infinity,check=null) {
    let owned=0;
    for(const value of state.board)if(value===player)owned++;
    if(owned<state.target-1)return 0;
    const position=state.turn===player?state:{...state,turn:player};
    const n=state.size;
    let count=0;
    if(needsTilt(state)||state.clearPlanes){
      for(const action of legalActions(position)){
        if(check)check();
        if(searchPlay(position,action).winner===player && ++count>=limit)return count;
      }
      return count;
    }
    if(state.manualWin&&owned>=state.target&&ownLine(state,player).length){
      count=legalActions(position).filter(a=>a.type==="drop").length;
      if(count>=limit)return count;
    }else for(let z=0;z<n;z++)for(let x=0;x<n;x++)if(dropWins(state,x,z,player)&&++count>=limit)return count;
    if(state.variant==="tilt")for(const direction of tiltDirections(state)){
      if(check)check();
      if(searchPlay(position,{type:"tilt",direction}).winner===player&&++count>=limit)return count;
    }
    return count;
  }

  const api={create,at,landing,legalActions,play,prepare,searchPlay,claim,finishBoard,geometry,index,dropWins,countThreats,tiltDirections,rotateBoard,clearFullPlanes};
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  root.VierCube=api;
})(globalThis);


