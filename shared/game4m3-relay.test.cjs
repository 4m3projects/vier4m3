const test=require('node:test');
const assert=require('node:assert/strict');
const {createClient,sessionKey,backoff}=require('./game4m3-relay');
const gameId='1234567890', token='a'.repeat(64),joinKey='b'.repeat(64);
const status={gameId,ready:true,joined:2,expiresAt:1700000000};
function fixture(handler){
 const d=new Map(),storage={getItem:k=>d.get(k)||null,setItem:(k,v)=>d.set(k,v),removeItem:k=>d.delete(k)};
 const requests=[];
 const next=()=>createClient({storageKey:'one',storage,fetchImpl:async(url,opts)=>{
  const body=JSON.parse(opts.body);
  requests.push(body);
  assert.equal(url,'https://api.game4m3.net/');assert.equal(opts.credentials,'omit');
  assert.equal(opts.redirect,'error');
  if(!['create','join'].includes(body.action))assert.equal(opts.headers['X-Game4M3-Token'],token);
  return new Response(JSON.stringify(await handler(body)),{status:200});
 }});
 return {next,requests,storage};
}
test('no automatic requests; shared session names and backoff',()=>{
 const {next,requests}=fixture(()=>null);next();
 assert.equal(requests.length,0);
 assert.equal(sessionKey('chess',2),'4m3-game4m3-chess-v1-2');
 assert.equal(sessionKey('vier'),'4m3-game4m3-vier-v1');
 assert.equal(backoff(0,null),3000);assert.equal(backoff(20000,null),30000);
 assert.equal(backoff(3000,{retryAfter:9}),9000);
});
test('outgoing payload and state survive reload; retry uses same sequence and body',async()=>{
 let sends=0;
 const {next,requests}=fixture(req=>{
  if(req.action==='create')return {...status,token,joinKey,playerId:1};
  if(req.action==='send'){
   if(++sends===1)throw Error('response lost');
   return {messageId:1,duplicate:true};
  }
 });
 let c=next();await c.create(2,{step:0});c.queue('code',{step:1});
 await assert.rejects(c.sendPending(),e=>e.code==='network_error');
 c=next();
 assert.equal(c.getSession().gameState.step,1);assert.equal(c.getSession().pending.clientSeq,1);
 await c.sendPending();assert.equal(c.getSession().pending,null);
 assert.deepEqual(requests[1],requests[2]);assert.equal(c.getSession().clientSeq,2);
});
test('persist applied position before ack; no duplicate apply after reload',async()=>{
 let ack=false;
 const {next,requests}=fixture(req=>{
  if(req.action==='join')return {...status,token,playerId:2};
  if(req.action==='poll')return {...status,playerId:2,nextClientSeq:1,messages:ack?[]:[{id:1,from:1,data:'code'}]};
  if(req.action==='ack'){ack=true;assert.equal(req.through,1);return {through:1};}
 });
 let c=next();await c.join(gameId,joinKey,{step:0});const p=await c.poll();
 c.accept(p.messages[0].id,{step:1});c=next();
 assert.deepEqual((await c.poll()).messages,[]);assert.equal(c.getSession().gameState.step,1);await c.ackReceived();await c.ackReceived();
 assert.equal(requests.filter(r=>r.action==='ack').length,1);
});
test('create and join failures do not retry or expose credentials',async()=>{
 const {next,requests}=fixture(()=>{throw Error('lost');});
 const c=next();await assert.rejects(c.create(2),e=>e.code==='network_error');
 assert.equal(requests.length,1);assert.equal(c.getSession(),null);
});
test('a failed receive checkpoint sends no ACK; reload redelivers once',async()=>{
 let ack=false;
 const {next,requests,storage}=fixture(req=>{
  if(req.action==='join')return {...status,token,playerId:2};
  if(req.action==='poll')return {...status,playerId:2,nextClientSeq:1,messages:ack?[]:[{id:7,from:1,data:'valid-turn'}]};
  if(req.action==='ack'){assert.equal(req.through,7);ack=true;return {through:7};}
 });
 let c=next();await c.join(gameId,joinKey,{step:0});
 assert.equal((await c.poll()).messages.length,1);
 const set=storage.setItem;
 storage.setItem=()=>{throw Error('quota');};
 assert.throws(()=>c.accept(7,{step:1}),e=>e.code==='local_storage_unavailable');
 await c.ackReceived();
 assert.equal(requests.filter(r=>r.action==='ack').length,0);
 assert.equal(c.getSession().gameState.step,0);
 storage.setItem=set;c=next();
 const poll=await c.poll();
 assert.equal(poll.messages.length,1);
 c.accept(poll.messages[0].id,{step:1});c=next();
 assert.equal(c.getSession().gameState.step,1);
 assert.deepEqual((await c.poll()).messages,[]);
 await c.ackReceived();await c.ackReceived();
 assert.equal(requests.filter(r=>r.action==='ack').length,1);
});
test('v2 host can start with the actual joined count after a new arrival; v1 remains strict',async()=>{
 for(const modern of [false,true]){
  const watchKey='c'.repeat(64);
  const {next,requests}=fixture(req=>{
   if(req.action==='create')return {...status,ready:false,players:4,joined:2,token,joinKey,playerId:1,...(modern?{watchKey}:{})};
   if(req.action==='start')return {...status,players:3,joined:3,playerId:1};
  });
  const a=next();await a.create(4);const b=next();
  assert.equal(b.getSession().watchKey,modern?watchKey:undefined);
  if(modern){assert.equal((await b.startWithJoined(2)).joined,3);assert.equal(b.getSession().ready,true);}
  else await assert.rejects(b.startWithJoined(2),e=>e.code==='invalid_response');
  assert.equal(requests[1].joined,2);
  assert.equal(Object.hasOwn(requests[1],'watchKey'),false);
 }
});
