const test=require('node:test');
const assert=require('node:assert/strict');
const I=require('./game4m3-invite.js');
const session={gameId:'1234567890',joinKey:'a'.repeat(64),token:'b'.repeat(64)};
const roomKey='c'.repeat(43);
const codec=I.create({prefix:'demo-online',rules:v=>v&&typeof v==='object'&&Number.isInteger(v.count)&&v.count>=2?{count:v.count}:null});

test('one link format: game id, join key, room key and checked rules in the fragment only',()=>{
 const link=codec.link(session,roomKey,{count:3,extra:'dropped'},'https://games.invalid/demo.html?lang=en');
 const url=new URL(link);
 assert.equal(url.search,'?lang=en');
 assert.ok(codec.has(url.hash));
 assert.deepEqual(codec.parse(url.hash),{gameId:session.gameId,joinKey:session.joinKey,roomKey,rules:{count:3}});
 assert.ok(!link.includes(session.token));
});
test('broken, foreign or invalid invitations are refused',()=>{
 const url=new URL(codec.link(session,roomKey,{count:2},'https://games.invalid/demo.html'));
 assert.equal(codec.parse(url.hash+'!'),null);
 assert.equal(codec.parse(url.hash.replace('demo-online','other')),null);
 assert.equal(I.create({prefix:'other',rules:v=>v}).parse(url.hash),null);
 assert.throws(()=>codec.link(session,'short',{count:2},'https://games.invalid/'));
 assert.throws(()=>codec.link(session,roomKey,{count:1},'https://games.invalid/'));
 assert.equal(codec.parse('#demo-online='+Buffer.from(JSON.stringify([1,session.gameId,session.joinKey,roomKey,{count:1}])).toString('base64url')),null);
});
test('scan accepts only the given game pages',()=>{
 const link=codec.link(session,roomKey,{count:2},'https://games.invalid/demo.html');
 assert.deepEqual(codec.scan(link,['https://games.invalid/demo.html']),codec.parse(new URL(link).hash));
 assert.equal(codec.scan(link,['https://games.invalid/other.html']),null);
 assert.equal(codec.scan(link.replace('https://','https://user@'),['https://games.invalid/demo.html']),null);
});
test('privacy notice has one address per language',()=>{
 assert.match(I.privacyUrl('de'),/datenschutz-game4m3\/$/);
 assert.match(I.privacyUrl('en'),/game4m3-privacy\/$/);
});
