(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.Game4M3Relay=api;
})(globalThis,()=>{
 'use strict';
 const endpoint='https://api.game4m3.net/';
 const gameIdValid=value=>typeof value==='string'&&/^[1-9][0-9]{9}$/.test(value);
 const tokenValid=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
 const positive=value=>Number.isSafeInteger(value)&&value>0;
 const textValid=value=>typeof value==='string'&&value.length>0&&new TextEncoder().encode(value).length<=2048;
 function problem(code,status=0,retryAfter=0){
  return Object.assign(new Error(code),{code,status,retryAfter});
 }
 function createClient({storageKey, fetchImpl=(...args)=>globalThis.fetch(...args), storage}={}){
  if(typeof storageKey!=='string'||!storageKey)throw problem('storage_key_required');
  let session=null,inFlight=false,highestOffered=0;
  try{
   storage??=globalThis.sessionStorage;
   const s=JSON.parse(storage.getItem(storageKey));
   if(s?.version===1&&gameIdValid(s.gameId)&&tokenValid(s.token)&&positive(s.playerId)&&positive(s.clientSeq)&&
      Number.isSafeInteger(s.receivedThrough)&&s.receivedThrough>=0&&
      (s.pending===null||(s.pending?.clientSeq===s.clientSeq&&textValid(s.pending.data))))session=s;
  }catch{}
  const copy=value=>value===undefined?null:structuredClone(value);
  function put(next){
   // Persist before changing live state, sending a move or acknowledging receipt.
   try{
    if(!next)storage.removeItem(storageKey);
    else storage.setItem(storageKey,JSON.stringify(next));
   }catch{throw problem('local_storage_unavailable');}
   session=next;
  }
  function ensureStorage(){
   try{
    if(!storage)throw Error();
    const key=storageKey+'-check';storage.setItem(key,'1');storage.removeItem(key);
   }catch{throw problem('local_storage_unavailable');}
  }
  function requireSession(){
   if(!session)throw problem('room_required');
   return session;
  }
  async function wire(action,payload,token){
   if(inFlight)throw problem('request_in_flight');
   inFlight=true;
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
   try{
    let response;
    try{
     response=await fetchImpl(endpoint,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      signal:controller.signal,headers:{'Content-Type':'application/json',...(token?{'X-Game4M3-Token':token}:{})},
      body:JSON.stringify({action,...payload})});
    }catch{throw problem('network_error');}
    let body;
    try{body=await response.json();}catch{body=null;}
    if(!response.ok){
     const retry=Number(response.headers.get('Retry-After'));
     throw problem(typeof body?.error==='string'?body.error:'http_error',response.status,retry>0?Math.min(60,retry):0);
    }
    if(!body||typeof body!=='object'||Array.isArray(body))throw problem('invalid_response');
    return body;
   }finally{clearTimeout(timer);inFlight=false;}
  }
  function status(s,result){
   if(result.gameId!==s.gameId||typeof result.ready!=='boolean'||!positive(result.joined)||!positive(result.expiresAt))throw problem('invalid_response');
   return {...s,ready:result.ready,joined:result.joined,expiresAt:result.expiresAt};
  }
  async function enter(action,body,gameState){
   if(session)throw problem('room_already_open');
   ensureStorage();
   const r=await wire(action,body);
   if(!gameIdValid(r.gameId)||!tokenValid(r.token)||!positive(r.playerId)||r.playerId>8||
      (action==='create'&&(r.playerId!==1||!tokenValid(r.joinKey)))||
      (action==='join'&&(r.gameId!==body.gameId||r.playerId===1)))throw problem('invalid_response');
   highestOffered=0;
   put(status({version:1,gameId:r.gameId,token:r.token,playerId:r.playerId,joinKey:r.joinKey||null,
    ...(action==='create'&&tokenValid(r.watchKey)?{watchKey:r.watchKey}:{}),
    clientSeq:1,receivedThrough:0,ackPending:false,pending:null,gameState:copy(gameState)},r));
   return copy(session);
  }
  const action=(name,body={})=>{const s=requireSession();return wire(name,{gameId:s.gameId,...body},s.token);};
  return Object.freeze({
   getSession:()=>copy(session),
   create(players,gameState=null){
    if(!Number.isInteger(players)||players<2||players>8)throw problem('invalid_player_count');
    return enter('create',{players},gameState);
   },
   join(gameId,joinKey,gameState=null){
    if(!gameIdValid(gameId)||!tokenValid(joinKey))throw problem('invalid_invite');
    return enter('join',{gameId,joinKey},gameState);
   },
   async poll(){
    const s=requireSession(),r=await action('poll');
    if(r.playerId!==s.playerId||!positive(r.nextClientSeq)||!Array.isArray(r.messages)||r.messages.length>16||
      !r.messages.every((m,i,a)=>positive(m?.id)&&positive(m?.from)&&m.from<=8&&m.from!==s.playerId&&textValid(m.data)&&(!i||a[i-1].id<m.id)))
      throw problem('invalid_response');
    highestOffered=Math.max(highestOffered,...r.messages.map(m=>m.id));
    const current=requireSession();
    const next=status(current,r);
    // Never renumber an outgoing move whose POST may already have succeeded.
    if(!current.pending&&r.nextClientSeq!==current.clientSeq)throw problem('client_sequence_mismatch');
    put(next);
    return {...r,messages:r.messages.filter(m=>m.id>next.receivedThrough)};
   },
   saveGameState(gameState){put({...requireSession(),gameState:copy(gameState)});},
   queue(data,gameState){
    const s=requireSession();
    if(s.pending)throw problem('pending_send');
    if(!textValid(data))throw problem('invalid_message');
    put({...s,pending:{clientSeq:s.clientSeq,data},gameState:copy(gameState)});
   },
   async sendPending(){
    const s=requireSession(),p=s.pending;
    if(!p)return null;
    const r=await action('send',p);
    if(!positive(r.messageId)||typeof r.duplicate!=='boolean')throw problem('invalid_response');
    put({...requireSession(),clientSeq:p.clientSeq+1,pending:null});
    return r;
   },
   accept(messageId,gameState){
    const s=requireSession();
    if(!positive(messageId)||messageId<=s.receivedThrough||messageId>highestOffered)throw problem('invalid_received_id');
    put({...s,receivedThrough:messageId,ackPending:true,gameState:copy(gameState)});
   },
   async ackReceived(){
    const {receivedThrough,ackPending}=requireSession();
    if(receivedThrough>0&&ackPending){
     const r=await action('ack',{through:receivedThrough});
     if(!positive(r.through)||r.through<receivedThrough)throw problem('invalid_response');
     const current=requireSession();
     if(current.receivedThrough===receivedThrough)put({...current,ackPending:false});
    }
   },
   async startWithJoined(joined){
    const s=requireSession();
    if(s.playerId!==1||!Number.isInteger(joined)||joined<2||joined>8)throw problem('invalid_player_count');
    const r=await action('start',{joined});
    if(r.ready!==true||r.players!==r.joined||!Number.isInteger(r.joined)||r.joined<joined||r.joined>8||(!s.watchKey&&r.joined!==joined))throw problem('invalid_response');
    put(status(requireSession(),r));return r;
   },
   async finish(){const r=await action('finish');if(r.deleted!==true)throw problem('invalid_response');put(null);},
   async abort(){const r=await action('abort');if(r.deleted!==true)throw problem('invalid_response');put(null);},
   clear(){if(inFlight)throw problem('request_in_flight');put(null);highestOffered=0;}
  });
 }
 // Shared timing for every game: poll while waiting, slow down when idle, back off on errors.
 const pollMs=2200,idlePollMs=6000;
 const backoff=(previous,error)=>Math.min(30000,Math.max(3000,previous*2,(error?.retryAfter||0)*1000));
 // One naming scheme for the per-tab session: 4m3-game4m3-<game>-v1[-<seat>].
 const sessionKey=(game,seat)=>'4m3-game4m3-'+game+'-v1'+(seat?'-'+seat:'');
 return Object.freeze({createClient,sessionKey,backoff,pollMs,idlePollMs});
});
