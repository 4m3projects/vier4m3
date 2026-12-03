(function (root) {
  "use strict";
  // A column is (x,z); y=0 is the floor. All boards are plain arrays,
  // so a completed state can safely be snapshotted and sent to a Worker.
  const directions = [];
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (dz > 0 || (dz === 0 && dy > 0) || (dz === 0 && dy === 0 && dx > 0)) directions.push([dx,dy,dz]);
  }
  const tiltDirections = ["left","right","forward","back"];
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
    const {size=4,target=4,variant="classic",starter=1,manualWin=false} = options;
    const validSize = Number.isInteger(size) && size >= 3 && size <= 7 ? size : 4;
    const validTarget = Number.isInteger(target) && target >=3 && target <=5 ? target : 4;
    return {
      size:validSize,manualWin:manualWin===true,target:Math.min(validSize,validTarget),variant:variant==="tilt"?"tilt":"classic",
      board:Array(validSize**3).fill(0),turn:starter===2?2:1,winner:0,draw:false,winning:[],last:null,turns:0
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
  function legalActions(state) {
    if (state.winner || state.draw || (state.manualWin && state.board.every(Boolean))) return [];
    const moves=[], n=state.size;
    for (let z=0;z<n;z++) for (let x=0;x<n;x++) if (!at(state,x,n-1,z)) moves.push({type:"drop",x,z});
    if (state.variant==="tilt") for (const direction of tiltDirections) moves.push({type:"tilt",direction});
    return moves;
  }
  function rotateBoard(state,direction) {
    const n=state.size, q=n-1, rotated=Array(n**3).fill(0);
    for (let z=0;z<n;z++) for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      const owner=state.board[index(n,x,y,z)];
      if (!owner) continue;
      const pos=direction==="left" ? [q-y,x,z] : direction==="right" ? [y,q-x,z] :
        direction==="forward" ? [x,z,q-y] : [x,q-z,y];
      rotated[index(n,...pos)]=owner;
    }
    const settled=Array(n**3).fill(0);
    for (let z=0;z<n;z++) for (let x=0;x<n;x++) {
      let bottom=0;
      for (let y=0;y<n;y++) {
        const owner=rotated[index(n,x,y,z)];
        if (owner) settled[index(n,x,bottom++,z)]=owner;
      }
    }
    return settled;
  }
  function winningLines(board,lines) {
    const winners=[null,new Set(),new Set()];
    for (const line of lines) {
      const owner=board[line[0]];
      if (owner && line.every(i=>board[i]===owner)) for (const i of line) winners[owner].add(i);
    }
    return winners;
  }
  function play(state,action) {
    if (!action || state.winner || state.draw || (state.manualWin && state.board.every(Boolean))) return state;
    const n=state.size, player=state.turn, geo=geometry(n,state.target);
    let board, last, candidates;
    if (action.type==="drop") {
      const {x,z}=action, y=landing(state,x,z);
      if (y<0) return state;
      const pos=index(n,x,y,z);
      board=state.board.slice();
      board[pos]=player;
      last={type:"drop",x,y,z,player};
      candidates=geo.through[pos];
    } else if (action.type==="tilt" && state.variant==="tilt" && tiltDirections.includes(action.direction)) {
      board=rotateBoard(state,action.direction);
      last={type:"tilt",direction:action.direction,player};
      candidates=geo.lines;
    } else return state;

    if (state.manualWin) return {...state,board,last,winner:0,draw:false,winning:[],turn:3-player,turns:state.turns+1};
    const [,one,two]=winningLines(board,candidates);
    const winner=one.size && !two.size ? 1 : two.size && !one.size ? 2 : 0;
    const draw=!winner && (!!one.size || board.every(Boolean));
    const winning=(winner ? Array.from(winner===1?one:two) : draw && one.size ? [...one,...two] : []).map(i=>coordinates(n,i));
    return {...state,board,last,winner,draw,winning,turn:winner||draw?player:3-player,turns:state.turns+1};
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
    if (!state.manualWin || state.winner || state.draw || state.last?.player!==player) return state;
    const line=ownLine(state,player);
    if (!line.length) return state;
    return {...state,winner:player,turn:player,winning:line.map(i=>coordinates(state.size,i))};
  }

  function finishBoard(state) {
    if (!state.manualWin || state.winner || state.draw || !state.board.every(Boolean)) return state;
    return {...state,draw:true};
  }

  function dropWins(state,x,z,player,y=landing(state,x,z)) {
    if (y<0) return false;
    const i=index(state.size,x,y,z);
    return geometry(state.size,state.target).through[i].some(line=>line.every(pos=>pos===i || state.board[pos]===player));
  }

  function tiltWins(state,direction,player) {
    const next=play(state.turn===player ? state : {...state,turn:player},{type:"tilt",direction});
    return (state.manualWin ? claim(next,player) : next).winner===player;
  }

  function countThreats(state,player,limit=Infinity) {
    const n=state.size;
    let count=0;
    for (let z=0;z<n;z++) for (let x=0;x<n;x++) if (dropWins(state,x,z,player) && ++count>=limit) return count;
    if (state.variant==="tilt") for (const direction of tiltDirections) if (tiltWins(state,direction,player) && ++count>=limit) return count;
    return count;
  }

  const api={create,at,landing,legalActions,play,claim,finishBoard,geometry,index,dropWins,countThreats};
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  root.VierCube=api;
})(globalThis);

