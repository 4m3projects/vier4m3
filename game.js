"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const offline=globalThis.VierOffline;
  const cfg = VierRules.CLASSIC;
  const board = $("board");
  const columns = $("columns");
  const status = $("status");
  const marker = $("turn-token");
  const rotateButtons=new Map([[180,$("rotate")],[-90,$("rotate-left")],[90,$("rotate-right")]]);
  const clearRowButton=$("clear-row");
  const claimButton=$("claim-victory"), claimContinue=$("claim-continue");
  const settingsKey="vier4m3.game-settings.v1";
  let savedSettings=null;
  try { savedSettings=JSON.parse(localStorage.getItem(settingsKey)); } catch {}
  const bootHash=new URL(location.href).hash;
  const decodedShare=globalThis.VierShareState?.decode(bootHash);
  window.addEventListener("hashchange",()=>{
    if(location.hash.startsWith("#partie=")&&location.hash!==bootHash) location.reload();
  });
  const imported=decodedShare?.kind==="2d"?decodedShare:null;
  let mode=imported||savedSettings?.mode==="local"?"local":"cpu";
  let starter=imported?(imported.settings.starter===2?"cpu":"human"):(savedSettings?.starter==="cpu"?"cpu":"human");
  let variant=(imported?.state.variant??savedSettings?.variant)==="rotate"?"rotate":"classic";
  let angle=(imported?.state.angle??savedSettings?.angle)===90?90:180;
  let rotationPolicy=(imported?.state.rotationPolicy??savedSettings?.rotationPolicy)==="optional"?"optional":"required";
  let lineTarget=imported?.state.target??(validLineTarget(savedSettings?.lineTarget)?savedSettings.lineTarget:4);
  let level=validLevel(savedSettings?.level)?savedSettings.level:3;
  let clearRows=imported?imported.state.clearRows:savedSettings?.clearRows===true;
  let manualVictory=imported?imported.state.manualVictory===true:savedSettings?.manualVictory===true;
  let cpuReleased=false;
  let claimFeedback="";
  let points=imported?.state.clearRows?imported.state.pointLimit!==null:savedSettings?.points!==false;
  let goal=imported?.state.pointLimit??(validGoal(savedSettings?.goal)?savedSettings.goal:300);
  let state=imported?(manualVictory&&!imported.state.winner?{...imported.state,actor:0}:imported.state):newState();
  let historyStack=[];
  let futureStack=[];
  let activeRotation=null;
  let pending=null;
  let pendingClear=null;
  let flipping=false;
  let stage="";
  let prefix=imported?"Geteilte Partie. ":new URL(location.href).hash.startsWith("#partie=")?"Geteilte Partie konnte nicht geladen werden. ":"";
  let sharing=false;
  let settleTimer=0;
  let turnEpoch=0;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const palettes={mint:["Türkis","Violett"],sun:["Blau","Orange"],mono:["Weiß","Schwarz"]};
  const paletteKey="vier4m3.palette.v1";
  let palette="mint";
  try { const saved=localStorage.getItem(paletteKey); if(Object.hasOwn(palettes,saved)) palette=saved; } catch {}
  if(Object.hasOwn(palettes,imported?.settings?.palette))palette=imported.settings.palette;
  document.documentElement.dataset.palette=palette;
  let cpuWork = null;
  let workerObjectUrl=null;
  let delay = 0;
  let deadline = 0;
  let revision = 0;
  const cells = [];
  const controls = [];
  let gridSize="";
  function ensureGrid() {
    const {rows,columns:count}=state;
    const size=rows+"x"+count;
    if(gridSize===size)return;
    gridSize=size;
    board.dataset.rows=String(rows);
    board.dataset.columns=String(count);
    board.style.setProperty("--cols",count);
    columns.style.setProperty("--cols",count);
    board.replaceChildren();
    columns.replaceChildren();
    cells.length=0;controls.length=0;
    for(let i=0;i<rows*count;i++){
      const cell=document.createElement("span");
      cell.className="cell";board.append(cell);cells.push(cell);
    }
    for(let c=0;c<count;c++){
      const button=document.createElement("button");
      button.className="column";button.type="button";
      const number=document.createElement("span");
      number.textContent=String(c+1);number.setAttribute("aria-hidden","true");
      button.append(number);columns.append(button);controls.push(button);
      button.addEventListener("click",()=>{
        if(flipping||pending||pendingClear||(mode==="cpu"&&state.turn===2))return;
        makeTurn(c);
      });
      button.addEventListener("keydown",event=>{
        const byKey={"ArrowLeft":(c+count-1)%count,"ArrowRight":(c+1)%count,Home:0,End:count-1};
        if(!Object.hasOwn(byKey,event.key))return;
        event.preventDefault();controls[byKey[event.key]].focus();
      });
    }
  }

  function directionText(direction) {
    return direction===-90?"links":direction===90?"rechts":"um 180°";
  }
  function nextRotationButtons() {
    if(pending)return pending.alternatives?.map(move=>move.direction)??[pending.direction];
    if(variant==="rotate"&&rotationPolicy==="optional"&&!flipping&&!pendingClear&&!state.winner&&!state.draws&&(mode==="local"||state.turn!==2)){
      return VierRules.rotationDirections(state);
    }
    return [];
  }
  function focusRotation() {
    rotateButtons.get(nextRotationButtons()[0])?.focus({preventScroll:true});
  }

  function claimWindow() {
    return manualVictory && !!state.actor && !state.winner && (!state.draws || state.drawReason==="full") && !flipping;
  }
  function humanClaimWindow() {
    return claimWindow() && (mode==="local" || (state.actor===1 && !cpuReleased));
  }
  function computerWaiting() {
    return manualVictory && mode==="cpu" && state.actor===1 && state.turn===2 && !cpuReleased &&
      !state.winner && !state.draws && !pending && !pendingClear && !flipping;
  }
  function markClaim(won) {
    cancel();
    clearMotion();
    claimFeedback="";
    state=won;
    render();
  }
  function maybeCpuClaim() {
    if(mode!=="cpu" || state.actor!==2 || !claimWindow())return false;
    const won=VierRules.claimVictory(state,2);
    if(!won)return false;
    markClaim(won);
    return true;
  }
  function checkClaim() {
    if(!humanClaimWindow())return;
    const won=VierRules.claimVictory(state,state.actor);
    if(won){
      markClaim(won);
      $("reset").focus({preventScroll:true});
      return;
    }
    claimFeedback="Keine eigene gültige Reihe zum Ansagen.";
    render();
  }
  claimButton.addEventListener("click",checkClaim);
  claimContinue.addEventListener("click",()=>{
    if(!humanClaimWindow())return;
    claimFeedback="";
    if(state.draws && state.drawReason==="full"){
      state={...state,actor:0};
      render();
      $("reset").focus({preventScroll:true});
    }else if(computerWaiting()){
      cpuReleased=true;
      render();
      $("status").focus({preventScroll:true});
      schedule();
    }
  });

  function render() {
    ensureGrid();
    $("line-goal").textContent=manualVictory?"Sage den Sieg bei "+state.target+" eigenen Steinen in einer Reihe an.":"Bring "+state.target+" Steine in eine Reihe.";
    claimButton.hidden=!humanClaimWindow();
    claimContinue.hidden=!humanClaimWindow()||(!computerWaiting()&&!state.draws);
    claimContinue.textContent=state.draws?"Ohne Ansage beenden":"Computer spielen lassen";
    $("claim-actions").hidden=claimButton.hidden&&claimContinue.hidden;
    if(!claimButton.hidden && mode==="local")claimButton.setAttribute("aria-label",palettes[palette][state.actor-1]+": Sieg ansagen");
    else claimButton.removeAttribute("aria-label");
    const width=state.columns;
    board.dataset.orientation=String(state.orientation);
    board.dataset.stage=flipping?"turning":pendingClear?"clearing":pending?"waiting":"ready";
    const hasRotate=variant==="rotate";
    const options=nextRotationButtons();
    const shown=pending?options:VierRules.rotationDirections(state);
    for(const [direction,button] of rotateButtons){
      button.hidden=!hasRotate||!!pendingClear||!shown.includes(direction);
      button.setAttribute("aria-disabled",String(!options.includes(direction)));
      button.tabIndex=options.includes(direction)?0:-1;
    }
    clearRowButton.hidden=!pendingClear;
    clearRowButton.textContent=pendingClear?.event.count>1?"Reihen räumen":"Reihe räumen";
    $("move-count").classList.toggle("await-clear",!!pendingClear);
    status.parentElement.classList.toggle("row-actions",clearRows);
    $("move-count").classList.toggle("rotate-count",hasRotate);
    $("hint").textContent=hasRotate?(rotationPolicy==="optional"?"Eine Spalte wählen oder statt eines Wurfs drehen.":"Eine Spalte wählen und anschließend drehen."):"Tippe auf eine Spalte, um deinen Stein einzuwerfen.";
    $("scoreboard").hidden=state.pointLimit===null;
    $("score-one").textContent=palettes[palette][0]+": "+state.scores[0];
    $("score-two").textContent=palettes[palette][1]+": "+state.scores[1];
    $("score-target-view").textContent="Ziel: "+goal;
    const wins=new Set(state.winning.map(([r,c])=>r*width+c));
    const fullRows=new Set(pendingClear?.event.rows??[]);
    const last=state.last && state.last[0]*width+state.last[1];
    cells.forEach((cell, index) => {
      const r=Math.floor(index/width);
      const c=index%width;
      const p=state.board[r][c];
      cell.classList.toggle("clear-ready",fullRows.has(r));
      if (!p) { cell.replaceChildren(); return; }
      const disc=cell.firstElementChild || document.createElement("span");
      disc.className="disc p"+p+(wins.has(index)?" win":"")+(last===index?" last":"");
      if (!disc.parentElement) cell.append(disc);
    });
    controls.forEach((button,c)=>{
      const left = VierRules.landing(state,c)+1;
      const column=state.board.map(row=>row[c]).filter(Boolean).reverse().map(p=>palettes[palette][p-1]);
      const taken = column.length ? ", unten nach oben: "+column.join(", ") : ", leer";
      button.setAttribute("aria-label","Spalte "+(c+1)+(left?" · "+left+" frei": " · voll")+taken);
      button.setAttribute("aria-disabled",String(!left || flipping || !!pending || !!pendingClear || !!state.winner || state.draws || (mode==="cpu" && state.turn===2)));
    });
    let text;
    if (flipping) text=stage;
    else if (pendingClear) {
      const by=mode==="cpu"?(pendingClear.player===1?"Du hast":"Der Computer hat"):(palettes[palette][pendingClear.player-1]+" hat");
      text=by+(pendingClear.event.count===1?" die Reihe gefüllt.":" die Reihen gefüllt.");
    }
    else if(pending){
      const computer=mode==="cpu"&&state.turn===2;
      if(pending.rotationOnly) text="Computer möchte "+directionText(pending.direction)+" drehen.";
      else if(angle===90&&computer) text="Computerzug. Jetzt "+directionText(pending.direction)+" drehen.";
      else if(pending.beforeClear) text=clearMessage(pending.beforeClear)+"Jetzt drehen.";
      else text=computer?"Computerzug. Jetzt drehen.":"Stein liegt. Jetzt drehen.";
    }
    else if (state.winner) {
      const byPoints=state.finishReason==="points";
      const announced=state.finishReason==="claim";
      if(mode==="cpu") text=state.winner===1?(byPoints?"Du gewinnst nach Punkten!":announced?"Du hast deinen Sieg angesagt!":"Du gewinnst!"):(byPoints?"Der Computer gewinnt nach Punkten.":announced?"Der Computer hat seinen Sieg angesagt.":"Der Computer gewinnt.");
      else text=palettes[palette][state.winner-1]+(byPoints?" gewinnt nach Punkten!":announced?" hat den Sieg angesagt!":" gewinnt!");
    }
    else if (state.draws && humanClaimWindow()) text="Das Feld ist voll. Du kannst einen eigenen Sieg ansagen oder die Partie beenden.";
    else if (state.draws) text=state.drawReason==="both"?("Unentschieden. Beide haben eine Reihe mit "+state.target+" Steinen."):"Unentschieden. Das Feld ist voll.";
    else if(computerWaiting()) text="Du kannst noch einen Sieg ansagen oder den Computer spielen lassen.";
    else if (mode==="cpu") text=state.turn===1?"Du bist dran.":"Der Computer ist dran …";
    else text=palettes[palette][state.turn-1]+" ist dran.";
    if (!flipping && !pending && !pendingClear && prefix) text=prefix+text;
    if(claimFeedback&&humanClaimWindow())text=claimFeedback+" "+text;
    if(status.textContent!==text) status.textContent=text;
    $("undo").disabled=!historyStack.length;
    $("redo").disabled=!futureStack.length;
    marker.hidden=state.draws;
    marker.className="marker p"+(state.winner||state.turn);
    $("move-count").textContent=state.stones+" / "+(state.rows*state.columns);
    if(sharing)refreshSharing();
  }

  function clearMessage(event) {
    if(!event)return "";
    return (event.count===1?"Reihe geräumt. ":event.count+" Reihen geräumt. ");
  }

  function newState() {
    return VierRules.create({...cfg,target:lineTarget},variant,clearRows,{points,goal,angle,rotationPolicy,manualVictory,startingPlayer:mode==="cpu" && starter==="cpu"?2:1});
  }
  function openingTurn() { if(mode==="cpu" && state.turn===2) schedule(); }

  function clearMotion() {
    turnEpoch++;
    activeRotation=null;
    clearTimeout(settleTimer);
    board.classList.remove("rotating");
    pending=null;
    pendingClear=null;
    flipping=false;
    prefix="";
  }

  function waitForClear(movement,afterRotation=false) {
    const event=afterRotation?movement.afterClear:movement.beforeClear;
    const snapshot=afterRotation?movement.afterClearState:movement.beforeClearState;
    const focus=controls.includes(document.activeElement)||Array.from(rotateButtons.values()).includes(document.activeElement);
    pendingClear={movement,event,afterRotation,player:snapshot.turn};
    state=snapshot;
    if(maybeCpuClaim())return;
    render();
    if(focus)clearRowButton.focus({preventScroll:true});
  }

  function makeTurn(c,direction) {
    const previous=state;
    let movement=VierRules.prepare(state,c,direction);
    if(movement?.rotated&&angle===90&&direction==null){
      const alternatives=VierRules.rotationDirections(state).map(d=>VierRules.prepare(state,c,d));
      movement={...movement,alternatives};
    }
    if (!movement) return;
    globalThis.VierSound?.drop();
    if (mode==="local" || previous.turn===1) rememberTurn();
    cpuReleased=false;
    claimFeedback="";
    prefix="";
    if(movement.beforeClear) { waitForClear(movement);return; }
    afterDrop(movement);
  }

  function afterDrop(movement) {
    if (!movement.rotated) { prefix=clearMessage(movement.beforeClear);finishTurn(movement.settled); return; }
    pending=movement;
    state=movement.dropped;
    if(maybeCpuClaim())return;
    render();
    if (controls.includes(document.activeElement)) focusRotation();
  }

  clearRowButton.addEventListener("click",()=>{
    if(!pendingClear||flipping)return;
    const {movement,event,afterRotation}=pendingClear;
    const focus=document.activeElement===clearRowButton;
    claimFeedback="";
    pendingClear=null;
    if(afterRotation){
      prefix="Gedreht. "+clearMessage(event);
      finishTurn(movement.settled);
    }else {
      afterDrop(movement);
    }
    if(focus){
      if(pending)focusRotation();
      else controls[state.last?.[1]??Math.floor(state.columns/2)].focus({preventScroll:true});
    }
  });

  function beginRotation(movement) {
    claimFeedback="";
    pending=null;
    activeRotation=movement;
    const token=++turnEpoch;
    flipping=true;
    stage="Das Spielfeld dreht sich "+directionText(movement.direction)+" …";
    board.style.setProperty("--turn-angle",movement.direction+"deg");
    render();
    if(!reduced.matches)board.classList.add("rotating");
    settleTimer=setTimeout(()=>{
      if(token!==turnEpoch)return;
      board.classList.remove("rotating");
      flipping=false;
      activeRotation=null;
      if(movement.afterClear){waitForClear(movement,true);return;}
      const focus=Array.from(rotateButtons.values()).includes(document.activeElement);
      prefix="Gedreht. ";
      finishTurn(movement.settled);
      if(focus)controls[state.last?.[1]??Math.floor(state.columns/2)].focus({preventScroll:true});
    },reduced.matches?80:320);
  }

  for(const [direction,button] of rotateButtons){
    button.addEventListener("click",()=>{
      if(flipping||pendingClear||!nextRotationButtons().includes(direction))return;
      if(pending){
        const movement=pending.alternatives?.find(move=>move.direction===direction)??pending;
        beginRotation(movement);
      }else {
        const movement=VierRules.prepareAction(state,{type:"rotate",direction});
        if(!movement)return;
        rememberTurn(); // Only a human can initiate an optional turn through this button.
        cpuReleased=false;
        prefix="";
        beginRotation(movement);
      }
    });
  }

  function finishTurn(next) {
    state=next;
    if(maybeCpuClaim())return;
    render();
    if (mode==="cpu" && state.turn===2 && !state.winner && !state.draws && !computerWaiting()) schedule();
  }

  function cancel() {
    revision++;
    clearTimeout(delay);
    clearTimeout(deadline);
    cpuWork?.terminate();
    cpuWork=null;
    if(workerObjectUrl){URL.revokeObjectURL(workerObjectUrl);workerObjectUrl=null;}
  }

  function schedule() {
    cancel();
    const epoch=revision;
    const position=state;
    const advanced=position.manualVictory||VierRules.advancedRotation(position)||position.target!==4;
    const possible=advanced?VierRules.actions(position):[];
    const matchAction=action=>possible.find(a=>a.type===action?.type&&a.col===action.col&&a.direction===action.direction);
    delay=setTimeout(() => {
      if(epoch!==revision) return;
      function finish(choice) {
        if(epoch!==revision || mode!=="cpu" || state!==position || position.turn!==2) return;
        cancel();
        if(!advanced){makeTurn(choice);return;}
        const action=matchAction(choice);
        if(!action)return;
        if(action.type==="drop"){makeTurn(action.col,action.direction);return;}
        pending=VierRules.prepareAction(state,action);
        render();
        if(controls.includes(document.activeElement))focusRotation();
      }
      if(!VierRules.isStrategic(level)){
        finish(advanced?possible[Math.floor(Math.random()*possible.length)]:VierRules.randomMove(position));return;
      }
      let candidate=null;
      function heuristic() {
        if(candidate!==null)return candidate;
        if(advanced){
          const result=VierRules.createActionSearch(position).at(1,{deadline:performance.now()+20,maxNodes:90});
          return matchAction(result?.action)??possible[0];
        }
        if(position.clearRows) {
          const result=VierRules.createClearSearch(position).at(1,{deadline:performance.now()+20,maxNodes:800});
          if(result?.col!=null)return result.col;
        }
        if(!position.clearRows && position.variant==="rotate" && typeof VierRotation!=="undefined") {
          const result=VierRotation.createSearch(position).at(2,{deadline:performance.now()+20,maxNodes:800});
          if(result?.col!=null)return result.col;
        }
        return VierRules.computer(position,position.variant==="rotate"?2:3);
      }
      try {
        let workerUrl="computer.js?v=9";
        if(offline) {
          if(!offline.workerSource)throw new Error("Offline-Suchcode fehlt");
          workerObjectUrl=URL.createObjectURL(new Blob([offline.workerSource],{type:"text/javascript"}));
          workerUrl=workerObjectUrl;
        }
        cpuWork=new Worker(workerUrl);
        cpuWork.onmessage=event=>{
          if(epoch!==revision) return;
          const {col,action,done}=event.data;
          if(advanced)candidate=matchAction(action)??candidate;
          else if(VierRules.landing(position,col)>=0) candidate=col;
          if(done) finish(heuristic());
        };
        cpuWork.onerror=()=>finish(heuristic());
        cpuWork.postMessage(position);
        deadline=setTimeout(()=>finish(heuristic()),850);
      } catch {
        finish(heuristic());
      }
    },120);
  }

  function reset() {
    cancel();
    clearMotion();
    historyStack=[];
    futureStack=[];
    cpuReleased=false;
    claimFeedback="";
    state=newState();
    render();
    openingTurn();
  }
  function validLineTarget(value) { return value===3||value===4||value===5; }
  function validLevel(value) {
    return Number.isInteger(value) && value>=1 && value<=5;
  }
  function validGoal(value) {
    return Number.isInteger(value) && value>=1 && value<=9999;
  }
  function saveSettings(...changed) {
    const current={mode,variant,angle,rotationPolicy,lineTarget,level,clearRows,points,goal,starter,manualVictory};
    // Merely opening a shared round is read-only. Even a later explicit
    // change in this tab saves just the choices the visitor changed.
    const save=imported?{...savedSettings,...Object.fromEntries(changed.map(key=>[key,current[key]]))}:current;
    try {
      localStorage.setItem(settingsKey,JSON.stringify(save));
      savedSettings=save;
    } catch {}
  }
  function syncOptions() {
    $("mode-cpu").setAttribute("aria-pressed",String(mode==="cpu"));
    $("mode-local").setAttribute("aria-pressed",String(mode==="local"));
    $("level-wrap").hidden=mode!=="cpu";
    $("starter-wrap").hidden=mode!=="cpu";
    $("starter").value=starter;
    $("variant").value=variant;
    $("line-target").value=String(lineTarget);
    $("rotation-options").hidden=variant!=="rotate";
    $("rotate-angle").value=String(angle);
    $("rotate-policy").value=rotationPolicy;
    $("level").value=String(level);
    $("clear-rows").checked=clearRows;
    $("manual-victory").checked=manualVictory;
    $("rows-options").hidden=!clearRows;
    $("score-enabled").checked=points;
    $("goal-wrap").hidden=!points;
    $("score-goal").value=String(goal);
  }
  function changeMode(value) {
    if(mode===value) return;
    mode=value;
    syncOptions();
    saveSettings("mode");
    reset();
  }
  $("reset").addEventListener("click",reset);
  $("mode-cpu").addEventListener("click",()=>changeMode("cpu"));
  $("mode-local").addEventListener("click",()=>changeMode("local"));
  $("starter").addEventListener("change",()=>{
    const choice=$("starter").value;
    if(choice!=="human"&&choice!=="cpu"){syncOptions();return;}
    if(choice===starter)return;
    starter=choice;
    saveSettings("starter");
    reset();
  });
  $("level").addEventListener("change",()=>{
    const choice=Number($("level").value);
    if(!validLevel(choice)) { syncOptions(); return; }
    level=choice;
    saveSettings("level");
    if(mode==="cpu" && !flipping && !pending && !pendingClear && state.turn===2 && !state.winner && !state.draws && !computerWaiting()) schedule();
  });
  $("variant").addEventListener("change",()=>{
    const choice=$("variant").value;
    if (choice!=="classic" && choice!=="rotate") { syncOptions(); return; }
    if (choice===variant) return;
    variant=choice;
    syncOptions();
    saveSettings("variant");
    reset();
  });
  $("line-target").addEventListener("change",()=>{
    const choice=Number($("line-target").value);
    if(!validLineTarget(choice)){syncOptions();return;}
    if(choice===lineTarget)return;
    lineTarget=choice;saveSettings("lineTarget");reset();
  });
  $("rotate-angle").addEventListener("change",()=>{
    const choice=Number($("rotate-angle").value);
    if(![90,180].includes(choice)){syncOptions();return;}
    if(choice===angle)return;
    angle=choice;saveSettings("angle");reset();
  });
  $("rotate-policy").addEventListener("change",()=>{
    const choice=$("rotate-policy").value;
    if(choice!=="optional"&&choice!=="required"){syncOptions();return;}
    if(choice===rotationPolicy)return;
    rotationPolicy=choice;saveSettings("rotationPolicy");reset();
  });
  $("manual-victory").addEventListener("change",()=>{
    manualVictory=$("manual-victory").checked;
    saveSettings("manualVictory");reset();
  });
  $("clear-rows").addEventListener("change",()=>{
    clearRows=$("clear-rows").checked;
    syncOptions();saveSettings("clearRows");reset();
  });
  $("score-enabled").addEventListener("change",()=>{
    points=$("score-enabled").checked;
    syncOptions();saveSettings("points");reset();
  });

  const goalInput=$("score-goal");
  const bounded=value=>Math.max(1,Math.min(9999,value));
  function commitGoal(value) {
    const next=validGoal(value)?value:goal;
    goalInput.value=String(next);
    if(next===goal)return;
    goal=next;saveSettings("goal");reset();
  }
  function previewGoal(diff) {
    const current=Number(goalInput.value);
    goalInput.value=String(bounded((validGoal(current)?current:goal)+diff));
  }
  goalInput.addEventListener("change",()=>commitGoal(Number(goalInput.value)));
  document.querySelectorAll("button[data-goal]").forEach(b=>b.addEventListener("click",()=>commitGoal(Number(b.dataset.goal))));
  for(const [id,diff] of [["goal-minus",-10],["goal-plus",10]]) {
    const step=$(id);
    let hold=0,repeat=0,repeated=false,pointer=null;
    function stop(complete) {
      clearTimeout(hold);clearInterval(repeat);
      if (repeated && complete)commitGoal(Number(goalInput.value));
      if (repeated && !complete)goalInput.value=String(goal);
      pointer=null;
    }
    step.addEventListener("pointerdown",e=>{
      if(!e.isPrimary || e.button!==0)return;
      repeated=false;pointer=e.pointerId;
      step.setPointerCapture?.(pointer);
      hold=setTimeout(()=>{
        repeated=true;
        previewGoal(diff);
        repeat=setInterval(()=>previewGoal(diff),95);
      },380);
    });
    step.addEventListener("pointerup",e=>{if(pointer===e.pointerId)stop(true);});
    step.addEventListener("pointercancel",e=>{if(pointer===e.pointerId)stop(false);});
    step.addEventListener("lostpointercapture",e=>{if(pointer===e.pointerId)stop(false);});
    step.addEventListener("click",()=>{
      if(repeated){repeated=false;return;}
      previewGoal(diff);commitGoal(Number(goalInput.value));
    });
  }
  const swipe=$("goal-swipe");
  let drag=null;
  swipe.addEventListener("pointerdown",e=>{
    if(!e.isPrimary||e.button!==0)return;
    drag={id:e.pointerId,y:e.clientY,start:goal};
    swipe.setPointerCapture?.(e.pointerId);
  });
  swipe.addEventListener("pointermove",e=>{
    if(drag?.id!==e.pointerId)return;
    goalInput.value=String(bounded(drag.start+Math.trunc((drag.y-e.clientY)/12)*10));
  });
  swipe.addEventListener("pointerup",e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;commitGoal(Number(goalInput.value));
  });
  function stopSwipe(e){ if(drag?.id===e.pointerId) {drag=null;goalInput.value=String(goal);} }
  swipe.addEventListener("pointercancel",stopSwipe);
  swipe.addEventListener("lostpointercapture",stopSwipe);

  function frame() {
    // A direction already clicked is a committed part of the move, even if
    // we undo during its visual animation. Store its actual resulting state.
    if(activeRotation) {
      const completed=activeRotation;
      if(completed.afterClear) return {
        state:completed.afterClearState,pending:null,prefix:"",cpuReleased,
        pendingClear:{
          movement:completed,event:completed.afterClear,afterRotation:true,
          player:completed.afterClearState.turn
        }
      };
      return {state:completed.settled,pending:null,pendingClear:null,prefix:"Gedreht. ",cpuReleased};
    }
    return {state,pending,pendingClear,prefix,cpuReleased};
  }
  function rememberTurn(){
    historyStack.push(frame());
    futureStack.length=0;
  }
  function resumeFrame(restored,message){
    cancel();
    clearMotion();
    state=restored.state;
    pending=restored.pending;
    pendingClear=restored.pendingClear;
    cpuReleased=!!restored.cpuReleased;
    claimFeedback="";
    prefix=message;
    if(maybeCpuClaim())return;
    render();
    if(mode==="cpu"&&state.turn===2&&!pending&&!pendingClear&&!state.winner&&!state.draws&&!computerWaiting())schedule();
  }
  function moveInHistory(back){
    const from=back?historyStack:futureStack;
    const to=back?futureStack:historyStack;
    if(!from.length)return;
    const button=$(back?"undo":"redo");
    const focus=document.activeElement===button;
    to.push(frame());
    resumeFrame(from.pop(),back?"Zug zurück. ":"Zug wiederhergestellt. ");
    if(focus&&button.disabled)$(back?"redo":"undo").focus({preventScroll:true});
  }
  $("undo").addEventListener("click",()=>moveInHistory(true));
  $("redo").addEventListener("click",()=>moveInHistory(false));

  syncOptions();
  render();
  openingTurn();

  let helpPending;
  function showHelp() {
    const target=$("help-content");
    if (target.dataset.ready) return;
    target.textContent="Hilfe wird geladen …";
    helpPending ||= (offline?Promise.resolve(offline.help):fetch("docs/help/topics.json?v=16").then(response=>{
      if(!response.ok) throw new Error("Hilfe");
      return response.json();
    })).catch(error=>{ helpPending=null; throw error; });
    helpPending.then(({title,steps,notes})=>{
      const heading=document.createElement("h3");
      heading.textContent=title;
      const list=document.createElement("ol");
      for(const line of steps) {
        const li=document.createElement("li");li.textContent=line;list.append(li);
      }
      const paragraphs=notes.map(line=>{
        const p=document.createElement("p");p.textContent=line;return p;
      });
      target.replaceChildren(heading,list,...paragraphs);
      target.dataset.ready="1";
    }).catch(()=>{
      target.textContent="Wähle eine Spalte. "+lineTarget+" eigene Steine in einer Reihe ergeben den Sieg. In der Drehvariante geht es nach einem nicht siegreichen Wurf erst mit „Brett drehen“ weiter. Die ausführliche Hilfe konnte nicht geladen werden.";
    });
  }

  function modal(id, trigger) {
    const dialog=$(id);
    if(dialog.open) return;
    dialog.querySelector(".dialog-body").scrollTop=0;
    dialog.showModal();
    dialog.querySelector(".close").focus({preventScroll:true});
    dialog.addEventListener("close",()=>trigger.focus({preventScroll:true}),{once:true});
  }
  const helpButton=$("help-open");
  function help(){modal("help-dialog",helpButton);showHelp();}
  helpButton.addEventListener("click",help);
  const initialUrl=new URL(location.href);
  if(initialUrl.searchParams.get("hilfe")==="1") {
    help();
    $("help-dialog").addEventListener("close",()=>{
      initialUrl.searchParams.delete("hilfe");
      history.replaceState(history.state,"",initialUrl);
    },{once:true});
  }
  const prefs=$("settings-open");
  prefs.addEventListener("click",()=>{
    for(const input of document.querySelectorAll('input[name="theme"]')) input.checked=input.value===VierTheme.read();
    for(const input of document.querySelectorAll('input[name="palette"]')) input.checked=input.value===palette;
    modal("settings-dialog",prefs);
  });
  document.querySelectorAll('input[name="theme"]').forEach(input=>input.addEventListener("change",()=>VierTheme.set(input.value)));
  document.querySelectorAll('input[name="palette"]').forEach(input=>input.addEventListener("change",()=>{
    const value=input.value;
    if (!Object.hasOwn(palettes,value)) return;
    palette=value;
    document.documentElement.dataset.palette=palette;
    try { localStorage.setItem(paletteKey,palette); } catch {}
    render();
  }));

  const root=document.documentElement;
  const focusButton=$("focus-open");
  const exit=$("focus-exit");
  focusButton.addEventListener("click",()=>{
    VierFocusActions(true);
    exit.focus({preventScroll:true});
    try { root.requestFullscreen?.().catch(()=>{}); } catch {}
  });
  function exitFocus() {
    if(!root.classList.contains("focus-mode")) return;
    VierFocusActions(false);
    if(document.fullscreenElement) document.exitFullscreen?.().catch(()=>{});
    focusButton.focus({preventScroll:true});
  }
  exit.addEventListener("click",exitFocus);
  document.addEventListener("fullscreenchange",()=>{ if(!document.fullscreenElement) exitFocus(); });
  document.addEventListener("keydown", event=>{
    if(event.key==="Escape"&&!document.querySelector("dialog[open]")) exitFocus();
  });

  const download=$("download-open");
  download.hidden=Boolean(offline);
  download.addEventListener("click",()=>modal("download-dialog",download));

  const share=$("share-open");
  const link=$("share-url");
  const sharer=$("native-share");
  const shareStatus=$("share-status"), shareNote=$("share-explanation");
  const shareCopy=$("copy"), pageChoice=$("share-page-choice"), stateChoice=$("share-state-choice");
  let shareKind="state";
  function shareBlocked() {
    if(flipping||pending||pendingClear)return "Beende erst das Drehen oder Räumen, damit der Link das fertige Brett enthält.";
    if(mode==="cpu"&&state.turn===2&&!state.winner&&!state.draws)return "Beende erst den Computerzug. Den Spielseiten-Link kannst du trotzdem teilen.";
    if(state.draws&&humanClaimWindow())return "Sage zuerst deinen Sieg an oder beende die volle Partie ohne Ansage.";
    return "";
  }
  function refreshSharing() {
    const isPosition=shareKind==="state";
    pageChoice.setAttribute("aria-pressed",String(!isPosition));
    stateChoice.setAttribute("aria-pressed",String(isPosition));
    let url=new URL(offline?.canonicalUrl??new URL("./",location.href));
    let note="Ein Link zum Spiel ohne Spielstand und Einstellungen.";
    if(isPosition) {
      const blocked=shareBlocked();
      const position=state.manualVictory&&!state.winner?{...state,actor:0}:state;
      const hash=blocked?null:globalThis.VierShareState?.encode({kind:"2d",state:position,settings:{palette,starter:starter==="cpu"?2:1}});
      if(hash){
        url.hash=hash;
        note="Der Link enthält Brett, Punkte, Regeln und nächsten Zug. Wer ihn erhält, kann zu zweit weiterspielen und den nächsten Link zurückschicken. Die Geräte synchronisieren sich nicht.";
      }else{
        url=null;
        note=blocked||"Für diese Partie lässt sich gerade kein sicherer Link erzeugen. Die Spielseite kannst du trotzdem teilen.";
      }
    }
    link.value=url?.href??"";
    shareNote.textContent=note;
    shareCopy.disabled=!url;
    sharer.disabled=!url;
    sharer.hidden=typeof navigator.share!=="function";
  }
  function pickShare(kind) {
    shareKind=kind;
    shareStatus.textContent="";
    refreshSharing();
  }
  pageChoice.addEventListener("click",()=>pickShare("page"));
  stateChoice.addEventListener("click",()=>pickShare("state"));
  share.addEventListener("click",()=>{
    sharing=true;
    pickShare("state");
    modal("share-dialog",share);
    $("share-dialog").addEventListener("close",()=>{sharing=false;},{once:true});
  });
  shareCopy.addEventListener("click",async()=>{
    if(!link.value)return;
    try {
      await navigator.clipboard.writeText(link.value);
      shareStatus.textContent="Link kopiert.";
    } catch {
      link.select();
      shareStatus.textContent="Der Link ist markiert und kann manuell kopiert werden.";
    }
  });
  sharer.addEventListener("click",async()=>{
    if(!link.value)return;
    try { await navigator.share({title:shareKind==="state"?"Meine Partie in Vier4M3":"Vier4M3",url:link.value}); }
    catch(error) { if(error.name!=="AbortError") shareStatus.textContent="Teilen ging nicht. Kopiere stattdessen den Link."; }
  });
})();

