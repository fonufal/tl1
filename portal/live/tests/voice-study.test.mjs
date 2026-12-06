import test from 'node:test';
import assert from 'node:assert/strict';
import {flushQueue,legacySessions,practiceSession,queue,isVoicePilotPath,voiceStorageKey} from '../voice-study.mjs';

const concepts=new Map([['signo','u1'],['sistema','u1']]);
function memory(){
 const data=new Map();
 return {get length(){return data.size},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,
  setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
const newRow=(id='stable')=>practiceSession({unit:'u1',concept:'signo',rating:'consegui'},concepts,id,123);
test('migrates only known legacy self-ratings with stable IDs and no invented dates',()=>{
 const legacy={sessions:5,units:{u1:5},recent:['sistema'],ratings:{signo:'rever',sistema:'parcial',missing:'consegui'}};
 const rows=legacySessions(legacy,concepts);
 assert.deepEqual(rows,[
  {id:'legacy-signo-review',unit:'u1',concept:'signo',rating:'review',origin:'local-legacy'},
  {id:'legacy-sistema-partial',unit:'u1',concept:'sistema',rating:'partial',origin:'local-legacy'}
 ]);
 assert.deepEqual(legacySessions(legacy,concepts),rows);
 assert.equal(legacy.sessions,5);
});
test('new assessment sends allowlisted fields only, with recorded date',()=>{
 const row=practiceSession({unit:'u1',concept:'signo',rating:'consegui',audio:'never',transcript:'never'},concepts,'id',123);
 assert.deepEqual(row,{id:'study-id',unit:'u1',concept:'signo',rating:'secure',origin:'portal-study',practicedAt:123});
 assert.equal(practiceSession({unit:'u2',concept:'signo',rating:'consegui'},concepts,'id',123),null);
 assert.equal(practiceSession({unit:'u1',concept:'signo',rating:'rever'},concepts,'invalid/id',123),null);
});
test('pending queue separates accounts and preserves distinct event IDs across reentry',()=>{
 const store=memory(),a=queue(store,'uid-A',concepts), b=queue(store,'uid-B',concepts);
 a.save({...newRow(),notes:'never'});a.save(newRow('other-device'));a.save(newRow());
 assert.deepEqual(b.rows(),[]);
 assert.equal(queue(store,'uid-A',concepts).rows().length,2);
 assert.ok(a.rows().every(row=>!('notes' in row)));
});
test('offline failure or lost confirmation keeps exactly the same event for retry',async()=>{
 const a=queue(memory(),'uid-A',concepts);a.save(newRow());
 assert.equal(await flushQueue(a,()=>true,async()=>false),0);
 await assert.rejects(flushQueue(a,()=>true,async()=>{throw Error('offline')}));
 assert.deepEqual(a.rows(),[newRow()]);
 assert.equal(await flushQueue(a,()=>true,async row=>row.id==='study-stable'),1);
 assert.deepEqual(a.rows(),[]);
});
test('sign-out/account switch stops uploads and prevents stale confirmation altering queue',async()=>{
 const a=queue(memory(),'uid-A',concepts);a.save(newRow());a.save(newRow('second'));
 let current=true,calls=0;
 assert.equal(await flushQueue(a,()=>current,async()=>{calls++;current=false;return true}),0);
 assert.equal(calls,1);assert.equal(a.rows().length,2);
 assert.equal(await flushQueue(a,()=>false,async()=>{throw Error('must not upload')}),0);
});

test('pilot namespace requires the exact reserved path component',()=>{
 for(const url of ['/_piloto-tl1/voz-alta-preview.html','/tl1/_piloto-tl1/voz-alta-preview.html'])assert.equal(isVoicePilotPath(url),true);
 for(const url of ['/tl1/voz-alta-preview.html','/tl1/prefix_piloto-tl1/voz-alta-preview.html','/tl1/_piloto-tl1-old/voice.html','/normal?preview=/_piloto-tl1'])assert.equal(isVoicePilotPath(new URL(url,'https://fixture.test').pathname),false);
 assert.equal(voiceStorageKey('tl1-voice-consent-v2:','production'),'tl1-voice-consent-v2:');
 assert.equal(voiceStorageKey('tl1-voice-consent-v2:','pilot'),'tl1-pilot:tl1-voice-consent-v2:');
});
test('same UID and stable ID can have independently pending normal and pilot sessions',async()=>{
 const storage=memory(),a=queue(storage,'uid-A',concepts),b=queue(storage,'uid-A',concepts,'pilot');
 a.save(newRow());
 assert.deepEqual(b.rows(),[]);
 b.save({...newRow(),rating:'review'});
 await flushQueue(b,()=>true,async value=>value.rating==='review');
 assert.deepEqual(a.rows(),[newRow()]);
 assert.deepEqual(b.rows(),[]);
});
