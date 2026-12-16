// Run only against a local Firestore emulator.
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,updateDoc,deleteDoc,serverTimestamp,Timestamp} from 'firebase/firestore';
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required');
const e=await initializeTestEnvironment({projectId:'demo-tl1-file-scope',firestore:{rules:readFileSync(new URL('../live/firestore.candidate.rules',import.meta.url),'utf8')}});
const d=(db,path)=>doc(db,path);
const binding='portalV2FileService/private',receipt='portalV2Classes/c1/presentationActivities/a/peerAccessReceipts/current',journal='portalV2Offers/2026.2/fileAcl/file1';
const teacher={email:'teacher@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}};
const custom={tl1_machine:true,email:'tl1-private-files-service-v1@example.invalid',firebase:{sign_in_provider:'password'}};
const preparedAt=Timestamp.fromMillis(1000),peerDeadline=Timestamp.fromMillis(2000);
const service=e.authenticatedContext('tl1-private-files-service-v1',custom).firestore();
const seed=(fn)=>e.withSecurityRulesDisabled(async c=>fn(c.firestore()));
try{
 await e.clearFirestore();
 await seed(async db=>{for(const [k,v] of Object.entries({
  [binding]:{active:true,email:custom.email,uid:'tl1-private-files-service-v1',term:'2026.2',classIds:['c1']},
  'admins/teacher':{active:true}, 'admins/file-svc':{active:true},
  'classes/legacy':{},'portalV2Classes/c1':{term:'2026.2',rosterRevision:3},
  'portalV2Classes/c2':{term:'2026.2'},'portalV2Classes/c1/presentationActivities/a':{peerDeadline},
  'portalV2Classes/c1/presentationActivities/a/peerState/current':{phase:'prepared',preparedAt,generation:2}
 }))await setDoc(d(db,k),v)});
 const docRef=d(service,journal);
 const row={fileId:'file1',term:'2026.2',binding:{kind:'slides',lessonId:'aula',classes:['c1']},createdAt:'synthetic',updatedAt:serverTimestamp(),grants:{}};
 await assertSucceeds(setDoc(docRef,row));
 await assertSucceeds(getDoc(docRef));
 await assertSucceeds(updateDoc(docRef,{lastStatus:'reconciled',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(docRef,{binding:{kind:'slides',lessonId:'outro',classes:['c1']},updatedAt:serverTimestamp()}));
 await assertFails(deleteDoc(docRef));
 await assertFails(setDoc(d(service,'portalV2Offers/2026.1/fileAcl/file1'),{...row,term:'2026.1'}));
 await assertFails(setDoc(d(service,'portalV2Offers/2026.2/fileAcl/file2'),{...row,fileId:'file2',binding:{...row.binding,classes:['c2']}}));
 await assertFails(getDoc(d(service,'classes/legacy')));
 await assertFails(getDoc(d(service,'portalV2Classes/c2')));
 await assertFails(updateDoc(d(service,'portalV2Classes/c1'),{term:'x'}));
 await assertFails(getDoc(d(service,binding)));
 await assertFails(setDoc(d(service,binding),{active:true}));
 const fake=e.authenticatedContext('otro',custom).firestore(),admin=e.authenticatedContext('teacher',teacher).firestore();
 await assertFails(getDoc(d(fake,journal)));
 for(const [id,claims] of [['tl1-private-files-service-v1',{...custom,email:'wrong@example.invalid'}],['tl1-private-files-service-v1',{...custom,firebase:{sign_in_provider:'custom'}}],['tl1-attendance-service-v1',{...custom,email:'tl1-attendance-service-v1@example.invalid'}]]) await assertFails(getDoc(d(e.authenticatedContext(id,claims).firestore(),journal)));
 await assertFails(setDoc(d(admin,'portalV2Offers/2026.2/fileAcl/file2'),row));
 const r={kind:'open',generation:2,rosterRevision:3,deadline:peerDeadline,preparedAt,signature:'a'.repeat(64),deliveryMode:'private-viewer',verifiedAt:serverTimestamp()};
 await assertFails(setDoc(d(service,receipt),{...r,generation:3}));
 await assertSucceeds(setDoc(d(service,receipt),r));
 await assertFails(updateDoc(d(service,'portalV2Classes/c1/presentationActivities/a/peerState/current'),{phase:'open'}));
 await seed(db=>updateDoc(d(db,binding),{active:false}));
 await assertFails(getDoc(docRef));
 await assertFails(updateDoc(docRef,{lastStatus:'changed',updatedAt:serverTimestamp()}));
 console.log('19 verificações do diário de arquivos concluídas');
}finally{await e.cleanup()}
