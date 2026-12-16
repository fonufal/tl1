import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {doc,setDoc,updateDoc,Timestamp} from 'firebase/firestore';

const local=name=>{
 const value=process.env[name];
 if(!/^(127\.0\.0\.1|localhost):\d+$/.test(value||'')) throw Error('Local emulators required: '+name);
 return 'http://'+value;
};
const ah=local('FIREBASE_AUTH_EMULATOR_HOST'), fh=local('FIRESTORE_EMULATOR_HOST');
const project=process.env.GCLOUD_PROJECT||'demo-tl1-portal';
if(!/^demo-[a-z0-9-]+$/.test(project)) throw Error('Synthetic demo project required');
const tk=ah+'/identitytoolkit.googleapis.com/v1', key='?key=fake-key';
const root=fh+'/v1/projects/'+project+'/databases/(default)/documents';
const dname='projects/'+project+'/databases/(default)/documents/';
const term='2026.2', dt='2026-12-15', w=dt+'-start';
const cls='portalV2Classes/c1/', loc=cls+'locations/room';
const record=cls+'histories/alice/attendance/'+w, audit=cls+'attendanceAudit/alice/changes/'+w+'-1';
const log='portalV2Offers/'+term+'/fileAcl/pdf1';
const fsGrant='portalV2FileService/private',qrGrant='portalV2ServiceGrants/attendance';
const qa='tl1-attendance-service-v1',fa='tl1-private-files-service-v1',pa='tl1-public-drive-service-v1';
const publicGrant='portalV2ServiceGrants/publicDrive',activity=cls+'presentationActivities/a',submission=activity+'/submissions/t1';
const evidence=readFileSync(new URL('../live/firestore.candidate.rules',import.meta.url),'utf8');
const env=await initializeTestEnvironment({projectId:project,firestore:{rules:evidence}});
test.after(()=>env.cleanup());
async function seed(values,update=false){
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  for(const [path,data] of Object.entries(values)) await (update?updateDoc:setDoc)(doc(db,path),data);
 });
}
async function request(url,{body,token,method='POST',form=false}={}){
 const headers={};
 if(token)headers.Authorization='Bearer '+token;
 if(body!==undefined) headers['Content-Type']=form?'application/x-www-form-urlencoded':'application/json';
 return fetch(url,{method,headers,body:body===undefined?undefined:form?new URLSearchParams(body):JSON.stringify(body)});
}
async function json(response,expected=200){
 const body=await response.json();
 assert.equal(response.status,expected,body.error?.message);
 return body;
}
const status=async(response,expected)=>assert.equal((await response).status,expected);
async function bootstrap(uid){
 const email=uid+'@example.invalid';
 const password='synthetic-' + uid + '-not-a-secret-5843';
 await json(await request(tk+'/projects/'+project+'/accounts',{token:'owner',body:{localId:uid,email,password}}));
 await json(await request(tk+'/projects/'+project+'/accounts:update',{token:'owner',body:{localId:uid,customAttributes:JSON.stringify({tl1_machine:true})}}));
 const signed=await json(await request(tk+'/accounts:signInWithPassword'+key,{body:{email,password,returnSecureToken:true}}));
 const refreshed=await json(await request(ah+'/securetoken.googleapis.com/v1/token'+key,{form:true,body:{grant_type:'refresh_token',refresh_token:signed.refreshToken}}));
 assert.equal(refreshed.user_id,uid);
 const claims=JSON.parse(Buffer.from(refreshed.id_token.split('.')[1],'base64url'));
 assert.equal(claims.aud,project);assert.equal(claims.sub,uid);assert.equal(claims.tl1_machine,true);assert.equal(claims.email,email);
 assert.equal(claims.firebase.sign_in_provider,'password');
 return refreshed.id_token;
}
function value(v){
 if(typeof v==='string')return {stringValue:v};
 if(Number.isInteger(v))return {integerValue:String(v)};
 if(Array.isArray(v))return {arrayValue:{values:v.map(value)}};
 if(v&&typeof v==='object')return {mapValue:{fields:fields(v)}};
 throw Error('Unexpected fixture field');
}
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,value(v)]));
const create=(name,o,time)=>({update:{name:dname+name,fields:fields(o)},currentDocument:{exists:false},updateTransforms:[{fieldPath:time,setToServerValue:'REQUEST_TIME'}]});
const get=(token,path)=>request(root+'/'+path,{method:'GET',token});
const commit=(token,writes)=>request(root+':commit',{body:{writes},token});

test('ID tokens realmente emitidos pelo Auth Emulator passam pelo REST e respeitam separação e revogação',async()=>{
 await env.clearFirestore();
 const [qt,ft,pt]=await Promise.all([bootstrap(qa),bootstrap(fa),bootstrap(pa)]);
 const stops=Date.now();
 await seed({
  'portalV2Config/current':{enabled:true,activeTerm:term,classIds:['c1'],attendanceCandidate:true,attendanceAutoEnabled:true,presentationsEnabled:true,publicDrivePdfEnabled:true},
  [qrGrant]:{active:true,term,uid:qa,email:qa+'@example.invalid',classIds:['c1']},[fsGrant]:{active:true,term,uid:fa,email:fa+'@example.invalid',classIds:['c1']},
  'portalV2Classes/c1':{term,status:'active',rosterRevision:1},
  [cls+'members/alice']:{email:'alice@example.test'},[cls+'eligibleEmails/alice@example.test']:{active:true,uid:'alice'},
  ['portalV2Offers/'+term+'/emailAssignments/alice@example.test']:{active:true,classId:'c1'},
  [cls+'attendanceSchedule/'+w]:{date:dt,phase:'start',opensAt:Timestamp.fromMillis(stops-60000),closesAt:Timestamp.fromMillis(stops+120000),locationId:'room',cancelled:false,version:1},
  [loc]:{version:1},
  [publicGrant]:{active:true,term,uid:pa,email:pa+'@example.invalid',classIds:['c1']},
  [activity]:{published:true,kind:'delivery',format:'pdf',deadline:Timestamp.fromMillis(stops+120000)},
  [activity+'/claims/alice']:{topicId:'t1'},[activity+'/reservations/t1']:{status:'active'}
 });
 const paired=[
  create(record,{state:'present',date:dt,phase:'start',origin:'qr',version:1,auditId:w+'-1'},'updatedAt'),
  create(audit,{state:'present',previous:'unheld',reason:'Validação automática por janela e perímetro',windowId:w,uid:'alice',actor:'attendance-service',version:1,windowVersion:1,locationVersion:1},'at')
 ];
 const file=create(log,{fileId:'pdf1',term,binding:{kind:'slides',lessonId:'fixture',classes:['c1']},grants:{},createdAt:'fixture'},'updatedAt');
 const fakeFile='syntheticPDF0001';
 const publicReceipt=create(submission,{destination:'drive-public',format:'pdf',reference:'',submittedBy:'alice',fileId:fakeFile,link:'https://drive.google.com/file/d/'+fakeFile+'/view',sha256:'a'.repeat(64),size:616,version:'1',source:'drive-sha256'},'submittedAt');
 await status(get(pt,loc),403);
 await status(commit(pt,[file]),403);
 await status(commit(qt,[publicReceipt]),403);
 await status(commit(ft,[publicReceipt]),403);
 await status(commit(pt,[publicReceipt]),200);
 await status(commit(pt,[publicReceipt]),409);
 await status(get(qt,loc),200); await status(get(ft,loc),403);
 await status(commit(ft,paired),403); await status(commit(qt,[file]),403);
 await status(commit(qt,paired.slice(0,1)),403);
 assert.equal((await json(await commit(qt,paired))).writeResults.length,2);
 await status(commit(qt,paired),403);
 await status(commit(ft,[file]),200); await status(get(ft,log),200); await status(get(qt,log),403);
 await seed({[qrGrant]:{active:false},[fsGrant]:{active:false},[publicGrant]:{active:false}},true);
 await status(get(qt,loc),403); await status(get(ft,log),403);
 await seed({[activity+'/claims/alice']:{topicId:'t2'},[activity+'/reservations/t2']:{status:'active'}});
 const newReceipt={...publicReceipt,update:{...publicReceipt.update,name:dname+activity+'/submissions/t2'}};
 await status(commit(pt,[newReceipt]),403);
});
