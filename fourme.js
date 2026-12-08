"use strict";

(() => {
  const R=VierFourMe, Cube=R.cube, {t,url:localUrl}=VierLanguage, $=id=>document.getElementById(id);
  const el=document.documentElement;
  const setup=$("three-setup"), match=$("three-match"), out=$("three-out"), input=$("three-in");
  const setupMode=$("fourme-mode"), setupStart=$("fourme-start");
  const board=$("three-board"), grid=$("three-grid"), svg=$("three-cube");
  const flatCamera=VierBoardCamera.createFlat($("fourme-flat-viewport"),board,$("fourme-flat-controls"));
  const {repeatButton}=VierBoardCamera;
  const storageKey="4forme.setup.v1";
  const resumeKey="vier4m3.match.v1";
  const de=new Map([...document.querySelectorAll("[data-en]")].map(node=>[node,node.textContent]));
  const deAria=new Map([...document.querySelectorAll("[data-aria-en]")].map(node=>[node,node.getAttribute("aria-label")]));
  const partButtons=[...document.querySelectorAll("[data-action]")];
  const yawStart=.55, pitchStart=.48, minZoom=.65, maxZoom=2.2, zoomStep=.15;
  const cubePointers=new Map();
  const layerSelect=$("three-layer"),columnSelect=$("three-column-layer");
  const layerSwitchKey="vier4m3.fourme.layers.v1";
  let zoom=1, pinch=null, multiTouch=false, activeLayer=null, columnLayer=null, layerSize=0;
  let frame=null,state=null,seat=0,host=0,hash=0,notice=null,feedback=null;
  let burst=[],offered=[],lastSent=[],showingSent=false,cpuTimer=0,cpuWorker=null,selection=null, yaw=yawStart, pitch=pitchStart, dragging=null, drawRequest=0;
  let lastStarter=0, setupError=false, moveHistory=[], redoHistory=[], online;
  const file=globalThis.VierOffline;
  const setupSeats=()=>R.seats(Number($("fourme-count").value));
  const setupHumans=()=>setupSeats().slice(0,Number($("fourme-count").value)-Number($("fourme-cpu").value));
  const seats=()=>R.seats(state.c.count);
  function label(player){
    if(!player)return "";
    const name=online?.profile(player)?.name||frame?.[4]?.[player-1];
    if(state&&R.isComputer(state.c,player))return t("Computer ","Computer ")+(player-state.c.count+state.c.cpu);
    return name||t("Spieler ","Player ")+player;
  }
  const sharedProfileKey="4m3-player-profile-v1";
  const localPlayers=globalThis.FourM3LocalPlayers;
  const noProfileId="__none__";
  const offline=!!file||location.protocol==="file:";
  const nameFields=R.seats(4).map(p=>$("three-name-"+p));
  const editedNames=new Set();
  const chooserFields=R.seats(4).map(n=>$("fourme-player-profile-"+n));
  const drafts=nameFields.map(()=>({id:"",label:"",name:"",manual:"",picking:false}));
  const chooserMenus=nameFields.map(()=>[]);
  const profileDialog=$("fourme-profile-dialog");
  const cleanName=value=>typeof value==="string"?
    value.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,"").trim().slice(0,26).replace(/[\ud800-\udbff]$/,"").trim():"";
  function sharedName(){
    if(offline)return "";
    try{
      const data=JSON.parse(localStorage.getItem(sharedProfileKey)??localStorage.getItem("4m3-schlag-profile-v1"));
      return cleanName(data?.name);
    }catch{return "";}
  }
  function readLocalPlayers(){
    return offline?null:localPlayers.read();
  }
  const eligibleLocal=()=>setupHumans().length>=2&&Number($("fourme-cpu").value)===0;
  function readPlayerProfiles(personalName){
    if(offline)return [];
    return localPlayers.profileOptions(personalName?{name:personalName}:null).map(({id,name})=>
      ({id,name,label:id===localPlayers.selfId?t("Mein Profil","My profile")+" · "+name:name}));
  }
  function defaultProfiles(choices){
    const humans=setupHumans();
    const chosen=new Set(humans.map(p=>drafts[p-1].id).filter(Boolean));
    return humans.map((p,i)=>{
      const offered=choices[i];
      return !drafts[i].id&&!editedNames.has(i)&&offered&&!chosen.has(offered.id)?offered:null;
    });
  }
  function usedByOtherSeat(id,i,assigned){
    return setupHumans().some(p=>{
      const j=p-1;
      return j!==i&&(drafts[j].id===id||assigned[j]?.id===id);
    });
  }
  function refreshChoosers(choices,eligible,assigned){
    $("fourme-player-profile-hint").hidden=!choices.length;
    chooserFields.forEach((button,i)=>{
      const draft=drafts[i],show=eligible&&(choices.length>0||!!draft.id),picking=show&&!!draft.id;
      if(draft.picking!==picking){
        nameFields[i].value=picking?draft.name:draft.manual;
        draft.picking=picking;
      }
      button.hidden=!show;
      const rows=[{id:"",label:t("Automatisch","Automatic")},{id:noProfileId,label:t("Kein Profil","No profile")}];
      for(const choice of choices)if(!usedByOtherSeat(choice.id,i,assigned))rows.push(choice);
      // A deleted profile must not discard an edit already made in this setup.
      if(draft.id&&draft.id!==noProfileId&&!choices.some(c=>c.id===draft.id)){
        rows.push({id:draft.id,label:draft.label+" "+t("(für diese Partie)","(for this match)")});
      }
      chooserMenus[i]=rows;
    });
  }
  function refreshProfile(){
    const profile=sharedName(), eligible=eligibleLocal(), local=eligible?readLocalPlayers():null, hint=$("fourme-profile-hint");
    const choices=eligible?readPlayerProfiles(profile):[], assigned=defaultProfiles(choices);
    refreshChoosers(choices,eligible,assigned);
    nameFields.forEach((f,i)=>{
      const presetName=assigned[i]?.name||local?.[i]?.name||"";
      f.placeholder=drafts[i].picking?"":presetName||(i===0?profile:"");
      if(i===0){
        hint.hidden=!f.placeholder;
        hint.textContent=presetName?
          t("Voreinstellung für Spiele auf diesem Gerät. Hier kannst du sie ändern.","Preset for games on this device. You can change it here."):
          t("Standard aus deinem Spielerprofil. Hier kannst du ihn für diese Partie ändern.","Default from your player profile. You can change it for this match.");
      }
    });
    $("fourme-profile-settings").hidden=$("fourme-local-player-settings").hidden=offline;
    $("fourme-profile-link").href=t("https://4m3projects.github.io/brettspiel4m3/spielerprofil.html?lang=de","https://4m3projects.github.io/brettspiel4m3/spielerprofil.html?lang=en");
    $("fourme-local-player-link").href=t("https://4m3projects.github.io/infos/projekte/spiele/#lokale-spieler","https://4m3projects.github.io/en/projects/games/#lokale-spieler");
  }
  function setupNames({local=false}={}){
    const eligible=local&&eligibleLocal(), profile=sharedName(), presets=eligible?readLocalPlayers():null;
    const assigned=eligible?defaultProfiles(readPlayerProfiles(profile)):[];
    return setupSeats().map((p,i)=>{
      if(!setupHumans().includes(p))return "";
      if(local&&drafts[i].picking)return cleanName(drafts[i].name);
      const typed=cleanName(drafts[i].picking?drafts[i].manual:nameFields[i].value);
      const fallback=i===0?profile:"";
      return typed||(!editedNames.has(i)&&(assigned[i]?.name||presets?.[i]?.name))||fallback;
    });
  }
  function saveLocalPlayers(){
    if(offline||!eligibleLocal()||!editedNames.size)return;
    const players=localPlayers.read().map(p=>({name:p.name}));
    let changed=false;
    for(const p of setupHumans()){
      const i=p-1;
      if(!editedNames.has(i)||drafts[i].picking)continue;
      const name=cleanName(nameFields[i].value);
      if(name===(players[i]?.name||""))continue;
      while(players.length<=i)players.push({name:""});
      players[i]={name};changed=true;
    }
    while(players.length<2)players.push({name:""});
    // Figures stay as stored: Vier4m3 shows stones, not profile figures.
    if(changed)localPlayers.remember(players,true);
  }
  function clearOnlineNameEdits(){
    if(offline)return;
    nameFields.forEach((f,i)=>{
      f.value="";
      Object.assign(drafts[i],{id:"",label:"",name:"",manual:"",picking:false});
    });
    editedNames.clear();
    refreshProfile();
  }
  nameFields.forEach((f,i)=>f.addEventListener("input",()=>{
    if(drafts[i].picking)drafts[i].name=f.value;
    else {
      drafts[i].manual=f.value;
      if(!editedNames.has(i)){editedNames.add(i);refreshProfile();}
    }
  }));
  function chooseProfile(i,id){
    const draft=drafts[i];
    if(id===draft.id)return;
    const choices=readPlayerProfiles(sharedName());
    const profile=choices.find(entry=>entry.id===id);
    if(id&&id!==noProfileId&&(!profile||usedByOtherSeat(id,i,defaultProfiles(choices))))return;
    if(!draft.picking)draft.manual=nameFields[i].value;
    Object.assign(draft,{id,label:profile?.label||"",name:profile?.name||"",picking:!!id});
    nameFields[i].value=draft.picking?draft.name:draft.manual;
    refreshProfile();
  }
  let profileTrigger=null;
  function closeProfilePicker(){
    const target=profileTrigger;profileTrigger=null;
    if(profileDialog.open)profileDialog.close();
    if(target?.isConnected&&!target.hidden)target.focus({preventScroll:true});
  }
  profileDialog.addEventListener("cancel",event=>{event.preventDefault();closeProfilePicker();});
  profileDialog.querySelector("form").addEventListener("submit",event=>{event.preventDefault();closeProfilePicker();});
  chooserFields.forEach((trigger,i)=>trigger.addEventListener("click",()=>{
    if(!eligibleLocal()||trigger.hidden)return;
    const list=profileDialog.querySelector(".fourme-profile-list");
    $("fourme-profile-dialog-title").textContent=t("Spielprofil für Spieler ","Profile for player ")+(i+1);
    list.replaceChildren(...chooserMenus[i].map(({id,label})=>{
      const li=document.createElement("li"),option=document.createElement("button");
      option.type="button";option.textContent=label;option.dataset.localProfile=id;
      if(drafts[i].id===id)option.setAttribute("aria-current","true");
      option.onclick=()=>{chooseProfile(i,id);closeProfilePicker();};
      li.append(option);return li;
    }));
    trigger.focus({preventScroll:true});
    profileTrigger=trigger;
    profileDialog.querySelector(".dialog-body").scrollTop=0;
    profileDialog.showModal();
    (list.querySelector('[aria-current=true]')||list.querySelector("button"))?.focus({preventScroll:true});
  }));
  window.addEventListener("storage",e=>{if(e.key===null||[sharedProfileKey,localPlayers.key,localPlayers.profilesKey].includes(e.key))refreshProfile();});
  window.addEventListener("pageshow",refreshProfile);
  window.addEventListener("focus",refreshProfile);
  const additionalLevels=[];
  const primaryLevel=$("fourme-level");
  function syncComputerLevels(count){
    const original=$("fourme-level-label");
    original.querySelector("span").textContent=count>1?t("Computer 1 · Spielstärke","Computer 1 · Skill level"):t("Spielstärke","Skill level");
    for(let i=1;i<3;i++){
      if(!additionalLevels[i]){
        const row=document.createElement("label"),caption=document.createElement("span"),level=document.createElement("select");
        row.append(caption,level);original.parentElement.append(row);
        additionalLevels[i]={row,caption,level};
        level.addEventListener("change",()=>{level.dataset.chosen="1";});
      }
      const {row,caption,level}=additionalLevels[i];
      row.hidden=i>=count;level.disabled=i>=count;
      caption.textContent=t("Computer ","Computer ")+(i+1)+t(" · Spielstärke"," · Skill level");
      const value=level.dataset.chosen?level.value:primaryLevel.value;
      level.replaceChildren(...Array.from(primaryLevel.options,o=>new Option(t(
        ({1:"1 · Zufall",2:"2 · Leicht",3:"3 · Mittel",4:"4 · Stark",5:"5 · Stärkster"})[o.value],o.dataset.en),o.value)));
      level.value=value;
    }
  }
  function readArgs(){
    const args=[$("three-kind").value,Number($("three-size").value),Number($("three-target").value),$("three-rotation").value,
      Number($("three-angle").value),$("three-clear").value!=="off",$("three-clear").value==="points"?Number($("three-goal").value):0,$("three-manual").checked,$("three-palette").value,Number($("fourme-count").value),Number($("fourme-cpu").value),Number(primaryLevel.value)];
    if(args[10]>1){
      const levels=[args[11],...additionalLevels.slice(1,args[10]).map(({level})=>Number(level.value)||args[11])];
      if(levels.some(level=>level!==args[11]))args.push(levels);
    }
    return args;
  }
  function applySetup(args,names){
    const c=R.create(args)?.c;
    if(!c)return;
    for(const id of ["kind","size","target","rotation","angle","palette"])$("three-"+id).value=c[id];
    $("three-clear").value=c.clear?(c.goal?"points":"open"):"off";
    $("three-goal").value=c.goal||300;
    $("three-manual").checked=c.manual;
    $("fourme-count").value=c.count;
    $("fourme-level").value=c.level;
    syncSetup(c.cpu);
    additionalLevels.slice(1).forEach(({level},i)=>{
      if(c.cpuLevels?.[i+1]!==undefined){level.value=c.cpuLevels[i+1];level.dataset.chosen="1";}
      else {delete level.dataset.chosen;level.value=c.level;}
    });
    if(Array.isArray(names))R.seats(4).forEach(p=>{$("three-name-"+p).value=typeof names[p-1]==="string"?names[p-1].slice(0,26):"";});
    syncSetup();
  }
  function syncSetup(preferred=null){
    const kind=$("three-kind").value,cube=kind==="cube",size=Number($("three-size").value);
    if(!state)el.dataset.threePalette=$("three-palette").value;
    const count=Number($("fourme-count").value),cpuSelect=$("fourme-cpu");
    const cpu=Math.min(preferred??Number(cpuSelect.value),count-1);
    if(cpuSelect.options.length!==count)cpuSelect.replaceChildren(...R.seats(count).map(p=>new Option(String(p-1),String(p-1))));
    cpuSelect.value=String(cpu);
    const targets=R.targets(kind,count,size),chosen=Number($("three-target").value);
    $("three-size-label").hidden=!cube;
    const quarterTurn=$("three-rotation").value!=="off"&&$("three-angle").value==="90";
    $("fourme-clear-label").textContent=cube?
      (quarterTurn?t("Volle Ebenen räumen","Clear full layers"):t("Volle Ebene räumen","Clear full layer")):
      (quarterTurn?t("Volle Reihen räumen","Clear full rows"):t("Volle Reihe räumen","Clear full row"));
    const clearHint=$("fourme-clear-hint");
    clearHint.hidden=$("three-clear").value==="off";
    clearHint.textContent=cube?
      t("Ist eine waagerechte Ebene voll, könnt ihr sie räumen. Die Kugeln darüber fallen nach unten.","When a horizontal layer fills up, you can clear it. The balls above drop down."):
      t("Ist eine Reihe voll, könnt ihr sie räumen. Die Steine darüber rutschen nach unten.","When a row fills up, you can clear it. The pieces above drop down.");
    if(quarterTurn)clearHint.textContent+=" "+(cube?
      t("Beim Kippen können mehrere Ebenen gleichzeitig voll werden.","Tilting can fill several layers at once."):
      t("Beim Drehen können mehrere Reihen gleichzeitig voll werden.","Rotating can fill several rows at once."));

    $("three-angle-label").hidden=$("three-rotation").value==="off";
    $("three-goal-label").hidden=$("three-clear").value!=="points";
    $("three-goal").disabled=$("three-goal-label").hidden;
    $("fourme-level-label").hidden=!cpu;syncComputerLevels(cpu);
    $("fourme-cpu-hint").hidden=!cpu;
    $("fourme-cpu-hint").textContent=cpu?t("Computer besetzen die letzten Spielerplätze.","Computers fill the last seats."):"";
    const mode=setupMode.value;
    setupStart.textContent=mode==="online"?t("Online-Partie starten","Start online match"):
      mode==="qr"?t("QR-Partie starten","Start QR match"):t("Am selben Gerät spielen","Play on this device");
    setupStart.disabled=mode!=="local"&&count-cpu<2;
    $("fourme-setup-names").hidden=mode==="online";
    $("fourme-qr-hint").hidden=mode!=="qr";
    if($("fourme-online-hint"))$("fourme-online-hint").hidden=mode!=="online";
    const hint=$("fourme-group-hint");
    hint.hidden=mode==="local"||count-cpu>=2;
    hint.textContent=t("Für diese Variante braucht ihr mindestens zwei menschliche Spieler.","This mode needs at least two human players.");
    for(const option of $("three-target").options){
      option.hidden=option.disabled=!targets.includes(Number(option.value));
    }
    if(!targets.includes(chosen))$("three-target").value=String(targets.includes(4)&&count===2?4:targets[0]);
    for(const p of R.seats(4)){
      const f=$("three-name-"+p);f.closest(".fourme-player-fields").hidden=p>count-cpu;
    }
    $("fourme-2d").toggleAttribute("aria-current",!cube);
    $("fourme-3d").toggleAttribute("aria-current",cube);
    $(cube?"fourme-3d":"fourme-2d").setAttribute("aria-current","page");
    $("fourme-title-mode").textContent=cube?t(" Würfel"," Cube"):"";
    $("fourme-title-mode").hidden=!cube;
    refreshProfile();online?.entryControls();
    document.title=cube?t("4M3 Würfel","4M3 Cube")+" | Vier4m3":"Vier4m3 | 4M3 Spiele";
  }
  function saveSetup(){
    try{localStorage.setItem(storageKey,JSON.stringify(offline?{args:readArgs(),names:setupNames({local:true})}:{args:readArgs()}));}catch{}
  }
  setup.addEventListener("change",e=>{
    if(e.target.id==="fourme-count"){
      const count=Number(e.target.value);
      $("three-target").value=String(count===2?4:3);
    }
    syncSetup();
    saveSetup();
  });
  const params=new URLSearchParams(location.search);
  try{
    const prefs=JSON.parse(localStorage.getItem(storageKey));
    if(prefs)applySetup(prefs.args,offline?prefs.names:undefined);
    else {$("fourme-count").value="2";$("three-target").value="4";}
  }catch{}
  if(params.get("ansicht")==="3d")$("three-kind").value="cube";
  else if(params.get("ansicht")==="2d")$("three-kind").value="2d";
  if(params.get("spieler")==="3")$("fourme-count").value="3";
  syncSetup();
  for(const [id,kind] of [["fourme-2d","2d"],["fourme-3d","cube"]])$(id).addEventListener("click",event=>{
    event.preventDefault();
    $("three-kind").value=kind;
    syncSetup();
    saveSetup();
    const u=new URL(location.href);
    u.searchParams.set("ansicht",kind==="cube"?"3d":"2d");
    history.replaceState(null,"",u);
  });

  const saves=globalThis.FourM3Saves, saveAdapter=globalThis.VierFourMeSave;
  let catalogId=null,catalogRevision=0,archivedSnapshot="";
  const saveTranslations={
    "Hier findest du die Spielstände dieses Spiels auf diesem Gerät.":"Here are this game's saves on this device.",
    "Spielstände werden geladen …":"Loading saved games …",
    "Spielstand fortsetzen":"Resume a saved game",
    "Abgeschlossen":"Finished","Laufend":"In progress","Ansehen":"View","Fortsetzen":"Resume",
    "Dieser Spielstand ist nicht mehr verfügbar.":"This saved game is no longer available.",
    "Hier sind noch keine Partien gespeichert.":"No matches have been saved here yet.",
    "Der Browser konnte nicht auf die Spielstände zugreifen.":"The browser could not access saved games.",
    "Vier4m3 Würfel":"Vier4m3 Cube","Spieler":"players"
  };
  const saveT=message=>t(message,saveTranslations[message]??message);
  function gameDialog(id,german,english){
    const dialog=document.createElement("dialog");dialog.id=id;
    dialog.setAttribute("aria-labelledby",id+"-title");
    const head=document.createElement("div");head.className="dialog-head";
    const title=document.createElement("h2");title.id=id+"-title";title.textContent=t(german,english);
    const form=document.createElement("form");form.method="dialog";
    const x=document.createElement("button");x.className="tool close";x.autofocus=true;
    x.textContent="×";x.setAttribute("aria-label",t("Schließen","Close"));
    const body=document.createElement("div");body.className="dialog-body";
    form.append(x);head.append(title,form);dialog.append(head,body);document.body.append(dialog);
    return {dialog,body,title};
  }
  const resumeDialog=gameDialog("fourme-resume-dialog","Spielstand fortsetzen","Resume a saved game");
  const historyDialog=gameDialog("fourme-history-dialog","Verlauf","History");
  const resumeButton=document.createElement("button");resumeButton.type="button";resumeButton.id="fourme-resume";
  resumeButton.setAttribute("aria-haspopup","dialog");
  resumeButton.textContent=saveT("Spielstand fortsetzen");setupStart.parentElement.append(resumeButton);
  function resumeRecord(record,checked){
    if(!checked)return false;
    catalogId=record.id;catalogRevision=checked.revision;
    const {frame:data,seat:mySeat}=checked.snapshot;
    if(!boot(data,mySeat,checked.resumed,{keepCatalog:true}))return false;
    if(resumeDialog.dialog.open)resumeDialog.dialog.close();
    return true;
  }
  resumeButton.addEventListener("click",()=>{
    if(!saves||!saveAdapter)return;
    const onlineActions=online?.resumeAvailable()?[{label:t("Online-Partie fortsetzen","Resume online match"),action:()=>{
      resumeDialog.dialog.close();online.enter("resume",resumeButton);
    }}]:[];
    void saves.resumeDialog({adapter:saveAdapter,t:saveT,online:onlineActions,
      open:(title,...children)=>{
        resumeDialog.title.textContent=title;resumeDialog.body.replaceChildren(...children);
        modal(resumeDialog.dialog.id,resumeButton);
      },stillOpen:()=>resumeDialog.dialog.open,resume:resumeRecord});
  });
  const matchProfileDialog=gameDialog("fourme-player-detail","Spielerprofil","Player profile");
  let detailPlayer=0;
  function historyRows(player=0){
    const rows=[];
    const first=frame?.slice();if(!first)return rows;
    first[5]=[];
    let pos=R.restore(first)?.state;
    for(const action of frame[5]){
      if(!pos)break;
      const owner=R.owner(pos,action);
      if(!player||owner===player){
        const item=document.createElement("li"),rotation={L:["links","left"],R:["rechts","right"],
          F:["nach vorn","forward"],B:["nach hinten","back"],U:["180°","180°"]};
        const details=action==="C"?t("Geräumt","Cleared"):action==="W"?t("Sieg angesagt","Claimed a win"):
          action==="X"?t("Partie beendet","Ended the match"):R.directions(pos).includes(action)?
          (pos.c.kind==="cube"?t("Würfel gekippt: ","Tilted cube: "):t("Brett gedreht: ","Rotated board: "))+t(...rotation[action]):
          (pos.c.kind==="cube"?t("Feld ","Cell "):t("Spalte ","Column "))+action;
        const mark=stone(owner,false,false);mark.setAttribute("aria-hidden","true");
        item.append(mark,document.createTextNode(label(owner)+" · "+details));
        rows.push(item);
      }
      pos=R.step(pos,action);
    }
    return rows;
  }
  function showHistory(){
    historyDialog.title.textContent=t("Verlauf","History");
    const rows=historyRows(),list=document.createElement("ol");list.className="fourme-history-list";
    list.append(...rows);
    if(rows.length)historyDialog.body.replaceChildren(list);
    else historyDialog.body.textContent=t("Noch keine Züge.","No moves yet.");
  }
  function showMatchPlayer(player){
    if(!state||!seats().includes(player))return;
    detailPlayer=player;
    matchProfileDialog.title.textContent=label(player);
    const portrait=online?.portrait(player);
    if(portrait)portrait.classList.add("fourme-player-large");
    const stats=document.createElement("p"),rows=historyRows(player);
    const stones=state.board.flat().filter(p=>p===player).length;
    stats.textContent=t("Spieler ","Player ")+player+" · "+stones+" "+(state.c.kind==="cube"?t("Kugeln im Würfel","balls in the cube"):t("Steine auf dem Brett","pieces on the board"))+
      (state.c.clear&&state.c.goal?" · "+state.scores[player-1]+" "+t("Punkte","points"):"");
    if(R.isComputer(state.c,player))stats.textContent+=" · "+t("Spielstärke ","Skill level ")+
      (state.c.cpuLevels?.[player-(state.c.count-state.c.cpu)-1]??state.c.level);
    const list=document.createElement("ul");list.className="fourme-history-list";list.append(...rows);
    if(!rows.length)list.textContent=t("Noch keine Züge.","No moves yet.");
    matchProfileDialog.body.replaceChildren(...[portrait,stats,list].filter(Boolean));
  }
  function randomId(){
    const words=new Uint32Array(2);
    if(globalThis.crypto?.getRandomValues)crypto.getRandomValues(words);
    else for(let i=0;i<2;i++)words[i]=Math.random()*2**32;
    return Array.from(words,n=>n.toString(36).padStart(7,"0")).join("");
  }
  // Session storage is scoped to the tab, and the marker belongs to this
  // history entry only. A different invitation must never inherit these moves.
  const resumeUrl=()=>location.pathname+"?seat="+(new URLSearchParams(location.search).get("seat")??"")+location.hash;
  function forgetMatch(){
    try{sessionStorage.removeItem(resumeKey);}catch{}
  }
  function saveMatch(){
    if(!state||!frame||online?.active())return;
    archiveMatch();
    try{
      const historyState=history.state??{};
      const marker=historyState.vierMatch??randomId();
      if(!historyState.vierMatch)history.replaceState({...historyState,vierMatch:marker},"");
      sessionStorage.setItem(resumeKey,JSON.stringify({
        marker,url:resumeUrl(),frame,seat,catalogId,catalogRevision,redo:redoHistory.map(item=>item.action).reverse(),
        pending:burst.map(item=>item.code),sent:lastSent.map(item=>item.code),offered:offered.map(item=>item.code),showingSent
      }));
    }catch{}
  }
  function archiveMatch(){
    if(!saves||!saveAdapter||!state||!frame||frame[5].length+redoHistory.length>1800||
      !frame[5].length&&!catalogId)return;
    const value={
      version:1,frame:frame.slice(0,7),seat,redo:redoHistory.map(item=>item.action).reverse(),
      pending:burst.map(item=>item.code),sent:lastSent.map(item=>item.code),
      offered:offered.map(item=>item.code),showingSent
    };
    const signature=JSON.stringify(value);
    if(signature===archivedSnapshot)return;
    catalogId??=randomId();
    catalogRevision=Math.max(Date.now(),catalogRevision+1);
    archivedSnapshot=signature;
    const revision=catalogRevision,snapshot={...JSON.parse(signature),revision};
    void saves.write({project:saveAdapter.project,game:saveAdapter.game,id:catalogId,updated:Date.now(),
      revision,finished:state.phase==="done",data:snapshot},{trim:true}).catch(()=>{if(archivedSnapshot===signature)archivedSnapshot="";});
  }
  function readMatch(){
    try{
      const saved=JSON.parse(sessionStorage.getItem(resumeKey));
      if(!saved||!saved.marker||saved.marker!==history.state?.vierMatch||saved.url!==resumeUrl())return false;
      const {frame:data,seat:mySeat,redo,pending,sent,offered:copied,showingSent:showSent}=saved;
      if(!Array.isArray(data)||!Array.isArray(data[5])||!Number.isInteger(mySeat)||mySeat<0||mySeat>4||
        !Array.isArray(redo)||!Array.isArray(pending)||!Array.isArray(sent)||!Array.isArray(copied)||
        redo.length+data[5].length>10000||mySeat&&redo.length||pending.length>data[5].length||
        sent.length>16||copied.length>16)return false;
      const initial=data.slice();initial[5]=[];
      let pos=R.restore(initial),rebuilt=pos;
      if(!pos||mySeat&&!R.humans(pos.state.c).includes(mySeat))return false;
      const played=[],future=[],ownCodes=new Set();
      for(const [i,action] of [...data[5],...redo].entries()){
        const next=R.step(pos.state,action);
        if(!next)return false;
        const owner=R.owner(pos.state,action),computer=R.isComputer(pos.state.c,owner);
        const after={state:next,hash:R.checksum(action+";",pos.hash)};
        if(i<data[5].length){
          if(!mySeat)played.push({...pos,computer});
          else if(R.controller(pos.state.c,data[6]??0,owner)===mySeat)ownCodes.add(action+"-"+R.key(pos.hash,pos.state,action));
          rebuilt=after;
        }else future.push({...after,action,computer});
        pos=after;
      }
      if(![...pending,...sent].every(code=>ownCodes.has(code)))return false;
      const queue=pending.map(code=>({code})),previous=sent.map(code=>({code}));
      const copying=copied.map(code=>queue.find(item=>item.code===code)??previous.find(item=>item.code===code));
      if(copying.some(item=>!item))return false;
      catalogId=typeof saved.catalogId==="string"&&/^[a-z0-9-]{1,96}$/.test(saved.catalogId)?saved.catalogId:null;
      catalogRevision=Number.isSafeInteger(saved.catalogRevision)&&saved.catalogRevision>=0?saved.catalogRevision:0;
      return boot(data,mySeat,{
        rebuilt,moveHistory:played,redoHistory:future.reverse(),burst:queue,lastSent:previous,
        offered:copying,showingSent:showSent===true&&!!previous.length
      },{keepCatalog:true});
    }catch{return false;}
  }
  function boot(data,mySeat,resumed=null,{keepCatalog=false}={}){
    const rebuilt=resumed?.rebuilt??R.restore(data);
    if(!rebuilt)return false;
    setupError=false;$("three-error").hidden=true;
    const c=rebuilt.state.c;
    if(mySeat&&!R.humans(c).includes(mySeat))return false;
    cancelComputer();
    if(!keepCatalog){catalogId=null;catalogRevision=0;archivedSnapshot="";}
    flatCamera.reset();
    frame=data;state=rebuilt.state;hash=rebuilt.hash;seat=mySeat;host=data[6]??0;lastStarter=data[2];
    burst=[];offered=[];lastSent=[];showingSent=false;moveHistory=[];redoHistory=[];notice=null;feedback=null;input.value="";selection=null;yaw=yawStart;pitch=pitchStart;
    if(resumed)({burst,offered,lastSent,showingSent,moveHistory,redoHistory}=resumed);
    saveMatch();
    cubePointers.clear();pinch=null;multiTouch=false;dragging=null;activeLayer=columnLayer=null;setZoom(1);
    render();
    window.scrollTo({top:0,behavior:"instant"});
    $("three-status").focus({preventScroll:true});
    scheduleComputer();
    return true;
  }
  function start(mySeat,args=readArgs(),names=setupNames(),starter=lastStarter||1,id=randomId(),authority=mySeat){
    const initial=R.create(args,starter);
    if(!setup.reportValidity()||!initial||mySeat&&R.humans(initial.c).length<2)return false;
    saveSetup();
    return boot([2,id,starter,args,names,[],authority],mySeat);
  }
  function encodedLink(player){
    if(!frame||frame[5].length>1800)return null;
    const bytes=new TextEncoder().encode(JSON.stringify(frame));
    const blob=btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
    if(blob.length>3600)return null;
    const url=localUrl(file?.canonicalUrl??new URL("./spiel.html",location.href));
    url.searchParams.set("seat",String(player));
    url.hash="partie4="+blob;
    return url.href;
  }
  function parseMatchLink(url){
    const token=url.hash.match(/^#(?:partie4|drei)=([A-Za-z0-9_-]{1,3600})$/)?.[1];
    const role=url.searchParams.get("seat"),mySeat=Number(role);
    const local=role==="0"&&url.hash.startsWith("#partie4=");
    if(!token||(!local&&!R.seats(4).includes(mySeat)))return null;
    try{
      const data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(token.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0))));
      return Array.isArray(data)&&(local?data[0]===2&&data[6]===0:data[0]!==2||data[6]>0)?{data,mySeat}:null;
    }catch{return null;}
  }
  function importMatch(){
    const match=parseMatchLink(new URL(location.href));
    return !!match&&boot(match.data,match.mySeat);
  }
  function scanInviteLink(text){
    if(state||text.length>4096)return false;
    let url;
    try{url=new URL(text);}catch{return false;}
    const canonical=new URL("https://4m3projects.github.io/vier4m3/spiel.html");
    const samePage=new URL("./spiel.html",location.href);
    const accepted=[canonical,...(!file?[samePage]:[])].some(u=>u.origin===url.origin&&u.pathname===url.pathname);
    if(!accepted||url.username||url.password||!url.hash.startsWith("#partie4="))return false;
    const match=parseMatchLink(url), role=url.searchParams.get("seat");
    if(!match||!match.mySeat||String(match.mySeat)!==role||url.searchParams.getAll("seat").length!==1)return false;
    const rebuilt=R.restore(match.data);
    if(!rebuilt||!R.humans(rebuilt.state.c).includes(match.mySeat))return false;
    const destination=new URL(location.href);
    destination.searchParams.set("seat",role);
    destination.hash=url.hash;
    try{history.replaceState(null,"",destination);}catch{return false;}
    stopScan();scanDialog.close();
    return boot(match.data,match.mySeat);
  }
  function stripInvite(){
    const u=new URL(location.href);
    if(/^#(?:partie4|drei)=/.test(u.hash)){u.hash="";u.searchParams.delete("seat");history.replaceState(null,"",u);}
  }
  function modal(id,trigger){
    const dialog=$(id);
    dialog.querySelector(".dialog-body").scrollTop=0;
    dialog.showModal();
    dialog.querySelector(".close").focus();
    dialog.addEventListener("close",()=>{
      const next=trigger.isConnected?trigger:trigger.dataset.detailPlayer?document.querySelector('[data-detail-player="'+trigger.dataset.detailPlayer+'"]'):null;
      if(next&&!next.hidden)next.focus({preventScroll:true});
    },{once:true});
  }
  for(const button of document.querySelectorAll("[data-open]"))button.addEventListener("click",()=>{
    if(button.dataset.open==="three-invite"&&online?.active())return;
    if(button.dataset.open==="three-invite")showLinks();
    if(button.dataset.open==="fourme-history-dialog")showHistory();
    if(button.dataset.open==="fourme-share-dialog"){
      cancelComputer();
      $("fourme-share-mode").hidden=!state||!!seat;
      $("fourme-share-mode").querySelector('[value="match"]').checked=true;
      showPageShare();
    }
    if(button.dataset.open==="three-settings")$("three-theme").value=VierTheme.read();
    modal(button.dataset.open,button);
  });
  $("three-theme").addEventListener("change",e=>VierTheme.set(e.target.value));
  if(offline)$("fourme-storage-link").parentElement.hidden=true;
  if(file)document.querySelector('[data-open="three-download"]').hidden=true;
  async function copy(field,status){
    if(!field.value)return;
    try{await navigator.clipboard.writeText(field.value);status.textContent=t("Kopiert.","Copied.");}
    catch{field.focus();field.select();status.textContent=t("Zum Kopieren markiert.","Selected for copying.");}
  }
  const pageShare=$("fourme-share-dialog"),shareField=$("fourme-share-link");
  const shareQr=$("fourme-share-qr"),shareQrButton=$("fourme-share-qr-button");
  function resetShareQr(){
    shareQr.hidden=true;shareQr.replaceChildren();
    shareQrButton.setAttribute("aria-expanded","false");
  }
  function gameUrl(){
    const url=localUrl(new URL(file?.canonicalUrl??"./spiel.html",location.href));
    url.hash="";url.searchParams.delete("seat");
    if((state?.c.kind??$("three-kind").value)==="cube")url.searchParams.set("ansicht","3d");
    return url.href;
  }
  function showPageShare(){
    const shareMatch=!!state&&!seat&&$("fourme-share-mode").querySelector('[value="match"]').checked;
    const link=shareMatch?encodedLink(0):gameUrl();
    shareField.value=link??"";
    resetShareQr();
    $("fourme-share-output").hidden=!link;
    $("fourme-share-native").hidden=typeof navigator.share!=="function";
    $("fourme-share-status").textContent="";
    $("fourme-share-description").textContent=shareMatch
      ?link?t("Teilt das aktuelle Spielfeld und die Einstellungen als eigenständige Kopie.","Shares a separate copy of the current board and settings."):
        t("Der aktuelle Spielstand ist zu lang für einen Link. Wähle „Nur das Spiel teilen“ für den allgemeinen Link.","This match is too long for a link. Choose ‘Share only the game’ for the general link.")
      :t("Teilt den Spiel-Link ohne deinen Spielstand.","Shares the game link without your match.");
  }
  $("fourme-share-mode").addEventListener("change",showPageShare);
  $("fourme-share-copy").addEventListener("click",()=>copy(shareField,$("fourme-share-status")));
  $("fourme-share-native").addEventListener("click",async()=>{
    if(!shareField.value||typeof navigator.share!=="function")return;
    try{await navigator.share({title:"Vier4m3",url:shareField.value});}
    catch(error){if(error.name!=="AbortError")copy(shareField,$("fourme-share-status"));}
  });
  shareQrButton.addEventListener("click",()=>{
    if(!shareQr.hidden){resetShareQr();return;}
    const picture=shareField.value&&qrGraphic(shareField.value,t("QR-Code für den geteilten Link","QR code for the shared link"));
    if(!picture){
      $("fourme-share-status").textContent=t("Der Link ist zu lang für einen QR-Code. Kopiere stattdessen den Link.","The link is too long for a QR code. Copy the link instead.");
      return;
    }
    $("fourme-share-status").textContent="";
    shareQr.replaceChildren(picture);shareQr.hidden=false;
    shareQrButton.setAttribute("aria-expanded","true");
  });
  pageShare.addEventListener("close",()=>{shareField.value="";resetShareQr();scheduleComputer();});

  const dock=$("fourme-dock"),fullButton=$("fourme-fullscreen"),throwButton=$("three-throw"),actionRow=$("fourme-game-actions");
  const primary=$("fourme-main-action"),inlinePrimary=$("fourme-main-action-inline");
  const compactView=matchMedia("(max-width: 700px), (max-width: 1000px) and (max-height: 480px)");
  const inlineActions=matchMedia("(min-width: 760px)");
  const sliceSwitches=$("three-slice-switches"),slicePickers=$("three-slice-pickers");
  const compactDetails=$("fourme-compact-view"),compactControls=$("fourme-compact-view-controls");
  compactView.addEventListener("change",syncActionRow);
  inlineActions.addEventListener("change",syncActionRow);
  const focusHead=$("fourme-focus-head"),exit=$("fourme-fullscreen-exit"),turnChip=$("fourme-turn-chip");
  const languageControl=$("fourme-language"),setupHeader=$("fourme-setup-header");
  function syncGamebar(on=el.classList.contains("fourme-full")){
    focusHead.hidden=!state&&!on;
    $("three-end").hidden=!state;
    turnChip.hidden=!state;
    exit.hidden=!on;
    const destination=focusHead.hidden?setupHeader:exit.parentNode;
    if(languageControl.parentNode!==destination){
      languageControl.open=false;
      destination.insertBefore(languageControl,focusHead.hidden?setupHeader.lastElementChild:exit);
    }
  }
  function setFullView(on){
    const focusExit=on&&exit.hidden&&document.activeElement===fullButton;
    const focusStart=!on&&document.activeElement===exit;
    el.classList.toggle("fourme-full",on);
    syncGamebar(on);
    if(focusExit)exit.focus({preventScroll:true});
    if(focusStart)fullButton.focus({preventScroll:true});
    fullButton.setAttribute("aria-pressed",String(on));
  }
  function leaveFullView(){
    setFullView(false);
    if(document.fullscreenElement)void document.exitFullscreen?.().catch(()=>{});
  }
  $("fourme-fullscreen-exit").addEventListener("click",leaveFullView);
  document.addEventListener("fullscreenchange",()=>setFullView(!!document.fullscreenElement));
  fullButton.addEventListener("click",async()=>{
    if(el.classList.contains("fourme-full")){leaveFullView();return;}
    setFullView(true);
    try{await el.requestFullscreen?.();}catch{} // Compact view also works without native fullscreen.
  });
  window.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&!document.querySelector("dialog[open]")&&!document.fullscreenElement&&el.classList.contains("fourme-full"))leaveFullView();
  });
  new ResizeObserver(()=>{
    el.style.setProperty("--fourme-dock-space",Math.ceil(dock.getBoundingClientRect().height+10)+"px");
  }).observe(dock);
  new ResizeObserver(()=>{
    el.style.setProperty("--fourme-head-space",Math.ceil(focusHead.getBoundingClientRect().height+8)+"px");
  }).observe(focusHead);
  function qrGraphic(text,accessibleName){
    const modules=VierQr.matrix(text);
    if(!modules)return null;
    const size=modules.length+8,ns="http://www.w3.org/2000/svg";
    const image=document.createElementNS(ns,"svg");
    image.setAttribute("viewBox",`0 0 ${size} ${size}`);
    image.setAttribute("role","img");
    image.setAttribute("aria-label",accessibleName);
    image.setAttribute("class","fourme-qr-image");
    const bg=document.createElementNS(ns,"rect");
    bg.setAttribute("width",size);bg.setAttribute("height",size);bg.setAttribute("fill","#fff");
    const path=document.createElementNS(ns,"path");
    let d="";
    modules.forEach((row,y)=>{
      for(let x=0;x<row.length;){
        if(!row[x]){x++;continue;}
        let end=x+1;while(row[end])end++;
        d+=`M${x+4} ${y+4}h${end-x}v1h${x-end}z`;x=end;
      }
    });
    path.setAttribute("d",d);path.setAttribute("fill","#000");path.setAttribute("shape-rendering","crispEdges");
    image.append(bg,path);
    return image;
  }
  function showLinks(){
    const target=$("three-invite-links"), status=$("three-invite-notice");
    target.replaceChildren();status.textContent="";
    for(const player of R.humans(state.c).filter(p=>p!==seat)){
      const link=encodedLink(player);
      if(!link){status.textContent=t("Dieser Partielink ist zu lang. Tauscht die Zugcodes weiter aus.","This match link is too long. Keep exchanging move codes.");return;}
      const group=document.createElement("div"),title=document.createElement("label"),field=document.createElement("input"),copyButton=document.createElement("button");
      group.className="friend-field";field.id="three-link-"+player;title.htmlFor=field.id;
      title.textContent=label(player)+(frame[4][player-1]?t(" · Spieler "," · Player ")+player:"");
      field.readOnly=true;field.value=link;
      copyButton.type="button";copyButton.textContent=t("Kopieren","Copy");
      copyButton.addEventListener("click",()=>copy(field,status));
      const qrButton=document.createElement("button"),qrPanel=document.createElement("div");
      qrPanel.id="fourme-seat-qr-"+player;qrPanel.className="fourme-invite-qr-image";qrPanel.hidden=true;
      qrButton.type="button";qrButton.className="fourme-invite-qr";qrButton.textContent="QR";
      qrButton.setAttribute("aria-label",t("Einladungs-QR-Code für ","Invitation QR for ")+label(player));
      qrButton.setAttribute("aria-controls",qrPanel.id);qrButton.setAttribute("aria-expanded","false");
      qrButton.addEventListener("click",()=>{
        const opening=qrPanel.hidden;
        if(opening&&!qrPanel.hasChildNodes()){
          const image=qrGraphic(link,t("Einladungs-QR-Code für ","Invitation QR for ")+label(player));
          if(image)qrPanel.append(image);
          else qrPanel.textContent=t("Der Link ist zu lang für einen QR-Code. Kopiere stattdessen den Link.","This link is too long for a QR code. Copy the link instead.");
        }
        for(const other of target.querySelectorAll(".fourme-invite-qr")){
          const expanded=opening&&other===qrButton;
          other.setAttribute("aria-expanded",String(expanded));
          $(other.getAttribute("aria-controls")).hidden=!expanded;
        }
      });
      group.append(title,field,copyButton,qrButton,qrPanel);target.append(group);
    }
  }
  setupMode.addEventListener("change",()=>syncSetup());
  setup.addEventListener("submit",e=>{
    e.preventDefault();
    if(setupMode.value==="online"){
      if(setupHumans().length>=2)online?.enter("host",setupStart);
      return;
    }
    if(setupMode.value==="qr"){
      if(setupHumans().length>=2)codeGame();
      return;
    }
    if(!start(0,readArgs(),setupNames({local:true})))return;
    saveLocalPlayers();
    clearOnlineNameEdits();
  });
  function codeGame(){
    const choices=$("three-role-choices");
    choices.replaceChildren(...setupHumans().map(p=>{
      const b=document.createElement("button");b.type="button";b.dataset.seat=p;
      b.textContent=t("Starten als ","Start as ")+(setupNames()[p-1]||t("Spieler ","Player ")+p);
      b.addEventListener("click",()=>{
        $("three-role").close();
        if(start(p)){
          clearOnlineNameEdits();
          cancelComputer();$("three-share").click();
        }
      });
      return b;
    }));
    modal("three-role",setupStart);
  }
  function closeMatch(){
    cancelComputer();
    applySetup(frame[3],offline?frame[4]:undefined);state=null;seat=host=0;forgetMatch();stripInvite();if(el.classList.contains("fourme-full"))leaveFullView();render();
    window.scrollTo({top:0,behavior:"instant"});$("fourme-count").focus({preventScroll:true});
  }
  $("three-end").addEventListener("click",e=>{
    if(online?.active())online.leave(e.currentTarget);else closeMatch();
  });
  $("three-share").addEventListener("click",e=>{if(online?.active())online.showInvite(e.currentTarget);});
  $("three-next").addEventListener("click",()=>{
    if(state?.phase!=="done")return;
    if(online?.active()){online.replay();return;}
    const args=frame[3],names=frame[4],starter=R.next(frame[2],state.c.count);
    // Everyone with the completed round derives the same new id, without another exchange.
    const id=seat?R.replayId(hash):randomId();
    stripInvite();
    applySetup(args,offline?names:undefined);
    if(frame[0]===1){boot([1,id,starter,frame[3],names,[]],seat);}
    else start(seat,args,names,starter,id,host);
  });

  const controlOf=(s,action)=>R.controller(s.c,host,R.owner(s,action));
  function mayAct(action,incoming=false,computer=false,s=state){
    if(!s||!incoming&&online?.active()&&!online.permits(action,s))return false;
    const owner=R.owner(s,action),fromComputer=R.isComputer(s.c,owner);
    if(incoming)return !!seat&&controlOf(s,action)!==seat;
    if(fromComputer!==computer)return false;
    return !seat||controlOf(s,action)===seat;
  }
  function cpuAllowed(s){
    if(!s||s.phase==="done"||seat&&seat!==host)return false;
    if(online?.active()){
      if(!online.canAct())return false;
      if(online.waitingClaim(s))return R.isComputer(s.c,s.actor);
    }
    return R.isComputer(s.c,s.turn)||(R.mayClaim(s)&&R.isComputer(s.c,s.actor)&&Boolean(R.step(s,"W")));
  }
  function cancelComputer(){
    clearTimeout(cpuTimer);
    cpuWorker?.terminate();
    cpuWorker=null;
  }
  function scheduleComputer(){
    cancelComputer();
    if(!cpuAllowed(state)||$("three-invite").open||pageShare.open)return;
    const position=state;
    const current=()=>state===position&&!$("three-invite").open&&!pageShare.open;
    const play=action=>{if(action&&current())apply(action,false,true);};
    cpuTimer=setTimeout(()=>{
      if(!current())return;
      if(online?.waitingClaim(position)){
        if(R.step(position,"W"))play("W");
        else online.pass();
        return;
      }
      let worker,blobUrl;
      const fallback=()=>{if(current())play(R.chooseComputer(position));};
      try{
        if(file){
          if(!file.fourMeWorkerSource){fallback();return;}
          blobUrl=URL.createObjectURL(new Blob([file.fourMeWorkerSource],{type:"text/javascript"}));
        }
        worker=new Worker(blobUrl??new URL("./fourme-computer.js?v=3",location.href));
        cpuWorker=worker;
        const finish=()=>{
          if(cpuWorker!==worker)return false;
          worker.terminate();cpuWorker=null;
          return true;
        };
        worker.onmessage=event=>{if(finish())play(event.data);};
        worker.onerror=event=>{event.preventDefault();if(finish())fallback();};
        worker.postMessage(position);
      }catch{
        cancelComputer();fallback();
      }finally{
        if(blobUrl)URL.revokeObjectURL(blobUrl);
      }
    },matchMedia("(prefers-reduced-motion: reduce)").matches?70:230);
  }
  $("three-invite").addEventListener("close",scheduleComputer);
  function apply(action,incoming=false,computer=false){
    if(!state||!mayAct(action,incoming,computer))return false;
    const before=state,next=R.step(state,action);
    if(!next||(!incoming&&online?.active()&&!online.queueMove(action,{frame,state,hash})))return false;
    if(!seat){moveHistory.push({state,hash,computer});redoHistory.length=0;}
    const code=action+"-"+R.key(hash,state,action);
    if(seat&&!incoming&&!online?.active()){burst.push({code});showingSent=false;}
    state=next;frame[5].push(action);hash=R.checksum(action+";",hash);selection=null;notice=null;feedback=null;
    if(before.turn!==state.turn){yaw=yawStart;pitch=pitchStart;}
    saveMatch();
    if(/^[A-G]?[1-8]$/.test(action))VierSound.drop();
    render();
    scheduleComputer();
    return true;
  }
  function traverse(back){
    const from=back?moveHistory:redoHistory,to=back?redoHistory:moveHistory;
    if(!state||seat||!from.length||(back&&!moveHistory.some(x=>!x.computer)))return;
    cancelComputer();
    do {
      const saved=from.pop();
      const action=back?frame[5].pop():saved.action;
      if(!back)frame[5].push(action);
      to.push({state,hash,action,computer:saved.computer});
      state=saved.state;hash=saved.hash;
      if(back&&!saved.computer)break;
    } while(from.length&&(back||from.at(-1).computer));
    selection=null;yaw=yawStart;pitch=pitchStart;feedback=null;saveMatch();render();
    if(!back)scheduleComputer();
  }
  $("three-undo").addEventListener("click",()=>traverse(true));
  $("three-redo").addEventListener("click",()=>traverse(false));
  function scrollPlay(){
    const aim=state?.c.kind==="cube"?$("three-space"):board;
    if(aim && !aim.hidden)aim.scrollIntoView({block:"nearest",behavior:"instant"});
  }
  function receiveMoveCodes(text){
    if(!seat||codePhase()!=="receive")return false;
    const raw=text.trim().split(/[\s,;]+/).filter(Boolean);
    const codes=raw.map(R.parse);
    const messages={
      invalid:["Bitte trage die vollständigen kopierten Zugcodes ein.","Paste the full copied move codes."],
      old:["Der Code passt nicht zum Spielstand. Prüft die Reihenfolge oder gleicht per Partielink ab.","This code does not match your position. Check the order or sync using a match link."],
      own:["Hier kommen nur Codes von anderen Geräten hinein.","Only enter codes from other devices here."],
      illegal:["Dieser Zug ist jetzt nicht möglich.","This move is not available now."]
    };
    notice=null;
    let checkState=state,checkHash=hash;
    const owners=[];
    if(!codes.length||codes.length>16||codes.some(c=>!c?.key))notice=messages.invalid;
    else for(const code of codes){
      if(code.key!==R.key(checkHash,checkState,code.action)){notice=messages.old;break;}
      if(!mayAct(code.action,true,false,checkState)){notice=messages.own;break;}
      const nextState=R.step(checkState,code.action);
      if(!nextState){notice=messages.illegal;break;}
      owners.push(R.owner(checkState,code.action));
      checkState=nextState;checkHash=R.checksum(code.action+";",checkHash);
    }
    const accepted=!notice;
    if(accepted){
      for(const code of codes)apply(code.action,true);
      input.value="";input.blur();
      if(state.turn===seat&&state.phase!=="done"){
        window.scrollTo({top:0,behavior:"instant"});
        $("three-status").focus({preventScroll:true});
      }else scrollPlay();
      const shown=[...new Set(owners)].map(label).join(", ");
      notice=[shown+": "+codes.length+" übernommen.",shown+": "+codes.length+" applied."];
    }
    renderCodes();
    return accepted;
  }
  $("three-receive").addEventListener("submit",e=>{
    e.preventDefault();
    receiveMoveCodes(input.value);
  });
  function codePhase(){
    if(!state||!seat||online?.active())return "idle";
    if(burst.length||showingSent)return "send";
    if(state.phase==="done")return "idle";
    if(state.turn!==seat)return R.isComputer(state.c,state.turn)&&seat===host?"idle":"receive";
    // In a manual-claim game the previous player can still send a claim.
    if(R.mayClaim(state)&&controlOf(state,"W")!==seat)return "receive";
    return "idle";
  }
  const displayedMoves=()=>burst.length?burst.slice(0,16):showingSent?lastSent:[];
  $("three-copy").addEventListener("click",()=>{
    if(codePhase()!=="send")return;
    offered=displayedMoves();saveMatch();
    copy(out,$("three-notice"));
  });
  $("fourme-share-code").addEventListener("click",async()=>{
    if(codePhase()!=="send"||typeof navigator.share!=="function")return;
    const moves=displayedMoves();
    offered=moves;saveMatch();
    try{await navigator.share({text:moves.map(m=>m.code).join(" ")});}
    catch(error){if(error.name!=="AbortError"&&codePhase()==="send")copy(out,$("three-notice"));}
  });
  $("fourme-sent").addEventListener("click",()=>{
    if(codePhase()!=="send")return;
    if(burst.length){
      // A CPU can append another code while the share sheet or messenger is open.
      // Only confirm the snapshot actually offered for copying or sharing.
      const sent=offered.length?offered:displayedMoves();
      const confirmed=new Set(sent);
      burst=burst.filter(m=>!confirmed.has(m));
      lastSent=sent;
    }
    offered=[];showingSent=false;
    notice=["Als gesendet markiert.","Marked as sent."];saveMatch();
    render();
    if(codePhase()==="send")$("three-copy").focus({preventScroll:true});
    else if(codePhase()==="receive"){
      window.scrollTo({top:0,behavior:"instant"});
      $("three-status").focus({preventScroll:true});
    }
  });
  $("fourme-resend").addEventListener("click",()=>{
    if(!lastSent.length||codePhase()==="send")return;
    showingSent=true;offered=[];notice=null;saveMatch();render();
    $("three-copy").focus({preventScroll:true});
  });
  const moveQrPrefix="VIER4M3:";
  const qrShow=$("fourme-show-qr"),qrScan=$("fourme-scan-qr"),scanDialog=$("fourme-scan-dialog");
  const scanVideo=$("fourme-scan-video"),scanStatus=$("fourme-scan-status"),scanFile=$("fourme-qr-file");
  const scanCanvas=document.createElement("canvas"),scanContext=scanCanvas.getContext("2d",{willReadFrequently:true});
  let inviteScan=false;
  let scanEpoch=0,scanTimer=0,scanStream=null,readerPromise=null,lastScanned="";
  const autoQrKey="vier4m3.autoQr.v1",qrCameraKey="vier4m3.qrCamera.v1";
  const qrCheckboxes=[...document.querySelectorAll("[data-auto-qr]")];
  const moveQrDialog=$("fourme-move-qr");
  let autoQr=false,qrCamera=false,qrHandled="",qrQueued=false;
  try{
    autoQr=sessionStorage.getItem(autoQrKey)==="on";
    qrCamera=sessionStorage.getItem(qrCameraKey)==="on";
  }catch{}
  function rememberCamera(on){
    qrCamera=on;
    try{sessionStorage.setItem(qrCameraKey,on?"on":"off");}catch{}
  }
  function syncQrPreference(){
    for(const input of qrCheckboxes)input.checked=autoQr;
    $("fourme-auto-camera-hint").hidden=inviteScan||!autoQr;
  }
  function qrPhaseKey(mode){
    return frame?.[1]+":"+mode+":"+(mode==="send"?displayedMoves().map(move=>move.code).join(" "):state?.actions);
  }
  function waitingForAnotherDevice(){
    return state&&codePhase()==="receive"&&state.turn!==seat;
  }
  function queueAutoQr(){
    if(!autoQr||qrQueued)return;
    qrQueued=true;
    queueMicrotask(()=>{
      qrQueued=false;
      if(!autoQr||!state||!seat||document.hidden||document.querySelector("dialog[open]"))return;
      const mode=codePhase();
      if(mode==="send"&&burst.length&&!cpuAllowed(state)){
        if(state.turn===seat&&(["clear","rotate"].includes(state.phase)||R.mayClaim(state)&&R.step(state,"W")))return;
        if(qrHandled!==qrPhaseKey(mode))qrShow.click();
      }else if(waitingForAnotherDevice()&&qrHandled!==qrPhaseKey(mode)){
        qrScan.click();
      }
    });
  }
  for(const field of qrCheckboxes)field.addEventListener("change",()=>{
    autoQr=field.checked;
    try{sessionStorage.setItem(autoQrKey,autoQr?"on":"off");}catch{}
    qrHandled="";
    if(moveQrDialog.open||scanDialog.open)qrHandled=qrPhaseKey(codePhase());
    if(!autoQr&&scanDialog.open){
      stopScan();
      scanStatus.textContent=t("QR-Automatik aus. Du kannst weiterhin manuell scannen.","QR automation is off. You can still scan manually.");
    }
    syncQrPreference();
    queueAutoQr();
  });
  document.addEventListener("close",queueAutoQr,true);
  syncQrPreference();
  qrShow.addEventListener("click",()=>{
    if(codePhase()!=="send"||moveQrDialog.open)return;
    const moves=displayedMoves(),codes=moves.map(m=>m.code).join(" ");
    if(!codes)return;
    const image=qrGraphic(moveQrPrefix+codes,t("QR-Code für diese Züge","QR code for these moves"));
    if(!image)return;
    qrHandled=qrPhaseKey("send");
    offered=moves;saveMatch();
    $("fourme-move-qr-image").replaceChildren(image);
    $("fourme-move-qr-code").textContent=codes;
    modal("fourme-move-qr",qrShow);
  });
  $("fourme-qr-sent").addEventListener("click",()=>{
    $("fourme-move-qr").close();
    $("fourme-sent").click();
  });
  function qrReader(){
    if(globalThis.jsQR)return Promise.resolve(globalThis.jsQR);
    return readerPromise??=new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      const bundled=file?.qrReaderSource?URL.createObjectURL(new Blob([file.qrReaderSource],{type:"text/javascript"})):null;
      script.src=bundled??new URL("./shared/qr-reader.js?v=2",location.href).href;
      function done(){
        if(bundled)URL.revokeObjectURL(bundled);
        script.remove();
        if(globalThis.jsQR)resolve(globalThis.jsQR);
        else{readerPromise=null;reject(new Error("QR reader could not be loaded"));}
      }
      script.onload=script.onerror=done;
      document.head.append(script);
    });
  }
  function stopScan(){
    scanEpoch++;
    clearTimeout(scanTimer);
    scanStream?.getTracks().forEach(track=>track.stop());
    scanStream=null;scanVideo.srcObject=null;scanVideo.hidden=true;
    $("fourme-scan-camera").disabled=false;
  }
  function decodeFrame(read,source,width,height){
    if(!scanContext||!width||!height)return null;
    const scale=Math.min(1,960/Math.max(width,height));
    scanCanvas.width=Math.max(1,Math.round(width*scale));
    scanCanvas.height=Math.max(1,Math.round(height*scale));
    scanContext.drawImage(source,0,0,scanCanvas.width,scanCanvas.height);
    return read(scanContext.getImageData(0,0,scanCanvas.width,scanCanvas.height).data,
      scanCanvas.width,scanCanvas.height,{inversionAttempts:"dontInvert"})?.data??null;
  }
  function acceptScan(value){
    if(!value||value===lastScanned)return false;
    lastScanned=value;
    if(inviteScan){
      if(online?.scanInvite(value)){
        stopScan();scanDialog.close();online.enter("join",$("fourme-join-qr"));return true;
      }
      if(scanInviteLink(value))return true;
      scanStatus.textContent=t("Das ist keine gültige Vier4m3-Einladung für einen Spielerplatz.","This is not a valid Vier4m3 invitation for a player seat.");
      return false;
    }
    if(!value.startsWith(moveQrPrefix)||value.length>192+moveQrPrefix.length){
      scanStatus.textContent=t("Das ist kein Zug-QR-Code von Vier4m3.","This is not a Vier4m3 move QR.");
      return false;
    }
    if(!receiveMoveCodes(value.slice(moveQrPrefix.length))){
      scanStatus.textContent=notice?t(...notice):t("Gerade wird kein Zugcode erwartet.","No move code is expected right now.");
      return false;
    }
    if(autoQr&&waitingForAnotherDevice()){
      qrHandled=qrPhaseKey("receive");
      scanStatus.textContent=t("Zug übernommen. Du kannst direkt den nächsten Zug-QR-Code scannen.","Move applied. You can scan the next move QR now.");
      return false; // Keep the camera and its scan loop running while we still wait.
    }
    stopScan();scanDialog.close();
    if(!qrScan.getClientRects().length)$("three-status").focus({preventScroll:true});
    return true;
  }
  function openQrScanner(trigger,invitation){
    inviteScan=invitation;
    for(const kind of ["title","help"]){
      $("fourme-scan-move-"+kind).hidden=invitation;
      $("fourme-scan-invite-"+kind).hidden=!invitation;
    }
    $("fourme-scan-auto-toggle").hidden=invitation;
    syncQrPreference();
    lastScanned="";scanStatus.textContent="";
    modal("fourme-scan-dialog",trigger);
  }
  const dockScan=$("fourme-dock-scan");
  function scanInvitation(trigger){
    if(state||scanDialog.open)return;
    openQrScanner(trigger,true);
    void startScanCamera(true);
  }
  function scanMove(trigger){
    if(codePhase()!=="receive"||scanDialog.open)return;
    qrHandled=qrPhaseKey("receive");
    openQrScanner(trigger,false);
    if(autoQr&&qrCamera)void startScanCamera(false);
  }
  $("fourme-join-qr").addEventListener("click",e=>scanInvitation(e.currentTarget));
  qrScan.addEventListener("click",e=>scanMove(e.currentTarget));
  dockScan.addEventListener("click",()=>state?scanMove(dockScan):scanInvitation(dockScan));
  scanDialog.addEventListener("close",()=>{if(!scanDialog.open)stopScan();});
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden&&scanDialog.open)stopScan();
    else if(!document.hidden)queueAutoQr();
  });
  window.addEventListener("pagehide",stopScan);
  async function startScanCamera(manual){
    stopScan();lastScanned="";
    const epoch=scanEpoch,current=()=>epoch===scanEpoch&&scanDialog.open;
    $("fourme-scan-camera").disabled=true;
    scanStatus.textContent=t("Kamera wird geöffnet …","Opening camera…");
    try{
      const read=await qrReader();
      if(!current())return;
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
      if(!current()){stream.getTracks().forEach(track=>track.stop());return;}
      scanStream=stream;scanVideo.srcObject=stream;scanVideo.hidden=false;
      await scanVideo.play();
      if(!current())return;
      if(manual)rememberCamera(true);
      scanStatus.textContent=inviteScan
        ?t("Halte den Einladungs-QR-Code ins Bild.","Hold the invitation QR inside the camera view.")
        :t("Halte den Zug-QR-Code ins Bild.","Hold the move QR inside the camera view.");
      const tick=()=>{
        if(!current())return;
        try{
          if(scanVideo.readyState>=2&&acceptScan(decodeFrame(read,scanVideo,scanVideo.videoWidth,scanVideo.videoHeight)))return;
        }catch{
          stopScan();
          scanStatus.textContent=t("Kamerabild nicht lesbar. Wähle stattdessen ein Foto vom QR-Code.","The camera image could not be read. Choose a photo of the QR code instead.");
          return;
        }
        scanTimer=setTimeout(tick,160);
      };
      tick();
    }catch{
      if(!current())return;
      stopScan();
      scanStatus.textContent=t("Kamera nicht verfügbar. Du kannst ein Foto vom QR-Code auswählen.","Camera unavailable. You can choose a photo of the QR code.");
    }
  }
  $("fourme-scan-camera").addEventListener("click",()=>void startScanCamera(true));
  $("fourme-scan-photo").addEventListener("click",()=>scanFile.click());
  scanFile.addEventListener("change",async()=>{
    const photo=scanFile.files[0];scanFile.value="";
    if(!photo||!scanDialog.open)return;
    rememberCamera(false);
    stopScan();lastScanned="";
    const epoch=scanEpoch,current=()=>epoch===scanEpoch&&scanDialog.open;
    const src=URL.createObjectURL(photo);
    try{
      const read=await qrReader(),image=new Image();
      image.src=src;await image.decode();
      if(!current())return;
      const value=decodeFrame(read,image,image.naturalWidth,image.naturalHeight);
      if(value)acceptScan(value);
      else scanStatus.textContent=t("Kein QR-Code im Bild gefunden.","No QR code found in the photo.");
    }catch{
      if(current())scanStatus.textContent=t("Foto konnte nicht gelesen werden. Wähle ein anderes Bild vom QR-Code.","The photo could not be read. Try another image of the QR code.");
    }finally{URL.revokeObjectURL(src);}
  });
  function renderCodes(){
    $("three-code").hidden=!state||!seat||!!online?.active();
    dockScan.hidden=!!state&&codePhase()!=="receive";
    if($("three-code").hidden)return;
    const mode=codePhase(),sending=mode==="send",receiving=mode==="receive";
    $("fourme-send").hidden=!sending;
    $("three-receive").hidden=!receiving;
    $("fourme-code-idle").hidden=mode!=="idle"||state.phase==="done";
    $("fourme-resend").hidden=sending||!lastSent.length;
    $("fourme-share-code").hidden=!sending||typeof navigator.share!=="function";
    input.placeholder=t("Zugcode einfügen","Paste move code");
    const peer=state.turn===seat&&receiving?state.actor:state.turn;
    $("three-in-label").textContent=R.isComputer(state.c,peer)&&host?
      t("Code für ","Code for ")+label(peer)+t(" von "," from ")+label(host):
      t("Code von ","Code from ")+label(peer);
    if(mode==="idle")$("fourme-code-idle").textContent=state.turn===seat?
      t("Nach deinem Zug erscheint hier dein Zugcode.","Your move code appears here after you play."):
      t("Der Computer spielt auf diesem Gerät.","The computer plays on this device.");
    const moves=displayedMoves(),plural=moves.length>1;
    $("fourme-out-label").textContent=showingSent?
      (plural?t("Zuletzt gesendete Zugcodes","Last sent move codes"):t("Zuletzt gesendeter Zugcode","Last sent move code")):
      (plural?t("Deine Zugcodes in Reihenfolge","Your move codes in order"):t("Dein Zugcode","Your move code"));
    out.value=moves.map(m=>m.code).join(" ");
    $("three-notice").textContent=notice?t(...notice):"";
    queueAutoQr();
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
  function readyFlatColumn(action){
    if(state?.c.kind!=="2d"||state.phase!=="drop")return null;
    const button=board.querySelector(`button[data-drop="${action}"]`);
    return button&&!button.disabled?button:null;
  }
  board.addEventListener("click",event=>{
    const action=event.target.closest("[data-board-column]")?.dataset.boardColumn;
    if(action)readyFlatColumn(action)?.click();
  });
  document.addEventListener("keydown",event=>{
    if(event.defaultPrevented||event.repeat||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||
      !/^[1-8]$/.test(event.key)||document.querySelector("dialog[open]")||
      event.target.isContentEditable||event.target.closest?.('input,textarea,select,[role="textbox"]'))return;
    const button=readyFlatColumn(event.key);
    if(!button)return;
    event.preventDefault();
    button.click();
  });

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
    board.style.setProperty("--three-rows",rows);
    const viewport=$("fourme-flat-viewport");
    viewport.style.setProperty("--three-cols",cols);
    viewport.style.setProperty("--three-rows",rows);
    for(const b of board.firstElementChild.children){
      const action=b.dataset.drop;
      b.setAttribute("aria-label",t("Spalte ","Column ")+action);
      b.setAttribute("aria-keyshortcuts",action);
      b.disabled=state.phase!=="drop"||!mayAct(action)||!R.landing(state,action);
    }
    const hot=new Set(state.wins.map(v=>v.join(","))),clear=new Set(state.phase==="clear"?R.fullSlices(state):[]);
    const buttons=board.firstElementChild.children;
    board.lastElementChild.replaceChildren(...state.board.flatMap((row,y)=>row.map((p,x)=>{
      const tile=stone(p,hot.has(y+","+x),clear.has(y));
      if(!buttons[x].disabled)tile.dataset.boardColumn=String(x+1);
      return tile;
    })));
  }
  const ns="http://www.w3.org/2000/svg";
  function shape(tag,attrs,parent){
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
  const shownSlices={height:true,vertical:true};
  const ballFilter=$("three-ball-filter");
  ballFilter.addEventListener("change",scheduleDraw);
  function renderSliceSwitches(){
    const isCube=state?.c.kind==="cube";
    $("three-slice-switches").hidden=!isCube;
    $("three-slice-pickers").hidden=!isCube||(!shownSlices.height&&!shownSlices.vertical);
    for(const axis of ["height","vertical"]){
      const button=$("three-"+axis+"-visible"),shown=shownSlices[axis];
      button.setAttribute("aria-checked",String(shown));
      $("three-"+axis+"-picker").hidden=!isCube||!shown;
    }
  }
  for(const axis of ["height","vertical"]){
    try{shownSlices[axis]=(localStorage.getItem(layerSwitchKey+"."+axis)??localStorage.getItem(layerSwitchKey))!=="off";}catch{}
    $("three-"+axis+"-visible").addEventListener("click",()=>{
      shownSlices[axis]=!shownSlices[axis];
      try{localStorage.setItem(layerSwitchKey+"."+axis,shownSlices[axis]?"on":"off");}catch{}
      renderSliceSwitches();syncActionRow();scheduleDraw();
    });
  }
  renderSliceSwitches();
  const letter=x=>String.fromCharCode(65+x);
  function selectLayer(level,vertical=false){
    if(!state||state.c.kind!=="cube")return;
    if(level!==null&&(!Number.isInteger(level)||level<0||level>=state.size))return;
    if(vertical)columnLayer=level;else activeLayer=level;
    syncLayers(state.size);
    scheduleDraw();
  }
  layerSelect.addEventListener("change",()=>selectLayer(layerSelect.value===""?null:Number(layerSelect.value)-1));
  columnSelect.addEventListener("change",()=>selectLayer(columnSelect.value===""?null:columnSelect.value.charCodeAt(0)-65,true));
  function stepLayer(delta,vertical=false){
    if(!state||state.c.kind!=="cube")return;
    const count=state.size+1;
    const layer=vertical?columnLayer:activeLayer;
    const current=layer===null?0:layer+1;
    const next=(current+delta+count)%count;
    selectLayer(next===0?null:next-1,vertical);
  }
  $("three-layer-prev").addEventListener("click",()=>stepLayer(-1));
  $("three-layer-next").addEventListener("click",()=>stepLayer(1));
  $("three-column-prev").addEventListener("click",()=>stepLayer(-1,true));
  $("three-column-next").addEventListener("click",()=>stepLayer(1,true));
  function syncLayers(n){
    if(layerSize!==n){
      layerSize=n;
      layerSelect.options.length=columnSelect.options.length=1;
      for(let y=0;y<n;y++){
        layerSelect.add(new Option(String(y+1),String(y+1)));
        columnSelect.add(new Option(letter(y),letter(y)));
      }
    }
    layerSelect.value=activeLayer===null?"":String(activeLayer+1);
    columnSelect.value=columnLayer===null?"":letter(columnLayer);
  }
  function neighboringBalls(center){
    const visible=new Set([center.join(",")]);
    const [x,y,z]=center,n=state.size;
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
      if(!dx&&!dy&&!dz)continue;
      let a=x+dx,b=y+dy,c=z+dz,color=null;
      while(a>=0&&a<n&&b>=0&&b<n&&c>=0&&c<n){
        const piece=Cube.at(state,a,b,c);
        if(!piece||(color!==null&&piece!==color))break;
        visible.add([a,b,c].join(","));
        color=piece;
        a+=dx;b+=dy;c+=dz;
      }
    }
    return visible;
  }
  function drawCube(){
    if(!state||state.c.kind!=="cube")return;
    const n=state.size,s=n-.5;
    const idx=Array.from({length:n},(_,i)=>i);
    const poly=points=>points.map(p=>project(...p).slice(0,2).join(",")).join(" ");
    const plane=y=>poly([[-.5,y,-.5],[s,y,-.5],[s,y,s],[-.5,y,s]]);
    const corners=[[-.5,-.5],[-.5,s],[s,-.5],[s,s]];
    const fromAbove=Math.sin(pitch)>.12;
    svg.replaceChildren();
    const scene=shape("g",{transform:`translate(320 220) scale(${zoom}) translate(-320 -220)`},svg);
    const add=(tag,attrs)=>shape(tag,attrs,scene);
    const heightGuide=shownSlices.height,verticalGuide=shownSlices.vertical;
    const height=heightGuide?activeLayer:null,vertical=verticalGuide?columnLayer:null;
    const bothOff=height===null&&vertical===null,net=bothOff?1:.45;
    for(const y of [-.5,s])add("polygon",{points:plane(y),class:"three-net",opacity:net});
    if(fromAbove)add("polygon",{points:plane(s),class:"three-top-face"});
    for(const [x,z] of corners)add("polyline",{points:poly([[x,-.5,z],[x,s,z]]),class:"three-net",opacity:net});
    for(const x of idx)for(const z of idx)add("polyline",{points:poly([[x,-.5,z],[x,s,z]]),class:"three-net",opacity:.32*net});
    if(height!==null){
      const y=activeLayer;
      add("polygon",{points:plane(y),class:"three-layer-plane"});
      for(let line=0;line<n-1;line++){
        const at=line+.5;
        add("polyline",{points:poly([[at,y,-.5],[at,y,s]]),class:"three-layer-grid"});
        add("polyline",{points:poly([[-.5,y,at],[s,y,at]]),class:"three-layer-grid"});
      }
    }
    if(vertical!==null){
      const x=columnLayer;
      add("polygon",{points:poly([[x,-.5,-.5],[x,s,-.5],[x,s,s],[x,-.5,s]]),class:"three-column-plane"});
      for(let line=0;line<n-1;line++){
        const at=line+.5;
        add("polyline",{points:poly([[x,at,-.5],[x,at,s]]),class:"three-column-grid"});
        add("polyline",{points:poly([[x,-.5,at],[x,s,at]]),class:"three-column-grid"});
      }
    }
    if(state.phase==="clear")for(const y of R.fullSlices(state))add("polygon",{points:plane(y),class:"three-clear"});
    const balls=[];
    const wins=new Set(state.wins.map(v=>v.join(",")));
    const landing=selection?R.landing(state,selection):null;
    const last=ballFilter.value==="last"&&state.last?.type==="drop"
      ?[state.last.x,state.last.y,state.last.z]:null;
    const center=last??(ballFilter.value==="neighbors"?landing:null);
    const neighbors=center?neighboringBalls(center):null;
    const lastKey=last?.join(",");
    const onlySlices=ballFilter.value==="layers"&&!bothOff;
    for(const x of idx)for(const y of idx)for(const z of idx){
      const p=Cube.at(state,x,y,z);
      if(!p)continue;
      if(onlySlices&&y!==height&&x!==vertical)continue;
      const key=[x,y,z].join(",");
      if(neighbors&&!neighbors.has(key))continue;
      balls.push({tile:project(x,y,z),p,layer:y,column:x,win:wins.has(key),lastBall:key===lastKey});
    }
    if(landing)balls.push({tile:project(...landing),p:state.turn,ghost:true});
    balls.sort((a,b)=>a.tile[2]-b.tile[2]);
    const radius=82/n;
    for(const {tile:[x,y],p,layer,column,win,ghost,lastBall} of balls){
      const hit=ghost?{"pointer-events":"none"}:heightGuide?{"data-layer":layer,"data-stone":""}:{"data-stone":""};
      const focused=!ghost&&!bothOff&&(layer===height||column===vertical);
      const dimmed=!neighbors&&!ghost&&!bothOff&&!focused;
      add("circle",{cx:x,cy:y,r:radius,class:"three-ball three-p"+p+(win?" three-hot":"")+
        (focused?" three-on-layer":dimmed?" three-off-layer":""),opacity:ghost?.44:dimmed?.55:1,...hit});
      if(lastBall)add("circle",{cx:x,cy:y,r:radius+5,class:"three-last-ball","pointer-events":"none"});
      add("text",{x,y,"font-size":Math.max(10,65/n),opacity:dimmed?.64:1}).textContent=p;
    }
    // Mark the far side too, but do not expose hidden drop targets.
    if(!fromAbove)add("polygon",{points:plane(s),class:"three-top-face away"});
    const [topX,topY]=project((n-1)/2,s,(n-1)/2);
    const view=svg.viewBox.baseVal;
    const minY=220+(view.y+18-220)/zoom,maxY=220+(view.y+view.height-18-220)/zoom;
    if(!fromAbove||topY<minY||topY>maxY){
      const x=topX,h=Math.max(minY,Math.min(maxY,topY));
      const mark=add("g",{transform:`translate(${x} ${h}) scale(${1/zoom})`,class:"three-top-label"});
      shape("rect",{x:-32,y:-13,width:64,height:26,rx:9},mark);
      shape("text",{x:0,y:0},mark).textContent=t("OBEN","TOP");
    }
    if(fromAbove&&state.phase==="drop"&&mayAct("A1")){
      for(const x of idx)for(const z of idx){
        const code=String.fromCharCode(65+x)+(z+1);
        if(!R.landing(state,code))continue;
        const y=s,delta=.34;
        add("polygon",{points:poly([[x-delta,y,z-delta],[x+delta,y,z-delta],[x+delta,y,z+delta],[x-delta,y,z+delta]]),
          "data-cell":code,class:"three-mouth"+(selection===code?" current":"")});
      }
    }
    // Near the top/bottom view the level markers would overlap; the select still works.
    if(heightGuide&&Math.abs(Math.cos(pitch))>.42){
      const [edgeX,edgeZ]=corners.reduce((best,p)=>project(p[0],0,p[1])[0]>project(best[0],0,best[1])[0]?p:best);
      for(const y of idx){
        const [x,h]=project(edgeX,y,edgeZ),marked=y===activeLayer;
        add("line",{x1:x,y1:h,x2:x+19,y2:h,class:"three-layer-leader"});
        add("circle",{cx:x+30,cy:h,r:Math.min(16,123/n*Math.abs(Math.cos(pitch))),class:"three-layer-mark"+(marked?" current":""),"data-layer":y});
        add("text",{x:x+30,y:h,class:"three-layer-number"}).textContent=y+1;
      }
    }
    // Put letter guides just outside the bottom-most screen edge parallel to X.
    const [edgeY,edgeZ]=corners.reduce((lowest,p)=>project(0,p[0],p[1])[1]>project(0,lowest[0],lowest[1])[1]?p:lowest);
    const [ax,ay]=project(-.5,edgeY,edgeZ),[bx,by]=project(s,edgeY,edgeZ);
    const length=Math.hypot(bx-ax,by-ay);
    if(verticalGuide&&length/n>=21){
      let dx=-(by-ay)/length,dy=(bx-ax)/length;
      if(dx*((ax+bx)/2-320)+dy*((ay+by)/2-220)<0){dx=-dx;dy=-dy;}
      for(const col of idx){
        const [x,y]=project(col,edgeY,edgeZ),px=x+28*dx,py=y+28*dy;
        add("line",{x1:x,y1:y,x2:x+17*dx,y2:y+17*dy,class:"three-layer-leader"});
        add("circle",{cx:px,cy:py,r:Math.min(16,.40*length/n),class:"three-layer-mark three-column-mark"+(col===columnLayer?" current":""),"data-column-layer":col});
        add("text",{x:px,y:py,class:"three-layer-number"}).textContent=letter(col);
      }
    }

  }
  function scheduleDraw(){
    if(drawRequest)return;
    drawRequest=requestAnimationFrame(()=>{drawRequest=0;drawCube();});
  }
  function adjustOrbit(dYaw,dPitch){
    yaw=(yaw+dYaw)%(2*Math.PI);
    pitch=(pitch+dPitch)%(2*Math.PI);
    scheduleDraw();
  }
  function camera(direction,step=.16){
    if(direction==="L"||direction==="R")adjustOrbit(direction==="L"?-step:step,0);
    else adjustOrbit(0,direction==="F"?step:-step);
  }
  for(const b of document.querySelectorAll("[data-view]"))repeatButton(b,()=>camera(b.dataset.view),()=>camera(b.dataset.view,.075),32);
  function setZoom(scale){
    const value=Math.max(minZoom,Math.min(maxZoom,scale));
    $("three-zoom-reset").textContent=Math.round(value*100)+"%";
    $("three-zoom-out").disabled=value<=minZoom;
    $("three-zoom-in").disabled=value>=maxZoom;
    if(value!==zoom){zoom=value;scheduleDraw();}
  }
  repeatButton($("three-zoom-out"),()=>setZoom((Math.round(zoom*100)-zoomStep*100)/100));
  repeatButton($("three-zoom-in"),()=>setZoom((Math.round(zoom*100)+zoomStep*100)/100));
  $("three-zoom-reset").addEventListener("click",()=>setZoom(1));

  $("three-home-view").addEventListener("click",()=>{
    yaw=yawStart;pitch=pitchStart;setZoom(1);scheduleDraw();
    svg.scrollIntoView({block:"start",behavior:"instant"});
  });

  const holdDelay=520,holdTolerance=8;
  let dropPress=null,heldGridButton=null;
  function cancelDropHold(event){
    if(!dropPress||(event&&event.pointerId!==dropPress.id))return;
    clearTimeout(dropPress.timer);
    delete dropPress.element.dataset.holdingDrop;
    dropPress=null;
  }
  function armDropHold(event,code,element){
    if(!event.isPrimary||event.button!==0||!code||selection!==code||
      !state||state.phase!=="drop"||!mayAct(code)||!R.landing(state,code))return;
    cancelDropHold();
    const press={id:event.pointerId,x:event.clientX,y:event.clientY,element,state};
    dropPress=press;
    element.dataset.holdingDrop="";
    press.timer=setTimeout(()=>{
      if(dropPress!==press)return;
      cancelDropHold();
      if(state!==press.state||selection!==code||document.hidden||document.querySelector("dialog[open]"))return;
      if(apply(code)){
        if(element!==svg)heldGridButton=element;
        if(!compactView.matches)svg.scrollIntoView({block:"nearest",behavior:"instant"});
      }
    },holdDelay);
  }
  window.addEventListener("pointermove",e=>{
    if(dropPress?.id===e.pointerId&&Math.hypot(e.clientX-dropPress.x,e.clientY-dropPress.y)>holdTolerance)cancelDropHold(e);
  },true);
  for(const name of ["pointerup","pointercancel","lostpointercapture"])window.addEventListener(name,cancelDropHold,true);
  window.addEventListener("blur",()=>cancelDropHold());
  document.addEventListener("visibilitychange",()=>{if(document.hidden)cancelDropHold();});
  grid.addEventListener("pointerdown",e=>{
    if(!e.isPrimary){cancelDropHold();return;}
    heldGridButton=null;
    const b=e.target.closest("[data-drop]");
    if(b)armDropHold(e,b.dataset.drop,b);
  });
  grid.addEventListener("pointerout",e=>{
    if(dropPress?.element!==svg&&dropPress?.element===e.target&&!e.target.contains(e.relatedTarget))cancelDropHold(e);
  });
  grid.addEventListener("click",e=>{
    const b=e.target.closest("[data-drop]");
    if(!b)return;
    if(b===heldGridButton&&e.detail!==0){heldGridButton=null;return;}
    selectCell(b.dataset.drop);
  });
  for(const surface of [svg,grid])surface.addEventListener("contextmenu",e=>{
    if(dropPress||heldGridButton)e.preventDefault();
  });
  function pointerDistance([a,b]){
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  svg.addEventListener("pointerdown",e=>{
    if(e.button!==0||!state||state.c.kind!=="cube")return;
    if(cubePointers.size&&e.pointerType!=="touch")return;
    const point={x:e.clientX,y:e.clientY};
    cubePointers.set(e.pointerId,point);
    svg.setPointerCapture?.(e.pointerId);
    if(cubePointers.size===1&&!multiTouch){
      dragging={id:e.pointerId,...point,moved:false,code:e.target.dataset.cell,layer:e.target.dataset.layer,columnLayer:e.target.dataset.columnLayer,state};
      armDropHold(e,dragging.code,svg);
    }else if(cubePointers.size===2){
      multiTouch=true;dragging=null;cancelDropHold();
      pinch={distance:Math.max(1,pointerDistance([...cubePointers.values()])),zoom};
    }
  });
  svg.addEventListener("pointermove",e=>{
    if(!cubePointers.has(e.pointerId))return;
    cubePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(multiTouch){
      if(pinch&&cubePointers.size>=2)setZoom(pinch.zoom*pointerDistance([...cubePointers.values()])/pinch.distance);
      return;
    }
    if(!dragging||dragging.id!==e.pointerId)return;
    const x=e.clientX-dragging.x,y=e.clientY-dragging.y;
    if(!dragging.moved&&Math.hypot(x,y)<5)return;
    dragging.moved=true;dragging.x=e.clientX;dragging.y=e.clientY;cancelDropHold(e);
    adjustOrbit(x*.012,y*.009);
  });
  function finishPointer(e){
    if(!cubePointers.delete(e.pointerId))return;
    const tap=e.type==="pointerup"&&!multiTouch&&dragging?.id===e.pointerId&&!dragging.moved&&dragging.state===state?dragging:null;
    dragging=null;
    if(multiTouch&&cubePointers.size>=2){
      pinch={distance:Math.max(1,pointerDistance([...cubePointers.values()])),zoom};
    }else pinch=null;
    if(!cubePointers.size)multiTouch=false;
    if(tap?.columnLayer!==undefined)selectLayer(Number(tap.columnLayer),true);
    else if(tap?.layer!==undefined)selectLayer(Number(tap.layer));
    else if(tap?.code)selectCell(tap.code);
  }
  for(const event of ["pointerup","pointercancel","lostpointercapture"])svg.addEventListener(event,finishPointer);
  let gridSize=0;
  function selectCell(code){
    if(!state||state.phase!=="drop"||!mayAct(code))return;
    const point=R.landing(state,code);
    if(!point)return;
    [columnLayer,activeLayer]=point;
    selection=code;renderCube();
    if(!compactView.matches)svg.scrollIntoView({block:"nearest",behavior:"instant"});
  }
  function renderCube(){
    const n=state.size;
    syncLayers(n);
    if(gridSize!==n){
      gridSize=n;grid.style.setProperty("--three-cols",n);match.style.setProperty("--fourme-cube-cols",n);grid.replaceChildren();
      for(let z=0;z<n;z++)for(let x=0;x<n;x++){
        const b=document.createElement("button"),code=String.fromCharCode(65+x)+(z+1);
        b.textContent=code;b.type="button";b.dataset.drop=code;
        grid.append(b);
      }
    }
    for(const b of grid.children){
      const code=b.dataset.drop,landing=R.landing(state,code);
      b.setAttribute("aria-pressed",String(selection===code));
      b.setAttribute("aria-label",landing?code+" · "+t("Ebene ","Layer ")+(landing[1]+1):code+t(" · voll"," · full"));
      b.disabled=state.phase!=="drop"||!mayAct(code)||!landing;
    }
    const point=selection?R.landing(state,selection):null;
    throwButton.hidden=state.phase!=="drop"||!mayAct("A1");
    throwButton.disabled=!point;
    syncActionRow();
    $("three-preview").textContent=point?selection+" · "+t("Ebene ","Layer ")+(point[1]+1)+t(" · Halten oder Einwerfen"," · Hold or choose Drop"):t("Klicke oben auf den Würfel oder wähle eine Spalte unten.","Select a column on top of the cube or in the grid below.");
    scheduleDraw();
  }
  $("three-throw").addEventListener("click",()=>{if(selection)apply(selection);});
  for(const b of partButtons)b.addEventListener("click",()=>{
    if(!apply(b.dataset.action)&&b.dataset.action==="W"){
      feedback=["Noch keine eigene Gewinnreihe.","No winning line of your own yet."];render();
    }
  });
  function syncActionRow(){
    const compact=compactView.matches;
    const parent=compact||inlineActions.matches?inlinePrimary:actionRow;
    compactDetails.hidden=!compact||state?.c.kind!=="cube";
    for(const [part,dest] of [[sliceSwitches,compact?compactControls:primary],[slicePickers,compact?compactControls:actionRow]]){
      if(part.parentElement===dest)continue;
      const focused=part.contains(document.activeElement)?document.activeElement:null;
      if(focused&&compact)compactDetails.open=true;
      dest.append(part);focused?.focus({preventScroll:true});
    }
    if(primary.parentElement!==parent){
      const focused=primary.contains(document.activeElement)?document.activeElement:null;
      parent.prepend(primary);focused?.focus({preventScroll:true});
    }
    primary.hidden=!state||(throwButton.hidden&&$("three-next").hidden&&(compact||sliceSwitches.hidden));
    actionRow.hidden=!state||($("three-moves").hidden&&(compact||slicePickers.hidden)&&(parent!==actionRow||primary.hidden));
  }
  function renderTurn(message,done){
    const header=$("fourme-match-state"), identity=$("three-seat"), hint=$("fourme-turn-hint");
    const server=!!online?.active(),claim=server&&online.waitingClaim(state);
    const turn=claim?state.actor:state.turn;
    const own=!done&&seat===turn;
    const computer=!done&&R.isComputer(state.c,state.turn);
    identity.hidden=!seat;
    hint.hidden=true;
    header.dataset.yourTurn=String(own);
    if(seat){
      identity.textContent=t("Du: ","You: ")+label(seat)+(frame[4][seat-1]||online?.profile(seat)?.name?t(" · Spieler "," · Player ")+seat:"")+
        (seat===host?t(" · Spielleiter"," · Host"):"");
      if(!done){
        if(server){
          if(claim)message=own?t("Sieg ansagen oder Zug abschließen.","Claim a win or end your turn."):
            label(turn)+t(" schließt den Zug ab."," is finishing their turn.");
          else if(own&&state.phase==="drop")message=t("Du bist am Zug.","Your turn.");
        }else if(own){
          message=state.phase==="clear"?t("Du bist am Zug: Räumen bestätigen.","Your turn: confirm clearing."):
            state.phase==="rotate"?t("Du bist am Zug: Drehung bestätigen.","Your turn: confirm the rotation."):
            state.phase==="final-claim"?t("Du bist am Zug: Sieg ansagen oder beenden.","Your turn: claim a win or end."):
            t("Du bist am Zug.","Your turn.");
        }else if(computer&&seat===host){
          message=label(state.turn)+t(" berechnet den Zug."," is calculating its move.");
        }else{
          message=label(state.turn)+t(" ist am Zug."," to move.");
          hint.textContent=t("Gib den Zugcode unten ein, sobald du ihn bekommst.","Enter the move code below once you receive it.");
          hint.hidden=false;
        }
      }
      if(codePhase()==="send"){
        if(!own&&!done)message=showingSent?t("Dein letzter Zugcode","Your last move code"):t("Zugcode verschicken","Send your move code");
        hint.textContent=showingSent?t("Kopiere den zuletzt gesendeten Code unten erneut.","Copy the last sent code below again."):
          t("Schick den Code im Chat und tippe unten auf „Gesendet“.","Send the code in your chat, then tap ‘Sent’ below.");
        hint.hidden=false;
      }
    }
    const status=$("three-status");
    status.textContent=(feedback?t(...feedback)+" ":"")+message;
    // The pinned chip already names the active player; keep only distinct details on the board.
    status.classList.toggle("quiet-turn",done||(!claim&&!feedback&&state.phase==="drop"&&(!seat||codePhase()!=="send")));
    header.classList.toggle("compact-match-state",identity.hidden&&hint.hidden&&status.classList.contains("quiet-turn"));
  }
  function renderTurnChip(done){
    const onlineStatus=!done&&online?.turnStatus();
    if(onlineStatus){
      turnChip.textContent=onlineStatus;turnChip.title=onlineStatus;
      return;
    }
    const player=done?state.winner:online?.waitingClaim(state)?state.actor:state.turn;
    const name=done?(player?t(label(player)+" gewinnt",label(player)+" wins"):t("Unentschieden","Draw")):label(player);
    const prefix=done?"":t("Am Zug: ","To move: ");
    const visible=document.createElement("span");visible.className="turn-name";
    visible.textContent=prefix+name;
    turnChip.title=prefix+name;
    const mark=player?stone(player,false,false):null,portrait=player?online?.portrait(player):null;
    if(mark){mark.setAttribute("aria-hidden","true");turnChip.replaceChildren(...[portrait,mark,visible].filter(Boolean));}
    else turnChip.replaceChildren(visible);
  }
  function render(){
    setup.hidden=!!state;match.hidden=!state;
    resumeButton.hidden=!!state;$("fourme-history").hidden=!state;
    el.classList.toggle("three-active",!!state);
    el.classList.toggle("three-remote",!!state&&!!seat);
    el.classList.toggle("three-complete",state?.phase==="done");
    online?.render();renderCodes();
    syncGamebar();renderSliceSwitches();syncActionRow();
    $("three-undo").hidden=$("three-redo").hidden=!state||!!seat;
    if(el.classList.contains("fourme-full")){
      if(seat&&!online?.active())leaveFullView();else setFullView(true);
    }
    if(!state)return;
    el.dataset.threePalette=state.c.palette;
    const cube=state.c.kind==="cube",done=state.phase==="done";
    $("three-share").hidden=online?.active()?!online.mayInvite():!seat;
    $("three-undo").disabled=!moveHistory.some(x=>!x.computer);
    $("three-redo").disabled=!redoHistory.length;
    VierResult.show($("three-result-title"),$("three-result-points"),done?{
      winner:state.winner,winnerName:label(state.winner),reason:state.wonBy==="simultaneous"?"both":state.wonBy,
      points:state.c.clear&&state.c.goal?state.scores.map((points,i)=>({player:i+1,name:label(i+1),points})):null
    }:null,t);
    $("three-next").hidden=!done||(online?.active()&&!online.host());
    $("three-next").disabled=online?.active()?!online.canReplay():!!seat&&burst.length>0;
    $("three-replay-hint").hidden=!done||!seat||(online?.active()&&online.host());
    $("three-replay-hint").textContent=online?.active()?t("Die Spielleitung kann eine Revanche starten.","The host can start a rematch."):
      t("Für die Revanche tippt ihr auf allen Geräten auf „Nochmal“.","To replay, select ‘Play again’ on every device.");
    $("fourme-flat-visual").hidden=cube;$("three-space").hidden=!cube;
    if(!cube)throwButton.hidden=true;
    $("three-players").hidden=false;
    const message=done?
      state.winner?t(label(state.winner)+(state.wonBy==="points"?" gewinnt nach Punkten!":" gewinnt!"),label(state.winner)+(state.wonBy==="points"?" wins on points!":" wins!")):
      state.wonBy==="simultaneous"?t("Unentschieden. Mehrere haben eine Gewinnreihe.","Draw. More than one player made a winning line."):t("Unentschieden. Das Spielfeld ist voll.","Draw. The board is full."):
      label(state.turn)+" · "+(state.phase==="clear"?t("Räumen bestätigen","Confirm clearing"):
        state.phase==="rotate"?t("Drehen bestätigen","Confirm the rotation"):
        state.phase==="final-claim"?t("Sieg ansagen oder beenden","Claim a win or end"):t("ist am Zug","to move"));
    renderTurn(message,done);
    renderTurnChip(done);
    $("three-players").replaceChildren(...seats().map(p=>{
      const row=document.createElement("li");
      if(!done&&(online?.waitingClaim(state)?state.actor:state.turn)===p)row.setAttribute("aria-current","true");
      const portrait=online?.portrait(p);
      const button=document.createElement("button");button.type="button";button.className="fourme-player-detail-btn";
      button.dataset.detailPlayer=String(p);button.setAttribute("aria-haspopup","dialog");
      const mark=stone(p,false,false);mark.setAttribute("aria-hidden","true");
      button.append(...[portrait,mark,document.createTextNode(label(p)+(state.c.clear&&state.c.goal?": "+state.scores[p-1]:""))].filter(Boolean));
      button.addEventListener("click",()=>{showMatchPlayer(p);modal(matchProfileDialog.dialog.id,button);});
      row.append(button);return row;
    }));
    if(state.c.clear&&state.c.goal){
      const goal=document.createElement("li");goal.textContent=t("Ziel: ","Target: ")+state.c.goal;$("three-players").append(goal);
    }
    if(historyDialog.dialog.open)showHistory();
    if(matchProfileDialog.dialog.open)showMatchPlayer(detailPlayer);
    const dirs=R.directions(state);
    for(const b of partButtons){
      const action=b.dataset.action;
      b.hidden=done||(action==="C"?state.phase!=="clear":action==="W"?!R.mayClaim(state):
        action==="X"?state.phase!=="final-claim":!(dirs.includes(action)&&(state.phase==="rotate"||(state.phase==="drop"&&state.c.rotation==="optional"))));
      b.disabled=!mayAct(action);
      if(action==="C"&&!b.hidden){
        const plural=R.fullSlices(state).length>1;
        b.textContent=cube?(plural?t("Volle Ebenen räumen","Clear full layers"):t("Volle Ebene räumen","Clear full layer")):
          (plural?t("Volle Reihen räumen","Clear full rows"):t("Volle Reihe räumen","Clear full row"));
      }
    }
    $("three-moves").hidden=partButtons.every(b=>b.hidden);
    if(cube)renderCube();else drawBoard();
    syncActionRow();
  }
  function translate(){
    for(const [n,german] of de)n.textContent=t(german,n.dataset.en);
    for(const [n,german] of deAria){
      const label=t(german,n.dataset.ariaEn);
      n.setAttribute("aria-label",label);
      if(n.hasAttribute("title"))n.title=label;
    }
    $("fourme-crumb-home").href=t("https://4m3projects.github.io/","https://4m3projects.github.io/en/");
    refreshProfile();
    resumeButton.textContent=saveT("Spielstand fortsetzen");
    $("fourme-storage-link").href=localUrl(new URL("https://4m3projects.github.io/brettspiel4m3/?settings=storage")).href;
    for(const dialog of [resumeDialog.dialog,historyDialog.dialog,matchProfileDialog.dialog])dialog.querySelector(".close").setAttribute("aria-label",t("Schließen","Close"));
    $("fourme-crumb-games").href=$("fourme-home").href=t("https://4m3projects.github.io/infos/projekte/spiele/","https://4m3projects.github.io/en/projects/games/");
    setFullView(el.classList.contains("fourme-full"));
    if(pageShare.open)showPageShare();
    renderSliceSwitches();
    if(setupError)$("three-error").textContent=t("Dieser Partielink konnte nicht geöffnet werden.","This match link could not be opened.");
  }
  document.addEventListener("vier-language-change",()=>{translate();if(!state)syncSetup();render();if($("three-invite").open)showLinks();});
  function importOrRender(){
    if(!importMatch()){
      if(/^#(?:partie4|drei)=/.test(location.hash)){setupError=true;$("three-error").hidden=false;}
      render();
    }
    translate();
  }
  if(!offline&&globalThis.VierOnline){
    // Use the ordinary game transitions; the relay supplies only transport and seat checks.
    online=VierOnline.create({R,t,$,modal,qrGraphic,cleanName,label,boot,render,scheduleComputer,readArgs,gameUrl,copy,
      hasMatch:()=>!!state,position:()=>state?{frame,state,hash}:null,apply:action=>apply(action,true),
      reportValidity:()=>setup.reportValidity(),humanCount:()=>setupHumans().length,reset:closeMatch});
  }
  if(!online)setupMode.querySelector('option[value="online"]')?.remove();
  window.addEventListener("hashchange",()=>{
    if(online?.rememberInvite())return;
    if(!online?.active()&&/^#(?:partie4|drei)=/.test(location.hash))importOrRender();
  });
  if(readMatch())translate();else importOrRender();
  const initialOnlineInvite=online?.rememberInvite();
  const savedId=params.get("saved");
  if(!initialOnlineInvite&&!state&&!location.hash&&savedId&&/^[a-z0-9-]{1,96}$/.test(savedId)&&saves&&saveAdapter){
    void saves.read(saveAdapter.project,saveAdapter.game,savedId).then(record=>{
      if(!state&&resumeRecord(record,saveAdapter.validate(record?.data)))return;
      if(!state)throw new Error("Missing match");
    }).catch(()=>{
      if(state)return;
      const alert=$("three-error");alert.textContent=saveT("Dieser Spielstand ist nicht mehr verfügbar.");alert.hidden=false;
    }).finally(()=>{
      const url=new URL(location.href);if(url.searchParams.get("saved")===savedId){
        url.searchParams.delete("saved");history.replaceState(history.state,"",url);saveMatch();
      }
    });
  }
  if(!state&&(params.get("hilfe")==="1"||params.get("help")==="1")){
    document.querySelector('[data-open="three-help"]').click();
  }
})();
