/* Same-browser profiles and numbered-seat defaults for local human games. No account or sync. */
(function(root){
'use strict';
const key='4m3-local-players-v1',profilesKey='4m3-local-player-profiles-v1',selfId='__self__',max=8;
const name=value=>typeof value==='string'?value.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,26).replace(/[\ud800-\udbff]$/,'').trim():'';
const figure=value=>typeof value==='string'&&/^[a-z0-9-]{1,60}$/.test(value)?value:'';
const clean=value=>({name:name(value?.name),figure:figure(value?.figure)});
function parse(raw){try{return JSON.parse(raw);}catch{return null;}}
function roster(data){return data?.version===1&&Array.isArray(data.players)?Array.from(data.players.slice(0,max),clean):[];}
const decode=raw=>roster(parse(raw));
function read(storage){
 try{return decode((storage||root.localStorage).getItem(key));}catch{return [];}
}
function defaults(players,index,profile){
 const p=clean(players[index]);
 return index===0&&!p.name&&!p.figure?clean(profile):p;
}
function profileData(storage){
 try{
  const data=parse((storage||root.localStorage).getItem(profilesKey));
  if(data?.version!==1||!Array.isArray(data.profiles))return {rows:[],order:[]};
  const rows=[],ids=new Set();
  for(const record of data.profiles.slice(0,64)){
   const id=record?.id,values=clean(record);
   if(typeof id!=='string'||!/^[a-z0-9][a-z0-9-]{0,62}$/.test(id)||ids.has(id)||!values.name)continue;
   ids.add(id);rows.push({id,...values});
  }
  return {rows,order:Array.isArray(data.order)?data.order.slice(0,65):[]};
 }catch{return {rows:[],order:[]};}
}
const profiles=storage=>profileData(storage).rows;
function profileOptions(personal,storage){
 const {rows,order}=profileData(storage),own=clean(personal);
 const options=own.name||own.figure?[{id:selfId,...own},...rows]:rows;
 const remaining=new Map(options.map(p=>[p.id,p]));
 const ordered=[];
 for(const id of order)if(remaining.has(id)){
  ordered.push(remaining.get(id));remaining.delete(id);
 }
 return [...ordered,...remaining.values()];
}
function lineup(numbered,count,personal,storage){
 const options=profileOptions(personal,storage);
 return Array.from({length:Math.min(max,Math.max(0,Math.floor(count)||0))},(_,index)=>
  options[index]||{id:'',...defaults(numbered,index,personal)});
}
function remember(entries,keepFigures=false,storage){
 try{
  if(!Array.isArray(entries)||entries.length<2||entries.length>max)return false;
  const store=storage||root.localStorage,data=parse(store.getItem(key));
  // Older builds must not overwrite a newer editor's storage format.
  if(data?.version!==undefined&&data.version!==1)return false;
  const players=roster(data);
  entries.forEach((value,i)=>{
   const p=clean(value);
   // Omitted means unavailable in the picker; an explicit empty ID clears it.
   if(keepFigures||value?.figure===undefined)p.figure=players[i]?.figure||'';
   players[i]=p;
  });
  store.setItem(key,JSON.stringify({version:1,players}));return true;
 }catch{return false;}
}
// The shared game dialog supplies the heading, close control and focus trap.
function profileChoiceList(rows,current,onPick){
 const list=root.document.createElement('ul');list.className='local-profile-list';
 for(const {id,name} of rows){
  const item=root.document.createElement('li'),button=root.document.createElement('button');
  button.type='button';button.textContent=name;button.dataset.localProfile=id;
  if(id===current)button.setAttribute('aria-current','true');
  button.onclick=()=>onPick(id);
  item.append(button);list.append(item);
 }
 return list;
}
const settingsLink=lang=>'https://4m3projects.github.io'+(lang==='en'?'/en/projects/games/':'/infos/projekte/spiele/')+'#lokale-spieler';
const api={key,profilesKey,selfId,clean,decode,read,defaults,profiles,profileOptions,lineup,profileChoiceList,remember,settingsLink};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.FourM3LocalPlayers=api;
})(globalThis);
