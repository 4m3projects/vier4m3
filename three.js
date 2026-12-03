"use strict";

(() => {
  const R=VierThree, Cube=R.cube, {t,url:localUrl}=VierLanguage, $=id=>document.getElementById(id);
  const el=document.documentElement;
  const setup=$("three-setup"), match=$("three-match"), out=$("three-out"), input=$("three-in");
  const board=$("three-board"), grid=$("three-grid"), svg=$("three-cube");
  const storageKey="vier4m3.three.v1";
  const de=new Map([...document.querySelectorAll("[data-en]")].map(node=>[node,node.textContent]));
  const deAria=new Map([...document.querySelectorAll("[data-aria-en]")].map(node=>[node,node.getAttribute("aria-label")]));
  const partButtons=[...document.querySelectorAll("[data-action]")];
  const yawStart=.55, pitchStart=.48;
  let frame=null,state=null,seat=0,hash=0,notice=null,feedback=null;
  let previous=[], selection=null, yaw=yawStart, pitch=pitchStart, dragging=null, drawRequest=0;
  let lastStarter=0, setupError=false, moveHistory=[], redoHistory=[];
  const file=globalThis.VierOffline;
  function label(player){return frame?.[4]?.[player-1]||t("Spieler ","Player ")+player;}
  function setupNames(){return R.players.map(p=>$("three-name-"+p).value.trim());}
  function readArgs(){
    return [$("three-kind").value,Number($("three-size").value),Number($("three-target").value),$("three-rotation").value,
      Number($("three-angle").value),$("three-clear").value!=="off",$("three-clear").value==="points"?Number($("three-goal").value):0,$("three-manual").checked,$("three-palette").value];
  }
  function applySetup(args,names){
    const c=R.create(args)?.c;
    if(!c)return;
    for(const id of ["kind","size","target","rotation","angle","palette"])$("three-"+id).value=c[id];
    $("three-clear").value=c.clear?(c.goal?"points":"open"):"off";
    $("three-goal").value=c.goal||300;
    $("three-manual").checked=c.manual;
    if(Array.isArray(names))R.players.forEach(p=>{$("three-name-"+p).value=typeof names[p-1]==="string"?names[p-1].slice(0,24):"";});
    syncSetup();
  }
  function syncSetup(){
    const cube=$("three-kind").value==="cube",max=cube?Number($("three-size").value):5;
    $("three-size-label").hidden=!cube;
    $("three-angle-label").hidden=$("three-rotation").value==="off";
    $("three-goal-label").hidden=$("three-clear").value!=="points";
    $("three-goal").disabled=$("three-goal-label").hidden;
    for(const option of $("three-target").options)option.disabled=Number(option.value)>max;
    if(Number($("three-target").value)>max)$("three-target").value=String(max);
  }
  setup.addEventListener("change",syncSetup);
  try{
    const prefs=JSON.parse(localStorage.getItem(storageKey));
    if(prefs)applySetup(prefs.args,prefs.names);
  }catch{}
  syncSetup();

  function randomId(){
    const words=new Uint32Array(2);
    if(globalThis.crypto?.getRandomValues)crypto.getRandomValues(words);
    else for(let i=0;i<2;i++)words[i]=Math.random()*2**32;
    return Array.from(words,n=>n.toString(36).padStart(7,"0")).join("");
  }
  function boot(data,mySeat){
    const rebuilt=R.restore(data);
    if(!rebuilt)return false;
    setupError=false;$("three-error").hidden=true;
    frame=data;state=rebuilt.state;hash=rebuilt.hash;seat=mySeat;lastStarter=data[2];
    previous=[];moveHistory=[];redoHistory=[];notice=null;feedback=null;input.value="";selection=null;yaw=yawStart;pitch=pitchStart;
    $("three-past").open=false;
    render();
    window.scrollTo({top:0,behavior:"instant"});
    $("three-status").focus({preventScroll:true});
    return true;
  }
  function start(mySeat,args=readArgs(),names=setupNames(),starter=lastStarter||1,id=randomId()){
    if(!setup.reportValidity()||!R.create(args))return false;
    try{localStorage.setItem(storageKey,JSON.stringify({args,names}));}catch{}
    return boot([1,id,starter,args,names,[]],mySeat);
  }
  function encodedLink(player){
    if(!frame||frame[5].length>1800)return null;
    const bytes=new TextEncoder().encode(JSON.stringify(frame));
    const blob=btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
    if(blob.length>3600)return null;
    const url=localUrl(file?.canonicalUrl??new URL("./zu-dritt.html",location.href));
    url.searchParams.set("seat",String(player));
    url.hash="drei="+blob;
    return url.href;
  }
  function importMatch(){
    const token=location.hash.match(/^#drei=([A-Za-z0-9_-]{1,3600})$/)?.[1];
    const mySeat=Number(new URLSearchParams(location.search).get("seat"));
    if(!token||!R.players.includes(mySeat))return false;
    try{
      const data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(token.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0))));
      return boot(data,mySeat);
    }catch{return false;}
  }
  function stripInvite(){
    const u=new URL(location.href);
    if(u.hash.startsWith("#drei=")){u.hash="";u.searchParams.delete("seat");history.replaceState(null,"",u);}
  }
  function modal(id,trigger){
    const dialog=$(id);
    dialog.querySelector(".dialog-body").scrollTop=0;
    dialog.showModal();
    dialog.querySelector(".close").focus();
    dialog.addEventListener("close",()=>{if(trigger.isConnected&&!trigger.hidden)trigger.focus({preventScroll:true});},{once:true});
  }
  for(const button of document.querySelectorAll("[data-open]"))button.addEventListener("click",()=>{
    if(button.dataset.open==="three-invite")showLinks();
    if(button.dataset.open==="three-settings")$("three-theme").value=VierTheme.read();
    modal(button.dataset.open,button);
  });
  $("three-theme").addEventListener("change",e=>VierTheme.set(e.target.value));
  if(file)document.querySelector('[data-open="three-download"]').hidden=true;
  async function copy(field,status){
    if(!field.value)return;
    try{await navigator.clipboard.writeText(field.value);status.textContent=t("Kopiert.","Copied.");}
    catch{field.focus();field.select();status.textContent=t("Zum Kopieren markiert.","Selected for copying.");}
  }
  function showLinks(){
    const target=$("three-invite-links"), status=$("three-invite-notice");
    target.replaceChildren();status.textContent="";
    for(const player of R.players.filter(p=>p!==seat)){
      const link=encodedLink(player);
      if(!link){status.textContent=t("Dieser Partielink ist zu lang. Tauscht die Zugcodes weiter aus.","This match link is too long. Keep exchanging move codes.");return;}
      const group=document.createElement("div"),title=document.createElement("label"),field=document.createElement("input"),copyButton=document.createElement("button");
      group.className="friend-field";field.id="three-link-"+player;title.htmlFor=field.id;
      title.textContent=label(player)+(frame[4][player-1]?t(" · Spieler "," · Player ")+player:"");
      field.readOnly=true;field.value=link;
      copyButton.type="button";copyButton.textContent=t("Kopieren","Copy");
      copyButton.addEventListener("click",()=>copy(field,status));
      group.append(title,field,copyButton);target.append(group);
    }
  }
  setup.addEventListener("submit",e=>{e.preventDefault();start(0);});
  $("three-join").addEventListener("click",()=>{
    if(!setup.reportValidity())return;
    const choices=$("three-role-choices");
    choices.replaceChildren(...R.players.map(p=>{
      const b=document.createElement("button");b.type="button";b.dataset.seat=p;
      b.textContent=t("Starten als ","Start as ")+(setupNames()[p-1]||t("Spieler ","Player ")+p);
      b.addEventListener("click",()=>{
        $("three-role").close();
        if(start(p)){$("three-share").click();}
      });
      return b;
    }));
    modal("three-role",$("three-join"));
  });
  $("three-end").addEventListener("click",()=>{
    applySetup(frame[3],frame[4]);state=null;seat=0;stripInvite();render();
    window.scrollTo({top:0,behavior:"instant"});$("three-kind").focus({preventScroll:true});
  });
  $("three-next").addEventListener("click",()=>{
    if(state?.phase!=="done")return;
    const args=frame[3],names=frame[4],starter=R.next(frame[2]);
    // Everyone with the completed round derives the same new id, without another exchange.
    const id=seat?R.replayId(hash):randomId();
    stripInvite();
    applySetup(args,names);
    start(seat,args,names,starter,id);
  });

  function mayAct(action,incoming=false){
    return state && (!seat || (incoming ? R.owner(state,action)!==seat : R.owner(state,action)===seat));
  }
  function apply(action,incoming=false){
    if(!state||!mayAct(action,incoming))return false;
    const before=state,next=R.step(state,action);
    if(!next)return false;
    if(!seat){moveHistory.push({state,hash});redoHistory.length=0;}
    const actor=R.owner(state,action),code=action+"-"+R.key(hash,state,action);
    if(seat&&!incoming){previous.push({action,code,actor});previous=previous.slice(-8);}
    state=next;frame[5].push(action);hash=R.checksum(action+";",hash);selection=null;notice=null;feedback=null;
    if(before.turn!==state.turn){yaw=yawStart;pitch=pitchStart;}
    if(R.parse(action)&&/^[A-G]?[1-7]$/.test(action))VierSound.drop();
    render();
    return true;
  }
  function traverse(back){
    const from=back?moveHistory:redoHistory,to=back?redoHistory:moveHistory;
    if(!state||seat||!from.length)return;
    const saved=from.pop();
    const action=back?frame[5].pop():saved.action;
    if(!back)frame[5].push(action);
    to.push({state,hash,action});
    state=saved.state;hash=saved.hash;
    selection=null;yaw=yawStart;pitch=pitchStart;feedback=null;render();
  }
  $("three-undo").addEventListener("click",()=>traverse(true));
  $("three-redo").addEventListener("click",()=>traverse(false));
  function scrollPlay(){
    const aim=state?.c.kind==="cube"?$("three-space"):board;
    if(aim && !aim.hidden)aim.scrollIntoView({block:"nearest",behavior:"instant"});
  }
  $("three-receive").addEventListener("submit",e=>{
    e.preventDefault();
    if(!seat)return;
    const code=R.parse(input.value);
    const messages={
      invalid:["Bitte trage den vollständigen kopierten Zugcode ein.","Paste the full copied move code."],
      old:["Der Code passt nicht zum Spielstand. Prüft die Reihenfolge oder gleicht per Partielink ab.","This code does not match your position. Check the order or sync using a match link."],
      own:["Hier kommen nur Codes der anderen beiden hinein.","Only enter codes from the other two players here."],
      illegal:["Dieser Zug ist jetzt nicht möglich.","This move is not available now."]
    };
    if(!code?.key)notice=messages.invalid;
    else if(code.key!==R.key(hash,state,code.action))notice=messages.old;
    else if(!mayAct(code.action,true))notice=messages.own;
    else {
      const by=R.owner(state,code.action);
      if(apply(code.action,true)){
        input.value="";input.blur();scrollPlay();
        notice=[label(by)+": "+code.action+" übernommen.",label(by)+": "+code.action+" applied."];
      }else notice=messages.illegal;
    }
    renderCodes();
  });
  $("three-copy").addEventListener("click",()=>copy(out,$("three-notice")));
  function renderCodes(){
    $("three-code").hidden=!state||!seat;
    if(!state||!seat)return;
    $("three-seat").textContent=t("Du: ","You: ")+label(seat)+(frame[4][seat-1]?t(" · Spieler "," · Player ")+seat:"");
    input.placeholder=t("Zugcode einfügen","Paste move code");
    $("three-in-label").textContent=state.turn!==seat&&state.phase!=="done"?
      t("Code von ","Code from ")+label(state.turn):t("Code eintragen","Enter move code");
    const last=previous.at(-1);
    out.value=last?.code??"";
    out.placeholder=t("Noch kein Zug","No move yet");
    $("three-copy").disabled=!last;
    $("three-past").hidden=previous.length<2;
    const list=previous.slice(0,-1).reverse().map(({code})=>code);
    if($("three-past-list").textContent!==list.join(""))$("three-past-list").replaceChildren(...list.map(code=>{
      const row=document.createElement("li");row.textContent=code;return row;
    }));
    $("three-notice").textContent=notice?t(...notice):"";
  }
  new ResizeObserver(()=>{
    el.style.setProperty("--three-code-height",$("three-code").offsetHeight+"px");
  }).observe($("three-code"));

  function stone(player,win,cleared){
    const tile=document.createElement("span");
    tile.className="three-stone three-p"+player+(win?" three-hot":"")+(cleared?" three-clear":"");
    tile.textContent=String(player);tile.setAttribute("aria-label",player?label(player):t("Leer","Empty"));
    return tile;
  }
  let flatSize="";
  function drawBoard(){
    const cols=state.columns, rows=state.rows, geometry=rows+"x"+cols;
    if(flatSize!==geometry){
      flatSize=geometry;
      const controls=document.createElement("div"),stones=document.createElement("div");
      controls.className=stones.className="three-tiles";
      for(let x=0;x<cols;x++){
        const b=document.createElement("button"),action=String(x+1);
        b.textContent=action;b.type="button";b.dataset.drop=action;
        b.addEventListener("click",()=>apply(action));controls.append(b);
      }
      board.replaceChildren(controls,stones);
    }
    board.style.setProperty("--three-cols",cols);
    for(const b of board.firstElementChild.children){
      const action=b.dataset.drop;
      b.setAttribute("aria-label",t("Spalte ","Column ")+action);
      b.disabled=state.phase!=="drop"||!mayAct(action)||!R.landing(state,action);
    }
    const hot=new Set(state.wins.map(v=>v.join(","))),clear=new Set(state.phase==="clear"?R.fullSlices(state):[]);
    board.lastElementChild.replaceChildren(...state.board.flatMap((row,y)=>row.map((p,x)=>stone(p,hot.has(y+","+x),clear.has(y)))));
  }
  const ns="http://www.w3.org/2000/svg";
  function shape(tag,attrs,parent=svg){
    const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
    parent.append(e);return e;
  }
  function project(x,y,z){
    const n=state.size,s=(n-1)/2,scale=275/n;
    const xx=x-s,zz=z-s,yy=y-s;
    const a=xx*Math.cos(yaw)-zz*Math.sin(yaw);
    const depth=xx*Math.sin(yaw)+zz*Math.cos(yaw);
    return [320+scale*a,220-scale*(yy*Math.cos(pitch)+depth*Math.sin(pitch)),depth*Math.cos(pitch)-yy*Math.sin(pitch)];
  }
  function drawCube(){
    if(!state||state.c.kind!=="cube")return;
    const n=state.size,s=n-.5;
    const idx=Array.from({length:n},(_,i)=>i);
    const poly=points=>points.map(p=>project(...p).slice(0,2).join(",")).join(" ");
    svg.replaceChildren();
    for(const y of [-.5,s]){
      shape("polygon",{points:poly([[-.5,y,-.5],[s,y,-.5],[s,y,s],[-.5,y,s]]),class:"three-net"});
    }
    for(const x of [-.5,s])for(const z of [-.5,s])shape("polyline",{points:poly([[x,-.5,z],[x,s,z]]),class:"three-net"});
    for(const x of idx)for(const z of idx)shape("polyline",{points:poly([[x,-.5,z],[x,s,z]]),class:"three-net",opacity:".32"});
    if(state.phase==="clear")for(const y of R.fullSlices(state))shape("polygon",{points:poly([[-.5,y,-.5],[s,y,-.5],[s,y,s],[-.5,y,s]]),class:"three-clear"});
    const balls=[];
    const wins=new Set(state.wins.map(v=>v.join(",")));
    for(const x of idx)for(const y of idx)for(const z of idx){
      const p=Cube.at(state,x,y,z);
      if(p)balls.push({coords:[x,y,z],tile:project(x,y,z),p,win:wins.has([x,y,z].join(","))});
    }
    if(selection){
      const point=R.landing(state,selection);
      if(point)balls.push({tile:project(...point),p:state.turn,ghost:true});
    }
    balls.sort((a,b)=>a.tile[2]-b.tile[2]);
    const radius=82/n;
    for(const {tile:[x,y],p,win,ghost} of balls){
      shape("circle",{cx:x,cy:y,r:radius,class:"three-ball three-p"+p+(win?" three-hot":""),opacity:ghost?.44:1});
      shape("text",{x,y,"font-size":Math.max(10,65/n)}).textContent=p;
    }
    if(pitch>.12&&state.phase==="drop"&&mayAct("A1")){
      for(const x of idx)for(const z of idx){
        const code=String.fromCharCode(65+x)+(z+1);
        if(!R.landing(state,code))continue;
        const y=s,delta=.34;
        shape("polygon",{points:poly([[x-delta,y,z-delta],[x+delta,y,z-delta],[x+delta,y,z+delta],[x-delta,y,z+delta]]),
          "data-cell":code,class:"three-mouth"+(selection===code?" current":"")});
      }
    }
  }
  function scheduleDraw(){
    if(drawRequest)return;
    drawRequest=requestAnimationFrame(()=>{drawRequest=0;drawCube();});
  }
  function camera(direction,step=.16){
    if(direction==="L"||direction==="R")yaw+=direction==="L"?-step:step;
    else pitch=Math.max(-1.22,Math.min(1.22,pitch+(direction==="F"?step:-step)));
    scheduleDraw();
  }
  for(const b of document.querySelectorAll("[data-view]")){
    let startTimer=0,repeatTimer=0,repeated=false;
    const stop=()=>{clearTimeout(startTimer);clearInterval(repeatTimer);};
    b.addEventListener("click",()=>{if(!repeated)camera(b.dataset.view);repeated=false;});
    b.addEventListener("pointerdown",e=>{
      if(!e.isPrimary||e.button!==0)return;
      repeated=false;b.setPointerCapture?.(e.pointerId);
      startTimer=setTimeout(()=>{repeated=true;repeatTimer=setInterval(()=>camera(b.dataset.view,.075),32);},290);
    });
    for(const event of ["pointercancel","pointerup","lostpointercapture"])b.addEventListener(event,stop);
  }
  svg.addEventListener("pointerdown",e=>{
    if(e.button!==0||dragging)return;
    dragging={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,code:e.target.dataset.cell};
    svg.setPointerCapture?.(e.pointerId);
  });
  svg.addEventListener("pointermove",e=>{
    if(!dragging||dragging.id!==e.pointerId)return;
    const x=e.clientX-dragging.x,y=e.clientY-dragging.y;
    if(!dragging.moved&&Math.hypot(x,y)<5)return;
    dragging.moved=true;dragging.x=e.clientX;dragging.y=e.clientY;
    yaw+=x*.012;pitch=Math.max(-1.22,Math.min(1.22,pitch+y*.009));scheduleDraw();
  });
  svg.addEventListener("pointerup",e=>{
    if(dragging?.id!==e.pointerId)return;
    if(!dragging.moved&&dragging.code)selectCell(dragging.code);
    dragging=null;
  });
  svg.addEventListener("pointercancel",()=>{dragging=null;});
  let gridSize=0;
  function selectCell(code){
    if(!state||state.phase!=="drop"||!mayAct(code)||!R.landing(state,code))return;
    selection=code;renderCube();
    $("three-throw").scrollIntoView({block:"nearest",behavior:"instant"});
  }
  function renderCube(){
    const n=state.size;
    if(gridSize!==n){
      gridSize=n;grid.style.setProperty("--three-cols",n);grid.replaceChildren();
      for(let z=0;z<n;z++)for(let x=0;x<n;x++){
        const b=document.createElement("button"),code=String.fromCharCode(65+x)+(z+1);
        b.textContent=code;b.type="button";b.dataset.drop=code;
        b.addEventListener("click",()=>selectCell(code));grid.append(b);
      }
    }
    for(const b of grid.children){
      const code=b.dataset.drop,landing=R.landing(state,code);
      b.setAttribute("aria-pressed",String(selection===code));
      b.setAttribute("aria-label",landing?code+" · "+t("Ebene ","Layer ")+(landing[1]+1):code+t(" · voll"," · full"));
      b.disabled=state.phase!=="drop"||!mayAct(code)||!landing;
    }
    const point=selection?R.landing(state,selection):null;
    $("three-throw").disabled=!point;
    $("three-preview").textContent=point?selection+" · "+t("Ebene ","Layer ")+(point[1]+1):t("Klicke oben auf den Würfel oder wähle eine Spalte unten.","Select a column on top of the cube or in the grid below.");
    scheduleDraw();
  }
  $("three-throw").addEventListener("click",()=>{if(selection)apply(selection);});
  for(const b of partButtons)b.addEventListener("click",()=>{
    if(!apply(b.dataset.action)&&b.dataset.action==="W"){
      feedback=["Noch keine eigene Gewinnreihe.","No winning line of your own yet."];render();
    }
  });
  function render(){
    setup.hidden=!!state;match.hidden=!state;
    el.classList.toggle("three-active",!!state);
    el.classList.toggle("three-remote",!!state&&!!seat);
    el.classList.toggle("three-complete",state?.phase==="done");
    renderCodes();
    if(!state)return;
    el.dataset.threePalette=state.c.palette;
    const cube=state.c.kind==="cube",done=state.phase==="done";
    $("three-share").hidden=!seat;
    $("three-undo").hidden=$("three-redo").hidden=!!seat;
    $("three-undo").disabled=!moveHistory.length;
    $("three-redo").disabled=!redoHistory.length;
    VierResult.show($("three-result-title"),$("three-result-points"),done?{
      winner:state.winner,winnerName:label(state.winner),reason:state.wonBy==="simultaneous"?"both":state.wonBy,
      points:state.c.clear&&state.c.goal?state.scores.map((points,i)=>({player:i+1,name:label(i+1),points})):null
    }:null,t);
    $("three-next").hidden=!done;
    $("three-replay-hint").hidden=!done||!seat;
    $("three-replay-hint").textContent=t("Für die Revanche tippt ihr auf allen Geräten auf „Nochmal“.","To replay, select ‘Play again’ on every device.");
    board.hidden=cube;$("three-space").hidden=!cube;
    const message=done?
      state.winner?t(label(state.winner)+(state.wonBy==="points"?" gewinnt nach Punkten!":" gewinnt!"),label(state.winner)+(state.wonBy==="points"?" wins on points!":" wins!")):
      state.wonBy==="simultaneous"?t("Unentschieden. Mehrere haben eine Gewinnreihe.","Draw. More than one player made a winning line."):t("Unentschieden. Das Spielfeld ist voll.","Draw. The board is full."):
      label(state.turn)+" · "+(state.phase==="clear"?t("Räumen bestätigen","Confirm clearing"):
        state.phase==="rotate"?t("Drehen bestätigen","Confirm the rotation"):
        state.phase==="final-claim"?t("Sieg ansagen oder beenden","Claim a win or end"):
        seat&&seat!==state.turn?t("Bitte den Zugcode eintragen","Enter their move code"):t("ist am Zug","to move"));
    $("three-status").textContent=(feedback?t(...feedback)+" ":"")+message;
    $("three-players").replaceChildren(...R.players.map(p=>{
      const row=document.createElement("li");
      if(!done&&state.turn===p)row.setAttribute("aria-current","true");
      row.append(stone(p,false,false),document.createTextNode(label(p)+(state.c.clear&&state.c.goal?": "+state.scores[p-1]:"")));
      return row;
    }));
    if(state.c.clear&&state.c.goal){
      const goal=document.createElement("li");goal.textContent=t("Ziel: ","Target: ")+state.c.goal;$("three-players").append(goal);
    }
    const dirs=R.directions(state);
    for(const b of partButtons){
      const action=b.dataset.action;
      b.hidden=done||(action==="C"?state.phase!=="clear":action==="W"?!R.mayClaim(state):
        action==="X"?state.phase!=="final-claim":!(dirs.includes(action)&&(state.phase==="rotate"||(state.phase==="drop"&&state.c.rotation==="optional"))));
      b.disabled=!mayAct(action);
      if(action==="C")b.textContent=cube?t("Ebene(n) räumen","Clear layer(s)"):t("Reihe(n) räumen","Clear row(s)");
    }
    $("three-moves").hidden=partButtons.every(b=>b.hidden);
    if(cube)renderCube();else drawBoard();
  }
  function translate(){
    for(const [n,german] of de)n.textContent=t(german,n.dataset.en);
    for(const [n,german] of deAria)n.setAttribute("aria-label",t(german,n.dataset.ariaEn));
    if(setupError)$("three-error").textContent=t("Dieser Partielink konnte nicht geöffnet werden.","This match link could not be opened.");
  }
  document.addEventListener("vier-language-change",()=>{translate();render();if($("three-invite").open)showLinks();});
  function importOrRender(){
    if(!importMatch()){
      if(location.hash.startsWith("#drei=")){setupError=true;$("three-error").hidden=false;}
      render();
    }
    translate();
  }
  window.addEventListener("hashchange",importOrRender);
  importOrRender();
})();
