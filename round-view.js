"use strict";

(() => {
  const root=document.documentElement;
  const start=document.getElementById("round-start"), leave=document.getElementById("round-leave");
  const actions=document.getElementById("round-play-actions");
  const wrap=document.getElementById("round-play");
  const items=[...document.querySelectorAll(".dock .history-button,.dock #share-open,.dock #cube-share-open")].map(node=>{
    const home=document.createComment("Partie-Werkzeug");node.before(home);return {home,node};
  });
  let active=false, reset=null, leaveHook=null;
  function show(value){
    active=value;
    root.classList.toggle("round-live",value);
    root.classList.toggle("round-setup",!value);
    wrap.inert=!value;
    for(const {node,home} of items){
      if(value&&node.parentElement!==actions)actions.append(node);
      if(!value&&node.parentElement===actions)home.after(node);
    }
  }
  function stop(){
    show(false);
    const url=new URL(location.href);
    if(url.hash.startsWith("#partie=")){
      url.hash="";url.searchParams.delete("play");url.searchParams.delete("seat");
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
  show(false);
  globalThis.VierRound={show,stop,active:()=>active,bind(onReset,onLeave){ reset=onReset;leaveHook=onLeave; }};
})();
