"use strict";

(() => {
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const shownWinners=new WeakMap();
  let ready=document.readyState==="complete";
  document.addEventListener("DOMContentLoaded",()=>{ready=true;},{once:true});

  let celebration=null;
  function clearCelebration(){
    if(!celebration)return;
    celebration.remove();
    celebration=null;
  }
  motion.addEventListener("change",()=>{if(motion.matches)clearCelebration();});
  function celebrate(){
    clearCelebration();
    const confetti=document.createElement("span");
    confetti.className="round-confetti";
    confetti.setAttribute("aria-hidden","true");
    const colours=["#15a393","#a067df","#f4bf35","#3d75d8","#ef7069","#55b770"];
    // Spread both axes, including the sides of a narrow game board on wide screens.
    const columns=innerWidth<600?8:12, rows=7;
    for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
      const i=row*columns+col;
      const piece=document.createElement("i");
      piece.style.setProperty("--piece-colour",colours[(i+row)%colours.length]);
      piece.style.setProperty("--piece-x",(100*(col+.16+((i*73)%67)/100)/columns)+"%");
      piece.style.setProperty("--piece-y",(100*(row+.1+((i*37)%59)/100)/rows)+"%");
      piece.style.setProperty("--piece-drift",((i*37)%120-60)+"px");
      piece.style.setProperty("--piece-spin",((i*109)%940-470)+"deg");
      piece.style.setProperty("--piece-delay",(i*23)%240+"ms");
      piece.style.setProperty("--piece-length",8+(i%5)+"px");
      confetti.append(piece);
    }
    (document.fullscreenElement||document.body).append(confetti);
    celebration=confetti;
    setTimeout(()=>{if(celebration===confetti)clearCelebration();},1900);
  }

  // The outcome and the point order are separate: a line can win against a higher score.
  function showResult(title,list,data,t){
    const visible=Boolean(data),winnerId=data?.winner??0;
    const newWinner=winnerId&&shownWinners.get(title)!==winnerId;
    shownWinners.set(title,winnerId);
    title.hidden=list.hidden=!visible;
    if(!visible){clearCelebration();if(title.textContent||title.firstChild)title.replaceChildren();list.replaceChildren();return;}
    const {winner,winnerName,reason,points,you}=data;
    const headline=winner?(you?(reason==="points"?t("Du gewinnst nach Punkten!","You win on points!"):t("Du gewinnst!","You win!")):reason==="points"?t(winnerName+" gewinnt nach Punkten!",winnerName+" wins on points!") :
      t(winnerName+" gewinnt!",winnerName+" wins!")):
      reason==="both"?t("Unentschieden: mehrere Gewinnreihen","Draw: multiple winning lines"):
      t("Unentschieden","Draw");
    if(title.textContent!==headline)title.textContent=headline;
    if(newWinner&&ready&&!motion.matches)celebrate();
    list.hidden=!points?.length;
    if(!points?.length){list.replaceChildren();return;}
    const ordered=points.slice().sort((a,b)=>b.points-a.points||a.player-b.player);
    let place=0;
    const labels=ordered.map(({name,points},i)=>{
      if(i===0||points!==ordered[i-1].points)place=i+1;
      return t(place+". "+name+" · "+points+" Punkte",place+". "+name+" · "+points+" points");
    });
    if(list.textContent!==labels.join(""))list.replaceChildren(...labels.map(label=>{
      const li=document.createElement("li");li.textContent=label;return li;
    }));
  }
  globalThis.VierResult={show:showResult};
  if(!document.getElementById("round-start"))return;
  const root=document.documentElement;
  const start=document.getElementById("round-start"), leave=document.getElementById("round-leave");
  const actions=document.getElementById("round-play-actions");
  const wrap=document.getElementById("round-play");
  const result=document.getElementById("round-result"), again=document.getElementById("round-again");
  const end=document.getElementById("round-end"), hint=document.getElementById("round-again-hint");
  const items=[...document.querySelectorAll(".dock .history-button,.dock #share-open,.dock #cube-share-open")].map(node=>{
    const home=document.createComment("Partie-Werkzeug");node.before(home);return {home,node};
  });
  let active=false, reset=null, leaveHook=null, replay=null, complete=false;
  function finish(data,remote=false){
    complete=active&&Boolean(data);
    result.hidden=!complete;
    showResult(document.getElementById("round-result-title"),document.getElementById("round-result-points"),
      complete?data:null,globalThis.VierLanguage.t);
    hint.hidden=!remote;
    hint.textContent=globalThis.VierLanguage.t("Für die Revanche tippt ihr auf beiden Geräten auf „Nochmal“.","To replay, select ‘Play again’ on both devices.");
    root.classList.toggle("round-complete",complete);
  }
  function show(value){
    active=value;
    root.classList.toggle("round-live",value);
    root.classList.toggle("round-setup",!value);
    wrap.inert=!value;
    if(!value)finish(false);
    for(const {node,home} of items){
      if(value&&node.parentElement!==actions)actions.append(node);
      if(!value&&node.parentElement===actions)home.after(node);
    }
  }
  function stop(){
    show(false);
    const url=new URL(location.href);
    if(url.hash.startsWith("#partie=")){
      url.hash="";
      for(const key of ["play","seat","mid","p1","p2"])url.searchParams.delete(key);
      try {history.replaceState(null,"",url);}catch{}
    }
    leaveHook?.();
    reset?.();
    window.scrollTo({top:0,behavior:"instant"});
    start.focus({preventScroll:true});
  }
  start.addEventListener("click",()=>{
    if(active)return;
    show(true);reset?.();
    window.scrollTo({top:0,behavior:"instant"});
    leave.focus({preventScroll:true});
  });
  leave.addEventListener("click",stop);
  end.addEventListener("click",stop);
  again.addEventListener("click",()=>{
    if(!complete)return;
    replay?.();
    reset?.();
    window.scrollTo({top:0,behavior:"instant"});
    (root.classList.contains("code-match")?document.getElementById("friend-toggle"):leave).focus({preventScroll:true});
  });
  show(false);
  globalThis.VierRound={show,stop,finish,active:()=>active,bind(onReset,onLeave,onReplay){ reset=onReset;leaveHook=onLeave;replay=onReplay; }};
})();
