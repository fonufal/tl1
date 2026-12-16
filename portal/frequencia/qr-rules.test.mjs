import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const prefix=process.env.TL1_FIREBASE_DEPS??'';
const {initializeTestEnvironment,assertSucceeds,assertFails}=require(prefix+'@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp,Timestamp}=require(prefix+'firebase/firestore');
const rules=readFileSync(new URL('../live/firestore.candidate.rules',import.meta.url),'utf8');
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required');
const env=await initializeTestEnvironment({projectId:'demo-tl1-portal',firestore:{rules}});
test.after(()=>env.cleanup());
const uid='tl1-attendance-service-v1', term='2026.2', date='2026-12-15', w=date+'-start', email='alice@example.test';
const root='portalV2Classes/a/', r=root+'histories/alice/attendance/'+w, a=root+'attendanceAudit/alice/changes/'+w+'-1';
const win=root+'attendanceSchedule/'+w, loc=root+'locations/room', grant='portalV2ServiceGrants/attendance', cfg='portalV2Config/current';
const mclaims={tl1_machine:true,email:uid+'@example.invalid',firebase:{sign_in_provider:'password'}};
const gclaims=e=>({email:e,email_verified:true,firebase:{sign_in_provider:'google.com'}});
const svc=env.authenticatedContext(uid,mclaims).firestore();
const imp=env.authenticatedContext('ordinary-custom-user',mclaims).firestore();
const wrongProvider=env.authenticatedContext(uid,{...gclaims('machine@example.test'),tl1_attendance_service:true}).firestore();
const noClaim=env.authenticatedContext(uid,{firebase:{sign_in_provider:'custom'}}).firestore();
const files=env.authenticatedContext('tl1-private-files-service-v1',{tl1_machine:true,email:'tl1-private-files-service-v1@example.invalid',firebase:{sign_in_provider:'password'}}).firestore();
const pupil=env.authenticatedContext('alice',gclaims(email)).firestore();
const prof=env.authenticatedContext('prof',gclaims('prof@example.test')).firestore();
const result={state:'present',date,phase:'start',origin:'qr',version:1,auditId:w+'-1'};
const audit={state:'present',previous:'unheld',reason:'Validação automática por janela e perímetro',windowId:w,uid:'alice',actor:'attendance-service',version:1,windowVersion:1,locationVersion:1};
const start=()=>Timestamp.fromMillis(Date.now()-120000), end=()=>Timestamp.fromMillis(Date.now()+120000);
async function seed() {
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(), b=writeBatch(db);
  for(const [p,v] of Object.entries({
   [cfg]:{enabled:true,activeTerm:term,classIds:['a','b'],attendanceCandidate:true,attendanceAutoEnabled:true},
   [grant]:{active:true,term,classIds:['a'],uid,email:mclaims.email},
   'portalV2Classes/a':{term,status:'active'},'portalV2Classes/b':{term,status:'active'},
   [root+'members/alice']:{email},[root+'eligibleEmails/'+email]:{active:true,uid:'alice'},
   ['portalV2Offers/'+term+'/emailAssignments/'+email]:{active:true,classId:'a'},
   [win]:{date,phase:'start',opensAt:start(),closesAt:end(),version:1,locationId:'room',cancelled:false},
   [loc]:{version:1},'portalV2Classes/b/locations/room':{version:1},
   'admins/prof':{active:true},'admins/tl1-attendance-service-v1':{active:true},
   'settings/public':{synthetic:true},'classes/legacy':{synthetic:true}
  })) b.set(doc(db,p),v);
  await b.commit();
 });
}
const rec=(opts={})=>({...result,...opts,updatedAt:serverTimestamp()});
const change=(opts={})=>Object.fromEntries(Object.entries({...audit,...opts,at:serverTimestamp()}).filter(([,v])=>v!==undefined));
function pair(db, rOpts={}, aOpts={}, rp=r, ap=a) {
 const b=writeBatch(db);
 b.set(doc(db,rp),rec(rOpts));b.set(doc(db,ap),change(aOpts));return b.commit();
}
async function forgeFixture(path,data){
 await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),path),data));
}
test('Service: somente leitura pontual de local na turma autorizada; sem leitura de dados legados, recibos ou diário',async()=>{
 await seed();
 await assertSucceeds(getDoc(doc(svc,loc)));
 await assertFails(getDocs(collection(svc,root+'locations')));
 for(const path of [r,a,grant,cfg,win,'classes/legacy','portalV2Classes/b/locations/room',root+'eligibleEmails/'+email,'portalV2Offers/'+term+'/fileAcl/synthetic']) await assertFails(getDoc(doc(svc,path)));
 await assertFails(getDoc(doc(imp,loc)));
 await assertFails(getDoc(doc(wrongProvider,loc)));
 await assertFails(getDoc(doc(noClaim,loc)));
 await assertFails(getDoc(doc(env.authenticatedContext(uid,{...mclaims,email:'wrong@example.invalid'}).firestore(),loc)));
 await assertFails(getDoc(doc(env.authenticatedContext(uid,{...mclaims,firebase:{sign_in_provider:'custom'}}).firestore(),loc)));
 await assertFails(getDoc(doc(files,loc)));
 await assertFails(setDoc(doc(svc,grant),{active:true,term,classIds:['a','b']}));
});
test('Par atômico: solteiros, estudante, UID/provedor incorretos, campos e versões indevidos negados',async()=>{
 await seed();
 await assertFails(setDoc(doc(svc,r),rec()));
 await assertFails(setDoc(doc(svc,a),change()));
 for(const ctx of [pupil,imp,wrongProvider,noClaim,files]) await assertFails(pair(ctx));
 await assertFails(pair(svc,{latitude:0}));
 await assertFails(pair(svc,{}, {longitude:0}));
 await assertFails(pair(svc,{}, {uid:'other'}));
 await assertFails(pair(svc,{}, {locationVersion:2}));
 await assertFails(pair(svc,{origin:'admin'}));
 await assertSucceeds(pair(svc));
 assert.equal((await assertSucceeds(getDoc(doc(pupil,r)))).data().origin,'qr');
 assert.equal((await assertSucceeds(getDoc(doc(prof,a)))).data().actor,'attendance-service');
});
test('Duplicação concorrente não duplica auditoria; serviço não atualiza nem apaga; docente corrige com nova trilha',async()=>{
 await seed();
 const results=await Promise.allSettled([pair(svc),pair(svc)]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 await assertFails(pair(svc));
 await assertFails(updateDoc(doc(svc,r),{state:'absent'}));await assertFails(deleteDoc(doc(svc,r)));
 await assertFails(updateDoc(doc(svc,a),{reason:'novo'}));await assertFails(deleteDoc(doc(svc,a)));
 await forgeFixture(win,{opensAt:Timestamp.fromMillis(Date.now()-600000),closesAt:start()});
 await assertSucceeds(pair(prof,{origin:'admin',state:'absent',version:2,auditId:w+'-2'},{state:'absent',previous:'present',actor:'prof',reason:'Conferência sintética',version:2,windowVersion:undefined,locationVersion:undefined},r,a.replace(/-1$/,'-2')));
});
test('Janela, vínculo, versão, escopo e revogação são avaliados no commit',async()=>{
 await seed();await forgeFixture(win,{opensAt:Timestamp.fromMillis(Date.now()-600000),closesAt:start()});await assertFails(pair(svc));
 await seed();await forgeFixture(win,{cancelled:true});await assertFails(pair(svc));
 await seed();await forgeFixture(win,{version:2});await assertFails(pair(svc));
 await seed();await forgeFixture(root+'eligibleEmails/'+email,{active:false});await assertFails(pair(svc));
 await seed();await forgeFixture('portalV2Offers/'+term+'/emailAssignments/'+email,{active:false});await assertFails(pair(svc));
 await seed();await forgeFixture(grant,{active:false});await assertFails(pair(svc));await assertFails(getDoc(doc(svc,loc)));
 await seed();await forgeFixture(cfg,{attendanceAutoEnabled:false});await assertFails(pair(svc));await assertFails(getDoc(doc(svc,loc)));
 await seed();await forgeFixture(grant,{classIds:['b']});await assertFails(pair(svc));
 await seed();await forgeFixture(cfg,{enabled:false});await assertFails(pair(svc));
});
