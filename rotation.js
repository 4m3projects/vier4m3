"use strict";

const VierRotation = (() => {
  // A column has six cells plus a sentinel. Two 28/21-bit words avoid BigInt
  // in the inner loop. The companion position is the flipped and settled
  // board without a new stone. A drop only changes one column in each view.
  const ORDER=[3,2,4,1,5,0,6];
  const BASE=2**28;
  const B0=(1<<21)|(1<<14)|(1<<7)|1;
  const B1=(1<<14)|(1<<7)|1;
  const V0=B0*63,V1=B1*63;
  const WIN=10000;
  const INTERRUPTED={};
  const bits0=[],bits1=[],masks0=[],masks1=[];
  for(let col=0;col<7;col++) {
    const shift=(col%4)*7;
    bits0.push(col<4?1<<shift:0);
    bits1.push(col<4?0:1<<shift);
    masks0.push(bits0[col]*63);
    masks1.push(bits1[col]*63);
  }

  function four(lo,hi,d) {
    const pairsLo=lo & ((lo>>>d)|(hi<<(28-d)));
    const pairsHi=hi & (hi>>>d);
    return (pairsLo & ((pairsLo>>>(d+d))|(pairsHi<<(28-d-d)))) || (pairsHi & (pairsHi>>>(d+d)));
  }
  function won(lo,hi) {
    return Boolean(four(lo,hi,1)||four(lo,hi,7)||four(lo,hi,6)||four(lo,hi,8));
  }

  function pack(state) {
    const p={a0:0,a1:0,b0:0,b1:0,fa0:0,fa1:0,fb0:0,fb1:0,o0:0,o1:0,fo0:0,fo1:0};
    for(let c=0;c<7;c++) {
      let height=0;
      for(let r=5;r>=0 && state.board[r][c];r--) height++;
      for(let h=0;h<height;h++) {
        const mine=state.board[5-h][c]===state.turn;
        const other=6-c, fheight=height-1-h;
        const x0=bits0[c]<<h,x1=bits1[c]<<h, y0=bits0[other]<<fheight,y1=bits1[other]<<fheight;
        if(mine) { p.a0|=x0;p.a1|=x1;p.fa0|=y0;p.fa1|=y1; }
        else { p.b0|=x0;p.b1|=x1;p.fb0|=y0;p.fb1|=y1; }
      }
    }
    p.o0=p.a0|p.b0;p.o1=p.a1|p.b1;p.fo0=p.fa0|p.fb0;p.fo1=p.fa1|p.fb1;
    return p;
  }
  function mirrorDrop(lo,hi,col,mine) {
    const m0=masks0[col],m1=masks1[col];
    return [
      (lo&~m0)|((lo&m0)<<1)|(mine?bits0[col]:0),
      (hi&~m1)|((hi&m1)<<1)|(mine?bits1[col]:0)
    ];
  }
  function move(p,c,put0,put1,left,makeChild=true) {
    const a0=p.a0|put0,a1=p.a1|put1;
    if(won(a0,a1)) return {col:c, value:WIN+left-1, outcome:"before"};
    const d=6-c;
    const [fa0,fa1]=mirrorDrop(p.fa0,p.fa1,d,true);
    const [fb0,fb1]=mirrorDrop(p.fb0,p.fb1,d,false);
    const own=won(fa0,fa1), other=won(fb0,fb1);
    if(own&&other) return {col:c,value:0,outcome:"both"};
    if(own) return {col:c,value:WIN+left-1,outcome:"after"};
    if(other) return {col:c,value:-WIN-left+1,outcome:"gift"};
    if(left===1) return {col:c,value:0,outcome:"full"};
    if(!makeChild) return {col:c,outcome:"continue"};
    return {col:c,outcome:"continue",next:{
      a0:fb0,a1:fb1,b0:fa0,b1:fa1,fa0:p.b0,fa1:p.b1,fb0:a0,fb1:a1,
      o0:fa0|fb0,o1:fa1|fb1,fo0:p.o0|put0,fo1:p.o1|put1
    }};
  }

  const windows=[];
  for(let r=0;r<6;r++)for(let c=0;c<7;c++)for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
    if(r+3*dr>=6||c+3*dc<0||c+3*dc>=7) continue;
    let lo=0,hi=0;
    for(let k=0;k<4;k++) {
      const col=c+k*dc,height=r+k*dr;
      lo|=bits0[col]<<height;hi|=bits1[col]<<height;
    }
    windows.push([lo,hi]);
  }
  function count(n) {
    n-= (n>>>1)&0x55555555;
    n=(n&0x33333333)+((n>>>2)&0x33333333);
    return (((n+(n>>>4))&0x0F0F0F0F)*0x01010101)>>>24;
  }
  function pattern(a0,a1,b0,b1) {
    const w=[0,1,6,16,30];
    let value=0;
    for(let i=0;i<windows.length;i++) {
      const [m0,m1]=windows[i],x0=a0&m0,x1=a1&m1,y0=b0&m0,y1=b1&m1;
      if(!(y0|y1) && (x0|x1)) value+=w[count(x0)+count(x1)];
      if(!(x0|x1) && (y0|y1)) value-=w[count(y0)+count(y1)];
    }
    return value;
  }
  function heuristic(p,gifts,live) {
    // Both orientations matter, not just the visible rows. Prefer more
    // playable continuations and penalize columns that gift the opponent four.
    return pattern(p.a0,p.a1,p.b0,p.b1) +
      2*pattern(p.fa0,p.fa1,p.fb0,p.fb1) + 2*live - 9*gifts;
  }
  function legalMoves(p,left,makeChild) {
    const legal0=(p.o0+B0)&V0,legal1=(p.o1+B1)&V1;
    const moves=[];
    for(const c of ORDER) {
      const m0=legal0&masks0[c],m1=legal1&masks1[c];
      if(!(m0|m1))continue;
      moves.push(move(p,c,m0,m1,left,makeChild));
    }
    return moves;
  }
  const time=()=>performance.now();

  function createSearch(state) {
    if(state.variant!=="rotate"||state.rows!==6||state.columns!==7||state.target!==4) {
      throw new RangeError("Die Drehsuche erwartet ein 7 × 6-Drehfeld");
    }
    const root=pack(state);
    const remaining=42-state.moves;
    const table=new Map();
    let nodes=0,deadline=Infinity,maxNodes=Infinity,rootChoice=null;

    function score(p,left,depth,alpha,beta,atRoot=false) {
      nodes++;
      if(nodes>maxNodes || ((nodes&127)===1 && time()>=deadline)) throw INTERRUPTED;
      const key=p.a0+p.o0+BASE*(p.a1+p.o1);
      const entry=table.get(key);
      if(!atRoot && entry && entry.depth>=depth &&
        (entry.bound===0||(entry.bound<0&&entry.value<=alpha)||(entry.bound>0&&entry.value>=beta))) return entry.value;

      const moves=legalMoves(p,left,depth>0);
      if(entry) {
        const i=moves.findIndex(m=>m.col===entry.col);
        if(i>0) { const [pick]=moves.splice(i,1); moves.unshift(pick); }
      }
      let gifts=0, live=0, best=-Infinity, choice=null;
      for(const m of moves) {
        if(m.value>=WIN) { if(atRoot) rootChoice=m.col; return m.value; }
        if(m.outcome==="gift") gifts++;
        if(m.outcome==="continue") live++;
        else if(m.value>best) { best=m.value;choice=m.col; }
      }
      if(!live) { if(atRoot) rootChoice=choice;return best===-Infinity?0:best; }
      if(!depth) return Math.max(best,heuristic(p,gifts,live));
      const original=alpha;
      alpha=Math.max(alpha,best);
      if(alpha<beta) for(const m of moves) {
        if(!m.next) continue;
        const v=-score(m.next,left-1,depth-1,-beta,-alpha);
        if(v>best) { best=v;choice=m.col; }
        alpha=Math.max(alpha,best);
        if(alpha>=beta)break;
      }
      if(atRoot) rootChoice=choice;
      if(table.size<90000 || entry) {
        table.set(key,{depth,col:choice,value:best,bound:best<=original?-1:best>=beta?1:0});
      }
      return best;
    }
    function replyPressure(p,left,depth) {
      let count=0, immediate=0;
      for(const m of legalMoves(p,left,true)) {
        const value=m.next ? -score(m.next,left-1,Math.max(0,depth-1),-Infinity,Infinity) : m.value;
        if(value>=WIN) { count++;if(m.outcome==="before")immediate+=2;else if(m.outcome==="after")immediate++; }
      }
      return count*16+immediate;
    }

    function chooseHarderDefense(value,depth) {
      let difficulty=Infinity;
      const moves=legalMoves(root,remaining,true);
      const current=moves.find(m=>m.col===rootChoice);
      if(current?.next) difficulty=replyPressure(current.next,remaining-1,depth-1);
      for(const m of moves) {
        if(!m.next||m.col===rootChoice)continue;
        if(-score(m.next,remaining-1,depth-1,-Infinity,Infinity)!==value)continue;
        const pressure=replyPressure(m.next,remaining-1,depth-1);
        if(pressure<difficulty) { difficulty=pressure;rootChoice=m.col; }
      }
      return Number.isFinite(difficulty)?Math.floor(difficulty/16):null;
    }

    return {
      at(depth,options={}) {
        if(state.winner||state.draws||remaining<=0) return null;
        nodes=0;rootChoice=null;
        const d=Math.min(remaining,Math.max(1,Math.trunc(depth)));
        deadline=options.deadline??Infinity;
        maxNodes=options.maxNodes??Infinity;
        try {
          const value=score(root,remaining,d,-Infinity,Infinity,true);
          let winningReplies=null;
          if(value<=-WIN && d>=2) {
            try { winningReplies=chooseHarderDefense(value,d); }
            catch(error) { if(error!==INTERRUPTED) throw error; }
          }
          return {col:rootChoice,depth:d,nodes,score:value,solved:Math.abs(value)>=WIN||d===remaining,winningReplies};
        } catch(error) {
          if(error===INTERRUPTED)return null;
          throw error;
        }
      },
      inspect() {
        return legalMoves(root,remaining,true).map(m=>{
          if(!m.next) return {col:m.col,outcome:m.outcome};
          const board=Array.from({length:6},()=>Array(7).fill(0));
          for(let c=0;c<7;c++)for(let h=0;h<6;h++) {
            const x0=bits0[c]<<h,x1=bits1[c]<<h;
            if((x0&m.next.a0)||(x1&m.next.a1)) board[5-h][c]=3-state.turn;
            if((x0&m.next.b0)||(x1&m.next.b1)) board[5-h][c]=state.turn;
          }
          return {col:m.col,outcome:m.outcome,board};
        });
      }
    };
  }
  return {createSearch};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=VierRotation;
