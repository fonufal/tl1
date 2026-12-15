import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=readFileSync(new URL('./service/Code.gs',import.meta.url),'utf8');
const projectId='demo-tl1-portal',uid='tl1-attendance-service-v1';
function fixture({change={},user=uid,configured=true,code=200}={}) {
 const claims={sub:uid,aud:projectId,iss:'https://securetoken.google.com/'+projectId,exp:Date.now()/1000+3600,firebase:{sign_in_provider:'custom'},tl1_attendance_service:true,...change};
 const token='x.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.x';let calls=0;
 const env={URL,PropertiesService:{getScriptProperties:()=>({getProperty:name=>{
   assert.equal(name,'TL1_ATTENDANCE_FIREBASE_REFRESH_TOKEN');return configured?'sintetico':null;
 }})},UrlFetchApp:{fetch:(url,options)=>{
   calls++;
   assert.match(url,/^https:\/\/securetoken.googleapis.com\/v1\/token\?key=/);
   assert.equal(options.payload.grant_type,'refresh_token');assert.equal(options.payload.refresh_token,'sintetico');assert.equal(options.followRedirects,false);
   return {getResponseCode:()=>code,getContentText:()=>JSON.stringify({user_id:user,project_id:'1234567890',id_token:token})};
 }},Utilities:{base64DecodeWebSafe:s=>Buffer.from(s,'base64url'),newBlob:b=>({getDataAsString:()=>b.toString()})}};
 return {token,calls:()=>calls,issue:()=>runInNewContext(src+'\nauthService_({projectId:"'+projectId+'",apiKey:"test"});',env)};
}
test('Renovação troca somente a credencial Firebase privada e aceita número de projeto na resposta quando o JWT confirma o projeto',()=>{
 const f=fixture();assert.equal(f.issue(),f.token);assert.equal(f.calls(),1);
});
test('Renovação fecha sem credencial e recusa UID, público, emissor, provedor, claim, validade ou resposta indevida',()=>{
 const absent=fixture({configured:false});assert.throws(absent.issue);assert.equal(absent.calls(),0);
 for(const f of [fixture({user:'wrong'}),fixture({code:403}),fixture({change:{aud:'other'}}),fixture({change:{iss:'other'}}),fixture({change:{sub:'wrong'}}),fixture({change:{firebase:{sign_in_provider:'google.com'}}}),fixture({change:{tl1_attendance_service:false}}),fixture({change:{exp:1}})]) assert.throws(f.issue);
});
