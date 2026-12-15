import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const prefix=process.env.TL1_FIREBASE_DEPS??'';
const {initializeTestEnvironment,assertSucceeds,assertFails}=require(prefix+'@firebase/rules-unit-testing');
const {doc,getDoc,setDoc,writeBatch,serverTimestamp,Timestamp}=require(prefix+'firebase/firestore');
const base=readFileSync(new URL('../live/firestore.candidate.rules',import.meta.url),'utf8');
const overlay=readFileSync(new URL('./firestore-overlay.rules.txt',import.meta.url),'utf8');
const loc=base.indexOf('      // Frequência: configuração');
const end=base.indexOf('\n    }\n    match /portalV2Study',loc);
const alreadyIntegrated=base.includes('function attEnabled()');
if(!alreadyIntegrated) assert.ok(loc>=0&&end>loc,'Atualize a integração do fragmento ao mudar o arquivo base.');
const rules=alreadyIntegrated?base:base.slice(0,loc).replace("allow write: if portalAdmin() && module in ['quiz','presentations','attendance'];","allow write: if portalAdmin() && module in ['quiz','presentations'];")+overlay+base.slice(end);
const env=await initializeTestEnvironment({projectId:'demo-tl1-portal',firestore:{rules}});
test.after(()=>env.cleanup());
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
const admin=env.authenticatedContext('prof',claims('prof@fale.ufal.br')).firestore();
const a=env.authenticatedContext('alice',claims('alice@fale.ufal.br')).firestore();
const b=env.authenticatedContext('bob',claims('bob@fale.ufal.br')).firestore();
const w='2026-12-07-start';
const path='portalV2Classes/a/';
const res=path+'histories/alice/attendance/'+w;
const audit=v=>path+'attendanceAudit/alice/changes/'+w+'-'+v;
const win=path+'attendanceSchedule/'+w;
const location=path+'locations/teste';
const review=win+'/reviewRequests/alice';
const elapsed=Timestamp.fromMillis(Date.now()-300000);
const elapsedLater=Timestamp.fromMillis(Date.now()-120000);
const future=Timestamp.fromMillis(Date.now()+600000);
const futureLater=Timestamp.fromMillis(Date.now()+780000);
async function privateSeed() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c=>{
    const db=c.firestore();
    await Promise.all(Object.entries({
      'portalV2Config/current':{enabled:true,activeTerm:'2026.2',attendanceCandidate:true,classIds:['a','b']},
      'admins/prof':{active:true},
      'portalV2Classes/a':{label:'A',term:'2026.2',status:'active'},
      'portalV2Classes/b':{label:'B',term:'2026.2',status:'active'},
      'portalV2Offers/2026.2/emailAssignments/alice@fale.ufal.br':{classId:'a',active:true},
      'portalV2Offers/2026.2/emailAssignments/bob@fale.ufal.br':{classId:'b',active:true},
      [path+'members/alice']:{email:'alice@fale.ufal.br'},
      [path+'eligibleEmails/alice@fale.ufal.br']:{active:true,uid:'alice'},
      'portalV2Classes/b/members/bob':{email:'bob@fale.ufal.br'},
      'portalV2Classes/b/eligibleEmails/bob@fale.ufal.br':{active:true,uid:'bob'},
      [win]:{date:'2026-12-07',phase:'start',opensAt:elapsed,closesAt:elapsedLater,locationId:'teste',cancelled:false,version:1}
    }).map(([p,v])=>setDoc(doc(db,p),v)));
  });
}
function correction(db,state='present',version=1,previous='unheld') {
  const batch=writeBatch(db),id=w+'-'+version;
  batch.set(doc(db,res),{state,date:'2026-12-07',phase:'start',origin:'admin',version,auditId:id,updatedAt:serverTimestamp()});
  batch.set(doc(db,audit(version)),{state,reason:'Motivo fictício',previous,windowId:w,uid:'alice',actor:'prof',version,at:serverTimestamp()});
  return batch.commit();
}
test('Matrícula própria pode pedir conferência sem escrever presença; turma alheia não lê',async()=>{
  await privateSeed();
  await assertSucceeds(getDoc(doc(a,win)));
  await assertFails(getDoc(doc(b,win)));
  await assertFails(getDoc(doc(a,location)));
  await assertSucceeds(setDoc(doc(a,review),{reason:'Caso fictício',createdAt:serverTimestamp()}));
  await assertFails(setDoc(doc(a,review),{reason:'Duplicado',createdAt:serverTimestamp()}));
  await assertFails(correction(a));
  await assertFails(getDoc(doc(b,res)));
});
test('Correções autorizadas são atômicas e trilha anterior não pode ser alterada',async()=>{
  await privateSeed();
  await assertFails(setDoc(doc(admin,res),{state:'present',date:'2026-12-07',phase:'start',origin:'admin',version:1,auditId:w+'-1',updatedAt:serverTimestamp()}));
  await assertSucceeds(correction(admin));
  assert.equal((await assertSucceeds(getDoc(doc(a,res)))).data().state,'present');
  await assertFails(getDoc(doc(a,audit(1))));
  await assertFails(correction(admin,'present',2,'present'));
  await assertSucceeds(correction(admin,'absent',2,'present'));
  await assertFails(setDoc(doc(admin,audit(1)),{reason:'Reescrita'}));
});
test('Falta antes do encerramento e resultado cancelado são recusados',async()=>{
  await privateSeed();
  await env.withSecurityRulesDisabled(async c=>{
    await setDoc(doc(c.firestore(),win),{opensAt:future,closesAt:futureLater},{merge:true});
  });
  await assertFails(correction(admin,'absent'));
  await assertFails(setDoc(doc(a,review),{reason:'Antes da aula',createdAt:serverTimestamp()}));
  await env.withSecurityRulesDisabled(async c=>{
    await setDoc(doc(c.firestore(),win),{opensAt:elapsed,closesAt:elapsedLater,cancelled:true},{merge:true});
  });
  await assertFails(correction(admin,'present'));
});
test('Histórico arquivado pode conferir somente a janela de seu próprio recibo',async()=>{
 await privateSeed();
 await assertSucceeds(correction(admin,'absent'));
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  await setDoc(doc(db,path+'members/alice'),{historicalAccess:true},{merge:true});
  await setDoc(doc(db,'portalV2Classes/a'),{status:'archived'},{merge:true});
  await setDoc(doc(db,win),{cancelled:true},{merge:true});
  await setDoc(doc(db,path+'attendanceSchedule/2026-12-07-end'),{date:'2026-12-07',phase:'end',cancelled:false});
 });
 await assertSucceeds(getDoc(doc(a,res)));
 assert.equal((await assertSucceeds(getDoc(doc(a,win)))).data().cancelled,true);
 await assertFails(getDoc(doc(a,path+'attendanceSchedule/2026-12-07-end')));
 await assertFails(getDoc(doc(b,win)));
});
test('Cadastro de local restrito ao professor e versão monotônica',async()=>{
  await privateSeed();
  const safe={name:'Local fictício',latitude:0,longitude:0,accuracy:20,radius:50,version:1,updatedBy:'prof',updatedAt:serverTimestamp()};
  await assertFails(setDoc(doc(a,location),safe));
  await assertSucceeds(setDoc(doc(admin,location),safe));
  await assertFails(setDoc(doc(admin,location),safe));
  await assertSucceeds(setDoc(doc(admin,location),{...safe,version:2,updatedAt:serverTimestamp()}));
  await assertSucceeds(setDoc(doc(admin,win),{date:'2026-12-07',phase:'start',opensAt:future,closesAt:futureLater,locationId:'teste',cancelled:false,version:2,updatedBy:'prof',updatedAt:serverTimestamp()}));
});
