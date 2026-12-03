"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const cfg = VierRules.CLASSIC;
  const board = $("board");
  const columns = $("columns");
  const status = $("status");
  const marker = $("turn-token");
  let mode = "cpu";
  let state = VierRules.create(cfg);
  let cpuWork = null;
  let delay = 0;
  let deadline = 0;
  let revision = 0;
  const cells = [];
  const controls = [];
  board.style.setProperty("--cols", cfg.columns);
  columns.style.setProperty("--cols", cfg.columns);
  for (let r=0; r<cfg.rows; r++) for (let c=0; c<cfg.columns; c++) {
    const cell = document.createElement("span");
    cell.className = "cell";
    board.append(cell);
    cells.push(cell);
  }

  for (let c=0;c<cfg.columns;c++) {
    const b = document.createElement("button");
    b.className = "column";
    b.type = "button";
    const columnNumber=document.createElement("span");
    columnNumber.textContent=String(c+1);
    columnNumber.setAttribute("aria-hidden","true");
    b.append(columnNumber);
    columns.append(b);
    controls.push(b);
    b.addEventListener("click", () => {
      if (mode==="cpu" && state.turn===2) return;
      const next = VierRules.play(state,c);
      if (!next) return;
      state = next;
      render();
      if (mode==="cpu" && state.turn===2 && !state.winner && !state.draws) schedule();
    });
    b.addEventListener("keydown", event => {
      const byKey={"ArrowLeft":(c+cfg.columns-1)%cfg.columns,"ArrowRight":(c+1)%cfg.columns,Home:0,End:cfg.columns-1};
      if (!Object.hasOwn(byKey,event.key)) return;
      event.preventDefault();
      controls[byKey[event.key]].focus();
    });
  }

  function render() {
    const wins=new Set(state.winning.map(([r,c])=>r*cfg.columns+c));
    const last=state.last && state.last[0]*cfg.columns+state.last[1];
    cells.forEach((cell, index) => {
      const r=Math.floor(index/cfg.columns);
      const c=index%cfg.columns;
      const p=state.board[r][c];
      if (!p) { cell.replaceChildren(); return; }
      const disc=cell.firstElementChild || document.createElement("span");
      disc.className="disc p"+p+(wins.has(index)?" win":"")+(last===index?" last":"");
      if (!disc.parentElement) cell.append(disc);
    });
    controls.forEach((button,c)=>{
      const left = VierRules.landing(state,c)+1;
      const column=state.board.map(row=>row[c]).filter(Boolean).reverse().map(p=>p===1?"Türkis":"Violett");
      const taken = column.length ? ", unten nach oben: "+column.join(", ") : ", leer";
      button.setAttribute("aria-label","Spalte "+(c+1)+(left?" · "+left+" frei": " · voll")+taken);
      button.setAttribute("aria-disabled",String(!left || !!state.winner || state.draws || (mode==="cpu" && state.turn===2)));
    });
    let text;
    if (state.winner) text=mode==="cpu" ? state.winner===1?"Du gewinnst!":"Der Computer gewinnt." : state.winner===1?"Türkis gewinnt!":"Violett gewinnt!";
    else if (state.draws) text="Unentschieden. Das Feld ist voll.";
    else if (mode==="cpu") text=state.turn===1?"Du bist dran.":"Der Computer ist dran …";
    else text=state.turn===1?"Türkis ist dran.":"Violett ist dran.";
    if(status.textContent!==text) status.textContent=text;
    marker.hidden=state.draws;
    marker.className="marker p"+(state.winner||state.turn);
    $("move-count").textContent=state.moves+" / "+(cfg.rows*cfg.columns);
  }

  function cancel() {
    revision++;
    clearTimeout(delay);
    clearTimeout(deadline);
    cpuWork?.terminate();
    cpuWork=null;
  }

  function schedule() {
    cancel();
    const epoch=revision;
    const position=state;
    delay=setTimeout(() => {
      if(epoch!==revision) return;
      function finish(col) {
        if(epoch!==revision || mode!=="cpu" || state!==position || position.turn!==2) return;
        cancel();
        const next=VierRules.play(state,col);
        if(next) { state=next; render(); }
      }
      const level=Number($("level").value);
      if (!VierRules.isStrategic(level)) { finish(VierRules.randomMove(position)); return; }
      let candidate=null;
      function heuristic() { return candidate ?? VierRules.computer(position,3); }
      try {
        cpuWork=new Worker("computer.js?v=1");
        cpuWork.onmessage=event=>{
          if(epoch!==revision) return;
          const {col,done}=event.data;
          if(VierRules.landing(position,col)>=0) candidate=col;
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
    state=VierRules.create(cfg);
    render();
  }
  function changeMode(value) {
    if(mode===value) return;
    mode=value;
    $("mode-cpu").setAttribute("aria-pressed",String(mode==="cpu"));
    $("mode-local").setAttribute("aria-pressed",String(mode==="local"));
    $("level-wrap").hidden=mode!=="cpu";
    reset();
  }
  $("reset").addEventListener("click",reset);
  $("mode-cpu").addEventListener("click",()=>changeMode("cpu"));
  $("mode-local").addEventListener("click",()=>changeMode("local"));
  $("level").addEventListener("change",()=>{ if(mode==="cpu" && state.turn===2 && !state.winner && !state.draws) schedule(); });
  render();

  let helpPending;
  function showHelp() {
    const target=$("help-content");
    if (target.dataset.ready) return;
    target.textContent="Hilfe wird geladen …";
    helpPending ||= fetch("docs/help/topics.json?v=1").then(response=>{
      if(!response.ok) throw new Error("Hilfe");
      return response.json();
    }).catch(error=>{ helpPending=null; throw error; });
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
      target.textContent="Wähle eine Spalte. Vier eigene Steine waagerecht, senkrecht oder diagonal ergeben den Sieg. Die ausführliche Hilfe konnte nicht geladen werden.";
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
    modal("settings-dialog",prefs);
  });
  document.querySelectorAll('input[name="theme"]').forEach(input=>input.addEventListener("change",()=>VierTheme.set(input.value)));

  const root=document.documentElement;
  const focusButton=$("focus-open");
  const exit=$("focus-exit");
  focusButton.addEventListener("click",()=>{
    root.classList.add("focus-mode");
    exit.focus({preventScroll:true});
    try { root.requestFullscreen?.().catch(()=>{}); } catch {}
  });
  function exitFocus() {
    if(!root.classList.contains("focus-mode")) return;
    root.classList.remove("focus-mode");
    if(document.fullscreenElement) document.exitFullscreen?.().catch(()=>{});
    focusButton.focus({preventScroll:true});
  }
  exit.addEventListener("click",exitFocus);
  document.addEventListener("fullscreenchange",()=>{ if(!document.fullscreenElement) exitFocus(); });
  document.addEventListener("keydown", event=>{
    if(event.key==="Escape"&&!document.querySelector("dialog[open]")) exitFocus();
  });

  const share=$("share-open");
  const link=$("share-url");
  const sharer=$("native-share");
  const shareStatus=$("share-status");
  share.addEventListener("click",()=>{
    const clean = new URL("./", location.href);
    link.value=clean.href;
    sharer.hidden=typeof navigator.share!=="function";
    shareStatus.textContent="";
    modal("share-dialog",share);
  });
  $("copy").addEventListener("click",async()=>{
    try {
      await navigator.clipboard.writeText(link.value);
      shareStatus.textContent="Link kopiert.";
    } catch {
      link.select();
      shareStatus.textContent="Der Link ist markiert und kann manuell kopiert werden.";
    }
  });
  sharer.addEventListener("click",async()=>{
    try { await navigator.share({title:"Vier4M3",url:link.value}); }
    catch(error) { if(error.name!=="AbortError") shareStatus.textContent="Teilen ging nicht. Kopiere stattdessen den Link."; }
  });
})();
