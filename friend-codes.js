"use strict";

((root) => {
  // A move code is deliberately not a replacement for a match link. Its
  // optional suffix checks the previous rule state; it is not authentication.
  const plain = /^[A-G][1-7]$|^[1-7]$|^(L|R|U|F|B|C|W|X)$/;
  const qualified = /^([A-Z0-9]{1,2})-([A-Z0-9]{7})$/;
  function parse(input) {
    const value = input.trim().toUpperCase();
    const match = qualified.exec(value);
    const action = match?.[1] ?? value;
    return plain.test(action) ? {action, check:match?.[2] ?? null} : null;
  }
  function positionKey(kind, state, phase = "", action = "") {
    const common = [kind, phase, state.target, state.variant, state.turn, state.winner, state.drawReason,
      action === "W" || action === "X" ? state.actor : null, state.board];
    const variant = kind === "2d" ?
      [state.rows, state.columns, state.orientation, state.moves, state.clearRows,
        state.pointLimit, state.scores, state.angle, state.rotationPolicy, state.manualVictory] :
      [state.size, state.turns, state.clearPlanes, state.tiltAngle, state.tiltPolicy, state.manualWin];
    let hash = 2166136261;
    const source = JSON.stringify([1, common, variant]);
    for (let i=0; i<source.length; i++) hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(36).toUpperCase().padStart(7,"0");
  }
  const keyName = {L:["Links drehen","Rotate left"], R:["Rechts drehen","Rotate right"],
    U:["Um 180° drehen","Rotate 180°"], F:["Nach vorne kippen","Tilt forward"], B:["Nach hinten kippen","Tilt back"],
    C:["Räumen","Clear"], W:["Sieg ansagen","Claim win"], X:["Ohne Ansage beenden","End without a claim"]};

  function mount({kind, current, onEnable, apply, t}) {
    const get = id => document.getElementById("friend-"+id);
    const panel = get("panel"), toggle = get("toggle"), out = get("out"), input = get("in");
    const status = get("status"), desc = get("move"), copy = get("copy");
    const historyPanel=get("history"), historyList=get("history-list");
    let previous=[];
    let enabled = false, receiving = false, incoming = null, last = null, notice = null;
    const report = (de,en) => { notice=[de,en]; status.textContent=t(de,en); };
    const position = action => {
      const {state, phase} = current();
      return positionKey(kind,state,phase,action);
    };
    function describe(move) {
      if(!move)return "";
      const action=move.action;
      const name=keyName[action] ? t(...keyName[action]) :
        kind==="2d" ? t("Spalte ","Column ")+action : t("Wurf in ","Drop in ")+action;
      return t("Spieler ","Player ")+move.player+": "+name;
    }
    function render() {
      toggle.setAttribute("aria-pressed",String(enabled));
      toggle.textContent=t("Gemeinsam spielen","Play together");
      panel.hidden=!enabled;
      panel.setAttribute("aria-label",t("Zugcodes","Move codes"));
      const cubeHelp=get("cube-help");
      if(cubeHelp)cubeHelp.textContent=t(
        "Aktiviere „Gemeinsam spielen“ und teile zuerst den Partielink. Wähle zum Beispiel A1, wirf die Kugel ein und kopiere unten „Dein Zugcode“. Dein Gegenüber trägt ihn ein und tippt auf „Spielen“. Ein gesprochenes A1 funktioniert auch, prüft aber nicht euren Spielstand. Kippen und Räumen erhalten eigene Codes. Nach Rücknahme oder Neustart nutzt wieder den Partielink.",
        "Turn on ‘Play together’ and send the match link to start. Choose A1, drop the ball and copy ‘Your move code’ at the bottom. Your friend enters it and presses ‘Play’. A spoken A1 works too, but does not check the position. Tilting and clearing have their own codes. After undoing or restarting, sync again using the match link."
      );
      get("out-label").textContent=t("Dein Zugcode","Your move code");
      get("in-label").textContent=t("Code eintragen","Enter code");
      copy.textContent=t("Kopieren","Copy");
      get("history-label").textContent=t("Vorherige Zugcodes","Previous move codes");
      historyPanel.hidden=!previous.length;
      const historyItems=previous.map(move=>describe(move)+" · "+move.code);
      if(historyList.textContent!==historyItems.join("")){
        historyList.replaceChildren(...historyItems.map(label=>{
          const li=document.createElement("li");li.textContent=label;return li;
        }));
      }
      get("submit").textContent=t("Spielen","Play");
      input.placeholder=kind==="2d" ? t("z. B. 4","e.g. 4") : t("z. B. A1","e.g. A1");
      out.placeholder=t("Noch kein Zug","No move yet");
      const next=last?.code??"";
      if(out.value!==next)out.value=next;
      desc.textContent=describe(last??incoming);
      desc.hidden=!last&&!incoming;
      const busy=Boolean(current().busy);
      copy.disabled=!next||busy;
      get("submit").disabled=busy;
      status.textContent=notice ? t(...notice) : !last&&!incoming ?
        t("Startet mit demselben Spielstand. Zum Abgleich nutzt den Partielink.","Start from the same position. Use the match link to sync.") : "";
    }
    function reset() {
      last=null; incoming=null; previous=[]; historyPanel.open=false; notice=null; input.value="";
      render();
    }
    function set(value) {
      enabled=value;
      reset();
    }
    toggle.addEventListener("click",()=>{
      set(!enabled);
      if(enabled){
        onEnable();
        
      }
    });
    input.addEventListener("input",()=>{
      if(notice){notice=null;render();}
    });
    copy.addEventListener("click",async()=>{
      const copied=out.value;
      if(!copied)return;
      try { await navigator.clipboard.writeText(copied); }
      catch { out.focus();out.select();report("Code zum Kopieren markiert.","Code selected for copying.");return; }
      if(out.value===copied)report("Zugcode kopiert.","Move code copied.");
    });
    get("form").addEventListener("submit",event=>{
      event.preventDefault();
      if(!enabled || current().busy)return;
      const code=parse(input.value);
      if(!code){report("Das ist kein Zugcode.","This is not a move code.");return;}
      if(code.check && code.check!==position(code.action)){
        report("Der Code passt nicht zu diesem Spielstand. Nutzt den Partielink zum Abgleichen.",
          "The code does not match this position. Use the match link to sync.");
        return;
      }
      incoming=null;
      receiving=true;
      try { apply(code.action); }
      finally { receiving=false; }
      if(!incoming){
        report("Dieser Zug ist gerade nicht möglich.","This move is not available now.");
        return;
      }
      last=null;previous=[];historyPanel.open=false;input.value="";notice=null;
      render();
      status.textContent=describe(incoming)+t(" übernommen."," applied.");
    });
    const dock=document.querySelector(".dock");
    const resize=()=>{
      document.documentElement.style.setProperty("--friend-height",panel.offsetHeight+"px");
      document.documentElement.style.setProperty("--friend-dock-height",dock.offsetHeight+"px");
    };
    if(typeof ResizeObserver==="function"){
      const observer=new ResizeObserver(resize);
      observer.observe(panel);
      observer.observe(dock);
    }
    return {render,reset,set,isEnabled:()=>enabled, note(action,player){
      if(!enabled)return;
      notice=null;
      if(receiving){incoming={action,player};return;}
      incoming=null;
      if(last)previous=[...previous,last].slice(-6);
      last={action,player,code:action+"-"+position(action)};
    }};
  }
  const api={parse,positionKey,mount};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.VierFriendCodes=api;
})(globalThis);
