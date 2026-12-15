// Only isolated emulator. Both production-looking and pilot paths below are synthetic.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,collection,getDocFromServer,getDocsFromServer,setDoc,deleteDoc,Timestamp,serverTimestamp,writeBatch} from 'firebase/firestore';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Emulador obrigatório.');
const env=await initializeTestEnvironment({
 projectId:'demo-tl1-portal',
 firestore:{rules:readFileSync(process.env.TL1_RULESET||new URL('../firestore.candidate.rules',import.meta.url),'utf8')}
});
const user=(uid,email)=>env.authenticatedContext(uid,{email,email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
const email='a@example.test',otherEmail='b@example.test';
const a=user('a',email),b=user('b',otherEmail),anon=env.unauthenticatedContext().firestore();
const classA='piloto-voz-a',classB='piloto-voz-b',term='piloto-voz-2026',liveClass='curso-a',liveTerm='2026.2';
const config=db=>doc(db,'portalV2Config','current');
const production=(db,id='ordinary',uid='a')=>doc(db,'portalV2Study',uid,'sessions',id);
const pilot=(db,id='practice',uid='a',classId=classA)=>doc(db,'portalV2Classes',classId,'pilotStudy',uid,'sessions',id);
const row=(classId,unit)=>({classId,unit,concept:'signo',rating:'secure',origin:'portal-study',createdAt:serverTimestamp()});
const writeAsAdmin=fn=>env.withSecurityRulesDisabled(c=>fn(c.firestore()));
const setMode=async x=>writeAsAdmin(db=>setDoc(config(db),x));
const local=()=>({enabled:true,voiceStudyEnabled:true,activeTerm:liveTerm,classIds:[liveClass]});
const enabled=()=>({enabled:true,voiceStudyEnabled:true,pilotOnly:true,activeTerm:term,
 classIds:[classA,classB],pilotUntil:Timestamp.fromMillis(Date.now()+3600000)});
try{
 await env.clearFirestore();
 await writeAsAdmin(async db=>{
  const batch=writeBatch(db);
  for(const [id,termId,uid,e] of [[liveClass,liveTerm,'a',email],[classA,term,'a',email],[classB,term,'b',otherEmail]]){
   const cls=doc(db,'portalV2Classes',id);
   batch.set(cls,{label:id,term:termId,status:'active'});
   batch.set(doc(cls,'members',uid),{email:e,boundAt:Timestamp.now()});
   batch.set(doc(cls,'eligibleEmails',e),{uid,active:true});
   batch.set(doc(db,'portalV2Offers',termId,'emailAssignments',e),{classId:id,active:true});
  }
  batch.set(config(db),local());await batch.commit();
 });
 await assertSucceeds(setDoc(production(a),row(liveClass,'normal')));
 assert.equal((await assertSucceeds(getDocFromServer(production(a)))).data().unit,'normal');
 await assertFails(getDocFromServer(production(b)));
 await assertFails(setDoc(pilot(a),row(classA,'pilot-before-activation')));

 await setMode(enabled());
 await assertFails(getDocFromServer(production(a)));
 await assertFails(getDocsFromServer(collection(a, 'portalV2Study','a','sessions')));
 await assertFails(setDoc(production(a,'mixed'),row(classA,'pilot-cannot-pollute-normal')));
 await assertFails(deleteDoc(production(a)));
 await assertSucceeds(setDoc(pilot(a),row(classA,'private-pilot')));
 assert.equal((await assertSucceeds(getDocFromServer(pilot(a)))).data().unit,'private-pilot');
 await assertSucceeds(getDocsFromServer(collection(a,'portalV2Classes',classA,'pilotStudy','a','sessions')));
 await assertFails(getDocFromServer(pilot(b)));
 await assertFails(getDocFromServer(pilot(a,'practice','a',classB)));
 await assertFails(getDocFromServer(pilot(anon)));
 await assertFails(setDoc(pilot(a,'other-class'),row(classB,'bad-scope')));
 await assertFails(deleteDoc(pilot(a)));

 await setMode({...enabled(),pilotUntil:Timestamp.fromMillis(Date.now()-1000)});
 await assertFails(getDocFromServer(pilot(a)));
 await assertFails(getDocsFromServer(collection(a,'portalV2Classes',classA,'pilotStudy','a','sessions')));
 await assertFails(setDoc(pilot(a,'late'),row(classA,'late')));
 await assertFails(getDocFromServer(production(a)));

 await setMode({...enabled(),voiceStudyEnabled:false});
 await assertFails(getDocFromServer(pilot(a)));
 await setMode(enabled());
 await writeAsAdmin(db=>setDoc(doc(db,'portalV2Offers',term,'emailAssignments',email),{classId:classA,active:false}));
 await assertFails(getDocFromServer(pilot(a)));
 await assertFails(getDocsFromServer(collection(a,'portalV2Classes',classA,'pilotStudy','a','sessions')));
 await assertFails(setDoc(pilot(a,'revoked'),row(classA,'revoked')));

 await setMode(local());
 assert.equal((await assertSucceeds(getDocFromServer(production(a)))).data().unit,'normal');
 assert.deepEqual((await assertSucceeds(getDocsFromServer(collection(a,'portalV2Study','a','sessions')))).docs.map(x=>x.id),['ordinary']);
 await assertFails(getDocFromServer(pilot(a)));
 await setMode({...local(),enabled:false});
 assert.equal((await assertSucceeds(getDocFromServer(production(a)))).data().unit,'normal');
 await writeAsAdmin(async db=>{
  assert.equal((await getDocFromServer(pilot(db))).data().unit,'private-pilot');
 });
 console.log('Estudo: modo normal/piloto separados; corte, revogação e isolamento conferidos sem apagar dados.');
}finally{await env.cleanup()}
