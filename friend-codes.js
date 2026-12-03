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
  function mixedKey(source) {
    let hash=2166136261;
    for(let i=0;i<source.length;i++)hash=Math.imul(hash^source.charCodeAt(i),16777619);
    return (hash>>>0).toString(36).toUpperCase().padStart(7,"0");
  }
  function positionKey(kind, state, phase = "", action = "") {
    const common = [kind, phase, state.target, state.variant, state.turn, state.winner, state.drawReason,
      action === "W" || action === "X" ? state.actor : null, state.board];
    const variant = kind === "2d" ?
      [state.rows, state.columns, state.orientation, state.moves, state.clearRows,
        state.pointLimit, state.scores, state.angle, state.rotationPolicy, state.manualVictory] :
      [state.size, state.turns, state.clearPlanes, state.tiltAngle, state.tiltPolicy, state.manualWin];
    return mixedKey(JSON.stringify([1, common, variant]));
  }
  const keyName = {L:["Links drehen","Rotate left"], R:["Rechts drehen","Rotate right"],
    U:["Um 180° drehen","Rotate 180°"], F:["Nach vorne kippen","Tilt forward"], B:["Nach hinten kippen","Tilt back"],
    C:["Räumen","Clear"], W:["Sieg ansagen","Claim win"], X:["Ohne Ansage beenden","End without a claim"]};

  function other(player) { return player===1?2:1; }
  function incomingRole(search, nextPlayer) {
    const params=new URLSearchParams(search);
    if(params.get("play")!=="friend")return 0;
    const value=params.get("seat");
    return value==="1"?1:value==="2"?2:nextPlayer; // Older links gave the recipient the next turn.
  }
  function matchKey(position, action, actor, matchId) {
    return matchId?mixedKey(JSON.stringify([position,action,actor,matchId])):position;
  }
  function replayKey(position, previousId) {
    return ("r"+mixedKey(previousId+"|"+position+"|first")+mixedKey(position+"|"+previousId+"|second")).toLowerCase();
  }
  function actionPlayer({state, phasePlayer},action) {
    return action==="W"||action==="X"?state.actor:phasePlayer??state.turn;
  }

  function mount({kind, current, onEnable, onChange, onLeave, exitFullScreen, apply, t}) {
    const get = id => document.getElementById("friend-"+id);
    const panel = get("panel"), toggle = get("toggle"), out = get("out"), input = get("in");
    const status = get("status"), desc = get("move"), copy = get("copy");
    const historyPanel=get("history"), historyList=get("history-list");
    let previous=[],matchId="",names=["",""];
    const name=player=>names[player-1]||t("Spieler ","Player ")+player;
    let seat = 0, choosing = false, receiving = false, incoming = null, last = null, notice = null;
    const own = player => !seat || player===seat;
    const allows = player => receiving ? player===other(seat) : own(player);
    const report = (de,en) => { notice=[de,en]; status.textContent=t(de,en); };
    const position = action => {
      const snapshot=current();
      return matchKey(positionKey(kind,snapshot.state,snapshot.phase,action),action,actionPlayer(snapshot,action),matchId);
    };
    const displayName=name;
    function describe(move) {
      if(!move)return "";
      const action=move.action;
      const name=keyName[action] ? t(...keyName[action]) :
        kind==="2d" ? t("Spalte ","Column ")+action : t("Wurf in ","Drop in ")+action;
      return displayName(move.player)+": "+name;
    }
    function render() {
      toggle.setAttribute("aria-pressed",String(Boolean(seat)));
      toggle.textContent=seat?t("Codespiel beenden","Leave code match"):t("Gemeinsam spielen","Play together");
      toggle.setAttribute("aria-expanded",String(choosing));
      get("share").hidden=!seat;
      get("share").textContent=t("Partielink teilen","Share match link");
      get("roles").hidden=!choosing;
      get("roles").setAttribute("aria-label",t("Eigene Spielerrolle","Your player role"));
      get("pick-one").textContent=t("Als Spieler 1 starten","Start as Player 1");
      get("pick-two").textContent=t("Als Spieler 2 starten","Start as Player 2");
      panel.hidden=!seat;
      const withRole=player=>names[player-1]?name(player)+" ("+t("Spieler ","Player ")+player+")":name(player);
      get("role").textContent=t("Du: ","You: ")+withRole(seat)+t(" · Gegenüber: "," · Opponent: ")+withRole(other(seat));
      for(const player of [1,2])get("name-label-"+player).textContent=t("Name Spieler ","Player name ")+player;
      panel.setAttribute("aria-label",t("Zugcodes","Move codes"));
      const cubeHelp=get("cube-help");
      if(cubeHelp)cubeHelp.textContent=t(
        "Wähle unter „Gemeinsam spielen“ deine Rolle und tippe auf „Partielink teilen“. In der Spielansicht bleiben Würfel und Zugcodes; „Codespiel beenden“ bringt die normalen Bedienelemente zurück. Dein Gegenüber erhält die andere Rolle. Nur wer am Zug ist, kann eine Kugel einwerfen. Wenn du z. B. A1 spielst, schickst du „Dein Zugcode“; die andere Person trägt ihn unten ein. Kippen und Räumen haben eigene Codes. Tragt immer den vollständigen kopierten Code ein; er prüft den Spielstand.",
        "Choose your role under ‘Play together’ and select ‘Share match link’. The match view keeps the cube and move codes visible. ‘Leave code match’ brings back the standard controls. Your friend gets the other role. Only the player whose turn it is can drop a ball. If you play A1, send ‘Your move code’ for your friend to enter below. Tilting and clearing have their own codes. Paste the full copied code; it checks that your positions match."
      );
      get("out-label").textContent=t("Dein Zugcode","Your move code");
      const snapshot=current();
      const turn=actionPlayer(snapshot,"");
      get("in-label").textContent=seat&&turn!==seat&&!snapshot.finished?t("Code von ","Code from ")+name(turn):t("Code eintragen","Enter code");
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
      input.placeholder=t("Zugcode einfügen","Paste move code");
      out.placeholder=t("Noch kein Zug","No move yet");
      const next=last?.code??"";
      if(out.value!==next)out.value=next;
      desc.textContent=describe(last);
      desc.hidden=!last;
      const busy=Boolean(snapshot.busy);
      copy.disabled=!next||busy;
      get("submit").disabled=busy;
      status.textContent=notice ? t(...notice) : snapshot.finished ? "" : busy ?
        t("Der Zug wird ausgeführt …","Playing the move…") : turn===seat ?
        t("Du bist am Zug.","Your turn.") : t("Warte auf den Zugcode von ","Waiting for the move code from ")+name(turn)+ ".";
    }
    function reset() {
      last=null; incoming=null; previous=[]; historyPanel.open=false; notice=null; input.value="";
      render();
    }
    function set(value,search) {
      seat=value===1||value===2?value:0;
      if(search&&seat){
        const params=new URLSearchParams(search),id=params.get("mid")??"";
        matchId=/^[a-z0-9]{8,24}$/.test(id)?id:"";
        names=[1,2].map(player=>(params.get("p"+player)??"").slice(0,24).trim());
      }
      const root=document.documentElement;
      if(seat&&root.classList.contains("focus-mode"))exitFullScreen();
      root.classList.toggle("code-match",Boolean(seat));
      choosing=false;
      reset();
    }
    toggle.addEventListener("click",()=>{
      if(seat){
        set(0);
        const url=new URL(location.href);
        if(url.searchParams.get("play")==="friend"){
          url.searchParams.delete("play");
          for(const key of ["seat","mid","p1","p2"])url.searchParams.delete(key);
          url.hash="";
          try{history.replaceState(null,"",url);}catch{}
        }
        onLeave();
        window.scrollTo({top:0,behavior:"instant"});
        toggle.focus({preventScroll:true});
      }else{
        choosing=!choosing;
        render();
        if(choosing)get("pick-one").focus();
      }
    });
    for(const [id,player] of [["pick-one",1],["pick-two",2]]){
      get(id).addEventListener("click",()=>{
        if(!choosing||seat)return;
        onEnable();
        const words=new Uint32Array(2);
        crypto.getRandomValues(words);
        matchId=Array.from(words,n=>n.toString(36).padStart(7,"0")).join("");
        names=[1,2].map(n=>get("player-"+n).value.trim().slice(0,24));
        set(player);
        onChange();
        window.scrollTo({top:0,behavior:"instant"});
        toggle.focus({preventScroll:true});
      });
    }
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
      if(!seat || current().busy)return;
      const code=parse(input.value);
      if(!code?.check){report("Bitte trage den vollständigen kopierten Zugcode ein.","Paste the full copied move code.");return;}
      if(code.check!==position(code.action)){
        report("Der Code passt nicht zu diesem Spielstand. Nutzt den Partielink zum Abgleichen.",
          "The code does not match this position. Use the match link to sync.");
        return;
      }
      if(actionPlayer(current(),code.action)!==other(seat)){
        report("Hier kannst du nur Zugcodes der anderen Person eintragen.","Enter only your opponent’s move codes here.");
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
      onChange();
      if(!current().busy)status.textContent=describe(incoming)+t(" übernommen."," applied.")+
        (current().finished?"":actionPlayer(current(),"")===seat?t(" Du bist am Zug."," Your turn."):t(" Warte auf den nächsten Code."," Wait for the next code."));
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
    return {render,reset,set,own,allows,name,isReceiving:()=>receiving,isEnabled:()=>!!seat,replay(){
      if(seat){
        const {state,phase}=current();
        matchId=replayKey(positionKey(kind,state,phase),matchId);
      }
    }, leave(){
      if(seat)set(0);
    }, markLink(url){
      if(seat){
        url.searchParams.set("play","friend");
        url.searchParams.set("seat",String(other(seat)));
        if(matchId)url.searchParams.set("mid",matchId);
        for(const player of [1,2])if(names[player-1])url.searchParams.set("p"+player,names[player-1]);
      }
    }, note(action,player){
      if(!seat||!allows(player))return;
      notice=null;
      if(receiving){incoming={action,player};return;}
      incoming=null;
      if(last)previous=[...previous,last].slice(-6);
      last={action,player,code:action+"-"+position(action)};
    }};
  }
  const api={parse,positionKey,matchKey,replayKey,incomingRole,actionPlayer,mount};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.VierFriendCodes=api;
})(globalThis);
