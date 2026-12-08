;(() => {
  "use strict";
  const $=id=>document.getElementById(id),S=globalThis.Game4M3Spectator,P=globalThis.VierSpectatorProjection;
  const lang=new URLSearchParams(location.search).get("lang")==="en"?"en":"de",t=(de,en)=>lang==="en"?en:de;
  const status=$("watch-status"),join=$("watch-join"),stop=$("watch-stop"),board=$("watch-board"),scores=$("watch-scores");
  document.documentElement.lang=lang;
  $("watch-title").textContent=document.title=t("Vier4m3 · Zuschauen","Vier4m3 · Spectate");
  $("watch-home").textContent=t("Zum Spiel","Open game");$("watch-home").href="./spiel.html?lang="+lang;
  $("watch-intro").textContent=t("Du schaust nur zu und belegst keinen Spielerplatz. Sobald du bestätigst, stellt dein Browser eine Verbindung zu Game4M3 her.",
    "Watch without occupying a player seat. After you confirm, your browser will connect to Game4M3.");
  $("watch-privacy").textContent=t("Datenschutzhinweis zu Game4M3","Game4M3 privacy notice");
  if(lang==="en")$("watch-privacy").href="https://4m3projects.github.io/en/projects/games/game4m3-privacy/";
  join.textContent=t("Jetzt zuschauen","Watch now");stop.textContent=t("Zuschauen beenden","Stop watching");
  const player=n=>t("Spieler ","Player ")+n;
  const el=(tag,txt)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;return n;};
  function show(s){
    const cube=s.kind==="cube",count=cube?s.height:1,wins=new Set(s.wins);
    document.documentElement.dataset.threePalette=s.palette;
    const sections=[];
    for(let i=0;i<count;i++){
      const layer=count-1-i,section=el("section");
      const heading=el("h2",cube?t("Ebene ","Layer ")+(layer+1):t("2D-Spielfeld","2D board"));
      heading.id="watch-layer-"+i;
      section.className="watch-view"+(cube?"":" watch-2d");
      section.setAttribute("aria-labelledby",heading.id);
      const grid=el("div");grid.className="watch-grid";grid.style.setProperty("--watch-cols",s.width);
      grid.setAttribute("role","img");
      const occupied=[];
      for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++){
        const cell=cube?x+layer*s.width+y*s.width**2:y*s.width+x;
        const p=s.cells[cell],stone=el("span",p||"");
        stone.className="three-stone three-p"+p+(wins.has(cell)?" three-hot":"");
        stone.setAttribute("aria-hidden","true");grid.append(stone);
        if(p)occupied.push((cube?String.fromCharCode(65+x)+(y+1):t("Reihe ","Row ")+(y+1)+t(", Spalte ",", column ")+(x+1))+": "+player(p));
      }
      grid.setAttribute("aria-label",occupied.join("; ")||t("Keine Spielsteine","No pieces"));
      section.append(heading,grid);sections.push(section);
    }
    const phaseText={
      drop:t("Am Zug: ","Turn: "),rotate:t("Drehen oder kippen: ","Rotate or tilt: "),
      clear:t("Räumen: ","Clear: "),claim:t("Sieg prüfen: ","Check winning line: "),
      "final-claim":t("Sieg ansagen oder beenden: ","Claim a win or end: ")
    };
    status.textContent=s.phase==="done"
      ?s.winner?t("Gewonnen: ","Winner: ")+player(s.winner)+(s.result==="points"?t(" (nach Punkten)"," (on points)"):"")
        :t("Unentschieden.","Draw.")
      :phaseText[s.phase]+player(s.turn);
    scores.textContent=s.scores?s.scores.map((n,i)=>player(i+1)+": "+n).join(" · "):"";
    scores.hidden=!s.scores;board.replaceChildren(...sections);board.hidden=false;
  }
  const invite=S?.parseInvite("vier",location.hash);
  if(location.hash)history.replaceState(null,"",location.pathname+location.search);
  if(!invite||!P){status.textContent=t("Öffne einen gültigen Zuschauerlink.","Open a valid spectator link.");return;}
  let viewer=null,timer,activeRead=null,lag=0;
  function pause(){clearTimeout(timer);activeRead?.abort();}
  function schedule(delay){clearTimeout(timer);if(viewer&&!document.hidden)timer=setTimeout(tick,delay);}
  async function tick(){
    if(!viewer||document.hidden||activeRead)return;
    const current=viewer,c=activeRead=new AbortController();
    try{
      const r=await current.read({signal:c.signal});
      if(viewer!==current||c.signal.aborted)return;
      lag=0;
      if(r.updated)show(r.snapshot);
      else if(board.hidden)status.textContent=r.ready?t("Warte auf den ersten Spielstand.","Waiting for the first board position."):
        t("Warte auf den Start der Partie.","Waiting for the match to start.");
    }catch(error){
      if(viewer!==current||c.signal.aborted)return;
      if(error.status===404){viewer=null;stop.hidden=true;status.textContent=t("Die Partie ist nicht mehr verfügbar.","This match is no longer available.");}
      else{
        lag=Math.min(60000,Math.max(5000,lag*2,(error.retryAfter||0)*1000));
        if(board.hidden)status.textContent=t("Verbindung unterbrochen. Versuche es erneut …","Connection interrupted. Retrying…");
      }
    }finally{activeRead=null;schedule(lag||4500);}
  }
  join.hidden=false;
  join.onclick=()=>{
    viewer=S.viewer({game:"vier",...invite,validate:P.valid});lag=0;
    join.hidden=true;stop.hidden=false;stop.focus({preventScroll:true});status.textContent=t("Verbinde …","Connecting…");schedule(0);
  };
  stop.onclick=()=>{
    viewer=null;pause();stop.hidden=true;join.hidden=false;board.hidden=scores.hidden=true;
    status.textContent=t("Zuschauen beendet.","Stopped watching.");join.focus({preventScroll:true});
  };
  document.addEventListener("visibilitychange",()=>document.hidden?pause():schedule(0));
  window.addEventListener("pagehide",pause);
  window.addEventListener("pageshow",()=>schedule(0));
})();
