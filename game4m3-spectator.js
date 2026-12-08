(function(root,factory){
 'use strict';
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.Game4M3Spectator=api;
})(globalThis,root=>{
 'use strict';
 const endpoint='https://api.game4m3.net/';
 const maxWire=8192,maxPlain=6000,maxResponse=524288,format='G4W1';
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
 const gameIdValid=v=>typeof v==='string'&&/^[1-9][0-9]{9}$/.test(v);
 const tokenValid=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const gameValid=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,30}$/.test(v);
 const cursorValid=v=>Number.isSafeInteger(v)&&v>=0;
 const countValid=v=>Number.isInteger(v)&&v>=0&&v<=8;
 const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
 const safeCodes=new Set(['game_or_access_unknown','snapshot_outdated','invalid_snapshot_position',
  'not_enough_players','waiting_for_players','queue_full','storage_busy','storage_unavailable','host_only',
  'room_capacity','origin_not_allowed','invalid_snapshot','invalid_cursor','unknown_action']);
 const fail=(code,status=0,retryAfter=0)=>Object.assign(new Error(code),{code,status,retryAfter});

 function base64(bytes){
  let s='';
  for(const n of bytes)s+=String.fromCharCode(n);
  return root.btoa(s).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
 }
 function unbase64(s){
  if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1)throw fail('spectator_invalid_payload');
  const bytes=Uint8Array.from(root.atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  if(base64(bytes)!==s)throw fail('spectator_invalid_payload');
  return bytes;
 }
 function cryptoApi(){
  if(!root.crypto?.subtle||!root.crypto?.getRandomValues)throw fail('spectator_crypto_unavailable');
  return root.crypto;
 }
 function keyValid(v){
  if(typeof v!=='string'||v.length!==43)return false;
  try{return unbase64(v).length===32;}catch{return false;}
 }
 const newKey=()=>base64(cryptoApi().getRandomValues(new Uint8Array(32)));

 function createInvite(game,base,gameId,watchKey,secret){
  if(!gameValid(game)||!gameIdValid(gameId)||!tokenValid(watchKey)||!keyValid(secret))throw fail('spectator_invalid_invite');
  const url=new URL(base);
  if(url.protocol!=='https:'||url.password||url.username)throw fail('spectator_invalid_invite');
  url.hash=game+'-watch='+gameId+'.'+watchKey+'.'+secret;
  return url.href;
 }
 function parseInvite(game,hash){
  if(!gameValid(game)||typeof hash!=='string'||hash.length>200)return null;
  const prefix='#'+game+'-watch=';
  if(!hash.startsWith(prefix))return null;
  const [gameId,watchKey,secret,...extra]=hash.slice(prefix.length).split('.');
  return !extra.length&&gameIdValid(gameId)&&tokenValid(watchKey)&&keyValid(secret)?{gameId,watchKey,secret}:null;
 }
 function aad(game,gameId,through){
  return enc.encode([format,game,gameId,String(through)].join(':'));
 }
 async function cryptoKey(secret,usage){
  if(!keyValid(secret))throw fail('spectator_invalid_invite');
  return cryptoApi().subtle.importKey('raw',unbase64(secret),{name:'AES-GCM'},false,[usage]);
 }
 async function seal(game,gameId,privateKey,through,projection){
  if(!cursorValid(through)||!obj(projection))throw fail('spectator_invalid_payload');
  let raw;
  try{raw=enc.encode(JSON.stringify(projection));}catch{throw fail('spectator_invalid_payload');}
  if(raw.length>maxPlain)throw fail('spectator_snapshot_too_large');
  const c=cryptoApi(),iv=c.getRandomValues(new Uint8Array(12));
  const result=await c.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(game,gameId,through)},privateKey,raw);
  const bytes=new Uint8Array(iv.length+result.byteLength);
  bytes.set(iv);bytes.set(new Uint8Array(result),iv.length);
  const wire=format+':'+base64(bytes);
  if(wire.length>maxWire)throw fail('spectator_snapshot_too_large');
  return wire;
 }
 async function open(game,gameId,privateKey,through,data){
  if(!cursorValid(through)||typeof data!=='string'||data.length>maxWire||!data.startsWith(format+':'))throw fail('spectator_invalid_payload');
  try{
   const bytes=unbase64(data.slice(format.length+1));
   if(bytes.length<30||bytes.length>maxPlain+28)throw Error();
   const raw=await cryptoApi().subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:aad(game,gameId,through)},privateKey,bytes.slice(12));
   const snapshot=JSON.parse(dec.decode(raw));
   if(!obj(snapshot))throw Error();
   return snapshot;
  }catch{throw fail('spectator_invalid_payload');}
 }

 async function wire(fetchImpl,body,token,signal){
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000),abort=()=>c.abort();
  if(signal?.aborted)c.abort();
  else signal?.addEventListener('abort',abort,{once:true});
  try{
   const opts={signal:c.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'};
   if(body)Object.assign(opts,{method:'POST',
    headers:{'Content-Type':'application/json',...(token?{'X-Game4M3-Token':token}:{})},body:JSON.stringify(body)});
   const r=await fetchImpl(endpoint,opts);
   if(Number(r.headers?.get('Content-Length'))>maxResponse)throw fail('spectator_invalid_response');
   let buf='';
   if(r.body?.getReader){
    const reader=r.body.getReader(),decode=new TextDecoder();let total=0;
    for(;;){
     const {done,value}=await reader.read();
     if(done){buf+=decode.decode();break;}
     total+=value.byteLength;
     if(total>maxResponse){c.abort();throw fail('spectator_invalid_response');}
     buf+=decode.decode(value,{stream:true});
    }
   }else{
    buf=await r.text();
    if(buf.length>maxResponse)throw fail('spectator_invalid_response');
   }
   let data;
   try{data=JSON.parse(buf);}catch{}
   if(!r.ok){
    const retry=Number(r.headers?.get('Retry-After'));
    throw fail(safeCodes.has(data?.error)?data.error:'spectator_http_error',r.status,Number.isFinite(retry)&&retry>0?Math.min(60,retry):0);
   }
   if(!obj(data))throw fail('spectator_invalid_response');
   return data;
  }catch(error){
   if(typeof error?.code==='string'&&(error.code.startsWith('spectator_')||safeCodes.has(error.code)))throw error;
   if(c.signal.aborted)throw fail('spectator_request_cancelled');
   throw fail('spectator_network_error');
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }

 const fetchDefault=(...a)=>root.fetch(...a);
 async function features({fetchImpl=fetchDefault,signal}={}){
  const r=await wire(fetchImpl,null,null,signal);
  if(r.ok!==true||r.api!=='game4m3-relay'||!Number.isInteger(r.version))throw fail('spectator_invalid_response');
  return r.version>=2&&Array.isArray(r.features)
   ?{supported:r.features.includes('spectate')&&r.features.includes('snapshot'),earlyStart:r.features.includes('earlyStart')}
   :{supported:false,earlyStart:false};
 }

 function host({game,gameId,token,secret,fetchImpl=fetchDefault}={}){
  if(!gameValid(game)||!gameIdValid(gameId)||!tokenValid(token)||!keyValid(secret))throw fail('spectator_invalid_host');
  let key,busy=false,lastThrough=-1;
  return Object.freeze({
   async publish(through,projection,{signal}={}){
    if(!cursorValid(through)||through<lastThrough)throw fail('spectator_stale_snapshot');
    if(busy)throw fail('spectator_request_in_flight');
    busy=true;
    try{
     key??=await cryptoKey(secret,'encrypt');
     const data=await seal(game,gameId,key,through,projection);
     const r=await wire(fetchImpl,{action:'snapshot',gameId,through,data},token,signal);
     if(r.through!==through)throw fail('spectator_invalid_response');
     lastThrough=through;
     return {through};
    }finally{busy=false;}
   }
  });
 }
 function viewer({game,gameId,watchKey,secret,validate,fetchImpl=fetchDefault}={}){
  if(!gameValid(game)||!gameIdValid(gameId)||!tokenValid(watchKey)||!keyValid(secret)||typeof validate!=='function')throw fail('spectator_invalid_invite');
  let key,busy=false,lastThrough=-1,lastData=null;
  return Object.freeze({
   async read({signal}={}){
    if(busy)throw fail('spectator_request_in_flight');
    busy=true;
    try{
     // v2 sends the current snapshot when after=0. Game adapters deliberately
     // ignore the raw player-message backlog and render only the encrypted,
     // sanitized projection; never advance the cursor into untrusted content.
     const r=await wire(fetchImpl,{action:'watch',gameId,watchKey,after:0},null,signal);
     if(r.gameId!==gameId||r.spectator!==true||typeof r.ready!=='boolean'||!countValid(r.joined)||
        !countValid(r.players)||r.players<2||r.joined<1||r.joined>r.players||
        typeof r.behind!=='boolean'||!cursorValid(r.next)||!Array.isArray(r.messages))throw fail('spectator_invalid_response');
     const status={ready:r.ready,joined:r.joined,players:r.players,behind:r.behind};
     const s=r.snapshot;
     if(s==null)return {...status,updated:false,snapshot:null};
     if(!obj(s)||!cursorValid(s.through)||typeof s.data!=='string')throw fail('spectator_invalid_response');
     if(s.through<lastThrough||(s.through===lastThrough&&s.data===lastData))return {...status,updated:false,snapshot:null};
     key??=await cryptoKey(secret,'decrypt');
     const snapshot=await open(game,gameId,key,s.through,s.data);
     let accepted=false;
     try{accepted=validate(snapshot,status)===true;}catch{}
     if(!accepted)throw fail('spectator_invalid_projection');
     lastThrough=s.through;lastData=s.data;
     return {...status,updated:true,through:s.through,snapshot};
    }finally{busy=false;}
   }
  });
 }
 return Object.freeze({endpoint,newKey,createInvite,parseInvite,features,host,viewer});
});
