/* Shared on this origin. Never store preferences, credentials or media here. */
(function(root){
'use strict';
const maxBytes=8*1024*1024;
const format='4m3-game-saves';
const bytes=value=>new Blob([JSON.stringify(value)]).size;
const namespace=/^[a-z0-9][a-z0-9-]{0,47}$/;
const recordId=/^[a-z0-9-]{1,96}$/;
// Standalone HTML files must never join the website's storage namespace.
const database=root.document?.documentElement.hasAttribute('data-offline')?'4m3-offline-game-saves':format;
let opening;
function open(){
 if(!opening)opening=new Promise((resolve,reject)=>{
  const req=indexedDB.open(database,1);
  req.onupgradeneeded=()=>{
   const store=req.result.createObjectStore('games',{keyPath:['project','game','id']});
   store.createIndex('project','project');
   store.createIndex('game',['project','game']);
  };
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result;
   db.onversionchange=()=>{db.close();opening=null;};
   resolve(db);
  };
 }).catch(error=>{opening=null;throw error;});
 return opening;
}
async function run(mode,work){
 const db=await open();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('games',mode);
  const request=work(tx.objectStore('games'));
  tx.oncomplete=()=>resolve(request?.result);
  tx.onabort=()=>reject(tx.error||new Error('Transaction aborted'));
 });
}
const key=r=>[r.project,r.game,r.id];
const ordered=rows=>rows.sort((a,b)=>b.updated-a.updated||b.id.localeCompare(a.id));
function write(record,{trim=false}={}){
 return run('readwrite',store=>{
  const req=store.get(key(record));
  req.onsuccess=()=>{
   if(Number.isInteger(record.revision)&&req.result?.revision>record.revision)return;
   store.put({...record,pinned:req.result?.pinned??record.pinned??false});
   if(!trim||!record.finished)return;
   const query=store.index('game').getAll([record.project,record.game]);
   query.onsuccess=()=>{
    for(const entry of ordered(query.result.filter(r=>r.finished&&!r.pinned)).slice(20)){
     if(entry.id!==record.id)store.delete(key(entry));
    }
   };
  };
 });
}
function pin(record,value){
 return run('readwrite',store=>{
  const req=store.get(key(record));
  req.onsuccess=()=>{if(req.result)store.put({...req.result,pinned:value});};
 });
}
const read=(project,game,id)=>run('readonly',store=>store.get([project,game,id]));
const list=project=>run('readonly',store=>project?store.index('project').getAll(project):store.getAll()).then(ordered);
const listGame=(project,game)=>run('readonly',store=>store.index('game').getAll([project,game])).then(ordered);
const remove=record=>run('readwrite',store=>store.delete(key(record)));
const archive=records=>({format,version:1,records});
function prepareImport(file,adapters){
 if(file?.format!==format||file.version!==1||!Array.isArray(file.records)||!file.records.length||file.records.length>2000)throw new Error('Unsupported backup');
 return file.records.map(r=>{
  if(!r||typeof r.project!=='string'||typeof r.game!=='string'||!namespace.test(r.project)||!namespace.test(r.game)||typeof r.id!=='string'||!recordId.test(r.id)||
     !Number.isSafeInteger(r.updated)||r.updated<0||r.updated>8.64e15||typeof r.pinned!=='boolean')throw new Error('Invalid entry');
  const validate=adapters.get(r.project+'/'+r.game);
  const data=validate?.(r.data);
  if(!data)throw new Error('Unsupported save');
  return {project:r.project,game:r.game,id:randomId(),updated:r.updated,pinned:r.pinned,finished:data.finished,revision:data.revision,data:data.snapshot};
 });
}
function randomId(){return Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(36)).join('-');}
const importRows=rows=>run('readwrite',store=>{for(const r of rows)store.add(r);});
// Both games use the same presentation and supply only their adapter and entry point.
async function resumeDialog({adapter,t,open,resume,online=[],stillOpen}){
 const el=(tag,text,className)=>{
  const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node;
 };
 const info=el('p',t('Hier findest du die Spielstände dieses Spiels auf diesem Gerät.'));
 const status=el('p',t('Spielstände werden geladen …'));status.setAttribute('role','status');
 const entries=el('ul',null,'resume-save-list');entries.hidden=true;
 const onlineActions=el('div',null,'actions');
 for(const {label,action} of online){
  const button=el('button',label);button.type='button';button.onclick=action;onlineActions.append(button);
 }
 open(t('Spielstand fortsetzen'),info,onlineActions,status,entries);
 const current=()=>status.isConnected&&stillOpen();
 try{
  const rows=await listGame(adapter.project,adapter.game);
  if(!current())return;
  const date=new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'short',timeStyle:'short'});
  rows.sort((a,b)=>Number(!!a.finished)-Number(!!b.finished));
  for(const record of rows){
   const item=el('li',null,'save-entry resume-save-entry'),details=el('div');
   try{details.append(el('strong',adapter.describe(record.data,t)));}catch{details.append(el('strong',t(adapter.name)));}
   const updated=Number.isFinite(record.updated)&&Math.abs(record.updated)<=8.64e15?' · '+date.format(record.updated):'';
   details.append(el('small',t(record.finished?'Abgeschlossen':'Laufend')+updated));
   const button=el('button',t(record.finished?'Ansehen':'Fortsetzen'));button.type='button';
   button.onclick=async()=>{
    if(entries.dataset.busy)return;
    entries.dataset.busy='1';button.disabled=true;
    try{
     const fresh=await read(adapter.project,adapter.game,record.id);
     if(!current())return;
     const checked=adapter.validate(fresh?.data);
     if(!checked||!resume(fresh,checked))throw new Error('Unavailable save');
    }catch{if(current())status.textContent=t('Dieser Spielstand ist nicht mehr verfügbar.');}
    finally{delete entries.dataset.busy;button.disabled=false;}
   };
   item.append(details,button);entries.append(item);
  }
  entries.hidden=!rows.length;
  status.textContent=rows.length?'':t('Hier sind noch keine Partien gespeichert.');
 }catch{if(current())status.textContent=t('Der Browser konnte nicht auf die Spielstände zugreifen.');}
}
const api={maxBytes,bytes,read,list,listGame,write,pin,remove,archive,prepareImport,importRows,randomId,resumeDialog};
if(typeof module!=='undefined')module.exports=api;else root.FourM3Saves=api;
})(globalThis);
