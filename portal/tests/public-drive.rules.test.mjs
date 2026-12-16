// Only against a local emulator; all identities and files are synthetic.
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,updateDoc,deleteDoc,serverTimestamp,Timestamp} from 'firebase/firestore';
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required');
const env=await initializeTestEnvironment({projectId:'demo-tl1-public-drive',firestore:{rules:readFileSync(new URL('../live/firestore.candidate.rules',import.meta.url),'utf8')}});
const d=(db,p)=>doc(db,p),root='portalV2Classes/c1/presentationActivities/a',serviceUid='tl1-public-drive-service-v1',grant='portalV2ServiceGrants/publicDrive',cfg='portalV2Config/current';
const custom={tl1_public_drive_service:true,firebase:{sign_in_provider:'custom'}};
const machine={tl1_machine:true,email:serviceUid+'@example.invalid',firebase:{sign_in_provider:'password'}};
const auth=u=>({email:u+'@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}});
const service=env.authenticatedContext(serviceUid,machine).firestore(),student=env.authenticatedContext('u1',auth('u1')).firestore(),peer=env.authenticatedContext('u2',auth('u2')).firestore(),fake=env.authenticatedContext('other',custom).firestore();
const teacher=env.authenticatedContext('prof',auth('prof')).firestore();
const wrongUid=env.authenticatedContext('unknown-machine',machine).firestore();
const wrongEmail=env.authenticatedContext(serviceUid,{...machine,email:'wrong@example.invalid'}).firestore();
const googleService=env.authenticatedContext(serviceUid,{...machine,firebase:{sign_in_provider:'google.com'}}).firestore();
const oldCustomService=env.authenticatedContext(serviceUid,custom).firestore();
const missingClaim=env.authenticatedContext(serviceUid,{...machine,tl1_machine:false}).firestore();
const wrongRole=env.authenticatedContext('tl1-attendance-service-v1',{...machine,email:'tl1-attendance-service-v1@example.invalid'}).firestore();
const privateFiles=env.authenticatedContext('tl1-private-files-service-v1',{...machine,email:'tl1-private-files-service-v1@example.invalid'}).firestore();
const seed=fn=>env.withSecurityRulesDisabled(c=>fn(c.firestore()));
const future=()=>Timestamp.fromMillis(Date.now()+3600000),past=()=>Timestamp.fromMillis(Date.now()-3600000);
const fileId='1234567890abcdef',link='https://drive.google.com/file/d/'+fileId+'/view?resourcekey=0-key';
const submission={destination:'drive-public',format:'pdf',reference:'',submittedBy:'u1',submittedAt:serverTimestamp(),fileId,link,sha256:'a'.repeat(64),size:100,version:'2',source:'drive-sha256'};
const path=root+'/submissions/t1',score=root+'/peerScores/u2/items/t1',receipt=root+'/peerAccessReceipts/current',state=root+'/peerState/current';
try{
 await env.clearFirestore();
 const deadline=future(),peerDeadline=Timestamp.fromMillis(Date.now()+7200000),preparedAt=past();
 await seed(async db=>{for(const [k,v] of Object.entries({
  [cfg]:{enabled:true,presentationsEnabled:true,peerDeliveryEnabled:true,peerPrivateViewerEnabled:true,publicDrivePdfEnabled:true,activeTerm:'2026.2',classIds:['c1','c2']},
  [grant]:{active:true,uid:serviceUid,email:serviceUid+'@example.invalid',term:'2026.2',classIds:['c1']},
  'portalV2Classes/c1':{term:'2026.2',status:'active',rosterRevision:0},
  'portalV2Classes/c2':{term:'2026.2',status:'active'},
  [root]:{published:true,kind:'delivery',format:'pdf',mode:'individual',peerReviewCount:1,deadline,peerDeadline,locked:false},
  [root+'/claims/u1']:{topicId:'t1'},
  [root+'/claims/u2']:{topicId:'t2'},
  [root+'/reservations/t1']:{status:'active',owner:'u1'},
  [root+'/reservations/t2']:{status:'active',owner:'u2'},
  [root+'/peerAssignments/u2']:{targets:['t1'],ownTopic:'t2'},
  'classes/legacy':{},['admins/'+serviceUid]:{active:true},'admins/prof':{active:true},
  ...Object.fromEntries(['u1','u2'].flatMap(u=>[
   ['portalV2Classes/c1/members/'+u,{email:u+'@example.test'}],
   ['portalV2Classes/c1/eligibleEmails/'+u+'@example.test',{active:true,uid:u}],
   ['portalV2Offers/2026.2/emailAssignments/'+u+'@example.test',{active:true,classId:'c1'}]
  ]))
 }))await setDoc(d(db,k),v)});
 await assertFails(setDoc(d(student,path),submission));
 await assertFails(setDoc(d(student,path),{destination:'drive',format:'pdf',reference:'',submittedBy:'u1',submittedAt:serverTimestamp(),link:'https://drive.google.com/file/d/'+fileId+'/view'}));
 await assertFails(setDoc(d(fake,path),submission));
 for(const denied of [wrongUid,wrongEmail,googleService,oldCustomService,missingClaim,wrongRole,privateFiles]){
  await assertFails(setDoc(d(denied,path),submission));
  await assertFails(getDoc(d(denied,'classes/legacy')));
 }
 await assertFails(setDoc(d(service,path),{...submission,sha256:'bad'}));
 await assertFails(setDoc(d(service,path),{...submission,submittedBy:'u2'}));
 await assertFails(setDoc(d(service,path),{...submission,link:'https://evil.example/file/d/'+fileId}));
 await assertFails(setDoc(d(service,path),{...submission,size:10485761}));
 await assertFails(setDoc(d(service,path.replace('/c1/','/c2/')),submission));
 await assertSucceeds(setDoc(d(service,path),submission));
 await assertSucceeds(getDoc(d(student,path)));
 await assertFails(getDoc(d(peer,path)));
 await assertFails(getDoc(d(service,path)));
 await assertFails(updateDoc(d(service,path),{sha256:'b'.repeat(64)}));
 await assertFails(deleteDoc(d(service,path)));
 await assertFails(getDoc(d(service,'classes/legacy')));
 await assertFails(setDoc(d(service,grant),{active:true}));
 await seed(async db=>{await updateDoc(d(db,root),{deadline:past(),locked:true});await setDoc(d(db,state),{phase:'prepared',generation:1,preparedAt})});
 const r={kind:'open',deliveryMode:'public-drive-verified',generation:1,rosterRevision:0,signature:'a'.repeat(64),deadline:peerDeadline,preparedAt,verifiedAt:serverTimestamp()};
 await assertFails(setDoc(d(student,receipt),r));
 await assertFails(setDoc(d(service,receipt),{...r,generation:2}));
 await assertSucceeds(setDoc(d(service,receipt),r));
 await assertFails(updateDoc(d(service,state),{phase:'open'}));
 await assertSucceeds(updateDoc(d(teacher,state),{phase:'open',accessVerified:true,openedAt:serverTimestamp()}));
 await assertSucceeds(getDoc(d(peer,path)));
 const mark={grade:7,note:'Teste',submittedAt:serverTimestamp()};
 await assertFails(setDoc(d(peer,score),mark));
 await assertFails(setDoc(d(service,root+'/peerScores/u1/items/t1'),mark));
 await assertSucceeds(setDoc(d(service,score),mark));
 await assertSucceeds(getDoc(d(peer,score)));
 await assertFails(updateDoc(d(service,score),{grade:8}));
 await assertFails(deleteDoc(d(service,score)));
 await seed(db=>updateDoc(d(db,root+'/peerAssignments/u2'),{targets:['legacy']}));
 await seed(db=>setDoc(d(db,root+'/submissions/legacy'),{destination:'external',submittedBy:'u1',link:'https://example.test/video'}));
 await assertSucceeds(setDoc(d(peer,root+'/peerScores/u2/items/legacy'),mark));
 await seed(db=>updateDoc(d(db,state),{phase:'prepared'}));
 await assertSucceeds(setDoc(d(service,receipt),r));
 await seed(db=>updateDoc(d(db,grant),{active:false}));
 await assertFails(setDoc(d(service,receipt),r));
 await assertFails(getDoc(d(service,'classes/legacy')));
 await seed(db=>deleteDoc(d(db,grant)));
 await assertFails(setDoc(d(service,receipt),r));
 await assertFails(getDoc(d(service,'classes/legacy')));
 console.log('Verificações concluídas: entrega pública, funções separadas por UID/provedor/claim, revogação e fluxo legado.');
}finally{await env.cleanup()}
