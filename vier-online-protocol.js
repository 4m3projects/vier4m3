(function(root,factory){
  "use strict";
  if(typeof module==="object"&&module.exports)module.exports=factory(require("./fourme-rules.js"),require("./shared/game4m3-profile.js"));
  else root.VierOnlineProtocol=factory(root.VierFourMe,root.Game4M3Profiles);
})(globalThis,(R,profiles)=>{
  "use strict";
  const {newRoomKey,sealProfile,openProfile,roomKeyOk}=profiles.create("Game4M3:Vier4m3:profile:1","V4P1");
  const invitationPrefix="#vier-online=";
  const canonical="https://4m3projects.github.io/vier4m3/spiel.html";
  const idOk=value=>typeof value==="string"&&/^[1-9][0-9]{9}$/.test(value);
  const joinKeyOk=value=>typeof value==="string"&&/^[0-9a-f]{64}$/.test(value);
  const bytesToText=bytes=>btoa(String.fromCharCode(...bytes)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
  const textToBytes=text=>Uint8Array.from(atob(text.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
  const encode=data=>bytesToText(new TextEncoder().encode(JSON.stringify(data)));
  const decode=token=>JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(textToBytes(token)));
  function options(args,starter){
    if(!Array.isArray(args)||![12,13].includes(args.length))return null;
    const c=R.create(args,starter)?.c;
    return c&&R.humans(c).length>=2?{args:[...args],starter,humans:R.humans(c).length}:null;
  }
  function link(session,rules,roomKey,href=canonical){
    if(!idOk(session?.gameId)||!joinKeyOk(session?.joinKey)||!options(rules?.args,rules?.starter)||!roomKeyOk(roomKey))throw Error("invalid_invite");
    const u=new URL(href);
    u.hash=invitationPrefix.slice(1)+encode([1,session.gameId,session.joinKey,rules.starter,rules.args,roomKey]);
    return u.href;
  }
  function parse(hash){
    try{
      if(typeof hash!=="string"||!hash.startsWith(invitationPrefix))return null;
      const token=hash.slice(invitationPrefix.length);
      if(!/^[A-Za-z0-9_-]{1,950}$/.test(token))return null;
      const packet=decode(token);
      if(!Array.isArray(packet)||packet.length!==6)return null;
      const [version,gameId,joinKey,starter,args,roomKey]=packet, rules=options(args,starter);
      return version===1&&idOk(gameId)&&joinKeyOk(joinKey)&&rules&&roomKeyOk(roomKey)?{gameId,joinKey,rules,roomKey}:null;
    }catch{return null;}
  }
  function scan(value,currentHref=canonical){
    try{
      if(typeof value!=="string"||value.length>1500)return null;
      const u=new URL(value),current=new URL("./spiel.html",currentHref),official=new URL(canonical);
      if(u.username||u.password||![current,official].some(page=>page.origin===u.origin&&page.pathname===u.pathname))return null;
      return parse(u.hash);
    }catch{return null;}
  }
  function initialFrame(gameId,rules){
    if(!idOk(gameId)||!options(rules?.args,rules?.starter))return null;
    const {args,starter}=rules;
    // Seats and rules are deterministic; profiles never enter the frame/checksum.
    return [2,gameId,starter,[...args],R.seats(args[9]).map(()=>""),[],1];
  }
  function changeCount(rules,humans){
    if(!Number.isInteger(humans)||humans<2||humans>rules.humans)return null;
    const args=[...rules.args],count=humans+args[10];
    args[9]=count;
    const targets=R.targets(args[0],count,args[1]);
    if(!targets.includes(args[2]))args[2]=targets[0];
    const starter=rules.starter<=humans?rules.starter:1;
    return options(args,starter);
  }
  const actionMessage=(position,hash,action)=>"V4M1:"+action+"-"+R.key(hash,position,action);
  const stateTag=(position,hash)=>position.actions+":"+hash.toString(36);
  // A manual-claim round has one network owner at a time. The previous actor
  // must either claim or pass before the next player may change the board.
  const claimWindow=(position,passedAt)=>position.phase==="drop"&&R.mayClaim(position)&&
    position.actor!==position.turn&&position.actions!==passedAt;
  const controller=(position,player)=>R.controller(position.c,1,player);
  function validateMove(data,from,position,hash,passedAt){
    if(!Number.isInteger(from)||!R.humans(position.c).includes(from)||typeof data!=="string"||!data.startsWith("V4M1:")||data.length>15)return null;
    const parsed=R.parse(data.slice(5));
    if(!parsed||!parsed.key||data!==actionMessage(position,hash,parsed.action)||
      controller(position,R.owner(position,parsed.action))!==from||
      claimWindow(position,passedAt)&&parsed.action!=="W"||
      parsed.action==="W"&&position.phase==="drop"&&!claimWindow(position,passedAt))return null;
    const next=R.step(position,parsed.action);
    return next?{action:parsed.action,next,hash:R.checksum(parsed.action+";",hash)}:null;
  }
  return Object.freeze({invitationPrefix,canonical,options,link,parse,scan,initialFrame,changeCount,actionMessage,stateTag,claimWindow,controller,validateMove,newRoomKey,sealProfile,openProfile,roomKeyOk});
});
