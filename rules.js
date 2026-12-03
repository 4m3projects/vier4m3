"use strict";

const VierRules = (() => {
  const CLASSIC = Object.freeze({ rows: 6, columns: 7, target: 4 });
  const vectors = [[0, 1], [1, 0], [1, 1], [1, -1]];

  function create(config = CLASSIC, variant = "classic") {
    const { rows, columns, target } = config;
    if (![rows, columns, target].every(Number.isInteger) || rows < 1 || columns < 1 || target < 2 || target > Math.max(rows, columns)) {
      throw new RangeError("Ungültige Spielfeldgröße");
    }
    return {
      rows, columns, target,
      variant: variant === "rotate" ? "rotate" : "classic", orientation: 0,
      board: Array.from({ length: rows }, () => Array(columns).fill(0)),
      turn: 1, winner: 0, winning: [], draws: false, drawReason: null, moves: 0, last: null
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

  function rotateAndSettle(state) {
    const board = Array.from({length:state.rows},()=>Array(state.columns).fill(0));
    let last=null;
    for (let c=0; c<state.columns; c++) {
      const col=state.columns-1-c;
      let target=state.rows-1;
      for (let r=0; r<state.rows; r++) {
        const stone=state.board[r][c];
        if (!stone) continue;
        board[target][col]=stone;
        if (state.last?.[0]===r && state.last?.[1]===c) last=[target,col];
        target--;
      }
    }
    return { ...state, board, last, orientation:(state.orientation+180)%360 };
  }

  function prepare(state, col) {
    if (state.winner || state.draws) return null;
    const row = landing(state, col);
    if (row < 0) return null;
    const board = state.board.slice();
    board[row] = board[row].slice();
    board[row][col] = state.turn;
    const dropped = { ...state, board, moves: state.moves + 1, last: [row,col] };
    const immediate=lineAt(dropped,row,col,state.turn);
    if (immediate.length) {
      const settled={ ...dropped, winner:state.turn, winning:immediate, turn:3-state.turn };
      return { dropped:settled, settled, rotated:false };
    }
    const full=dropped.moves===state.rows*state.columns;
    if (state.variant !== "rotate") {
      const settled={ ...dropped, draws:full, drawReason:full?"full":null, turn:3-state.turn };
      return { dropped:settled, settled, rotated:false };
    }
    const rotated=rotateAndSettle(dropped);
    const one=winningCells(rotated,1);
    const two=winningCells(rotated,2);
    const winner=one.length && !two.length ? 1 : two.length && !one.length ? 2 : 0;
    const both=Boolean(one.length && two.length);
    const draws=both || (full && !winner);
    const settled={
      ...rotated, turn:3-state.turn, winner, draws,
      drawReason:both?"both":draws?"full":null,
      winning:both ? [...one,...two] : winner===1 ? one : winner===2 ? two : []
    };
    return { dropped, settled, rotated:true };
  }

  function play(state, col) {
    return prepare(state,col)?.settled ?? null;
  }

  function orderedMoves(state) {
    return Array.from({length: state.columns}, (_, i) => i)
      .filter(c => landing(state,c) >= 0)
      .sort((a,b) => Math.abs(a-(state.columns-1)/2) - Math.abs(b-(state.columns-1)/2));
  }

  function evaluate(state, player) {
    let n = 0;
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
    if (state.variant === "rotate" || state.rows!==6 || state.columns!==7 || state.target!==4) return computer(state,depth);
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

  return { CLASSIC, create, landing, play, prepare, computer, deepComputer, isStrategic, randomMove };
})();
if (typeof module !== "undefined" && module.exports) module.exports = VierRules;
