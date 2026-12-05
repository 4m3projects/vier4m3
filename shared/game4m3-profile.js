;((root)=>{
 'use strict';
 function create(scope,prefix){
 const integralSeat=seat=>Number.isInteger(seat)&&seat>=1&&seat<=8;
 const idOk=value=>typeof value==='string'&&/^[1-9][0-9]{9}$/.test(value);
 const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
 const bytesToText=bytes=>btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
 const textToBytes=text=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const roomKeyOk=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(value);
 const newRoomKey=()=>bytesToText(crypto.getRandomValues(new Uint8Array(32)));
 const context=(gameId,seat)=>encoder.encode(scope+':'+gameId+':'+seat);
 const key=raw=>crypto.subtle.importKey('raw',textToBytes(raw),{name:'AES-GCM'},false,['encrypt','decrypt']);
 const validProfile=p=>Array.isArray(p)&&p.length===2&&typeof p[0]==='string'&&p[0].length<=26&&typeof p[1]==='string'&&/^[a-z0-9-]{0,60}$/.test(p[1]);
 async function sealProfile(roomKey,gameId,seat,profile){
  const payload=[profile?.name||'',profile?.figure||''];
  if(!roomKeyOk(roomKey)||!idOk(gameId)||!integralSeat(seat)||!validProfile(payload))throw Error('invalid_profile');
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const result=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context(gameId,seat)},await key(roomKey),encoder.encode(JSON.stringify(payload)));
  return prefix+':'+bytesToText(iv)+'.'+bytesToText(new Uint8Array(result));
 }
 async function openProfile(roomKey,gameId,seat,ciphertext){
  try{
   const match=typeof ciphertext==='string'&&ciphertext.startsWith(prefix+':')&&/^([a-zA-Z0-9_-]{16})\.([a-zA-Z0-9_-]{22,640})$/.exec(ciphertext.slice(prefix.length+1));
   if(!match||!roomKeyOk(roomKey)||!idOk(gameId)||!integralSeat(seat))return null;
   const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:textToBytes(match[1]),additionalData:context(gameId,seat)},await key(roomKey),textToBytes(match[2]));
   const payload=JSON.parse(decoder.decode(clear));
   return validProfile(payload)?{name:payload[0],figure:payload[1]}:null;
  }catch{return null;}
 }
 return Object.freeze({newRoomKey,sealProfile,openProfile,roomKeyOk});
 }
 const api=Object.freeze({create});
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.Game4M3Profiles=api;
})(globalThis);
