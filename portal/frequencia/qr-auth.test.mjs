import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=readFileSync(new URL('./service/Code.gs',import.meta.url),'utf8');
const projectId='demo-tl1-portal',uid='tl1-attendance-service-v1';
function fixture({change={},user=uid,configured=true,code=200,rotated=null,locked=false}={}) {
 const claims={sub:uid,aud:projectId,iss:'https://securetoken.google.com/'+projectId,exp:Date.now()/1000+3600,firebase:{sign_in_provider:'password'},tl1_machine:true,email:uid+'@example.invalid',...change};
 const token='x.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.x';let calls=0,sets=0,releases=0,stored=configured?'sintetico':null;
 const env={URL,PropertiesService:{getScriptProperties:()=>({getProperty:name=>{
   assert.equal(name,'TL1_ATTENDANCE_FIREBASE_REFRESH_TOKEN');return stored;
 },setProperty:(name,v)=>{assert.equal(name,'TL1_ATTENDANCE_FIREBASE_REFRESH_TOKEN');stored=v;sets++}})},LockService:{getScriptLock:()=>({tryLock:()=>!locked,releaseLock:()=>releases++})},UrlFetchApp:{fetch:(url,options)=>{
   calls++;
   assert.match(url,/^https:\/\/securetoken.googleapis.com\/v1\/token\?key=/);
   assert.equal(options.payload.grant_type,'refresh_token');assert.equal(options.payload.refresh_token,'sintetico');assert.equal(options.followRedirects,false);
   return {getResponseCode:()=>code,getContentText:()=>JSON.stringify({user_id:user,project_id:'1234567890',id_token:token,refresh_token:rotated})};
 }},Utilities:{base64DecodeWebSafe:s=>Buffer.from(s,'base64url'),newBlob:b=>({getDataAsString:()=>b.toString()})}};
 return {token,calls:()=>calls,sets:()=>sets,releases:()=>releases,issue:()=>runInNewContext(src+'\nauthService_({projectId:"'+projectId+'",apiKey:"test"});',env)};
}
test('Renovação troca somente a credencial Firebase privada e aceita número de projeto na resposta quando o JWT confirma o projeto',()=>{
 const f=fixture();assert.equal(f.issue(),f.token);assert.equal(f.calls(),1);
});
test('Renovação fecha sem credencial e recusa UID, público, emissor, provedor, claim, validade ou resposta indevida',()=>{
 const absent=fixture({configured:false});assert.throws(absent.issue);assert.equal(absent.calls(),0);
 for(const f of [fixture({user:'wrong'}),fixture({code:403}),fixture({change:{aud:'other'}}),fixture({change:{iss:'other'}}),fixture({change:{sub:'wrong'}}),fixture({change:{firebase:{sign_in_provider:'google.com'}}}),fixture({change:{tl1_machine:false}}),fixture({change:{email:'falso@example.invalid'}}),fixture({change:{firebase:{sign_in_provider:'custom'}}}),fixture({change:{exp:1}})]) assert.throws(f.issue);
});

test('Rotação grava apenas credencial validada e libera lock em erro',()=>{const f=fixture({rotated:'new-refresh-fixture'});assert.equal(f.issue(),f.token);assert.equal(f.sets(),1);assert.equal(f.releases(),1);const invalid=fixture({rotated:'new-refresh-fixture',change:{email:'wrong@example.invalid'}});assert.throws(invalid.issue);assert.equal(invalid.sets(),0);assert.equal(invalid.releases(),1);const busy=fixture({locked:true});assert.throws(busy.issue);assert.equal(busy.calls(),0)});
