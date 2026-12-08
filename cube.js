(function(){
  "use strict";
  const rules=globalThis.VierCube;
  const $=id=>document.getElementById(id);
  const el=document.documentElement;
  const {t, url:localUrl}=globalThis.VierLanguage;
  const offline=globalThis.VierOffline;
  const shareCodec=globalThis.VierShareState;
  const optionsKey="vier4m3.cube-settings.v1";
  const paletteKey="vier4m3.palette.v1";
  const palettes={mint:["Türkis","Violett"],sun:["Blau","Orange"],mono:["Weiß","Schwarz"]};
  const englishPalettes={mint:["Turquoise","Purple"],sun:["Blue","Orange"],mono:["White","Black"]};
  const colours=()=>t(palettes,englishPalettes)[palette];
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
  let clearPlanes=src.clearPlanes===true;
  let tiltAngle=src.tiltAngle===180?180:90;
  let tiltPolicy=src.tiltPolicy==="required"?"required":"optional";
  let palette=Object.hasOwn(palettes,read(paletteKey))?read(paletteKey):"mint";
  el.dataset.palette=palette;
  let importedMatch=false;
  function saveOptions(){if(!importedMatch)save(optionsKey,JSON.stringify({size,target,mode,level,starter,variant,manualWin,clearPlanes,tiltAngle,tiltPolicy}));}
  function newState(){return rules.create({size,target,variant,manualWin,clearPlanes,tiltAngle,tiltPolicy,starter:mode==="cpu"?starter:1});}
  const startView={yaw:-0.58,pitch:Math.PI/6};
  const camera={...startView,layer:-1,selected:null,animation:0,drag:null};
  let state=newState(), history=[], future=[], worker=null, clock=0, deadline=0, serial=0, pendingTilt=null;
  let cpuWait=false, cpuPaused=false, claimFeedback="", selectedDrop=null, turnWork=null;
  const tiltNames={left:"links",right:"rechts",forward:"vorn",back:"hinten",over:"auf den Kopf"};
  const chooseGrid=$("cube-drop-grid");
  const gridInstant=$("cube-grid-instant");
  const gridKey="vier4m3.cube-grid-instant.v2";
  gridInstant.checked=read(gridKey)==="on";
  let gridRequest=0;
  gridInstant.addEventListener("change",()=>{
    ++gridRequest;
    save(gridKey,gridInstant.checked?"on":"off");
    render();
  });
  const layer=$("cube-layer");
  const svg=$("cube-view"), stage=$("cube-stage");
  const noMotion=matchMedia("(prefers-reduced-motion: reduce)");
  const cells=[];
  let drawnSize=0;
  let workerBlob="";
  function cpuTurn(){return mode==="cpu"&&state.turn===2&&!state.winner&&!state.draw;}
  function fullBoard(){return !turnWork&&manualWin&&!clearPlanes&&state.board.every(Boolean)&&!state.winner&&!state.draw;}
  function canClaim(receive=false){return (receive?friends.allows(state.actor):friends.own(state.actor))&&manualWin&&!state.winner&&!state.draw&&!!state.actor&&
    (mode==="local" || (state.actor===1&&(cpuWait||turnWork)));}
  function tiltText(direction, past=false){
    const de=direction==="over"?"um 180°":`nach ${tiltNames[direction]}`;
    const en={left:"left",right:"right",forward:"forward",back:"backward",over:"180°"}[direction];
    return t(de+(past?" gekippt":" kippen"),(past?"tilted ":"tilt ")+en);
  }
  function phasePlanes(){
    return turnWork?.phase==="clear-before"?turnWork.tx.beforeClear.planes:
      turnWork?.phase==="clear-after"?turnWork.tx.afterClear.planes:[];
  }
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
    const clearing=new Set(phasePlanes());
    for(const plane of clearing)network.push(rectangle(plane+.10,"plane-clear"));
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
      objects.push({...map({x,y,z}),p,isWin,clearing:clearing.has(y),dim:sheet>=0&&sheet!==y&&!isWin&&!clearing.has(y)});
    }
    const selected=selectedDrop;
    const show=selected||camera.selected;
    if(selected&&available()){
      const {x,z}=selected,y=spot(x,z),corners=[[-.42,-.42],[.42,-.42],[.42,.42],[-.42,.42]];
      const ring=height=>corners.map(([dx,dz])=>coordinate(x+dx,height,z+dz));
      const top=ring(high), landing=ring(y);
      network.push(`<polygon points="${top.map(map).map(xy).join(" ")}" class="cube-drop-mouth"/>`);
      for(let i=0;i<corners.length;i++) network.push(line(top[i],landing[i],"cube-drop-rail"));
      network.push(line(coordinate(x,high,z),coordinate(x,y,z),"cube-drop-axis"));
    }
    let ghost;
    if(show&&show.x<n&&show.z<n&&available()){
      const y=spot(show.x,show.z);
      if(y<n)ghost={...map({x:show.x,y,z:show.z}),ghost:true};
    }
    if(ghost)objects.push(ghost);
    objects.sort((a,b)=>a.depth-b.depth);
    const r=101/n;
    const stones=objects.map(o=>{
      const x=rounded(o.x),y=rounded(o.y);
      if(o.ghost)return `<circle cx="${x}" cy="${y}" r="${r}" class="drop-ghost${selected?" confirmed-target":""}"/>`;
      const p=String(o.p);
      const mark=o.p===1
        ?`<circle cx="${x}" cy="${y}" r="${rounded(r*.36)}" class="stone-mark p1"/>`
        :`<path d="M ${x} ${rounded(y-r*.39)} l ${rounded(r*.39)} ${rounded(r*.39)} ${rounded(-r*.39)} ${rounded(r*.39)} ${rounded(-r*.39)} ${rounded(-r*.39)} Z" class="stone-mark p2"/>`;
      return `<g${o.dim?' opacity=".18"':""}><circle cx="${x}" cy="${y}" r="${r}" class="ball p${p}${o.isWin?" win":""}${o.clearing?" plane-clear-ball":""}" fill="url(#cube-ball-${p})"/>${mark}</g>`;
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
  let holdingArrow=null, ignoredArrowClick=null;
  function stopArrow(event){
    const held=holdingArrow;
    if(!held || (event && "pointerId" in event && event.pointerId!==held.id))return;
    if(held.repeated || !event || event.type!=="pointerup") ignoredArrowClick=held.button;
    holdingArrow=null;
    clearTimeout(held.timer);
    cancelAnimationFrame(held.frame);
  }
  function bindArrow(name){
    const button=$("cube-view-"+name);
    button.addEventListener("pointerdown",event=>{
      if(!event.isPrimary||event.button!==0)return;
      stopArrow();
      ignoredArrowClick=null;
      const held={id:event.pointerId,button,repeated:false,frame:0,timer:0,last:0};
      holdingArrow=held;
      button.setPointerCapture?.(event.pointerId);
      held.timer=setTimeout(()=>{
        if(holdingArrow!==held)return;
        held.repeated=true;
        const [yaw,pitch]=viewDirections[name];
        held.last=performance.now();
        function animate(now){
          if(holdingArrow!==held)return;
          const dt=Math.max(0,Math.min(.045,(now-held.last)/1000));
          held.last=now;
          setView(camera.yaw+Math.sign(yaw)*1.8*dt,camera.pitch+Math.sign(pitch)*1.1*dt);
          held.frame=requestAnimationFrame(animate);
        }
        held.frame=requestAnimationFrame(animate);
      },260);
    });
    button.addEventListener("lostpointercapture",stopArrow);
    button.addEventListener("contextmenu",event=>event.preventDefault());
    button.addEventListener("click",event=>{
      if(ignoredArrowClick===button&&(event.detail>0||event.pointerType)){
        ignoredArrowClick=null;
        return;
      }
      viewChange(name);
    });
  }
  window.addEventListener("pointerup",stopArrow,true);
  window.addEventListener("pointercancel",stopArrow,true);
  window.addEventListener("blur",()=>stopArrow());
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stopArrow();});
  function resetView(){
    stopArrow();
    const drag=camera.drag;
    camera.drag=null;stage.classList.remove("dragging");
    if(drag&&svg.hasPointerCapture(drag.id))svg.releasePointerCapture(drag.id);
    setView(startView.yaw,startView.pitch);
  }
  for(const name of Object.keys(viewDirections)) bindArrow(name);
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
  function selectSurface(clientX,clientY){
    if(!available())return;
    const sine=Math.sin(camera.pitch);
    // The top face has zero projected area edge-on.
    if(Math.abs(sine)<.10)return;
    const transform=svg.getScreenCTM();
    if(!transform)return;
    const point=svg.createSVGPoint();
    point.x=clientX;point.y=clientY;
    const view=point.matrixTransform(transform.inverse());
    const n=state.size, scale=241/n, center=(n-1)/2;
    const a=(view.x-320)/scale;
    const depth=((view.y-215)/scale+((n-.5)-center)*Math.cos(camera.pitch))/sine;
    const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);
    const x=Math.floor(a*c+depth*s+center+.5),z=Math.floor(-a*s+depth*c+center+.5);
    if(x<0||x>=n||z<0||z>=n)return;
    selectDrop(x,z);
  }
  function selectDrop(x,z){
    if(!available())return;
    if(spot(x,z)>=size){
      selectedDrop=null;render();
      $("cube-direct-status").textContent=spaceName(x,z)+t(" ist voll. Wähle eine andere Spalte."," is full. Choose a different column.");
      return;
    }
    selectedDrop={x,z};render();
    return selectedDrop;
  }
  const compactDrop=matchMedia("(max-width: 700px), (max-width: 1000px) and (max-height: 480px)");
  function cubeScrollPlan(includeConfirmation=true){
    const visual=window.visualViewport;
    const edge=visual?.offsetTop||0;
    const inlineGrid=compactDrop.matches&&!document.documentElement.matches(".code-match,.focus-mode");
    const margin=inlineGrid?2:8;
    const topBar=document.querySelector(".top");
    const top=Math.max(edge,topBar.getBoundingClientRect().bottom)+margin;
    const footer=$("friend-panel").hidden?document.querySelector(".dock"):$("friend-panel");
    const bottom=Math.min(edge+(visual?.height??innerHeight),footer.getClientRects().length?footer.getBoundingClientRect().top:Infinity)-margin;
    const cube=stage.getBoundingClientRect();
    const button=$(inlineGrid?"cube-grid-confirm":"cube-direct-confirm");
    const end=!includeConfirmation||!button.getClientRects().length||button.closest(".dock")?cube.bottom:Math.max(cube.bottom,button.getBoundingClientRect().bottom);
    const scrolling=document.scrollingElement;
    // Keep the cube and confirmation between the sticky header and any visible dock.
    const delta=end-cube.top>bottom-top?end-bottom:
      cube.top<top?cube.top-top:Math.max(0,end-bottom);
    const y=Math.min(Math.max(window.scrollY+delta,0),Math.max(0,scrolling.scrollHeight-scrolling.clientHeight));
    const visible=Math.min(cube.bottom,bottom)-Math.max(cube.top,top)>=Math.min(96,cube.height);
    return {y,visible,inlineGrid};
  }
  function chooseFromGrid(x,z,keyboard){
    const token=++gridRequest, wanted=selectDrop(x,z);
    if(!wanted)return;
    const position=state, instant=gridInstant.checked;
    const {y,inlineGrid}=cubeScrollPlan();
    if(Math.abs(y-window.scrollY)>2)window.scrollTo({top:y,behavior:noMotion.matches?"instant":"smooth"});
    if(!instant){
      if(keyboard)$(inlineGrid?"cube-grid-confirm":"cube-direct-confirm").focus({preventScroll:true});
      return;
    }
    const start=performance.now();
    let visibleFrames=0;
    function finish(now){
      if(token!==gridRequest||state!==position||selectedDrop!==wanted||!available()||!gridInstant.checked)return;
      if(Math.abs(y-window.scrollY)<=2&&cubeScrollPlan().visible){
        if(++visibleFrames>=2){confirmDrop();return;}
      }else visibleFrames=0;
      // If the user interrupted scrolling, keep the preview rather than silently dropping.
      if(now-start<1050)requestAnimationFrame(finish);
    }
    requestAnimationFrame(finish);
  }
  function confirmDrop(){
    if(!selectedDrop||!available()||spot(selectedDrop.x,selectedDrop.z)>=size)return;
    human({type:"drop",...selectedDrop});
  }
  $("cube-direct-confirm").addEventListener("click",confirmDrop);
  $("cube-grid-confirm").addEventListener("click",confirmDrop);
  svg.addEventListener("pointerup",e=>{
    const d=camera.drag;
    if(d?.id===e.pointerId&&!d.moves&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)selectSurface(e.clientX,e.clientY);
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
    renderLayer();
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
      b.addEventListener("click",e=>chooseFromGrid(x,z,e.detail===0));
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
  function renderLayer(){
    layer.replaceChildren(new Option(t("Alle Ebenen","All layers"),"all"));
    for(let y=0;y<size;y++)layer.add(new Option(y===0?t("1 · Unterste Ebene","1 · Bottom layer"):y===size-1?size+t(" · Oberste Ebene"," · Top layer"):(y+1)+t(" · Ebene"," · Layer"),y));
    layer.value=camera.layer<0?"all":String(camera.layer);
  }
  layer.addEventListener("change",()=>{camera.layer=layer.value==="all"?-1:Number(layer.value);render();});
  function render(){
    friends.render();
    const playerName=p=>friends.isEnabled()?friends.name(p):mode==="cpu"?
      (p===1?t("Du","You"):t("Computer","Computer")):colours()[p-1];
    VierRound.finish(state.winner||state.draw?{
      winner:state.winner,winnerName:playerName(state.winner),reason:state.drawReason,
      you:mode==="cpu"&&state.winner===1
    }:null,friends.isEnabled());
    if($("cube-share").open)refreshShare();
    grid();
    const blocked=!available();
    if(blocked)selectedDrop=null;
    $("cube-direct-confirm").disabled=!selectedDrop;
    const directStatus=$("cube-direct-status");
    const directMessage=selectedDrop?t(`Spalte ${spaceName(selectedDrop.x,selectedDrop.z)} · landet auf Ebene ${spot(selectedDrop.x,selectedDrop.z)+1}.`,`Column ${spaceName(selectedDrop.x,selectedDrop.z)} · lands on layer ${spot(selectedDrop.x,selectedDrop.z)+1}.`):
      t("Tippe eine Spalte auf der Oberseite des Würfels an.","Select a column on top of the cube.");
    if(directStatus.textContent!==directMessage)directStatus.textContent=directMessage;
    $("cube-grid-throw").hidden=gridInstant.checked;
    $("cube-grid-confirm").disabled=!selectedDrop;
    $("cube-grid-hint").textContent=gridInstant.checked?
      t("Tippe z. B. auf A1. Der Würfel rückt ins Bild, dann fällt die Kugel.","Tap A1, for example. The cube scrolls into view, then the ball drops."):
      t("Tippe auf eine Spalte und bestätige mit „Kugel einwerfen“.","Select a column, then confirm with “Drop ball”.");
    $("cube-grid-status").textContent=selectedDrop?directMessage:"";
    const count=state.board.reduce((n,p)=>p?n+1:n,0);
    const last=state.last;
    let message;
    if(state.winner)message=mode==="cpu"?(state.winner===1?t("Du gewinnst!","You win!"):t("Der Computer gewinnt.","The computer wins.")):t(`${colours()[state.winner-1]} gewinnt!`,`${colours()[state.winner-1]} wins!`);
    else if(state.draw)message=t("Unentschieden.","Draw.");
    else if(phasePlanes().length)message=t("Die markierte Ebene wird erst nach Bestätigung geräumt.","Confirm to clear the marked layer.");
    else if(turnWork?.phase==="tilt")message=t("Zum Abschluss dieses Zuges muss der Würfel noch gekippt werden.","Tilt the cube to finish this turn.");
    else if(fullBoard())message=t("Der Würfel ist voll.","The cube is full.");
    else if(cpuWait)message=t("Dein Zug ist fertig.","Your move is complete.");
    else if(pendingTilt)message=t(`Der Computer möchte ${tiltText(pendingTilt.direction)}.`,`The computer wants to ${tiltText(pendingTilt.direction)}.`);
    else if(mode==="cpu")message=state.turn===1?t("Du bist dran.","Your turn."):t("Der Computer ist dran …","Computer’s turn…");
    else message=t(`${colours()[state.turn-1]} ist am Zug.`,`${colours()[state.turn-1]}’s turn.`);
    if(!state.winner&&!state.draw&&!pendingTilt&&last?.player&&last.player!==state.turn){
      const who=mode==="cpu"?(last.player===1?t("Du","You"):"Computer"):colours()[last.player-1];
      if(last.type==="drop")message+=` ${who}: ${spaceName(last.x,last.z)}, ${t("Ebene","layer")} ${last.y+1}.`;
      if(last.type==="tilt")message+=` ${who}: ${tiltText(last.direction,true)}.`;
    }
    const live=$("cube-status");
    if(live.textContent!==message)live.textContent=message;
    $("cube-claim-actions").hidden=!canClaim();
    $("cube-pass-turn").hidden=!!turnWork||!(canClaim()&&(cpuWait||fullBoard()));
    $("cube-pass-turn").textContent=fullBoard()?t("Ohne Ansage beenden","End without claiming"):t("Computer spielen lassen","Let the computer play");
    $("cube-claim-feedback").textContent=claimFeedback?t(t("Keine eigene passende Reihe.","No valid line of your own to claim."),"No valid line of your own to claim."):"";
    $("cube-computer-resume").hidden=!cpuPaused;
    $("cube-count").textContent=count+" / "+state.board.length;
    $("cube-marker").className=`marker p${state.winner||state.turn}`;
    $("cube-marker").hidden=state.draw;
    for(const b of cells){
      const {x,z}=b.dataset, XX=Number(x), ZZ=Number(z);
      const name=spaceName(XX,ZZ), y=spot(XX,ZZ);
      const here=camera.layer>=0?cellAt(state,XX,camera.layer,ZZ):0;
      const selectText=camera.layer<0?"":` ${t("Ebene","Layer")} ${camera.layer+1}: ${here?colours()[here-1]:t("frei","empty")}.`;
      b.dataset.levelPlayer=String(here);
      b.dataset.directSelected=String(selectedDrop?.x===XX&&selectedDrop?.z===ZZ);
      if(gridInstant.checked)b.removeAttribute("aria-pressed");
      else b.setAttribute("aria-pressed",b.dataset.directSelected);
      b.setAttribute("aria-label",y<size?t(`${name}, Einwurf landet auf Ebene ${y+1}.${selectText}`,`${name}, drop lands on layer ${y+1}.${selectText}`):t(`${name}, voll.${selectText}`,`${name}, full.${selectText}`));
      b.disabled=blocked||y>=size;
    }
    const planes=phasePlanes(), mustTilt=turnWork?.phase==="tilt", cpuTilt=mustTilt&&turnWork.tx.player===2&&mode==="cpu";
    $("cube-clear-prompt").hidden=!planes.length;
    $("cube-clear-confirm").setAttribute("aria-disabled",String(!friends.own(turnWork?.tx.player)));
    $("cube-clear-label").textContent=planes.length===1 ? t(`Ebene ${planes[0]+1} ist voll.`,`Layer ${planes[0]+1} is full.`) : t("Volle Ebenen: ","Full layers: ")+planes.map(n=>n+1).join(", ");
    $("cube-clear-confirm").textContent=planes.length>1?t("Ebenen räumen","Clear layers"):t("Ebene räumen","Clear layer");
    $("cube-tilts").hidden=variant!=="tilt"||!!planes.length||state.winner!==0||state.draw||
      (!mustTilt&&!pendingTilt&&(tiltPolicy==="required"||blocked));
    $("cube-tilt-confirm").hidden=!pendingTilt&&!cpuTilt;
    $("cube-tilt-choices").hidden=!!pendingTilt||cpuTilt;
    const planned=pendingTilt?.direction||(cpuTilt?turnWork.tx.direction:null);
    $("cube-tilt-label").textContent=planned?`Computer: ${tiltText(planned)}`:mustTilt?t("Würfel kippen, um den Zug abzuschließen","Tilt the cube to complete the turn"):t("Statt einzuwerfen: Würfel kippen","Tilt the cube instead of dropping");
    for(const button of document.querySelectorAll("[data-tilt]")){
      button.hidden=!rules.tiltDirections(state).includes(button.dataset.tilt);
      button.setAttribute("aria-disabled",String(mustTilt?cpuTilt||!friends.own(turnWork.tx.player):blocked));
      button.disabled=mustTilt?cpuTilt:blocked;
    }
    const codeMatch=friends.isEnabled();
    $("cube-undo").disabled=codeMatch||!history.length;
    $("cube-redo").disabled=codeMatch||!future.length;
    for(const id of ["cube-reset","cube-mode-cpu","cube-size","cube-target","cube-manual-win","cube-clear-planes","cube-tilt-angle","cube-tilt-policy","cube-variant"])$(id).disabled=codeMatch;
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
    return a?.type===b.type&&(b.type==="drop"?a.x===b.x&&a.z===b.z&&a.direction===b.direction:a.direction===b.direction);
  }
  function schedule(){
    cancel();
    if(!VierRound.active()||!cpuTurn()||pendingTilt||cpuWait||cpuPaused||fullBoard()||turnWork)return;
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
        beginTurn(action,true);
      }
      function fallback(){
        let action=null;
        if(level>1&&snapshot.size<=4)try{action=rules.choose(snapshot,level,{timeMs:1,maxDepth:1});}catch{}
        finish(action||legal[Math.floor(Math.random()*legal.length)]);
      }
      try {
        if(offline?.workerSource&&!workerBlob)workerBlob=URL.createObjectURL(new Blob([offline.workerSource],{type:"text/javascript"}));
        worker=new Worker(workerBlob||"./cube-computer.js?v=4");
        worker.onmessage=e=>{if(e.data.id===id)finish(e.data.action);};
        worker.onerror=fallback;
        worker.postMessage({state:snapshot,level,id});
        deadline=setTimeout(fallback,1300);
      } catch {fallback();}
    },noMotion.matches?40:140);
  }
  function available(receive=false){return VierRound.active()&&(receive?friends.allows(state.turn):friends.own(state.turn))&&!turnWork&&!cpuTurn()&&!state.winner&&!state.draw&&!fullBoard();}
  function snapshot(){return {state,pendingTilt,cpuWait,cpuPaused,claimFeedback,turnWork};}
  function restore(frame){
    cancel();selectedDrop=null;
    if(state.turn!==frame.state.turn || state.turns!==frame.state.turns)resetView();
    ({state,pendingTilt,cpuWait,cpuPaused,claimFeedback,turnWork}=frame);
    if(cpuTurn()&&!cpuWait&&!pendingTilt&&!turnWork&&!fullBoard())cpuPaused=true;
    render();
  }
  function record(){history.push(snapshot());future=[];claimFeedback="";selectedDrop=null;}
  function moveTo(next){
    if(state.turn!==next.turn)resetView();
    state=next;
  }
  function computerClaim(next){
    return next.actor===2&&manualWin&&mode==="cpu"?rules.claim(next,2):next;
  }
  function settle(tx){
    turnWork=null;pendingTilt=null;
    let final=computerClaim(tx.settled);
    if(tx.player===2&&mode==="cpu"&&manualWin)final=rules.finishBoard(final);
    moveTo(final);
    cpuWait=!state.winner&&!state.draw&&manualWin&&mode==="cpu"&&tx.player===1;
  }
  function showPhase(context,phase,next){
    const checked=computerClaim(next);
    if(checked!==next){
      turnWork=null;pendingTilt=null;moveTo(checked);return;
    }
    turnWork={...context,phase};
    moveTo(next);
  }
  function beginTurn(action,computer=false){
    if(computer?(!cpuTurn()||cpuWait||cpuPaused||turnWork):!available(true))return;
    const tx=rules.prepare(state,action);
    if(!tx)return;
    friends.note(action.type==="drop"?String.fromCharCode(65+action.x)+(action.z+1):directionCode[action.direction],state.turn);
    if(action.type==="drop")globalThis.VierSound?.drop();
    const context={tx,original:state,action,computer};
    record();pendingTilt=null;cpuWait=false;
    // Keep an explicit confirmation for every board-changing phase, regardless of controller.
    if(tx.beforeClear)showPhase(context,"clear-before",tx.beforeClear.state);
    else if(tx.dropped&&tx.afterTilt)showPhase(context,"tilt",tx.dropped);
    else if(tx.afterClear)showPhase(context,"clear-after",tx.afterClear.state);
    else settle(tx);
    render();schedule();
  }
  function human(action){beginTurn(action);}
  function clearPhase(){
    if(!phasePlanes().length||!friends.allows(turnWork.tx.player))return;
    const context=turnWork;
    const before=context.phase==="clear-before", tx=context.tx;
    friends.note("C",context.tx.player);
    record();
    if(before&&tx.afterTilt)showPhase(context,"tilt",tx.beforeClear.cleared);
    else settle(tx);
    render();schedule();
  }
  function confirmTilt(direction){
    if(turnWork?.phase!=="tilt"||!friends.allows(turnWork.tx.player)||!rules.tiltDirections(state).includes(direction))return;
    const context=turnWork;
    if(context.computer&&direction!==context.tx.direction)return;
    const tx=rules.prepare(context.original,{...context.action,direction});
    if(!tx?.afterTilt)return;
    friends.note(directionCode[direction],context.tx.player);
    record();
    if(tx.afterClear)showPhase({...context,tx},"clear-after",tx.afterClear.state);
    else settle(tx);
    render();schedule();
  }
  $("cube-claim").addEventListener("click",()=>{
    if(!canClaim(true))return;
    const next=rules.claim(state,state.actor);
    if(next===state){
      claimFeedback=true;
      render();
      return;
    }
    friends.note("W",state.actor);
    record();turnWork=null;pendingTilt=null;moveTo(next);cpuWait=false;
    render();schedule();
  });
  $("cube-pass-turn").addEventListener("click",()=>{
    if(!canClaim(true)||turnWork)return;
    if(fullBoard()){
      friends.note("X",state.actor);
      record();moveTo(rules.finishBoard(state));
    }else if(!cpuWait)return;
    cpuWait=false;claimFeedback="";
    render();schedule();
  });
  $("cube-resume").addEventListener("click",()=>{
    if(!cpuPaused)return;
    cpuPaused=false;render();schedule();
  });
  for(const button of document.querySelectorAll("[data-tilt]"))button.addEventListener("click",()=>{
    const direction=button.dataset.tilt;
    if(turnWork?.phase==="tilt")confirmTilt(direction);
    else human({type:"tilt",direction});
  });
  $("cube-clear-confirm").addEventListener("click",clearPhase);
  $("cube-tilt-confirm").addEventListener("click",()=>{
    if(turnWork?.phase==="tilt"&&turnWork.computer)confirmTilt(turnWork.tx.direction);
    else if(pendingTilt&&cpuTurn())beginTurn(pendingTilt,true);
  });
  $("cube-undo").addEventListener("click",()=>{if(!friends.isEnabled()&&history.length){friends.reset();future.push(snapshot());restore(history.pop());}});
  $("cube-redo").addEventListener("click",()=>{if(!friends.isEnabled()&&future.length){friends.reset();history.push(snapshot());restore(future.pop());}});
  function syncOptions(){
    $("round-palette").value=palette;
    $("cube-size").value=String(size);$("cube-target").value=String(target);
    $("cube-manual-win").checked=manualWin;
    $("cube-clear-planes").checked=clearPlanes;
    $("cube-tilt-angle").value=String(tiltAngle);
    $("cube-tilt-policy").value=tiltPolicy;
    $("cube-variant-options").hidden=variant!=="tilt";
    $("cube-level").value=String(level);$("cube-starter").value=String(starter);$("cube-variant").value=variant;
  }
  function reset(){
    cancel();pendingTilt=null;turnWork=null;history=[];future=[];cpuWait=false;cpuPaused=false;claimFeedback="";
    camera.selected=null;selectedDrop=null;resetView();state=newState();friends.reset();syncOptions();render();schedule();
  }
  $("cube-reset").addEventListener("click",reset);
  $("cube-size").addEventListener("change",e=>{size=Number(e.target.value);if(target>size)target=size;saveOptions();reset();});
  $("cube-target").addEventListener("change",e=>{target=Number(e.target.value);if(target>size)size=target;saveOptions();reset();});
  $("cube-clear-planes").addEventListener("change",e=>{clearPlanes=e.target.checked;saveOptions();reset();});
  $("cube-tilt-angle").addEventListener("change",e=>{tiltAngle=Number(e.target.value);saveOptions();reset();});
  $("cube-tilt-policy").addEventListener("change",e=>{tiltPolicy=e.target.value;saveOptions();reset();});
  $("cube-manual-win").addEventListener("change",e=>{manualWin=e.target.checked;saveOptions();reset();});
  $("cube-variant").addEventListener("change",e=>{variant=e.target.value;saveOptions();reset();});
  $("cube-starter").addEventListener("change",e=>{starter=Number(e.target.value);saveOptions();reset();});
  $("cube-level").addEventListener("change",e=>{level=Number(e.target.value);saveOptions();if(cpuTurn())schedule();});
  for(const m of ["cpu","local"]) $("cube-mode-"+m).addEventListener("click",()=>{if(mode!==m){mode=m;if(m==="cpu")friends.set(false);saveOptions();reset();}});
  function bindModal(buttonId,dialogId,before){
    const button=$(buttonId),dialog=$(dialogId);
    button.addEventListener("click",()=>{
      if(dialog.open)return;
      before?.();
      dialog.querySelector(".dialog-body").scrollTop=0;
      dialog.showModal();
      dialog.querySelector(".close").focus({preventScroll:true});
      dialog.addEventListener("close",()=>{if(!button.hidden)button.focus({preventScroll:true});},{once:true});
    });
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
      palette=value;$("round-palette").value=palette;el.dataset.palette=value;if(!importedMatch)save(paletteKey,value);render();
    }
  });
  $("round-palette").addEventListener("change",e=>{
    if(!Object.hasOwn(palettes,e.target.value))return;
    palette=e.target.value;el.dataset.palette=palette;save(paletteKey,palette);render();
  });
  window.addEventListener("storage",e=>{
    if(e.key!==paletteKey||importedMatch)return;
    const value=read(paletteKey);
    palette=Object.hasOwn(palettes,value)?value:"mint";
    el.dataset.palette=palette;render();
  });
  function canonical(){return localUrl(offline?.canonicalUrl||new URL("./wuerfel.html",location.href)).href;}
  let sharedNotice=null;
  function showSharedNotice(){
    if (sharedNotice===null) return;
    if(sharedNotice&&friends.isEnabled()){
      $("cube-shared-note").textContent=t("Partie per Zugcode. Deine Rolle steht unten in der Codeleiste.","Move-code match. Your role is shown in the code bar below.");return;
    }
    $("cube-shared-note").textContent=sharedNotice?t("Geteilte Partie. Mach deinen Zug und schick einen neuen Partielink zurück.","Shared match. Make your move and send a new match link back."):t("Dieser Partielink ist ungültig oder stammt aus einer anderen Spielversion.","This match link is invalid or from a different game version.");
  }
  function importMatch(){
    if(!location.hash.startsWith("#partie="))return false;
    const shared=shareCodec?.decode(location.hash);
    const notice=$("cube-shared-note");
    notice.hidden=false;
    if(shared?.kind!=="cube"){
      sharedNotice=false;showSharedNotice();
      return false;
    }
    cancel();importedMatch=true;pendingTilt=null;turnWork=null;history=[];future=[];cpuWait=false;cpuPaused=false;claimFeedback="";
    camera.selected=null;selectedDrop=null;resetView();
    state=shared.state.manualWin&&!shared.state.winner&&!shared.state.draw&&!VierFriendCodes.incomingRole(location.search,shared.state.turn)?{...shared.state,actor:0}:shared.state;
    ({size,target,variant,manualWin,clearPlanes,tiltAngle,tiltPolicy}=state);
    ({palette,starter}=shared.settings);
    mode="local";el.dataset.palette=palette;
    VierRound.show(true);
    friends.set(VierFriendCodes.incomingRole(location.search,state.turn),location.search);
    sharedNotice=true;showSharedNotice();
    syncOptions();render();
    return true;
  }
  window.addEventListener("hashchange",importMatch);
  function matchLink(){
    if(!shareCodec || turnWork || pendingTilt || fullBoard() || cpuTurn())return null;
    // Unassigned handoffs only allow claims from new moves. A code match checks the assigned role.
    const snapshot=manualWin&&!state.draw&&!state.winner&&!friends.isEnabled()?{...state,actor:0}:state;
    const hash=shareCodec.encode({kind:"cube",state:snapshot,settings:{palette,starter}});
    if(!hash)return null;
    const url=new URL(canonical());
    friends.markLink(url);
    url.hash=hash;
    return url.href;
  }
  function refreshShare(){
    const useMatch=$("cube-share-match").checked;
    const url=useMatch?matchLink():canonical();
    $("cube-share-url").value=url??"";
    $("cube-share-copy").disabled=!url;
    $("cube-native-share").disabled=!url;
    $("cube-share-hint").textContent=!useMatch?t("Ein Link zum Spiel ohne Spielstand und Einstellungen.","A link to the game without the current position or settings."):
      url?(friends.isEnabled()?t("Die andere Person erhält die Gegenrolle. Danach tauscht ihr eure Zugcodes aus.","The recipient gets the opposite role. Then exchange your move codes."):t("Der Link enthält den aktuellen Spielstand, die Regeln und den nächsten Zug, aber keinen Zugverlauf.","The link includes the current position, rules and next player, but not move history.")):
      turnWork||pendingTilt||fullBoard()?t("Beende zuerst den laufenden Zug, um die Partie zu teilen.","Finish the current turn before sharing the match."):
      cpuTurn()?t("Beende erst den Computerzug, um die Partie zu teilen.","Wait for the computer's move before sharing."):
      t("Der aktuelle Spielstand kann nicht als Link geteilt werden.","This position cannot be shared as a link.");
  }
  function prepareShare(){
    $("cube-share-match").checked=true;
    $("cube-native-share").hidden=typeof navigator.share!=="function";
    $("cube-share-status").textContent="";
    refreshShare();
  }
  bindModal("cube-share-open","cube-share",prepareShare);
  bindModal("friend-share","cube-share",prepareShare);
  $("cube-share-choice").addEventListener("change",()=>{
    $("cube-share-status").textContent="";
    refreshShare();
  });
  $("cube-share-copy").addEventListener("click",async()=>{
    const url=$("cube-share-url").value;
    if(!url)return;
    try {await navigator.clipboard.writeText(url);$("cube-share-status").textContent=t("Link kopiert.","Link copied.");}
    catch {$("cube-share-url").select();$("cube-share-status").textContent=t("Der Link ist zum Kopieren markiert.","The link is selected for copying.");}
  });
  $("cube-native-share").addEventListener("click",async()=>{
    const url=$("cube-share-url").value;
    if(!url)return;
    const title=$("cube-share-match").checked?t("Meine Würfelpartie in Vier4m3","My Vier4m3 cube match"):t("Vier4m3 · Würfel","Vier4m3 · Cube");
    try{await navigator.share({title,url});}catch(error){if(error.name!=="AbortError")$("cube-share-status").textContent=t("Teilen ging nicht. Kopiere stattdessen den Link.","Sharing failed. Copy the link instead.");}
  });
  $("cube-focus-open").addEventListener("click",()=>{
    VierFocusActions(true);
    $("cube-focus-exit").focus({preventScroll:true});
    try { el.requestFullscreen?.()?.catch(()=>{}); } catch {}
  });
  function exitFocus(){
    if(!el.classList.contains("focus-mode"))return;
    VierFocusActions(false);
    if(document.fullscreenElement)document.exitFullscreen?.()?.catch(()=>{});
    $("cube-focus-open").focus({preventScroll:true});
  }
  $("cube-focus-exit").addEventListener("click",exitFocus);
  document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement)exitFocus();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]")&&el.classList.contains("focus-mode"))exitFocus();});
  document.addEventListener("vier-language-change",()=>{
    renderLayer();
    render();
    showSharedNotice();
    $("cube-share-status").textContent="";
  });
  const directionCode={left:"L",right:"R",over:"U",forward:"F",back:"B"};
  const friends=VierFriendCodes.mount({
    kind:"cube",t,current:()=>({state,phase:turnWork?.phase??"",phasePlayer:turnWork?.tx.player,finished:!!state.winner||state.draw}),
    onEnable:()=>{$("cube-mode-local").click();VierRound.show(true);},onChange:render,exitFullScreen:exitFocus,onLeave:()=>VierRound.stop(),
    apply(action){
      if(/^[A-G][1-7]$/.test(action)){
        const x=action.charCodeAt(0)-65,z=Number(action[1])-1;
        if(!available(true)||rules.landing(state,x,z)<0)return;
        // “Play” already confirms this legal move. Do not start a second
        // preview or delay the position change past code validation.
        if(document.activeElement===$("friend-in"))$("friend-in").blur();
        const reveal=()=>{
          const {y}=cubeScrollPlan(false);
          if(Math.abs(y-window.scrollY)>2)window.scrollTo({top:y,behavior:"instant"});
        };
        reveal();
        human({type:"drop",x,z});
        const played=state;
        // The confirmation may resize the code bar; check its new edge.
        requestAnimationFrame(()=>{if(state===played&&friends.isEnabled()&&!cubeScrollPlan(false).visible)reveal();});
      }
      else if(action==="C")clearPhase();
      else if(action==="W")$("cube-claim").click();
      else if(action==="X")$("cube-pass-turn").click();
      else {
        const direction=Object.keys(directionCode).find(key=>directionCode[key]===action);
        if(direction){
          if(turnWork?.phase==="tilt")confirmTilt(direction);
          else human({type:"tilt",direction});
        }
      }
    }
  });
  VierRound.bind(reset,()=>{friends.leave();sharedNotice=null;$("cube-shared-note").hidden=true;},()=>friends.replay());
  if(!importMatch()){syncOptions();render();schedule();}
})();


