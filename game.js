"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const {t, url:localUrl}=globalThis.VierLanguage;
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
  let state=imported?(manualVictory&&!imported.state.winner&&!VierFriendCodes.incomingRole(location.search,imported.state.turn)?{...imported.state,actor:0}:imported.state):newState();
  let historyStack=[];
  let futureStack=[];
  let activeRotation=null;
  let pending=null;
  let pendingClear=null;
  let flipping=false;
  let stage=null;
  let prefix=imported?()=>t("Geteilte Partie. ","Shared match. "):bootHash.startsWith("#partie=")?()=>t("Geteilte Partie konnte nicht geladen werden. ","Could not load the shared match. "):null;
  let sharing=false;
  let settleTimer=0;
  let turnEpoch=0;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const palettes={mint:["Türkis","Violett"],sun:["Blau","Orange"],mono:["Weiß","Schwarz"]};
  const englishPalettes={mint:["Turquoise","Purple"],sun:["Blue","Orange"],mono:["White","Black"]};
  const colours=()=>t(palettes,englishPalettes)[palette];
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
    return direction===-90?t("links","left"):direction===90?t("rechts","right"):t("um 180°","180°");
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
  function humanClaimWindow(receive=false) {
    return claimWindow() && (receive?friends.allows(state.actor):friends.own(state.actor)) && (mode==="local" || (state.actor===1 && !cpuReleased));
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
    if(!humanClaimWindow(true))return;
    const won=VierRules.claimVictory(state,state.actor);
    if(won){
      friends.note("W",state.actor);
      markClaim(won);
      if(!friends.isReceiving())$("round-again").focus({preventScroll:true});
      return;
    }
    claimFeedback="Keine eigene gültige Reihe zum Ansagen.";
    render();
  }
  claimButton.addEventListener("click",checkClaim);
  claimContinue.addEventListener("click",()=>{
    if(!humanClaimWindow(true))return;
    claimFeedback="";
    if(state.draws && state.drawReason==="full"){
      friends.note("X",state.actor);
      state={...state,actor:0};
      render();
      if(!friends.isReceiving())$("round-again").focus({preventScroll:true});
    }else if(computerWaiting()){
      cpuReleased=true;
      render();
      $("status").focus({preventScroll:true});
      schedule();
    }
  });

  function render() {
    friends.render();
    const finished=!!state.winner||(state.draws&&!claimWindow());
    const playerName=p=>friends.isEnabled()?friends.name(p):mode==="cpu"?
      (p===1?t("Du","You"):t("Computer","Computer")):colours()[p-1];
    VierRound.finish(finished?{
      winner:state.winner,winnerName:playerName(state.winner),you:mode==="cpu"&&state.winner===1,
      reason:state.finishReason==="points"?"points":state.drawReason,
      points:state.pointLimit===null?null:state.scores.map((points,i)=>({player:i+1,name:playerName(i+1),points}))
    }:null,friends.isEnabled());
    ensureGrid();
    $("line-goal").textContent=manualVictory?t(`Sage den Sieg bei ${state.target} eigenen Steinen in einer Reihe an.`,`Claim a win with ${state.target} of your pieces in a row.`):t(`Bring ${state.target} Steine in eine Reihe.`,`Get ${state.target} pieces in a row.`);
    claimButton.hidden=!humanClaimWindow();
    claimContinue.hidden=!humanClaimWindow()||(!computerWaiting()&&!state.draws);
    claimContinue.textContent=state.draws?t("Ohne Ansage beenden","End without claiming"):t("Computer spielen lassen","Let the computer play");
    $("claim-actions").hidden=claimButton.hidden&&claimContinue.hidden;
    if(!claimButton.hidden && mode==="local")claimButton.setAttribute("aria-label",colours()[state.actor-1]+t(": Sieg ansagen",": Claim win"));
    else claimButton.removeAttribute("aria-label");
    const width=state.columns;
    board.dataset.orientation=String(state.orientation);
    board.dataset.stage=flipping?"turning":pendingClear?"clearing":pending?"waiting":"ready";
    const hasRotate=variant==="rotate";
    const options=nextRotationButtons();
    const shown=pending?options:VierRules.rotationDirections(state);
    for(const [direction,button] of rotateButtons){
      button.hidden=!hasRotate||!!pendingClear||!shown.includes(direction);
      const canRotate=options.includes(direction)&&friends.own(state.turn);
      button.setAttribute("aria-disabled",String(!canRotate));
      button.tabIndex=canRotate?0:-1;
    }
    clearRowButton.hidden=!pendingClear;
    clearRowButton.setAttribute("aria-disabled",String(!friends.own(state.turn)));
    clearRowButton.textContent=pendingClear?.event.count>1?t("Reihen räumen","Clear rows"):t("Reihe räumen","Clear row");
    $("move-count").classList.toggle("await-clear",!!pendingClear);
    status.parentElement.classList.toggle("row-actions",clearRows);
    $("move-count").classList.toggle("rotate-count",hasRotate);
    $("hint").textContent=hasRotate?(rotationPolicy==="optional"?t("Eine Spalte wählen oder statt eines Wurfs drehen.","Choose a column or rotate instead of dropping."):t("Eine Spalte wählen und anschließend drehen.","Choose a column, then rotate.")):t("Tippe auf eine Spalte, um deinen Stein einzuwerfen.","Select a column to drop your piece.");
    $("scoreboard").hidden=state.pointLimit===null;
    $("score-one").textContent=colours()[0]+": "+state.scores[0];
    $("score-two").textContent=colours()[1]+": "+state.scores[1];
    $("score-target-view").textContent=t("Ziel: ","Target: ")+goal;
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
      const column=state.board.map(row=>row[c]).filter(Boolean).reverse().map(p=>colours()[p-1]);
      const taken = column.length ? t(", unten nach oben: ",", bottom to top: ")+column.join(", ") : t(", leer",", empty");
      button.setAttribute("aria-label",t("Spalte ","Column ")+(c+1)+(left?" · "+left+t(" frei"," free"): t(" · voll"," · full"))+taken);
      button.setAttribute("aria-disabled",String(!friends.own(state.turn) || !left || flipping || !!pending || !!pendingClear || !!state.winner || state.draws || (mode==="cpu" && state.turn===2)));
    });
    let text;
    if (flipping) text=stage();
    else if (pendingClear) {
      const by=mode==="cpu"?(pendingClear.player===1?t("Du","You"):t("Der Computer","The computer")):colours()[pendingClear.player-1];
      const object=pendingClear.event.count===1?t("die Reihe","the row"):t("die Reihen","the rows");
      text=t(by+(mode==="cpu"&&pendingClear.player===1?" hast ":" hat ")+object+" gefüllt.",by+" filled "+object+".");
    }
    else if(pending){
      const computer=mode==="cpu"&&state.turn===2;
      if(pending.rotationOnly) text=t("Computer möchte "+directionText(pending.direction)+" drehen.","The computer wants to rotate "+directionText(pending.direction)+".");
      else if(angle===90&&computer) text=t("Computerzug. Jetzt "+directionText(pending.direction)+" drehen.","The computer played. Rotate "+directionText(pending.direction)+".");
      else if(pending.beforeClear) text=clearMessage(pending.beforeClear)+t("Jetzt drehen.","Rotate now.");
      else text=computer?t("Computerzug. Jetzt drehen.","The computer played. Rotate now."):t("Stein liegt. Jetzt drehen.","Piece placed. Rotate now.");
    }
    else if (state.winner) {
      const byPoints=state.finishReason==="points";
      const announced=state.finishReason==="claim";
      if(mode==="cpu") text=state.winner===1?(byPoints?t("Du gewinnst nach Punkten!","You win on points!"):announced?t("Du hast deinen Sieg angesagt!","You claimed a win!"):t("Du gewinnst!","You win!")):(byPoints?t("Der Computer gewinnt nach Punkten.","The computer wins on points."):announced?t("Der Computer hat seinen Sieg angesagt.","The computer claimed a win."):t("Der Computer gewinnt.","The computer wins."));
      else text=colours()[state.winner-1]+(byPoints?t(" gewinnt nach Punkten!"," wins on points!"):announced?t(" hat den Sieg angesagt!"," claimed a win!"):t(" gewinnt!"," wins!"));
    }
    else if (state.draws && humanClaimWindow()) text=t("Das Feld ist voll. Du kannst einen eigenen Sieg ansagen oder die Partie beenden.","The board is full. Claim your own win or end the match.");
    else if (state.draws) text=state.drawReason==="both"?(t("Unentschieden. Beide haben eine Reihe mit ","Draw. Both players have a line with ")+state.target+t(" Steinen."," pieces.")):t("Unentschieden. Das Feld ist voll.","Draw. The board is full.");
    else if(computerWaiting()) text=t("Du kannst noch einen Sieg ansagen oder den Computer spielen lassen.","You can still claim a win or let the computer play.");
    else if (mode==="cpu") text=state.turn===1?t("Du bist dran.","Your turn."):t("Der Computer ist dran …","Computer’s turn…");
    else text=colours()[state.turn-1]+t(" ist dran.","’s turn.");
    if (!flipping && !pending && !pendingClear && prefix) text=prefix()+text;
    if(claimFeedback&&humanClaimWindow())text=t("Keine eigene gültige Reihe zum Ansagen.","No valid line of your own to claim.")+" "+text;
    if(status.textContent!==text) status.textContent=text;
    const codeMatch=friends.isEnabled();
    $("undo").disabled=codeMatch||!historyStack.length;
    $("redo").disabled=codeMatch||!futureStack.length;
    for(const id of ["reset","mode-cpu","variant","line-target","rotate-angle","rotate-policy","manual-victory","clear-rows","score-enabled","score-goal","goal-minus","goal-plus"])$(id).disabled=codeMatch;
    for(const button of document.querySelectorAll("button[data-goal]"))button.disabled=codeMatch;
    $("goal-swipe").inert=codeMatch;
    marker.hidden=state.draws;
    marker.className="marker p"+(state.winner||state.turn);
    $("move-count").textContent=state.stones+" / "+(state.rows*state.columns);
    if(sharing)refreshSharing();
  }

  function clearMessage(event) {
    if(!event)return "";
    return event.count===1?t("Reihe geräumt. ","Row cleared. "):event.count+t(" Reihen geräumt. "," rows cleared. ");
  }

  function newState() {
    return VierRules.create({...cfg,target:lineTarget},variant,clearRows,{points,goal,angle,rotationPolicy,manualVictory,startingPlayer:mode==="cpu" && starter==="cpu"?2:1});
  }
  function openingTurn() { if(VierRound.active()&&mode==="cpu" && state.turn===2) schedule(); }

  function clearMotion() {
    turnEpoch++;
    activeRotation=null;
    clearTimeout(settleTimer);
    board.classList.remove("rotating");
    pending=null;
    pendingClear=null;
    flipping=false;
    prefix=null;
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
    if(!VierRound.active()||!friends.allows(state.turn))return;
    const previous=state;
    let movement=VierRules.prepare(state,c,direction);
    if(movement?.rotated&&angle===90&&direction==null){
      const alternatives=VierRules.rotationDirections(state).map(d=>VierRules.prepare(state,c,d));
      movement={...movement,alternatives};
    }
    if (!movement) return;
    friends.note(String(c+1),state.turn);
    globalThis.VierSound?.drop();
    if (mode==="local" || previous.turn===1) rememberTurn();
    cpuReleased=false;
    claimFeedback="";
    prefix=null;
    if(movement.beforeClear) { waitForClear(movement);return; }
    afterDrop(movement);
  }

  function afterDrop(movement) {
    if (!movement.rotated) { prefix=()=>clearMessage(movement.beforeClear);finishTurn(movement.settled); return; }
    pending=movement;
    state=movement.dropped;
    if(maybeCpuClaim())return;
    render();
    if (controls.includes(document.activeElement)) focusRotation();
  }

  clearRowButton.addEventListener("click",()=>{
    if(!pendingClear||flipping||!friends.allows(state.turn))return;
    friends.note("C",state.turn);
    const {movement,event,afterRotation}=pendingClear;
    const focus=document.activeElement===clearRowButton;
    claimFeedback="";
    pendingClear=null;
    if(afterRotation){
      prefix=()=>t("Gedreht. ","Rotated. ")+clearMessage(event);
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
    friends.note(movement.direction===-90?"L":movement.direction===90?"R":"U",state.turn);
    claimFeedback="";
    pending=null;
    activeRotation=movement;
    const token=++turnEpoch;
    flipping=true;
    stage=()=>t("Das Spielfeld dreht sich "+directionText(movement.direction)+" …","Board rotating "+directionText(movement.direction)+"…");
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
      prefix=()=>t("Gedreht. ","Rotated. ");
      finishTurn(movement.settled);
      if(focus)controls[state.last?.[1]??Math.floor(state.columns/2)].focus({preventScroll:true});
    },reduced.matches?80:320);
  }

  for(const [direction,button] of rotateButtons){
    button.addEventListener("click",()=>{
      if(flipping||pendingClear||!friends.allows(state.turn)||!nextRotationButtons().includes(direction))return;
      if(pending){
        const movement=pending.alternatives?.find(move=>move.direction===direction)??pending;
        beginRotation(movement);
      }else {
        const movement=VierRules.prepareAction(state,{type:"rotate",direction});
        if(!movement)return;
        rememberTurn(); // Only a human can initiate an optional turn through this button.
        cpuReleased=false;
        prefix=null;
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
    if(!VierRound.active())return;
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
        let workerUrl="computer.js?v=10";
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
    friends.reset();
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
    $("round-palette").value=palette;
  }
  function changeMode(value) {
    if(mode===value) return;
    mode=value;
    if(value==="cpu")friends.set(false);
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
        state:completed.afterClearState,pending:null,prefix:null,cpuReleased,
        pendingClear:{
          movement:completed,event:completed.afterClear,afterRotation:true,
          player:completed.afterClearState.turn
        }
      };
      return {state:completed.settled,pending:null,pendingClear:null,prefix:()=>t("Gedreht. ","Rotated. "),cpuReleased};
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
    if(friends.isEnabled()||!from.length)return;
    const button=$(back?"undo":"redo");
    const focus=document.activeElement===button;
    to.push(frame());
    friends.reset();
    resumeFrame(from.pop(),back?()=>t("Zug zurück. ","Move undone. "):()=>t("Zug wiederhergestellt. ","Move redone. "));
    if(focus&&button.disabled)$(back?"redo":"undo").focus({preventScroll:true});
  }
  $("undo").addEventListener("click",()=>moveInHistory(true));
  $("redo").addEventListener("click",()=>moveInHistory(false));

  const friends=VierFriendCodes.mount({
    kind:"2d",t,current:()=>({state,phase:pendingClear?(pendingClear.afterRotation?"clear-after":"clear-before"):pending?"rotate":"",busy:flipping,finished:!!state.winner||(state.draws&&!state.actor)}),
    onEnable:()=>{changeMode("local");VierRound.show(true);},onChange:render,exitFullScreen:exitFocus,onLeave:()=>VierRound.stop(),
    apply(action){
      if(/^[1-7]$/.test(action)){
        if(!flipping&&!pending&&!pendingClear&&mode==="local")makeTurn(Number(action)-1);
      }else if(action==="C")clearRowButton.click();
      else if(action==="W")claimButton.click();
      else if(action==="X")claimContinue.click();
      else rotateButtons.get({L:-90,R:90,U:180}[action])?.click();
    }
  });
  VierRound.bind(reset,()=>{friends.leave();prefix=null;},()=>friends.replay());
  if(imported){VierRound.show(true);friends.set(VierFriendCodes.incomingRole(location.search,state.turn),location.search);}
  syncOptions();
  render();
  openingTurn();

  const helpPending={};
  const currentLanguage=()=>globalThis.VierLanguage.current;
  function showHelp() {
    const target=$("help-content");
    const locale=currentLanguage();
    if (target.dataset.ready===locale) return;
    target.textContent=t("Hilfe wird geladen …","Loading help…");
    helpPending[locale] ||= (offline?Promise.resolve(locale==="en"?offline.helpEn:offline.help):fetch(`docs/help/${locale==="en"?"topics-en":"topics"}.json?v=21`).then(response=>{
      if(!response.ok) throw new Error("Hilfe");
      return response.json();
    })).catch(error=>{ delete helpPending[locale]; throw error; });
    helpPending[locale].then(({title,steps,notes})=>{
      if(locale!==currentLanguage()) return;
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
      target.dataset.ready=locale;
    }).catch(()=>{
      if(locale!==currentLanguage()) return;
      target.textContent=t(`Wähle eine Spalte. ${lineTarget} eigene Steine in einer Reihe ergeben den Sieg. In der Drehvariante geht es nach einem nicht siegreichen Wurf erst mit „Brett drehen“ weiter. Die ausführliche Hilfe konnte nicht geladen werden.`,`Choose a column. ${lineTarget} of your pieces in a row wins. With rotation enabled, use “Rotate board” after a non-winning drop. Detailed help could not be loaded.`);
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
    $("round-palette").value=palette;
    document.documentElement.dataset.palette=palette;
    try { localStorage.setItem(paletteKey,palette); } catch {}
    render();
  }));

  $("round-palette").addEventListener("change",e=>{
    if(!Object.hasOwn(palettes,e.target.value))return;
    palette=e.target.value;
    document.documentElement.dataset.palette=palette;
    try{localStorage.setItem(paletteKey,palette);}catch{}
    render();
  });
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
    if(flipping||pending||pendingClear)return t("Beende erst das Drehen oder Räumen, damit der Link das fertige Brett enthält.","Finish rotating or clearing before sharing the completed position.");
    if(mode==="cpu"&&state.turn===2&&!state.winner&&!state.draws)return t("Beende erst den Computerzug. Den Spielseiten-Link kannst du trotzdem teilen.","Wait for the computer to move. You can still share the game page.");
    if(state.draws&&claimWindow())return t("Sage zuerst deinen Sieg an oder beende die volle Partie ohne Ansage.","Claim your win or end the full match without a claim first.");
    return "";
  }
  function refreshSharing() {
    const isPosition=shareKind==="state";
    pageChoice.setAttribute("aria-pressed",String(!isPosition));
    stateChoice.setAttribute("aria-pressed",String(isPosition));
    let url=localUrl(offline?.canonicalUrl??new URL("./",location.href));
    let note=t("Ein Link zum Spiel ohne Spielstand und Einstellungen.","A link to the game without the current position or settings.");
    if(isPosition) {
      const blocked=shareBlocked();
      const position=state.manualVictory&&!state.winner&&!friends.isEnabled()?{...state,actor:0}:state;
      const hash=blocked?null:globalThis.VierShareState?.encode({kind:"2d",state:position,settings:{palette,starter:starter==="cpu"?2:1}});
      if(hash){
        friends.markLink(url);
        url.hash=hash;
        note=friends.isEnabled()?t("Die andere Person erhält die Gegenrolle. Danach tauscht ihr eure Zugcodes aus.","The recipient gets the opposite role. Then exchange your move codes."):t("Der Link enthält Brett, Punkte, Regeln und nächsten Zug. Wer ihn erhält, kann zu zweit weiterspielen und den nächsten Link zurückschicken. Die Geräte synchronisieren sich nicht.","The link includes the board, score, rules and next player. The recipient can make a move and send a new link back. The devices do not sync.");
      }else{
        url=null;
        note=blocked||t("Für diese Partie lässt sich gerade kein sicherer Link erzeugen. Die Spielseite kannst du trotzdem teilen.","A match link is not available right now. You can still share the game page.");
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
  function openShare(event){
    sharing=true;
    pickShare("state");
    modal("share-dialog",event.currentTarget);
    $("share-dialog").addEventListener("close",()=>{sharing=false;},{once:true});
  }
  share.addEventListener("click",openShare);
  $("friend-share").addEventListener("click",openShare);
  document.addEventListener("vier-language-change",()=>{
    render();
    if ($("help-dialog").open) showHelp();
    shareStatus.textContent="";
  });
  shareCopy.addEventListener("click",async()=>{
    if(!link.value)return;
    try {
      await navigator.clipboard.writeText(link.value);
      shareStatus.textContent=t("Link kopiert.","Link copied.");
    } catch {
      link.select();
      shareStatus.textContent=t("Der Link ist markiert und kann manuell kopiert werden.","The link is selected. You can copy it manually.");
    }
  });
  sharer.addEventListener("click",async()=>{
    if(!link.value)return;
    try { await navigator.share({title:shareKind==="state"?t("Meine Partie in Vier4m3","My Vier4m3 match"):"Vier4m3",url:link.value}); }
    catch(error) { if(error.name!=="AbortError") shareStatus.textContent=t("Teilen ging nicht. Kopiere stattdessen den Link.","Sharing failed. Copy the link instead."); }
  });
})();

