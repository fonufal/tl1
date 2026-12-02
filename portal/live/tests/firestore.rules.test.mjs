// Executar APENAS com emulador. Não usa credenciais de produção.
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,getDocs,collection,serverTimestamp,Timestamp,updateDoc,writeBatch} from 'firebase/firestore';
import assert from 'node:assert/strict';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Emulador obrigatório.');
const env=await initializeTestEnvironment({projectId:'demo-tl1-portal',firestore:{rules:readFileSync(new URL('../firestore.candidate.rules',import.meta.url),'utf8')}});
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
const dbA=env.authenticatedContext('a',claims('a@fale.ufal.br')).firestore(),dbB=env.authenticatedContext('b',claims('b@fale.ufal.br')).firestore(),dbAdmin=env.authenticatedContext('admin',claims('admin@fale.ufal.br')).firestore(),anon=env.unauthenticatedContext().firestore();
const cls=(db,id,...p)=>doc(db,'portalV2Classes',id,...p);
const live=(db,id='c1')=>cls(db,id,'quizLive','current');
const ans=(db,uid,step='s001')=>cls(db,'c1','quizRuns','r1','rounds',step,'answers',uid);
const payload=()=>({choice:0,confidence:'mid',submittedAt:serverTimestamp()});
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),batch=writeBatch(db),add=(ref,data)=>batch.set(ref,data);
  add(doc(db,'admins','admin'),{active:true});
  add(doc(db,'portalV2Config','current'),{enabled:true,classIds:['c1','c2']});
  for(const [id,uid,email] of [['c1','a','a@fale.ufal.br'],['c2','b','b@fale.ufal.br']]){
   add(cls(db,id),{label:id,term:'2026.2'});
   add(cls(db,id,'eligibleEmails',email),{name:uid,active:true,uid});
   add(cls(db,id,'members',uid),{name:uid,email,boundAt:Timestamp.now()});
  }
  add(live(db),{runId:'r1',phase:'question',stepId:'s001',options:['A','B'],openedAt:Timestamp.fromMillis(Date.now()-1000),seconds:600});
  add(cls(db,'c1','quizRuns','r1'),{items:[{correct:0}]});
  add(cls(db,'c1','quizRuns','r1','participants','a'),{joinedAt:Timestamp.now()});
  add(cls(db,'c1','histories','a','quiz','r1'),{summary:{correct:1},detailsReleased:false});
  add(cls(db,'c1','histories','a','quiz','r1','released','current'),{details:['private']});
  await batch.commit();
 });
 await assertFails(getDoc(live(anon)));
 await assertSucceeds(getDoc(live(dbA)));
 await assertFails(getDoc(live(dbB)));
 await assertFails(getDocs(collection(dbA,'portalV2Classes','c1','eligibleEmails')));
 await assertFails(getDoc(cls(dbA,'c1','quizRuns','r1')));
 await assertFails(setDoc(ans(dbB,'b'),payload()));
 await assertFails(setDoc(ans(dbA,'b'),payload()));
 await assertFails(setDoc(ans(dbA,'a','wrong'),payload()));
 await assertFails(setDoc(ans(dbA,'a'),{...payload(),choice:2}));
 await assertSucceeds(setDoc(ans(dbA,'a'),payload()));
 await assertFails(setDoc(ans(dbA,'a'),payload()));
 await assertFails(getDoc(ans(dbB,'a')));
 await assertFails(getDocs(collection(dbA,'portalV2Classes','c1','quizRuns','r1','rounds','s001','answers')));
 await assertSucceeds(getDoc(cls(dbA,'c1','histories','a','quiz','r1')));
 await assertFails(getDoc(cls(dbB,'c1','histories','a','quiz','r1')));
 await assertFails(getDoc(cls(dbA,'c1','histories','a','quiz','r1','released','current')));
 await assertSucceeds(updateDoc(cls(dbAdmin,'c1','histories','a','quiz','r1'),{detailsReleased:true}));
 await assertSucceeds(getDoc(cls(dbA,'c1','histories','a','quiz','r1','released','current')));
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();await setDoc(live(db),{runId:'r1',phase:'question',stepId:'s002',options:['A','B'],openedAt:Timestamp.fromMillis(Date.now()-120000),seconds:10})});
 await assertFails(setDoc(ans(dbA,'a','s002'),payload()));
 await assertFails(updateDoc(live(dbAdmin),{seconds:600}));
 await assertFails(setDoc(doc(dbA,'portalV2Activities','x'),{package:{}}));
 await assertFails(getDoc(doc(dbAdmin,'portalV2Study','a','sessions','x')));
 await assertSucceeds(setDoc(doc(dbA,'portalV2Study','a','sessions','x'),{unit:'Saussure',concept:'Valor',rating:'secure',createdAt:serverTimestamp()}));
 console.log('Testes negativos e positivos do namespace candidato concluídos.');
}finally{await env.cleanup()}
