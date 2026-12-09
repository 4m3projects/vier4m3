"use strict";

((root)=>{
  const P=root.VierOnlineProtocol;
  const figuresRoot="https://4m3projects.github.io/spiele-assets/figuren/";
  const groups={
    team:["4M3-Team","4M3 team"],jobs:["Berufe","Jobs"],adults:["Erwachsene","Adults"],children:["Kinder","Children"],
    animals:["Tiere","Animals"],smileys:["Smileys","Smileys"],sports:["Sport","Sports"],fantasy:["Fantasie","Fantasy"],space:["Weltraum","Space"]
  };
  const make=(tag,txt)=>{const node=document.createElement(tag);if(txt!=null)node.textContent=txt;return node;};
  const button=(txt,fn)=>{
    const node=make("button",txt);node.type="button";node.addEventListener("click",fn);return node;
  };
  function create(h){
    const {R,t,$,modal,qrGraphic,cleanName}=h;
    const client=root.Game4M3Relay.createClient({storageKey:root.Game4M3Relay.sessionKey("vier")});
    let active=false,ready=false,busy=false,closing=false,entering=false,halted=false,backoff=0,timer=0,early=false,joined=0;
    let spectTask=null,spectRetry=0,spectLast=null;
    let snapshot=null,notice=null,invitation=null,reopen=null,catalog={},catalogRequest,mySeat=0,hasPending=false;
    const dialog=$("fourme-online-dialog"),title=$("fourme-online-dialog-title"),body=dialog.querySelector(".dialog-body");
    const panel=$("fourme-online-panel"), info=$("fourme-online-status");
    const figureId=value=>typeof value==="string"&&/^[a-z0-9-]{1,60}$/.test(value)?value:"";
    const cleanProfile=profile=>({name:cleanName(profile?.name),figure:figureId(profile?.figure)});
    function readProfile(){
      try{return cleanProfile(JSON.parse(localStorage.getItem("4m3-player-profile-v1")??localStorage.getItem("4m3-schlag-profile-v1")));}
      catch{return cleanProfile(null);}
    }
    function loadCatalog(){
      return catalogRequest??=fetch(figuresRoot+"katalog.json",{credentials:"omit",referrerPolicy:"no-referrer"}).then(r=>{
        if(!r.ok)throw Error("catalog");return r.json();
      }).then(data=>{
        for(const [id,p] of Object.entries(data).slice(0,400))
          if(figureId(id)&&typeof p?.file==="string"&&/^[a-z0-9-]+\.(?:webp|svg|png)$/.test(p.file)&&
             Object.hasOwn(groups,p.category)&&typeof p.de==="string"&&typeof p.en==="string")
            catalog[id]={file:p.file,category:p.category,gender:["male","female","neutral"].includes(p.gender)?p.gender:"neutral",de:p.de,en:p.en};
        return catalog;
      }).catch(()=>{catalogRequest=null;return {};});
    }
    function portrait(player,profile){
      const entry=catalog[(profile??getProfile(player))?.figure];
      if(!entry)return null;
      const image=make("img");image.className="fourme-online-portrait";image.alt="";
      image.src=figuresRoot+entry.file;image.decoding="async";return image;
    }
    function getProfile(player){
      return active?(player===mySeat?snapshot?.ownProfile:snapshot?.profiles?.[player]):null;
    }
    function profilePicker(section,profile){
      const figureDialog=$("fourme-online-figures"), picker=$("fourme-online-figure-list"), preview=make("span");
      const open=button(t("Eigene Spielfigur wählen","Choose your figure"),show);
      open.id="fourme-online-figure";open.setAttribute("aria-haspopup","dialog");open.disabled=true;
      const previewFigure=()=>preview.replaceChildren(...[portrait(0,profile)].filter(Boolean));
      section.append(open,preview);
      void loadCatalog().then(data=>{
        open.disabled=!Object.keys(data).length||entering;
        if(!Object.keys(data).length)open.textContent=t("Figuren gerade nicht verfügbar","Figures are unavailable right now");
        previewFigure();
        if(active)h.render();
      });
      function show(){
        const kinds={all:["Alle","All","◉"],male:["Männlich","Male","♂"],female:["Weiblich","Female","♀"],neutral:["Neutral","Neutral","◇"]};
        let group=catalog[profile.figure]?.category??"team",kind="all";
        const groupRow=make("div"),kindRow=make("div"),list=make("div");
        groupRow.className=kindRow.className="three-actions controls fourme-online-filter";
        list.className="fourme-online-figure-grid";
        groupRow.setAttribute("role","group");groupRow.setAttribute("aria-label",t("Kategorien","Categories"));
        kindRow.setAttribute("role","group");kindRow.setAttribute("aria-label",t("Figurentyp","Figure type"));
        const colour=button(t("Nur Farbe","Colour only"),()=>choose(""));
        function choose(id){
          profile.figure=id;previewFigure();if(figureDialog.open)figureDialog.close();open.focus({preventScroll:true});
        }
        const categoryButtons=Object.entries(groups).map(([id,names])=>{
          const b=button(t(...names),()=>{group=id;refresh();});b.dataset.value=id;return b;
        });
        const kindButtons=Object.entries(kinds).map(([id,[de,en,symbol]])=>{
          const b=button(symbol,()=>{kind=id;refresh();});b.dataset.value=id;b.title=t(de,en);
          b.setAttribute("aria-label",t(de,en));return b;
        });
        function refresh(){
          for(const b of categoryButtons)b.setAttribute("aria-pressed",String(b.dataset.value===group));
          for(const b of kindButtons)b.setAttribute("aria-pressed",String(b.dataset.value===kind));
          const entries=Object.entries(catalog).filter(([,p])=>p.category===group&&(kind==="all"||p.gender===kind));
          list.replaceChildren(...entries.map(([id,e])=>{
            const b=button(t(e.de,e.en),()=>choose(id));b.dataset.figure=id;
            const pic=portrait(0,{figure:id});if(pic){pic.loading="lazy";b.prepend(pic);}
            if(id===profile.figure)b.setAttribute("aria-current","true");return b;
          }));
          if(!entries.length)list.append(make("p",t("In dieser Kategorie gibt es keine passenden Figuren.","No matching figures in this category.")));
        }
        const noFigure=$("fourme-online-figures-none");
        noFigure.replaceChildren(colour);
        groupRow.append(...categoryButtons);kindRow.append(...kindButtons);picker.replaceChildren(groupRow,kindRow,list);
        refresh();modal(figureDialog.id,open);
      }
    }
    function dialogContent(label,nodes,trigger){
      title.textContent=label;
      body.replaceChildren(...nodes);
      if(!dialog.open)modal(dialog.id,trigger);
      else body.scrollTop=0;
    }
    function setNotice(de,en){notice=[de,en];}
    function showNotice(de,en){setNotice(de,en);h.render();}
    function initialSnapshot(rules,ownProfile,roomKey,frame=null){
      return {rules,ownProfile,roomKey,frame,profileSent:false,profiles:{},passedAt:null,departures:[],results:[],resultSent:false,leavePending:false};
    }
    function rememberInvite(hash=location.hash){
      if(!hash.startsWith(P.invitationPrefix))return false;
      invitation=P.parse(hash);
      const u=new URL(location.href);u.hash="";u.searchParams.delete("seat");
      history.replaceState(history.state,"",u);
      entryControls();
      if(invitation)enter("join",$("fourme-online-join"));
      else{
        const error=$("three-error");
        error.textContent=t("Diese Online-Einladung ist ungültig.","This online invitation is invalid.");
        error.hidden=false;
      }
      return true;
    }
    function scanInvite(text){
      const inv=P.scan(text,location.href);
      if(!inv)return false;
      invitation=inv;entryControls();
      return true;
    }
    function entryControls(){
      $("fourme-online-join").hidden=!invitation||active;
    }
    function resumeAvailable(){
      return !active&&!!client.getSession();
    }
    function restore(s){
      let cached=s?.gameState;
      if(!cached||!P.options(cached.rules?.args,cached.rules?.starter)||!P.roomKeyOk(cached.roomKey)||
         !Number.isInteger(s.playerId)||s.playerId<1||s.playerId>cached.rules.humans)throw Error("invalid_position");
      if(!cached.frame){
        cached={...cached,frame:P.initialFrame(s.gameId,cached.rules)};
        client.saveGameState(cached);
      }
      if(cached.frame[6]!==1||!R.restore(cached.frame))throw Error("invalid_position");
      active=true;ready=false;halted=false;early=false;backoff=0;joined=s.joined;notice=null;snapshot=cached;mySeat=s.playerId;hasPending=!!s.pending;
      if(!h.boot(snapshot.frame,s.playerId))throw Error("invalid_position");
      entryControls();
    }
    function enter(kind,trigger){
      if(active||entering||!trigger||h.hasMatch())return;
      const inv=kind==="join"?invitation:null;
      const rules=kind==="host"?P.options(h.readArgs(),1):inv?.rules;
      if(kind==="host"&&(!h.reportValidity()||!rules)||kind==="join"&&!inv||kind==="resume"&&!resumeAvailable())return;
      const own=kind==="resume"?null:readProfile();
      const error=make("p");error.setAttribute("role","status");error.hidden=true;
      const footer=make("div");footer.className="three-actions controls";
      const cancel=button(t("Abbrechen","Cancel"),()=>dialog.close());
      const confirm=button(kind==="host"?t("Online starten","Start online"):
        kind==="join"?t("Online beitreten","Join online"):t("Online fortsetzen","Resume online"),connect);
      footer.append(confirm,cancel);
      const nodes=[];
      if(rules){
        const args=rules.args;
        const rotation=({off:t("Ohne Drehen/Kippen","No rotation or tilt"),optional:t("Drehen/Kippen optional","Optional rotation or tilt"),
          required:t("Drehen/Kippen nach dem Wurf","Rotate or tilt after a drop")})[args[3]];
        nodes.push(make("p",[
          args[0]==="cube"?t("3D-Würfel "+args[1]+" × "+args[1]+" × "+args[1],"3D cube "+args[1]+" × "+args[1]+" × "+args[1]):"2D",
          t(args[2]+" in einer Reihe",args[2]+" in a row"),
          t(rules.humans+" menschliche Spieler",rules.humans+" human players"),
          ...(args[10]?[t(args[10]+" Computer",args[10]+" computer players")]:[])
        ].join(" · ")),make("p",[
          rotation+(args[3]!=="off"?" · "+args[4]+"°":""),
          args[5]?(args[6]?t("Räumen · Ziel "+args[6]+" Punkte","Clearing · target "+args[6]+" points"):t("Volle Reihen/Ebenen räumen","Clear full rows or layers")):
            t("Ohne Räumen","No clearing"),
          args[7]?t("Sieg selbst ansagen","Claim your wins"):t("Siege automatisch erkennen","Automatic win detection")
        ].join(" · ")));
      }
      if(own){
        const section=make("div");section.className="fourme-online-profile";
        const label=make("label",t("Dein Spielername (freiwillig)","Your player name (optional)"));
        const name=make("input");name.id="fourme-online-name";name.maxLength=26;name.autocomplete="nickname";name.value=own.name;
        name.addEventListener("input",()=>{own.name=name.value;});
        label.append(name);section.append(label);profilePicker(section,own);nodes.push(section);
      }
      const privacy=make("a",t("Datenschutzhinweis zu Game4M3","Game4M3 privacy notice"));
      privacy.className="fourme-online-privacy";
      privacy.target="_blank";privacy.rel="noopener noreferrer";
      privacy.href=root.Game4M3Invite.privacyUrl(t("de","en"));
      const text=make("p",t(
        "Game4M3 übermittelt Zugcodes. Dein Anzeigename und die Kennung deiner gewählten Spielfigur werden verschlüsselt an deine Mitspielenden übertragen. Der Server speichert Nachrichten bis zur Bestätigung und die Partie bis zum Ende oder 24 Stunden ohne Aktivität. Du brauchst kein Konto. Die Verbindung beginnt erst mit deiner Bestätigung.",
        "Game4M3 relays move codes. Your display name and selected figure ID are shared with the other players in encrypted form. The server keeps messages until acknowledged and the room until it ends or is inactive for 24 hours. No account is needed. The connection starts only when you confirm."
      ));
      nodes.push(text,privacy,error,footer);
      reopen=()=>enter(kind,trigger);
      dialogContent(t("Game4M3 · Online-Partie","Game4M3 · Online match"),nodes,trigger);
      async function connect(){
        const existing=client.getSession();
        if(kind!=="resume"&&existing){
          error.hidden=false;error.replaceChildren(make("p",t(
            "In diesem Tab ist schon eine Online-Partie gespeichert.","An online match is already saved in this tab.")),
            button(t("Gespeicherte Partie fortsetzen","Resume saved match"),()=>enter("resume",trigger)));
          return;
        }
        if(entering||active||h.hasMatch())return;
        entering=true;
        const controls=[...dialog.querySelectorAll("button:not(:disabled),input:not(:disabled),select:not(:disabled)")];
        const noClose=e=>e.preventDefault();
        dialog.addEventListener("cancel",noClose);
        controls.forEach(n=>n.disabled=true);
        error.hidden=false;error.textContent=t("Verbindung wird hergestellt …","Connecting…");
        let s;
        try{
          if(kind==="resume")s=existing;
          else if(kind==="join"){
            s=await client.join(inv.gameId,inv.joinKey,initialSnapshot(rules,cleanProfile(own),inv.roomKey,P.initialFrame(inv.gameId,rules)));
          }else{
            s=await client.create(rules.humans,initialSnapshot(rules,cleanProfile(own),P.newRoomKey()));
          }
          restore(s);
          if(own){
            const saved=cleanProfile(own),before=readProfile();
            if(saved.name!==before.name||saved.figure!==before.figure)
              try{localStorage.setItem("4m3-player-profile-v1",JSON.stringify(saved));}catch{}
          }else void loadCatalog().then(()=>{if(active)h.render();});
          invitation=null;reopen=null;dialog.close();entryControls();
          if(kind==="host")showInvite($("three-share"));
          schedule(0);
        }catch(e){
          error.textContent=e.code==="game_full"?t("Diese Online-Partie ist voll oder hat schon begonnen.","This online match is full or has already started."):
            e.status===404?t("Die Online-Partie ist nicht mehr verfügbar.","The online match is no longer available."):
            e.code==="local_storage_unavailable"?t("Dieser Browser kann keine Online-Partie speichern.","This browser cannot save an online match."):
            t("Verbindung fehlgeschlagen. Falls die Antwort verloren ging, den Raum nicht einfach erneut anlegen oder beitreten.","Connection failed. If the reply was lost, do not blindly create or join again.");
        }finally{
          entering=false;dialog.removeEventListener("cancel",noClose);controls.forEach(n=>n.disabled=false);
          if(!active&&kind!=="resume")confirm.disabled=true;
        }
      }
    }
    function canSpectate(s=client.getSession()){
      return !!(active&&!halted&&s?.playerId===1&&s.watchKey&&s.joinKey&&root.Game4M3Spectator&&root.VierSpectatorProjection);
    }
    function spectatorInvite(trigger,confirm=false){
      const session=client.getSession();
      if(!canSpectate(session))return;
      delete dialog.dataset.invitation;
      reopen=()=>spectatorInvite(trigger,confirm);
      if(!confirm){
        const go=button(t("Zuschauerlink erzeugen","Create spectator link"),()=>spectatorInvite(trigger,true));
        dialogContent(t("Zuschauen erlauben","Allow spectators"),[
          make("p",t("Wer den Link erhält, kann das Brett verfolgen, aber nicht mitspielen. Namen und Profilbilder werden nicht gezeigt. Der Link gilt bis zum Ende des Onlineraums, auch für eine Revanche in diesem Raum.",
            "Anyone with the link can watch the board but cannot play. Names and profile pictures are not shown. The link stays valid until the online room closes, including rematches in that room.")),
          go,button(t("Abbrechen","Cancel"),()=>showInvite(trigger))],trigger);
        go.focus({preventScroll:true});
        return;
      }
      const S=root.Game4M3Spectator;
      let url;
      try{
        const secret=snapshot.spectatorSecret||S.newKey();
        const base=new URL("./zuschauen.html",P.canonical);
        base.searchParams.set("lang",t("de","en"));
        url=S.createInvite("vier",base.href,session.gameId,session.watchKey,secret);
        if(secret!==snapshot.spectatorSecret){
          const next={...snapshot,spectatorSecret:secret};
          client.saveGameState(next);snapshot=next;
        }
      }catch{
        const status=make("p",t("Der Zuschauerlink ist gerade nicht verfügbar.","The spectator link is unavailable right now."));
        status.setAttribute("role","status");
        dialogContent(t("Zuschauerlink","Spectator link"),[status],trigger);
        return;
      }
      const field=make("input");field.id="vier-online-watch";field.readOnly=true;field.value=url;
      field.setAttribute("aria-label",t("Zuschauerlink","Spectator link"));
      const status=make("p");status.setAttribute("role","status");
      const qr=qrGraphic(url,t("Zuschauer-QR-Code","Spectator QR code"));
      const copy=button(t("Link kopieren","Copy link"),()=>h.copy(field,status));
      const row=make("div");row.className="three-actions controls";row.append(copy);
      dialogContent(t("Zuschauerlink","Spectator link"),[
        make("p",t("Teile diesen Link nur mit Personen, die zuschauen dürfen. Der Link bleibt gültig, bis der Onlineraum geschlossen wird.",
          "Share this link only with people who may watch. The link remains valid until the online room closes.")),
        field,row,...(qr?[qr]:[]),status],trigger);
      copy.focus({preventScroll:true});
      publishSpectator();schedule(0);
    }
    function showInvite(trigger,expanded=false){
      const session=client.getSession();
      if(!active||!session?.joinKey||ready&&!canSpectate(session))return;
      reopen=()=>showInvite(trigger,expanded);
      const watch=canSpectate(session)?button(t("Zuschauen erlauben","Allow spectators"),()=>spectatorInvite(trigger)):null;
      if(watch)watch.id="vier-online-allow-watch";
      const row=make("div");row.className="three-actions controls";
      if(ready){
        delete dialog.dataset.invitation;
        if(watch)row.append(watch);
        dialogContent(t("Online-Einladung","Online invitation"),[make("p",t("Die Partie läuft. Es können keine weiteren Spieler beitreten.","The match has started. No more players can join.")),row],trigger);
        return;
      }
      dialog.dataset.invitation="";
      const url=P.link(session,snapshot.rules,snapshot.roomKey,h.gameUrl());
      const explanation=make("p",t("Gib diese Einladung nur den Mitspielern. Die Plätze werden in der Reihenfolge des Beitritts vergeben.","Share this invitation only with the players. Seats are assigned in join order."));
      const field=make("input");field.id="vier-online-invite";field.readOnly=true;field.value=url;
      field.setAttribute("aria-label",t("Online-Einladung","Online invitation"));
      const status=make("p");status.setAttribute("role","status");
      const qrPanel=make("section");
      qrPanel.id="vier-online-invite-qr";
      qrPanel.className="fourme-invite-qr";
      const toggle=button("",()=>setExpanded(!expanded));
      toggle.className="primary";
      toggle.setAttribute("aria-controls",qrPanel.id);
      function setExpanded(open){
        expanded=open;
        qrPanel.hidden=!open;
        toggle.setAttribute("aria-expanded",String(open));
        toggle.textContent=open?t("Einladungs-QR-Code ausblenden","Hide invitation QR code"):
          t("Einladung als QR-Code zeigen","Show invitation QR code");
        if(open&&!qrPanel.firstChild){
          const qr=qrGraphic(url,t("Beitritts-QR-Code für diese Online-Partie","QR code to join this online match"));
          qrPanel.append(...(qr?[qr,make("p",t(
            "Mit der Kamera auf dem zweiten Gerät scannen. Danach „Online beitreten“ wählen.",
            "Scan with the camera on the other device, then select “Join online”."
          ))]:[make("p",t("QR-Code konnte nicht angezeigt werden. Kopiere stattdessen den Link.","The QR code could not be displayed. Copy the link instead."))]));
        }
      }
      setExpanded(expanded);
      const share=button(t("Link kopieren","Copy link"),()=>h.copy(field,status));
      row.append(share);
      if(typeof navigator.share==="function")row.append(button(t("Teilen","Share"),async()=>{
        try{await navigator.share({title:"Vier4m3",url});}catch(e){if(e.name!=="AbortError")void h.copy(field,status);}
      }));
      if(watch)row.append(watch);
      dialogContent(t("Online-Einladung","Online invitation"),[toggle,qrPanel,explanation,field,row,status],trigger);
    }
    function publishSpectator(){
      const session=client.getSession(),p=h.position();
      if(!canSpectate(session)||!snapshot.spectatorSecret||!ready||closing||session.pending||!p||spectTask||Date.now()<spectRetry)return;
      const through=Math.max(session.receivedThrough,snapshot.spectatorThrough||0);
      let projection;
      try{projection=root.VierSpectatorProjection.make(p.state,{claim:waitingClaim(p.state)});}catch{return;}
      const signature=JSON.stringify([through,projection]);
      if(signature===spectLast)return;
      const room=session.gameId,secret=snapshot.spectatorSecret;
      const task=new AbortController();
      spectTask=task;
      root.Game4M3Spectator.host({game:"vier",gameId:room,token:session.token,secret}).publish(through,projection,{signal:task.signal}).then(()=>{
        if(spectTask===task){spectLast=signature;spectRetry=0;}
      }).catch(e=>{
        if(spectTask===task)spectRetry=Date.now()+Math.max(5000,Math.min(60000,(e.retryAfter||0)*1000));
      }).finally(()=>{if(spectTask===task)spectTask=null;});
    }
    function render(){
      panel.hidden=!active;document.documentElement.classList.toggle("fourme-online",active);
      if(!active){entryControls();return;}
      const s=client.getSession();
      info.hidden=false;
      info.textContent=notice?t(...notice):
        snapshot.departures.length?h.label(snapshot.departures[0])+t(" hat die Online-Partie verlassen."," left the online match."):
        !ready?t("Online-Lobby: ","Online lobby: ")+joined+" / "+snapshot.rules.humans+" "+t("beigetreten","joined"):
        s?.pending?.data?.startsWith("V4M1:")?t("Dein Zug wird gesendet …","Sending your move…"):
        !profilesReady()?t("Spielerprofile werden ausgetauscht …","Exchanging player profiles…"):
        "";
      info.hidden=!info.textContent;
      $("fourme-online-early").hidden=s?.playerId!==1||ready||!early||joined<2;
      const p=h.position();
      $("fourme-online-pass").hidden=!p||!P.claimWindow(p.state,snapshot.passedAt)||s?.playerId!==P.controller(p.state,p.state.actor)||R.isComputer(p.state.c,p.state.actor);
      $("fourme-online-pass").disabled=!canAct();
      const warning=$("fourme-online-result");
      warning.hidden=p?.state.phase!=="done"||s?.playerId!==1||canFinish(p);
      if(!warning.hidden)warning.textContent=t("Warte, bis das Ergebnis auf allen Geräten angekommen ist.","Waiting for the result to reach all devices.");
    }
    function schedule(ms=0){
      clearTimeout(timer);
      if(active&&!halted&&!document.hidden)timer=setTimeout(tick,ms);
    }
    function canAct(){
      return active&&ready&&!halted&&!backoff&&!closing&&!hasPending&&!snapshot.leavePending&&!snapshot.departures.length&&profilesReady();
    }
    function profilesReady(){
      return !!snapshot&&snapshot.profileSent&&Object.keys(snapshot.profiles).length>=snapshot.rules.humans-1;
    }
    const waitingClaim=p=>active&&P.claimWindow(p,snapshot.passedAt);
    function permits(action,s){
      if(!active)return true;
      if(!canAct())return false;
      if(waitingClaim(s))return action==="W";
      return !(action==="W"&&s.phase==="drop");
    }
    function queued(data,next){
      client.queue(data,next);snapshot=next;hasPending=true;schedule();
    }
    async function sendPending(){
      const sent=await client.sendPending();hasPending=false;
      if(mySeat===1&&client.getSession()?.watchKey&&Number.isSafeInteger(sent?.messageId)&&sent.messageId>(snapshot.spectatorThrough||0)){
        const next={...snapshot,spectatorThrough:sent.messageId};
        client.saveGameState(next);snapshot=next;
      }
    }
    function queueMove(action,{state,hash,frame}){
      if(!permits(action,state)||frame[5].length>=1800)return false;
      const data=P.actionMessage(state,hash,action);
      const next={...snapshot,frame:frame.map((v,i)=>i===5?[...v,action]:v)};
      try{
        queued(data,next);
        return true;
      }catch{showNotice("Der Zug konnte nicht gespeichert werden.","The move could not be saved.");return false;}
    }
    function pass(){
      const p=h.position(),s=client.getSession();
      if(!p||!canAct()||!waitingClaim(p.state)||P.controller(p.state,p.state.actor)!==s.playerId)return;
      try{
        const next={...snapshot,passedAt:p.state.actions};
        queued("V4S1:"+P.stateTag(p.state,p.hash),next);h.render();
      }catch{showNotice("Der Zug konnte nicht gespeichert werden.","The move could not be saved.");}
    }
    function canFinish(p){
      return p.state.phase==="done"&&snapshot.results.length===snapshot.rules.humans-1&&!snapshot.departures.length&&!hasPending;
    }
    function nextRound(p){
      const starter=R.next(p.frame[2],p.state.c.count),frame=[2,R.replayId(p.hash),starter,p.frame[3],p.frame[4],[],1];
      return {...snapshot,frame,rules:P.options(frame[3],starter),passedAt:null,results:[],resultSent:false};
    }
    function replay(){
      const p=h.position();
      if(mySeat!==1||!p||!canAct()||!canFinish(p))return;
      const next=nextRound(p);
      try{
        queued("V4R1:"+P.stateTag(p.state,p.hash),next);
        h.boot(next.frame,1);
      }catch{showNotice("Die Revanche konnte nicht gespeichert werden.","The rematch could not be saved.");}
    }
    function reset(){
      clearTimeout(timer);
      spectTask?.abort();spectTask=null;spectLast=null;spectRetry=0;
      active=ready=halted=hasPending=closing=false;mySeat=0;backoff=0;snapshot=null;notice=null;delete dialog.dataset.invitation;
      if(dialog.open)dialog.close();
      h.reset();entryControls();
    }
    function handleStatus(r,s){
      joined=r.joined;early=r.startEarly===true||!!s.watchKey;
      if(joined<1||joined>snapshot.rules.humans||r.ready&&joined<2)throw Error("invalid_position");
      if(r.ready&&joined!==snapshot.rules.humans){
        const adjusted=P.changeCount(snapshot.rules,joined);
        if(!adjusted||r.players!==joined||snapshot.frame[5].length)throw Error("invalid_position");
        const frame=P.initialFrame(s.gameId,adjusted),next={...snapshot,rules:adjusted,frame};
        client.saveGameState(next);snapshot=next;
        if(!h.boot(frame,s.playerId))throw Error("invalid_position");
      }
      ready=r.ready;
      if(ready&&s.playerId===1&&dialog.open&&Object.hasOwn(dialog.dataset,"invitation"))dialog.close();
    }
    async function receive(m,s){
      const p=h.position();
      if(m.from>snapshot.rules.humans||!p)throw Error("invalid_position");
      let next=snapshot,move=null,replay=false;
      if(m.data.startsWith("V4P1:")){
        const profile=await P.openProfile(snapshot.roomKey,s.gameId,m.from,m.data);
        if(!profile)throw Error("invalid_position");
        next={...snapshot,profiles:{...snapshot.profiles,[m.from]:cleanProfile(profile)}};
      }else if(m.data==="V4L1"){
        next={...snapshot,departures:[...new Set([...snapshot.departures,m.from])]};
      }else if(m.data==="V4E1:"+P.stateTag(p.state,p.hash)&&p.state.phase==="done"&&m.from!==1){
        if(s.playerId===1)next={...snapshot,results:[...new Set([...snapshot.results,m.from])]};
      }else if(m.data==="V4R1:"+P.stateTag(p.state,p.hash)&&p.state.phase==="done"&&m.from===1&&!snapshot.departures.length){
        replay=true;next=nextRound(p);
      }else if(m.data==="V4S1:"+P.stateTag(p.state,p.hash)&&waitingClaim(p.state)&&m.from===P.controller(p.state,p.state.actor)){
        next={...snapshot,passedAt:p.state.actions};
      }else{
        move=P.validateMove(m.data,m.from,p.state,p.hash,snapshot.passedAt);
        if(!move||p.frame[5].length>=1800)throw Error("invalid_position");
        next={...snapshot,frame:p.frame.map((v,i)=>i===5?[...v,move.action]:v)};
      }
      client.accept(m.id,next);snapshot=next;
      if(replay&&!h.boot(next.frame,s.playerId))throw Error("invalid_position");
      if(move&&!h.apply(move.action))throw Error("invalid_position");
    }
    async function tick(){
      if(busy||!active||halted||document.hidden)return;
      busy=true;
      const s=client.getSession(),before=snapshot;
      const previousStatus=[ready,joined,early,halted,backoff,...(notice??[])].join("|");
      try{
        if(s.pending){
          await sendPending();
          if(snapshot.leavePending){client.clear();reset();return;}
        }
        const r=await client.poll();
        handleStatus(r,s);
        if(r.messages.length){
          for(const m of r.messages)await receive(m,s);
        }
        await client.ackReceived();
        const p=h.position();
        if(ready&&!snapshot.profileSent){
          const cipher=await P.sealProfile(snapshot.roomKey,s.gameId,s.playerId,snapshot.ownProfile);
          const next={...snapshot,profileSent:true};
          queued(cipher,next);
          await sendPending();
        }else if(p?.state.phase==="done"&&s.playerId!==1&&!snapshot.resultSent){
          const next={...snapshot,resultSent:true};
          queued("V4E1:"+P.stateTag(p.state,p.hash),next);
          await sendPending();
        }
        publishSpectator();
        notice=null;backoff=0;
      }catch(e){
        if(e.status===404&&snapshot.leavePending){client.clear();reset();return;}
        if(e.status===404||e.message==="invalid_position"||e.code==="client_sequence_mismatch"){
          halted=true;
          if(e.status===404)setNotice("Diese Online-Partie ist nicht mehr verfügbar.","This online match is no longer available.");
          else setNotice("Ein Online-Zug passt nicht zum Spielstand. Die Partie ist angehalten.","An online move does not match the position. The match has paused.");
        }else{
          setNotice("Verbindung unterbrochen. Gespeicherte Züge werden erneut versucht.","Connection interrupted. Saved moves will be retried.");
          backoff=root.Game4M3Relay.backoff(backoff,e);
        }
      }finally{
        busy=false;
        if(active){
          // Do not steal focus or rebuild the board on unchanged polling.
          if(before!==snapshot||!!s.pending!==hasPending||previousStatus!==[ready,joined,early,halted,backoff,...(notice??[])].join("|")){
            h.render();h.scheduleComputer();
          }
          schedule(backoff||(hasPending?0:root.Game4M3Relay.pollMs));
        }
      }
    }
    function earlyStart(){
      if(!active||ready||busy||!early||joined<2||client.getSession()?.playerId!==1)return;
      const expected=joined,adjusted=P.changeCount(snapshot.rules,expected),flexible=!!client.getSession()?.watchKey;
      if(!adjusted)return;
      const caption=make("p",t("Die freien Plätze werden geschlossen. Anzahl menschlicher Spieler: ","Empty seats will close. Number of human players: ")+expected+".");
      if(flexible)caption.textContent=t("Alle, die bis zum Start beigetreten sind, spielen mit. Freie Plätze werden geschlossen.","Everyone who has joined when the match starts will play. Empty seats will close.");
      const changed=!flexible&&adjusted.args[2]!==snapshot.rules.args[2]?
        [make("p",t("Bei dieser Besetzung gilt folgendes Reihenziel: ","This group will play to the following line length: ")+adjusted.args[2]+".")]:[];
      dialogContent(t("Jetzt starten?","Start now?"),[caption,...changed,
        button(flexible?t("Jetzt starten","Start now"):t("Mit "+expected+" starten","Start with "+expected),async()=>{
          if(busy||(!flexible&&joined!==expected)){dialog.close();showNotice("Die Lobby hat sich geändert. Bitte versuche es noch einmal.","The lobby has changed. Please try again.");return;}
          busy=true;clearTimeout(timer);dialog.close();
          try{await client.startWithJoined(expected);}
          catch{showNotice("Der Server konnte nicht früher starten. Prüfe, ob ihr inzwischen vollständig seid.","The server could not start early. Check whether the room is now full.");}
          finally{busy=false;schedule();}
        }),button(t("Weiter warten","Keep waiting"),()=>dialog.close())],$("fourme-online-early"));
    }
    function leave(trigger){
      const s=client.getSession(),p=h.position();
      if(!s||!p)return;
      const host=s.playerId===1,done=p.state.phase==="done",canDelete=host&&canFinish(p),unavailable=halted&&notice?.[0]?.includes("nicht mehr verfügbar");
      if(host&&done&&!canDelete&&!unavailable&&!snapshot.departures.length){
        showNotice("Warte noch auf die Empfangsbestätigung der Mitspielenden.","Wait for the other players to acknowledge the result.");
      }
      const text=make("p",host?
        (done&&!canDelete&&!unavailable?t("Das Ergebnis ist noch nicht bei allen bestätigt. Beim Abbrechen ist es danach nicht mehr abrufbar.","Not everyone has acknowledged the result. If you abort, it will no longer be available."):
        t("Die Partie wird für alle beendet.","This ends the match for everyone.")):
        (!ready?t("Die Lobby ist noch nicht vollständig. Gib der Spielleitung Bescheid, wenn du gehst.","The lobby is not full yet. Let the host know if you leave."):
        t("Die anderen Spielenden werden benachrichtigt. Dein Platz wird nicht neu vergeben.","The other players will be notified. Your seat cannot be reassigned.")));
      reopen=null;
      const leaveButton=button(host&&done&&!canDelete&&!unavailable?t("Online-Partie abbrechen","Abort online match"):t("Partie beenden","End match"),async()=>{
        if(busy){dialog.close();showNotice("Bitte warte einen Moment und versuche es erneut.","Please wait a moment and try again.");return;}
        busy=closing=true;clearTimeout(timer);dialog.close();h.render();
        try{
          if(unavailable){client.clear();reset();return;}
          if(s.pending)await sendPending();
          if(host){
            if(canFinish(h.position()))await client.finish();
            else await client.abort();
          }else{
            if(ready&&!snapshot.leavePending){
              const next={...snapshot,leavePending:true};
              queued("V4L1",next);await sendPending();
            }
            client.clear();
          }
          reset();
        }catch(e){
          if(e.status===404){client.clear();reset();}
          else{showNotice("Die Verbindung ist gestört. Die Online-Partie wurde nicht beendet.","Connection interrupted. The online match was not ended.");if(!halted)schedule(3000);}
        }finally{busy=closing=false;if(active)h.render();}
      });
      dialogContent(t("Partie beenden?","End match?"),[text,leaveButton,button(t("Weiterspielen","Keep playing"),()=>dialog.close())],trigger);
    }
    $("fourme-online-join").addEventListener("click",e=>enter("join",e.currentTarget));
    $("fourme-online-early").addEventListener("click",earlyStart);
    $("fourme-online-pass").addEventListener("click",pass);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)schedule();else clearTimeout(timer);});
    window.addEventListener("pagehide",()=>clearTimeout(timer));
    window.addEventListener("pageshow",()=>{if(active)schedule();});
    document.addEventListener("vier-language-change",()=>{
      if(dialog.open&&reopen&&!entering)reopen();
      else if(dialog.open&&Object.hasOwn(dialog.dataset,"invitation"))showInvite($("three-share"));
    });
    entryControls();
    return Object.freeze({active:()=>active,mayInvite:()=>active&&(!ready&&!!client.getSession()?.joinKey||canSpectate()),
      resumeAvailable,enter,entryControls,rememberInvite,scanInvite,showInvite,leave,profile:getProfile,portrait,render,
      permits,queueMove,canAct,waitingClaim,pass,replay,host:()=>mySeat===1,canReplay:()=>!!h.position()&&canAct()&&canFinish(h.position()),
      turnStatus:()=>!active?"":(snapshot.departures.length||halted)?t("Online-Partie angehalten","Online match paused"):
        backoff?t("Verbindung unterbrochen","Connection interrupted"):!ready?t("Online-Lobby","Online lobby"):
        !profilesReady()?t("Spielerprofile werden ausgetauscht","Exchanging player profiles"):""});
  }
  root.VierOnline=Object.freeze({create});
})(globalThis);
