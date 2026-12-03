(function(){
  "use strict";
  const rules=globalThis.VierCube;
  const $=id=>document.getElementById(id);
  const el=document.documentElement;
  const offline=globalThis.VierOffline;
  const optionsKey="vier4m3.cube-settings.v1";
  const paletteKey="vier4m3.palette.v1";
  const palettes={mint:["Türkis","Violett"],sun:["Blau","Orange"],mono:["Weiß","Schwarz"]};
  function read(key){try{return localStorage.getItem(key);}catch{return null;}}
  function save(key,value){try{localStorage.setItem(key,value);}catch{}}
  function int(value,min,max,fallback){return Number.isInteger(value)&&value>=min&&value<=max?value:fallback;}
  let src={};
  try { src=JSON.parse(read(optionsKey)) || {}; } catch {}
  let size=int(src.size,3,7,4);
  let target=int(src.target,3,5,4);
  if(target>size)size=target;
  let mode=src.mode==="local"?"local":"cpu";
  let level=int(src.level,1,5,3);
  let starter=src.starter===2?2:1;
  let variant=src.variant==="tilt"?"tilt":"classic";
  let manualWin=src.manualWin===true;
  let palette=Object.hasOwn(palettes,read(paletteKey))?read(paletteKey):"mint";
  el.dataset.palette=palette;
  function saveOptions(){save(optionsKey,JSON.stringify({size,target,mode,level,starter,variant,manualWin}));}
  function newState(){return rules.create({size,target,variant,manualWin,starter:mode==="cpu"?starter:1});}
  const startView={yaw:-0.58,pitch:Math.PI/6};
  const camera={...startView,layer:-1,selected:null,animation:0,drag:null};
  let state=newState(), history=[], future=[], worker=null, clock=0, deadline=0, serial=0, pendingTilt=null;
  let cpuWait=false, claimFeedback="";
  const tiltNames={left:"links",right:"rechts",forward:"vorn",back:"hinten"};
  const chooseGrid=$("cube-drop-grid");
  const layer=$("cube-layer");
  const svg=$("cube-view"), stage=$("cube-stage");
  const noMotion=matchMedia("(prefers-reduced-motion: reduce)");
  const cells=[];
  let drawnSize=0;
  let workerBlob="";
  function cpuTurn(){return mode==="cpu"&&state.turn===2&&!state.winner&&!state.draw;}
  function fullBoard(){return manualWin&&state.board.every(Boolean)&&!state.winner&&!state.draw;}
  function canClaim(){return manualWin&&!state.winner&&!state.draw&&!!state.last&&
    (mode==="local" || (state.last.player===1&&cpuWait));}
  function spaceName(x,z){return String.fromCharCode(65+x)+(z+1);}
  function cellAt(s,x,y,z){return rules.at(s,x,y,z);}
  function spot(x,z){let y=0;while(y<size&&cellAt(state,x,y,z))y++;return y;}
  function pointKey(p){return p.x+","+p.y+","+p.z;}
  function coordinate(x,y,z){return {x,y,z};}
  function projection(){
    const n=state.size;
    const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);
    const pitchCos=Math.cos(camera.pitch),pitchSin=Math.sin(camera.pitch);
    const center=(n-1)/2;
    const scale=241/n;
    return (p)=>{
      const x=p.x-center,y=p.y-center,z=p.z-center;
      const depth=x*s+z*c, horizontal=x*c-z*s;
      return {x:320+scale*horizontal,y:215+scale*(-y*pitchCos+depth*pitchSin),depth:depth*pitchCos+y*pitchSin};
    };
  }
  function draw(){
    camera.animation=0;
    stage.dataset.yaw=camera.yaw.toFixed(5);
    stage.dataset.pitch=camera.pitch.toFixed(5);
    const n=state.size, map=projection(), low=-0.5,high=n-.5;
    const rounded=n=>Number(n.toFixed(2));
    const xy=p=>`${rounded(p.x)},${rounded(p.y)}`;
    function line(a,b,cls){a=map(a);b=map(b);return `<line x1="${rounded(a.x)}" y1="${rounded(a.y)}" x2="${rounded(b.x)}" y2="${rounded(b.y)}" class="${cls}"/>`;}
    function rectangle(y,cls){
      const ps=[coordinate(low,y,low),coordinate(high,y,low),coordinate(high,y,high),coordinate(low,y,high)].map(map);
      return `<polygon points="${ps.map(xy).join(" ")}" class="${cls}"/>`;
    }
    function edges(){
      const front=[],rear=[];
      for(let axis=0;axis<3;axis++)for(const p of [low,high])for(const q of [low,high]){
        const a=[p,q],b=[p,q];a.splice(axis,0,low);b.splice(axis,0,high);
        const pa=coordinate(...a),pb=coordinate(...b);
        const near=map(pa).depth+map(pb).depth>=0;
        (near?front:rear).push(line(pa,pb,near?"frame":"back-frame"));
      }
      return {front:front.join(""),rear:rear.join("")};
    }
    const frame=edges();
    const sheet=camera.layer;
    const network=[rectangle(low,"base"),frame.rear];
    if(sheet>=0) network.push(rectangle(sheet+.04,"layer"));
    for(let i=1;i<n;i++){
      const d=i-.5;
      for(const y of [low,high]) {
        network.push(line(coordinate(d,y,low),coordinate(d,y,high),"net"));
        network.push(line(coordinate(low,y,d),coordinate(high,y,d),"net"));
      }
    }
    for(let y=1;y<n;y++){
      const d=y-.5;
      for(const edge of [low,high]) {
        network.push(line(coordinate(low,d,edge),coordinate(high,d,edge),"net"));
        network.push(line(coordinate(edge,d,low),coordinate(edge,d,high),"net"));
      }
    }
    const win=new Set(state.winning.map(pointKey));
    const objects=[];
    for(let y=0;y<n;y++)for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const p=cellAt(state,x,y,z);
      if(!p)continue;
      const isWin=win.has(pointKey({x,y,z}));
      objects.push({...map({x,y,z}),p,isWin,dim:sheet>=0&&sheet!==y&&!isWin});
    }
    const show=camera.selected;
    let ghost;
    if(show&&show.x<n&&show.z<n&&!cpuTurn()&&!state.winner&&!state.draw){
      const y=spot(show.x,show.z);
      if(y<n)ghost={...map({x:show.x,y,z:show.z}),ghost:true};
    }
    if(ghost)objects.push(ghost);
    objects.sort((a,b)=>a.depth-b.depth);
    const r=101/n;
    const stones=objects.map(o=>{
      const x=rounded(o.x),y=rounded(o.y);
      if(o.ghost)return `<circle cx="${x}" cy="${y}" r="${r}" class="drop-ghost"/>`;
      const p=String(o.p);
      const mark=o.p===1
        ?`<circle cx="${x}" cy="${y}" r="${rounded(r*.36)}" class="stone-mark p1"/>`
        :`<path d="M ${x} ${rounded(y-r*.39)} l ${rounded(r*.39)} ${rounded(r*.39)} ${rounded(-r*.39)} ${rounded(r*.39)} ${rounded(-r*.39)} ${rounded(-r*.39)} Z" class="stone-mark p2"/>`;
      return `<g${o.dim?' opacity=".18"':""}><circle cx="${x}" cy="${y}" r="${r}" class="ball p${p}${o.isWin?" win":""}" fill="url(#cube-ball-${p})"/>${mark}</g>`;
    });
    const tags=[];
    for(let i=0;i<n;i++){
      for(const [p,label] of [[coordinate(i,high,high+.3),String.fromCharCode(65+i)],[coordinate(low-.31,high,i),String(i+1)]]){
        const {x,y}=map(p);
        tags.push(`<text x="${rounded(x)}" y="${rounded(y+5)}" class="axis-label">${label}</text>`);
      }
    }
    svg.innerHTML=`<defs><radialGradient id="cube-ball-1" cx="32%" cy="24%" r="75%">
      <stop offset="0" stop-color="#fff"/><stop offset=".37" style="stop-color:var(--stone1)"/><stop offset="1" style="stop-color:var(--stone1)"/>
      </radialGradient><radialGradient id="cube-ball-2" cx="31%" cy="23%" r="77%">
      <stop offset="0" stop-color="#e0e9fa"/><stop offset=".35" style="stop-color:var(--stone2)"/><stop offset="1" style="stop-color:var(--stone2)"/>
      </radialGradient></defs>${network.join("")}${stones.join("")}${frame.front}${tags.join("")}`;
  }
  function queueDraw(){if(!camera.animation)camera.animation=requestAnimationFrame(draw);}
  const viewDirections={left:[-Math.PI/7,0],right:[Math.PI/7,0],up:[0,Math.PI/12],down:[0,-Math.PI/12]};
  function setView(yaw,pitch){
    camera.yaw=yaw;
    camera.pitch=Math.max(-Math.PI*.475,Math.min(Math.PI*.475,pitch));
    queueDraw();
  }
  function viewChange(direction){
    const [yaw,pitch]=viewDirections[direction];
    setView(camera.yaw+yaw,camera.pitch+pitch);
  }
  function resetView(){
    const drag=camera.drag;
    camera.drag=null;stage.classList.remove("dragging");
    if(drag&&svg.hasPointerCapture(drag.id))svg.releasePointerCapture(drag.id);
    setView(startView.yaw,startView.pitch);
  }
  for(const name of Object.keys(viewDirections)) $("cube-view-"+name).addEventListener("click",()=>viewChange(name));
  $("cube-orbit").addEventListener("keydown",event=>{
    if(event.target.id!=="cube-orbit")return;
    if(event.key==="Home"){event.preventDefault();resetView();return;}
    const direction={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down"}[event.key];
    if(direction){event.preventDefault();viewChange(direction);}
  });
  svg.addEventListener("pointerdown",e=>{
    if(!e.isPrimary||e.button!==0)return;
    camera.drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:camera.yaw,pitch:camera.pitch,moves:false};
  });
  svg.addEventListener("pointermove",e=>{
    const d=camera.drag;
    if(d?.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.moves){
      if(Math.hypot(dx,dy)<5)return;
      d.moves=true;stage.classList.add("dragging");
      if(!svg.hasPointerCapture(e.pointerId))svg.setPointerCapture(e.pointerId);
    }
    setView(d.yaw+dx*.012,d.pitch+dy*.013);
  });
  function dragEnd(e){if(camera.drag?.id===e.pointerId){camera.drag=null;stage.classList.remove("dragging");}}
  for(const name of ["pointerup","pointercancel","lostpointercapture","pointerleave"]) svg.addEventListener(name,e=>{
    if(name==="pointerleave"&&svg.hasPointerCapture(e.pointerId))return;
    dragEnd(e);
  });
  function grid(){
    if(drawnSize===size)return;
    drawnSize=size;cells.length=0;chooseGrid.replaceChildren();
    chooseGrid.style.setProperty("--cube-size",size);
    layer.replaceChildren(new Option("Alle Ebenen","all"));
    for(let y=0;y<size;y++)layer.add(new Option(y===0?"1 · Unterste Ebene":y===size-1?size+" · Oberste Ebene":(y+1)+" · Ebene",y));
    if(camera.layer>=size)camera.layer=-1;
    layer.value=camera.layer<0?"all":String(camera.layer);
    for(let z=0;z<size;z++)for(let x=0;x<size;x++){
      const b=document.createElement("button");
      b.type="button";b.className="cube-cell";
      b.textContent=spaceName(x,z);b.dataset.x=x;b.dataset.z=z;
      function preview(){camera.selected={x,z};queueDraw();}
      b.addEventListener("mouseenter",preview);
      b.addEventListener("mouseleave",()=>{if(document.activeElement!==b){camera.selected=null;queueDraw();}});
      b.addEventListener("focus",preview);
      b.addEventListener("blur",()=>{camera.selected=null;queueDraw();});
      b.addEventListener("click",()=>human({type:"drop",x,z}));
      b.addEventListener("keydown",event=>{
        const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
        if(!dir)return;
        event.preventDefault();
        const xx=(x+size+dir[0])%size,zz=(z+size+dir[1])%size;
        cells[zz*size+xx]?.focus();
      });
      chooseGrid.append(b);cells.push(b);
    }
  }
  layer.addEventListener("change",()=>{camera.layer=layer.value==="all"?-1:Number(layer.value);render();});
  function render(){
    grid();
    const blocked=cpuTurn()||!!state.winner||state.draw||fullBoard();
    const count=state.board.reduce((n,p)=>p?n+1:n,0);
    const last=state.last;
    let message;
    if(state.winner)message=mode==="cpu"?(state.winner===1?"Du gewinnst!":"Der Computer gewinnt."):`${palettes[palette][state.winner-1]} gewinnt!`;
    else if(state.draw)message="Unentschieden.";
    else if(fullBoard())message="Der Würfel ist voll.";
    else if(cpuWait)message="Dein Zug ist fertig.";
    else if(pendingTilt)message=`Der Computer möchte nach ${tiltNames[pendingTilt.direction]} kippen.`;
    else if(mode==="cpu")message=state.turn===1?"Du bist dran.":"Der Computer ist dran …";
    else message=`${palettes[palette][state.turn-1]} ist am Zug.`;
    if(!state.winner&&!state.draw&&!pendingTilt&&last?.player&&last.player!==state.turn){
      const who=mode==="cpu"?(last.player===1?"Du":"Computer"):palettes[palette][last.player-1];
      if(last.type==="drop")message+=` ${who}: ${spaceName(last.x,last.z)}, Ebene ${last.y+1}.`;
      if(last.type==="tilt")message+=` ${who}: nach ${tiltNames[last.direction]} gekippt.`;
    }
    const live=$("cube-status");
    if(live.textContent!==message)live.textContent=message;
    $("cube-claim-actions").hidden=!canClaim();
    $("cube-pass-turn").hidden=!(canClaim()&&(cpuWait||fullBoard()));
    $("cube-pass-turn").textContent=fullBoard()?"Ohne Ansage beenden":"Computer spielen lassen";
    $("cube-claim-feedback").textContent=claimFeedback;
    $("cube-count").textContent=count+" / "+state.board.length;
    $("cube-marker").className=`marker p${state.winner||state.turn}`;
    $("cube-marker").hidden=state.draw;
    for(const b of cells){
      const {x,z}=b.dataset, XX=Number(x), ZZ=Number(z);
      const name=spaceName(XX,ZZ), y=spot(XX,ZZ);
      const here=camera.layer>=0?cellAt(state,XX,camera.layer,ZZ):0;
      const selectText=camera.layer<0?"":` Ebene ${camera.layer+1}: ${here?palettes[palette][here-1]:"frei"}.`;
      b.dataset.levelPlayer=String(here);
      b.setAttribute("aria-label",y<size?`${name}, Einwurf landet auf Ebene ${y+1}.${selectText}`:`${name}, voll.${selectText}`);
      b.disabled=blocked||y>=size;
    }
    $("cube-tilts").hidden=variant!=="tilt";
    $("cube-tilt-confirm").hidden=!pendingTilt;
    $("cube-tilt-choices").hidden=Boolean(pendingTilt);
    $("cube-tilt-label").textContent=pendingTilt?`Computer: nach ${tiltNames[pendingTilt.direction]} kippen`:"Statt einzuwerfen: Würfel kippen";
    for(const b of document.querySelectorAll("[data-tilt]"))b.disabled=blocked;
    $("cube-undo").disabled=!history.length;
    $("cube-redo").disabled=!future.length;
    $("cube-mode-cpu").setAttribute("aria-pressed",String(mode==="cpu"));
    $("cube-mode-local").setAttribute("aria-pressed",String(mode==="local"));
    $("cube-level-wrap").hidden=mode!=="cpu";$("cube-starter-wrap").hidden=mode!=="cpu";
    queueDraw();
  }
  function cancel(){
    serial++;
    clearTimeout(clock);clearTimeout(deadline);
    worker?.terminate();worker=null;
  }
  function matches(a,b){
    return a?.type===b.type&&(b.type==="drop"?a.x===b.x&&a.z===b.z:a.direction===b.direction);
  }
  function schedule(){
    cancel();
    if(!cpuTurn()||pendingTilt||cpuWait||fullBoard())return;
    const snapshot=state, id=serial;
    clock=setTimeout(()=>{
      if(id!==serial)return;
      const legal=rules.legalActions(snapshot);
      function finish(action){
        if(id!==serial)return;
        if(!legal.some(a=>matches(action,a)))action=legal[0];
        cancel();
        if(!action)return;
        if(action.type==="tilt"){pendingTilt=action;render();return;}
        commit(action);
      }
      function fallback(){
        let action=null;
        if(level>1&&snapshot.size<=4)try{action=rules.choose(snapshot,level,{timeMs:1,maxDepth:1});}catch{}
        finish(action||legal[Math.floor(Math.random()*legal.length)]);
      }
      try {
        if(offline?.workerSource&&!workerBlob)workerBlob=URL.createObjectURL(new Blob([offline.workerSource],{type:"text/javascript"}));
        worker=new Worker(workerBlob||"./cube-computer.js?v=2");
        worker.onmessage=e=>{if(e.data.id===id)finish(e.data.action);};
        worker.onerror=fallback;
        worker.postMessage({state:snapshot,level,id});
        deadline=setTimeout(fallback,1300);
      } catch {fallback();}
    },noMotion.matches?40:140);
  }
  function available(){return !cpuTurn()&&!state.winner&&!state.draw&&!fullBoard();}
  function snapshot(){return {state,pendingTilt,cpuWait,claimFeedback};}
  function restore(frame){
    cancel();
    if(state.turn!==frame.state.turn || state.turns!==frame.state.turns)resetView();
    state=frame.state;pendingTilt=frame.pendingTilt;cpuWait=frame.cpuWait;claimFeedback=frame.claimFeedback;
    render();schedule();
  }
  function commit(action){
    const next=rules.play(state,action);
    if(!next||next===state)return false;
    resetView();
    state=manualWin ? rules.finishBoard(rules.claim(next,2)) : next;
    pendingTilt=null;claimFeedback="";
    render();schedule();
    return true;
  }
  function human(action){
    if(!available())return;
    const before=snapshot(), next=rules.play(state,action);
    if(!next||next===state)return;
    resetView();
    history.push(before);future=[];state=next;claimFeedback="";
    cpuWait=manualWin&&mode==="cpu";
    render();schedule();
  }
  $("cube-claim").addEventListener("click",()=>{
    if(!canClaim())return;
    const next=rules.claim(state,state.last.player);
    if(next===state){
      claimFeedback="Keine eigene passende Reihe.";
      render();
      return;
    }
    history.push(snapshot());future=[];state=next;cpuWait=false;claimFeedback="";
    render();schedule();
  });
  $("cube-pass-turn").addEventListener("click",()=>{
    if(!canClaim())return;
    if(fullBoard()){
      history.push(snapshot());future=[];state=rules.finishBoard(state);
    }else if(!cpuWait)return;
    cpuWait=false;claimFeedback="";
    render();schedule();
  });
  for(const b of document.querySelectorAll("[data-tilt]"))b.addEventListener("click",()=>human({type:"tilt",direction:b.dataset.tilt}));
  $("cube-tilt-confirm").addEventListener("click",()=>{if(pendingTilt&&cpuTurn())commit(pendingTilt);});
  $("cube-undo").addEventListener("click",()=>{if(history.length){future.push(snapshot());restore(history.pop());}});
  $("cube-redo").addEventListener("click",()=>{if(future.length){history.push(snapshot());restore(future.pop());}});
  function syncOptions(){
    $("cube-size").value=String(size);$("cube-target").value=String(target);
    $("cube-manual-win").checked=manualWin;
    $("cube-level").value=String(level);$("cube-starter").value=String(starter);$("cube-variant").value=variant;
  }
  function reset(){
    cancel();pendingTilt=null;history=[];future=[];cpuWait=false;claimFeedback="";
    camera.selected=null;resetView();state=newState();syncOptions();render();schedule();
  }
  $("cube-reset").addEventListener("click",reset);
  $("cube-size").addEventListener("change",e=>{size=Number(e.target.value);if(target>size)target=size;saveOptions();reset();});
  $("cube-target").addEventListener("change",e=>{target=Number(e.target.value);if(target>size)size=target;saveOptions();reset();});
  $("cube-manual-win").addEventListener("change",e=>{manualWin=e.target.checked;saveOptions();reset();});
  $("cube-variant").addEventListener("change",e=>{variant=e.target.value;saveOptions();reset();});
  $("cube-starter").addEventListener("change",e=>{starter=Number(e.target.value);saveOptions();reset();});
  $("cube-level").addEventListener("change",e=>{level=Number(e.target.value);saveOptions();if(cpuTurn())schedule();});
  for(const m of ["cpu","local"]) $("cube-mode-"+m).addEventListener("click",()=>{if(mode!==m){mode=m;saveOptions();reset();}});
  function bindModal(buttonId,dialogId,before){
    const button=$(buttonId),dialog=$(dialogId);
    button.addEventListener("click",()=>{before?.();dialog.showModal();});
    dialog.addEventListener("close",()=>{if(!button.hidden)button.focus({preventScroll:true});});
  }
  bindModal("cube-help-open","cube-help");
  bindModal("cube-download-open","cube-download");
  if(offline)$("cube-download-open").hidden=true;
  const settings=$("cube-settings");
  bindModal("settings-open","cube-settings",()=>{
    settings.querySelector(`input[name=theme][value="${VierTheme.read()}"]`).checked=true;
    settings.querySelector(`input[name=palette][value="${palette}"]`).checked=true;
  });
  settings.addEventListener("change",e=>{
    const {name,value}=e.target;
    if(name==="theme")VierTheme.set(value);
    if(name==="palette"&&Object.hasOwn(palettes,value)){
      palette=value;el.dataset.palette=value;save(paletteKey,value);render();
    }
  });
  window.addEventListener("storage",e=>{
    if(e.key!==paletteKey)return;
    const value=read(paletteKey);
    palette=Object.hasOwn(palettes,value)?value:"mint";
    el.dataset.palette=palette;render();
  });
  function canonical(){return offline?.canonicalUrl||new URL("./wuerfel.html",location.href).href;}
  bindModal("cube-share-open","cube-share",()=>{
    $("cube-share-url").value=canonical();$("cube-share-status").textContent="";
    $("cube-native-share").hidden=typeof navigator.share!=="function";
  });
  $("cube-share-copy").addEventListener("click",async()=>{
    try {await navigator.clipboard.writeText(canonical());$("cube-share-status").textContent="Link kopiert.";}
    catch {$("cube-share-url").select();$("cube-share-status").textContent="Der Link ist zum Kopieren markiert.";}
  });
  $("cube-native-share").addEventListener("click",async()=>{try{await navigator.share({title:"Vier4M3 · Würfel",url:canonical()});}catch{}});
  $("cube-focus-open").addEventListener("click",()=>{
    el.classList.add("focus-mode");
    const result=el.requestFullscreen?.();
    result?.catch(()=>{});
    $("cube-focus-exit").focus();
  });
  function exitFocus(){
    el.classList.remove("focus-mode");
    if(document.fullscreenElement)document.exitFullscreen?.()?.catch(()=>{});
    $("cube-focus-open").focus();
  }
  $("cube-focus-exit").addEventListener("click",exitFocus);
  document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement)el.classList.remove("focus-mode");});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]")&&el.classList.contains("focus-mode"))exitFocus();});
  syncOptions();render();schedule();
})();

