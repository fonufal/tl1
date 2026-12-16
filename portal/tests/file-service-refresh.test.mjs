import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../arquivos/Acl.gs',import.meta.url),'utf8');
const uid='tl1-private-files-service-v1',project='demo-tl1-portal',initial='synthetic-original-refresh',next='synthetic-rotated-refresh';
function fixture({claim={},busy=false,stale=false}={}){
 const c={projectId:project,apiKey:'fixture',aclWorkerUid:uid,aclWorkerEnabled:true};
 const base={sub:uid,aud:project,iss:'https://securetoken.google.com/'+project,email:uid+'@example.invalid',tl1_machine:true,firebase:{sign_in_provider:'password'},exp:Date.now()/1000+3600};
 const token='e30.'+Buffer.from(JSON.stringify({...base,...claim})).toString('base64url')+'.fixture';
 let stored=initial,sets=0,fetches=0,releases=0;const cache=new Map();
 const LockService={getScriptLock:()=>({tryLock:()=>!busy,releaseLock:()=>{releases++}})};
 const props={getProperty:k=>{assert.equal(k,'TL1_ACL_FIREBASE_REFRESH_TOKEN');return stored},setProperty:(k,v)=>{assert.equal(k,'TL1_ACL_FIREBASE_REFRESH_TOKEN');sets++;stored=v}};
 const env={c,LockService,key_:s=>s,PropertiesService:{getScriptProperties:()=>props},
 CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v)})},
 Utilities:{base64DecodeWebSafe:s=>Buffer.from(s,'base64url'),newBlob:b=>({getDataAsString:()=>b.toString()})},
 UrlFetchApp:{fetch:(u,{payload})=>{fetches++;assert.equal(payload.refresh_token,initial);if(stale)stored='some-other-writer';return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({user_id:uid,id_token:token,refresh_token:next})}}}};
 return {token,read:()=>stored,run:()=>runInNewContext(source+'\naclToken_(c);',env),counts:()=>({sets,fetches,releases})};
}
test('diário: troca privada serializada, chave de cache segue a sessão rotacionada',()=>{const f=fixture();assert.equal(f.run(),f.token);assert.equal(f.run(),f.token);assert.equal(f.read(),next);assert.deepEqual(f.counts(),{sets:1,fetches:1,releases:2})});
test('diário: token de papel errado, disputa ou lock ocupado não sobrescrevem a credencial',()=>{for(const [options,expected] of [[{claim:{email:'wrong@example.invalid'}},{sets:0,fetches:1,releases:1}],[{stale:true},{sets:0,fetches:1,releases:1}],[{busy:true},{sets:0,fetches:0,releases:0}]]){const f=fixture(options);assert.throws(f.run);assert.deepEqual(f.counts(),expected)}});
