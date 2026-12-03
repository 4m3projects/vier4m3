"use strict";

const VierRules = (() => {
  const CLASSIC = Object.freeze({ rows: 6, columns: 7, target: 4 });
  const vectors = [[0, 1], [1, 0], [1, 1], [1, -1]];

  function create(config = CLASSIC, variant = "classic", clearRows = false, options={}) {
    const { rows, columns, target } = config;
    if (![rows, columns, target].every(Number.isInteger) || rows < 1 || columns < 1 || target < 2 || target > Math.max(rows, columns)) {
      throw new RangeError("Ungültige Spielfeldgröße");
    }
    return {
      rows, columns, target,
      variant: variant === "rotate" ? "rotate" : "classic", orientation: 0,
      angle:options.angle===90?90:180, rotationPolicy:options.rotationPolicy==="optional"?"optional":"required",
      manualVictory:options.manualVictory===true, actor:0,
      clearRows:clearRows===true, scores:[0,0], stones:0, finishReason:null,
      pointLimit:clearRows===true && options.points!==false ? (Number.isInteger(options.goal) && options.goal>=1 && options.goal<=9999 ? options.goal : 300) : null,
      board: Array.from({ length: rows }, () => Array(columns).fill(0)),
      turn: options.startingPlayer===2?2:1, winner: 0, winning: [], draws: false, drawReason: null, moves: 0, last: null
    };
  }

  function landing(state, col) {
    if (!Number.isInteger(col) || col < 0 || col >= state.columns) return -1;
    for (let r = state.rows - 1; r >= 0; r--) if (state.board[r][col] === 0) return r;
    return -1;
  }

  function lineAt(state, row, col, player) {
    const { board, target } = state;
    for (const [dr, dc] of vectors) {
      const line = [[row, col]];
      for (let sign of [-1, 1]) {
        let r = row + sign * dr;
        let c = col + sign * dc;
        while (board[r]?.[c] === player) {
          if (sign < 0) line.unshift([r,c]); else line.push([r,c]);
          r += sign * dr; c += sign * dc;
        }
      }
      if (line.length >= target) return line;
    }
    return [];
  }

  function winningCells(state, player) {
    const cells = new Map();
    for (let r=0; r<state.rows; r++) for (let c=0; c<state.columns; c++) {
      if (state.board[r][c] !== player) continue;
      for (const [dr, dc] of vectors) {
        if (state.board[r-dr]?.[c-dc] === player) continue;
        const line = [];
        for (let row=r, col=c; state.board[row]?.[col] === player; row+=dr, col+=dc) {
          line.push([row,col]);
        }
        if (line.length >= state.target) for (const point of line) cells.set(point.join(","),point);
      }
    }
    return [...cells.values()];
  }

  function rotationDirections(state) {
    return state.angle===90?[-90,90]:[180];
  }

  function advancedRotation(state) {
    return state.variant==="rotate"&&(state.angle===90||state.rotationPolicy==="optional");
  }

  function rotateAndSettle(state,direction=180) {
    const quarter=Math.abs(direction)===90;
    const rows=quarter?state.columns:state.rows;
    const columns=quarter?state.rows:state.columns;
    const board=Array.from({length:rows},()=>Array(columns).fill(0));
    let last=null;
    for(let c=0;c<columns;c++) {
      let target=rows-1;
      for(let i=0;i<rows;i++){
        const [oldRow, oldCol]=direction===90 ? [state.rows-1-c,state.columns-1-i] :
          direction===-90 ? [c,i] : [i,state.columns-1-c];
        const stone=state.board[oldRow][oldCol];
        if(!stone)continue;
        board[target][c]=stone;
        if(state.last?.[0]===oldRow&&state.last?.[1]===oldCol)last=[target,c];
        target--;
      }
    }
    return { ...state,rows,columns,board,last,orientation:(state.orientation+direction+360)%360 };
  }

  function clearFullRows(state) {
    const indices=[];
    const points=[0,0];
    for(let i=0;i<state.rows;i++){
      const row=state.board[i];
      if(!row.every(Boolean))continue;
      indices.push(i);
      for(let start=0;start<row.length;){
        let end=start+1;
        while(end<row.length && row[end]===row[start])end++;
        const length=end-start;
        if(state.pointLimit!==null)points[row[start]-1]+=length*2**(length-1);
        start=end;
      }
    }
    if(!indices.length)return {state,event:null};
    const remaining=state.board.filter((_,row)=>!indices.includes(row));
    let last=state.last;
    if(last) {
      const row=last[0];
      last=indices.includes(row)?null:[row+indices.filter(i=>i>row).length,last[1]];
    }
    return {
      state:{
        ...state, board:Array.from({length:indices.length},()=>Array(state.columns).fill(0)).concat(remaining),
        scores:state.scores.map((value,i)=>value+points[i]),
        stones:state.stones-indices.length*state.columns,last
      },
      event:{count:indices.length,points,rows:indices}
    };
  }

  function terminalLines(state,reason) {
    const one=winningCells(state,1),two=winningCells(state,2);
    const both=Boolean(one.length&&two.length);
    const winner=one.length&&!two.length?1:two.length&&!one.length?2:0;
    if(!both&&!winner)return null;
    return {
      ...state, winner, draws:both, drawReason:both?"both":null, finishReason:reason,
      winning:both?[...one,...two]:winner===1?one:two
    };
  }

  function terminalPoints(state) {
    if(state.pointLimit===null)return null;
    const [one,two]=state.scores;
    if(Math.max(one,two)<state.pointLimit || one===two)return null;
    return {...state,winner:one>two?1:2,finishReason:"points"};
  }

  function prepare(state, col, direction) {
    if (state.winner || state.draws) return null;
    const row = landing(state, col);
    if (row < 0) return null;
    const board = state.board.slice();
    board[row] = board[row].slice();
    board[row][col] = state.turn;
    let dropped = { ...state, board, moves: state.moves + 1, actor:state.turn, stones:(state.clearRows||advancedRotation(state)?state.stones:state.moves)+1, last:[row,col] };
    const nextTurn=3-state.turn;
    const immediate=state.manualVictory?[]:lineAt(dropped,row,col,state.turn);
    if(immediate.length){
      const settled={ ...dropped, winner:state.turn, winning:immediate, turn:nextTurn, finishReason:"drop" };
      return { dropped:settled, settled, rotated:false };
    }
    let beforeClear=null, afterClear=null, beforeClearState=null, afterClearState=null;
    if(state.clearRows) {
      const clear=clearFullRows(dropped);
      if(clear.event) beforeClearState=dropped;
      dropped=clear.state;beforeClear=clear.event;
      const winner=beforeClear&&((!state.manualVictory&&terminalLines(dropped,"clear"))||terminalPoints(dropped));
      if(winner) {
        const settled={...winner,turn:nextTurn};
        return { dropped:settled, settled, rotated:false, beforeClear, beforeClearState };
      }
    }
    const metadata={beforeClear,beforeClearState};
    if(state.variant!=="rotate"||state.rotationPolicy==="optional"){
      const full=dropped.stones===state.rows*state.columns;
      const settled={ ...dropped, draws:full, drawReason:full?"full":null, turn:nextTurn };
      return { dropped:settled, settled, rotated:false,...metadata };
    }
    const choices=rotationDirections(state);
    const angle=direction??choices.at(-1);
    if(!choices.includes(angle))return null;
    return rotationResult(dropped,angle,nextTurn,metadata);
  }

  function rotationResult(dropped,direction,nextTurn,metadata={}) {
    let rotated=rotateAndSettle(dropped,direction);
    const outcome=dropped.manualVictory?null:terminalLines(rotated,"rotate");
    const result={dropped,rotated:true,direction,rotatedState:rotated,...metadata};
    if(outcome)return {...result,settled:{...outcome,turn:nextTurn}};
    let afterClear=null,afterClearState=null;
    if(dropped.clearRows){
      const clear=clearFullRows(rotated);
      if(clear.event)afterClearState=rotated;
      rotated=clear.state;afterClear=clear.event;
      const winner=afterClear&&((!dropped.manualVictory&&terminalLines(rotated,"rotate-clear"))||terminalPoints(rotated));
      if(winner)return {...result,settled:{...winner,turn:nextTurn},afterClear,afterClearState};
    }
    const full=rotated.stones===rotated.rows*rotated.columns;
    const settled={ ...rotated,draws:full,drawReason:full?"full":null,turn:nextTurn };
    return {...result,settled,afterClear,afterClearState};
  }

  function prepareRotation(state,direction){
    if(state.variant!=="rotate"||state.rotationPolicy!=="optional"||state.winner||state.draws||!rotationDirections(state).includes(direction))return null;
    const dropped={...state,moves:state.moves+1,actor:state.turn,last:null};
    return {...rotationResult(dropped,direction,3-state.turn),rotationOnly:true};
  }

  function prepareAction(state,action){
    if(action?.type==="drop")return prepare(state,action.col,action.direction);
    if(action?.type==="rotate")return prepareRotation(state,action.direction);
    return null;
  }

  function claimVictory(state,player) {
    if(!state.manualVictory||state.winner||(state.draws&&state.drawReason!=="full")||
       (player!==1&&player!==2)||state.actor!==player)return null;
    const winning=winningCells(state,player);
    if(!winning.length)return null;
    return {...state,winner:player,winning,draws:false,drawReason:null,finishReason:"claim"};
  }

  // Search models a competent player noticing and claiming their OWN line
  // on any publicly visible board snapshot, never adjudicates actual games.
  function searchAction(state,action) {
    const move=prepareAction(state,action);
    if(!move)return null;
    if(!state.manualVictory)return move.settled;
    const {settled,beforeClearState,dropped,rotatedState}=move;
    for(const phase of [beforeClearState,move.rotationOnly?null:dropped,rotatedState,settled]) {
      if(!phase)continue;
      if(phase.winner)return phase;
      const won=claimVictory(phase,state.turn);
      if(won)return won;
    }
    return settled;
  }

  function play(state, col) {
    return prepare(state,col)?.settled ?? null;
  }

  function actions(state){
    if(state.winner||state.draws)return [];
    const moves=orderedMoves(state);
    if(state.variant!=="rotate")return moves.map(col=>({type:"drop",col}));
    const dirs=rotationDirections(state);
    if(state.rotationPolicy==="optional"){
      return [...moves.map(col=>({type:"drop",col})),...dirs.map(direction=>({type:"rotate",direction}))];
    }
    return moves.flatMap(col=>dirs.map(direction=>({type:"drop",col,direction})));
  }

  function orderedMoves(state) {
    return Array.from({length: state.columns}, (_, i) => i)
      .filter(c => landing(state,c) >= 0)
      .sort((a,b) => Math.abs(a-(state.columns-1)/2) - Math.abs(b-(state.columns-1)/2));
  }

  function evaluate(state, player) {
    let n = state.pointLimit!==null ? 8*Math.max(-400,Math.min(400,state.scores[player-1]-state.scores[2-player])) : 0;
    for (let r=0; r<state.rows; r++) for (let c=0; c<state.columns; c++) {
      if (state.board[r][c]) {
        const centrality = state.columns - Math.abs(2*c - state.columns + 1);
        n += state.board[r][c] === player ? centrality : -centrality;
      }
      for (const [dr,dc] of vectors) {
        const rr = r + dr * (state.target-1);
        const cc = c + dc * (state.target-1);
        if (rr >= state.rows || cc < 0 || cc >= state.columns) continue;
        let mine=0, theirs=0;
        for (let k=0; k<state.target; k++) {
          const v = state.board[r+k*dr][c+k*dc];
          if (v === player) mine++; else if (v) theirs++;
        }
        if (mine && !theirs) n += 4 ** mine;
        if (theirs && !mine) n -= 4 ** theirs;
      }
    }
    return n;
  }

  function computer(state, depth = 4) {
    if (state.winner || state.draws) return null;
    const cpu = state.turn;
    function score(s, remaining, alpha, beta) {
      if (s.winner) return s.winner === cpu ? 1e6 + remaining : -1e6 - remaining;
      if (s.draws) return 0;
      if (!remaining) return evaluate(s, cpu);
      if (s.turn === cpu) {
        let high = -Infinity;
        for (const c of orderedMoves(s)) {
          high = Math.max(high, score(play(s,c), remaining-1, alpha, beta));
          alpha = Math.max(alpha, high);
          if (beta <= alpha) break;
        }
        return high;
      }
      let low = Infinity;
      for (const c of orderedMoves(s)) {
        low = Math.min(low, score(play(s,c), remaining-1, alpha, beta));
        beta = Math.min(beta, low);
        if (beta <= alpha) break;
      }
      return low;
    }
    let choice=null, best=-Infinity;
    for (const c of orderedMoves(state)) {
      const result = score(play(state,c), Math.max(1,Math.min(5,Math.trunc(depth)||4))-1, best, Infinity);
      if (result > best) { best=result; choice=c; }
    }
    return choice;
  }

  // Row-clearing positions cannot use a normal Connect Four bitboard:
  // whole rows may disappear and points can end the game before turn 42.
  function createClearSearch(root) {
    if(!root.clearRows)throw new RangeError("Reihensuche erwartet aktiviertes Abräumen");
    const WIN=100000;
    const ABORT={};
    const cache=new Map();
    let nodes=0,deadline=Infinity,maxNodes=Infinity,rootChoice=null;

    function budget() {
      nodes++;
      if(nodes>maxNodes || ((nodes&15)===1 && performance.now()>=deadline))throw ABORT;
    }
    function positionKey(state) {
      return state.moves+"_"+state.turn+"_"+state.scores[0]+","+state.scores[1]+"_"+state.board.map(row=>row.join("")).join("");
    }
    function heuristic(state,safe,gifts) {
      const me=state.turn,them=3-me;
      let value=evaluate(state,me)+3*safe-12*gifts;
      if(state.variant==="rotate"){
        const again=rotateAndSettle(state);
        value=(value+evaluate(again,me))/2;
      }
      if(state.pointLimit!==null) {
        const [own,opponent]=[state.scores[me-1],state.scores[them-1]];
        const progress=x=>Math.min(x/state.pointLimit,2);
        value+=Math.round(140*(progress(own)**2-progress(opponent)**2));
      }
      return value;
    }
    function negamax(state,depth,alpha,beta,ply,atRoot=false) {
      budget();
      const key=positionKey(state),entry=cache.get(key);
      if(!atRoot&&entry&&entry.depth>=depth&&
        (entry.bound===0||(entry.bound<0&&entry.value<=alpha)||(entry.bound>0&&entry.value>=beta)))return entry.value;

      const order=orderedMoves(state);
      if(entry){
        const index=order.indexOf(entry.col);
        if(index>0)order.unshift(...order.splice(index,1));
      }
      const choices=[];
      let best=-Infinity,choice=null,gifts=0;
      for(const col of order){
        const next=play(state,col);
        if(!next)continue;
        if(next.winner===state.turn){
          if(atRoot)rootChoice=col;
          return WIN-ply-1;
        }
        if(next.winner)gifts++;
        if(next.winner||next.draws) {
          const value=next.draws?0:-WIN+ply+1;
          if(value>best){best=value;choice=col;}
        } else choices.push({col,next});
      }
      if(!choices.length){if(atRoot)rootChoice=choice;return best===-Infinity?0:best;}
      if(!depth)return Math.max(best,heuristic(state,choices.length,gifts));

      // Keep PV first; on the remaining moves prefer points that are already
      // banked over speculative material, with all further replies examined.
      if(state.pointLimit!==null&&choices.length>1){
        const mover=state.turn,other=3-mover;
        const value=c=>c.next.scores[mover-1]-c.next.scores[other-1];
        choices.sort((a,b)=>(b.col===entry?.col)-(a.col===entry?.col)||value(b)-value(a));
      }
      const original=alpha;
      alpha=Math.max(alpha,best);
      if(alpha<beta)for(const {col,next} of choices){
        const value=-negamax(next,depth-1,-beta,-alpha,ply+1);
        if(value>best){best=value;choice=col;}
        alpha=Math.max(alpha,best);
        if(alpha>=beta)break;
      }
      if(atRoot)rootChoice=choice;
      if(cache.size<40000||entry){
        cache.set(key,{depth,col:choice,value:best,bound:best<=original?-1:best>=beta?1:0});
      }
      return best;
    }
    return {
      at(depth,options={}){
        if(root.winner||root.draws)return null;
        nodes=0;rootChoice=null;
        const d=Math.max(1,Math.trunc(depth)||1);
        deadline=options.deadline??Infinity;
        maxNodes=options.maxNodes??Infinity;
        try {
          const score=negamax(root,d,-Infinity,Infinity,0,true);
          return {col:rootChoice,depth:d,nodes,score,solved:Math.abs(score)>=WIN-50};
        }catch(error){if(error===ABORT)return null;throw error;}
      }
    };
  }

  // The new rotation variants search explicit actions (not just columns).
  // Dimensions and win checks are taken from the real rule transition.
  function createActionSearch(root) {
    const WIN=100000;
    const ABORT={};
    const cache=new Map();
    const id=a=>a.type+":"+(a.col??"")+":"+(a.direction??"");
    let nodes=0,deadline=Infinity,maxNodes=Infinity,rootChoice=null;
    function score(state,depth,alpha,beta,ply,atRoot=false){
      nodes++;
      if(nodes>maxNodes||((nodes&7)===1&&performance.now()>=deadline))throw ABORT;
      const key=ply+"_"+state.rows+"_"+state.turn+"_"+state.scores[0]+","+state.scores[1]+"_"+state.board.map(r=>r.join("")).join("");
      const hit=cache.get(key);
      if(!atRoot&&hit&&hit.depth>=depth&&(hit.bound===0||(hit.bound<0&&hit.value<=alpha)||(hit.bound>0&&hit.value>=beta)))return hit.value;
      const options=actions(state);
      if(hit){const i=options.findIndex(a=>id(a)===id(hit.action));if(i>0)options.unshift(...options.splice(i,1));}
      const nextMoves=[];
      let best=-Infinity,choice=null,gifts=0;
      for(const action of options){
        const next=searchAction(state,action);
        if(!next)continue;
        if(next.winner===state.turn){if(atRoot)rootChoice=action;return WIN-ply-1;}
        if(next.winner)gifts++;
        if(next.winner||next.draws){
          const value=next.draws?0:-WIN+ply+1;
          if(value>best){best=value;choice=action;}
        }else nextMoves.push({action,next});
      }
      if(!nextMoves.length){if(atRoot)rootChoice=choice;return best===-Infinity?0:best;}
      if(!depth){
        let evaluation=evaluate(state,state.turn)+2*nextMoves.length-10*gifts;
        if(state.pointLimit!==null){
          const progress=score=>Math.min(score/state.pointLimit,2);
          evaluation+=Math.round(140*(progress(state.scores[state.turn-1])**2-progress(state.scores[2-state.turn])**2));
        }
        return Math.max(best,evaluation);
      }
      if(state.pointLimit!==null&&nextMoves.length>1){
        const priority=x=>x.next.scores[state.turn-1]-x.next.scores[2-state.turn];
        nextMoves.sort((a,b)=>priority(b)-priority(a));
      }
      const original=alpha;
      alpha=Math.max(alpha,best);
      if(alpha<beta)for(const {action,next} of nextMoves){
        let value=-score(next,depth-1,-beta,-alpha,ply+1);
        // A tied alpha-beta bound may hide a worse move. Recheck before
        // preferring a drop over a turn spent only rotating.
        if(atRoot&&value===best&&choice?.type==="rotate"&&action.type==="drop"){
          value=-score(next,depth-1,-Infinity,Infinity,ply+1);
        }
        if(value>best || (atRoot&&value===best&&choice?.type==="rotate"&&action.type==="drop")){
          best=value;choice=action;
        }
        alpha=Math.max(alpha,best);
        if(alpha>=beta)break;
      }
      if(atRoot)rootChoice=choice;
      if(cache.size<26000||hit)cache.set(key,{depth,action:choice,value:best,bound:best<=original?-1:best>=beta?1:0});
      return best;
    }
    return {
      at(depth,options={}){
        if(root.winner||root.draws)return null;
        nodes=0;rootChoice=null;
        const d=Math.max(1,Math.trunc(depth)||1);
        deadline=options.deadline??Infinity;maxNodes=options.maxNodes??Infinity;
        try{
          const value=score(root,d,-Infinity,Infinity,0,true);
          return {action:rootChoice,depth:d,nodes,score:value,solved:Math.abs(value)>=WIN-50};
        }catch(error){if(error===ABORT)return null;throw error;}
      }
    };
  }

  const strategy = Object.freeze([0, .25, .5, .75, 1]);
  function isStrategic(level, random = Math.random) {
    return random() < (strategy[level-1] ?? strategy[2]);
  }
  function randomMove(state, random = Math.random) {
    if (state.winner || state.draws) return null;
    const legal = orderedMoves(state);
    return legal[Math.floor(random() * legal.length)] ?? null;
  }

  // Classic 7×6 uses one sentinel bit above each column.
  // Search deeper only off the main thread. The UI can keep the last finished result.
  function deepComputer(state, depth) {
    if (state.winner || state.draws) return null;
    if (state.clearRows || state.variant === "rotate" || state.rows!==6 || state.columns!==7 || state.target!==4) return computer(state,depth);
    if (!state.moves) return 3;
    const order=[3,2,4,1,5,0,6];
    const bottom=order.reduce((a,c)=>a|(1n<<BigInt(c*7)),0n);
    const columns=Array.from({length:7},(_,c)=>63n<<BigInt(c*7));
    const valid=columns.reduce((a,c)=>a|c,0n);
    let pos=0n, mask=0n;
    for(let r=0;r<6;r++) for(let c=0;c<7;c++) {
      if (!state.board[r][c]) continue;
      const bit=1n<<BigInt(c*7+5-r);
      mask|=bit;
      if(state.board[r][c]===state.turn) pos|=bit;
    }
    const table=new Map();
    function wins(b) {
      for(const d of [1n,7n,6n,8n]) {
        const pair=b&(b>>d);
        if (pair&(pair>>(2n*d))) return true;
      }
      return false;
    }
    function moves(b, legal) {
      let winning=0n;
      for(const col of order) {
        const bit=legal&columns[col];
        if(bit && wins(b|bit)) winning|=bit;
      }
      return winning;
    }
    function weigh(b, o, legal) {
      let n=0;
      for(const c of order) {
        const bit=legal&columns[c];
        const weight=4-Math.abs(3-c);
        if(bit && wins(b|bit)) n+=20;
        if(bit && wins(o|bit)) n-=20;
        let x=b&columns[c]; while(x){n+=weight;x&=x-1n;}
        x=o&columns[c]; while(x){n-=weight;x&=x-1n;}
      }
      return n;
    }
    function value(b, occupied, left, horizon, alpha, beta) {
      if (!left) return 0;
      const legal=(occupied+bottom)&valid;
      if(moves(b,legal)) return 2000+left;
      const opponent=b^occupied;
      const reply=moves(opponent,legal);
      if (reply && (reply&(reply-1n))) return -1999-left;
      if (!horizon) return weigh(b,opponent,legal);
      const key=b+occupied;
      const hit=table.get(key);
      if (hit && hit.depth===horizon) {
        if (hit.bound===0 || (hit.bound<0 && hit.n<=alpha) || (hit.bound>0 && hit.n>=beta)) return hit.n;
      }
      let high=-Infinity;
      const orig=alpha;
      for(const c of order) {
        const bit=(reply || legal)&columns[c];
        if(!bit) continue;
        const n=-value(opponent,occupied|bit,left-1,horizon-1,-beta,-alpha);
        if (n>high) high=n;
        if (n>alpha) alpha=n;
        if (alpha>=beta) break;
      }
      if (table.size<50000) table.set(key,{depth:horizon,n:high,bound:high<=orig?-1:high>=beta?1:0});
      return high;
    }
    let choice=null, best=-Infinity;
    const legal=(mask+bottom)&valid;
    const immediate=moves(pos,legal);
    const reply=moves(pos^mask,legal);
    for(const c of order) {
      const bit=legal&columns[c];
      if (!bit) continue;
      if (immediate&bit) return c;
      if (reply && !(reply&(reply-1n)) && (reply&bit)) return c;
      const n=-value(pos^mask,mask|bit,41-state.moves,depth-1,-Infinity,-best);
      if (n>best) { best=n; choice=c; }
    }
    return choice;
  }

  return { CLASSIC, create, landing, play, prepare, computer, deepComputer, createClearSearch, createActionSearch, prepareAction, claimVictory, searchAction, rotationDirections, rotateAndSettle, winningCells, advancedRotation, actions, isStrategic, randomMove };
})();
if (typeof module !== "undefined" && module.exports) module.exports = VierRules;

