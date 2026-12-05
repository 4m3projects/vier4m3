/* Game4M3 invitation links: one format for every game.
   Link fragment: #<prefix>=<base64url JSON [1, gameId, joinKey, roomKey, rules]>.
   The fragment never reaches a server. Games only supply their prefix and a rules check. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.Game4M3Invite=api;
})(globalThis,()=>{
 'use strict';
 const version=1,maxToken=1800;
 const gameIdOk=value=>typeof value==='string'&&/^[1-9][0-9]{9}$/.test(value);
 const joinKeyOk=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
 const roomKeyOk=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(value);
 const toText=bytes=>btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
 const fromText=text=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const encode=value=>toText(new TextEncoder().encode(JSON.stringify(value)));
 const decode=text=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fromText(text)));
 const privacy={
  de:'https://4m3projects.github.io/infos/projekte/spiele/datenschutz-game4m3/',
  en:'https://4m3projects.github.io/en/projects/games/game4m3-privacy/'
 };
 const privacyUrl=lang=>lang==='en'?privacy.en:privacy.de;

 function create({prefix,rules}){
  if(typeof prefix!=='string'||!/^[a-z][a-z0-9-]{1,30}$/.test(prefix)||typeof rules!=='function')throw Error('invalid_invite_codec');
  const marker='#'+prefix+'=';
  function link(session,roomKey,value,href){
   const checked=rules(value);
   if(!gameIdOk(session?.gameId)||!joinKeyOk(session?.joinKey)||!roomKeyOk(roomKey)||checked==null)throw Error('invalid_invite');
   const url=new URL(href);
   url.hash=marker.slice(1)+encode([version,session.gameId,session.joinKey,roomKey,checked]);
   return url.href;
  }
  function parse(hash){
   try{
    if(typeof hash!=='string'||!hash.startsWith(marker))return null;
    const token=hash.slice(marker.length);
    if(token.length>maxToken||!/^[A-Za-z0-9_-]+$/.test(token))return null;
    const packet=decode(token);
    if(!Array.isArray(packet)||packet.length!==5)return null;
    const [v,gameId,joinKey,roomKey,value]=packet,checked=rules(value);
    return v===version&&gameIdOk(gameId)&&joinKeyOk(joinKey)&&roomKeyOk(roomKey)&&checked!=null?{gameId,joinKey,roomKey,rules:checked}:null;
   }catch{return null;}
  }
  // Accept a scanned or pasted link only for one of the given game pages.
  function scan(value,pages){
   try{
    if(typeof value!=='string'||value.length>maxToken+300)return null;
    const url=new URL(value);
    if(url.username||url.password||!pages.some(page=>{const p=new URL(page);return p.origin===url.origin&&p.pathname===url.pathname;}))return null;
    return parse(url.hash);
   }catch{return null;}
  }
  const has=hash=>typeof hash==='string'&&hash.startsWith(marker);
  return Object.freeze({prefix,link,parse,scan,has});
 }
 return Object.freeze({create,gameIdOk,joinKeyOk,roomKeyOk,privacyUrl});
});
