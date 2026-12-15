// No production access, destructive synthetic fixtures only.
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,updateDoc,serverTimestamp,Timestamp,writeBatch} from 'firebase/firestore';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Emulador obrigatório.');
const env=await initializeTestEnvironment({projectId:'demo-tl1-portal',firestore:{rules:readFileSync(new URL('../live/firestore.candidate.rules',import.meta.url),'utf8')}});
const mail=u=>u+'@example.test',who=u=>env.authenticatedContext(u,{email:mail(u),email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
const path=(d,...p)=>doc(d,'portalV2Classes','c1','presentationActivities','a',...p);
const at=Timestamp.now(),deadline=Timestamp.fromMillis(Date.now()+3600000),past=Timestamp.fromMillis(Date.now()-3600000);
const roster=['u1','u2','u3','u4','u5'];
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const d=c.firestore(),b=writeBatch(d);
  b.set(doc(d,'admins','admin'),{active:true});
  b.set(doc(d,'portalV2Config','current'),{enabled:true,presentationsEnabled:true,peerDeliveryEnabled:true,peerPrivateViewerEnabled:true,activeTerm:'2026.2',classIds:['c1','c2']});
  for(const cl of ['c1','c2'])b.set(doc(d,'portalV2Classes',cl),{term:'2026.2',status:'active',rosterRevision:0});
  for(const u of [...roster,'outside']){
   const cl=u==='outside'?'c2':'c1';
   b.set(doc(d,'portalV2Offers','2026.2','emailAssignments',mail(u)),{classId:cl,active:true});
   b.set(doc(d,'portalV2Classes',cl,'eligibleEmails',mail(u)),{active:true,uid:u,name:u});
   b.set(doc(d,'portalV2Classes',cl,'members',u),{email:mail(u),name:u,boundAt:at});
  }
  b.set(path(d),{published:true,locked:true,kind:'delivery',mode:'individual',deadline:past,peerDeadline:deadline,peerReviewCount:3});
  b.set(path(d,'peerState','current'),{phase:'prepared',required:3,participants:5,generation:1,preparedAt:at});
  for(let i=0;i<5;i++){
   const u=roster[i],t='t'+i,targets=Array.from({length:3},(_,k)=>'t'+((i+k+1)%5));
   b.set(path(d,'peerAssignments',u),{ownTopic:t,targets,createdAt:at});
   b.set(path(d,'claims',u),{topicId:t,role:'owner',name:u,at});
   b.set(path(d,'submissions',t),{destination:'external',format:'link',link:'https://example.test/'+t,reference:'',submittedBy:u,submittedAt:at});
  }
  b.set(doc(d,'portalV2Offers','2026.2','fileAcl','pdf'),{fileId:'pdf',binding:{kind:'delivery'},grants:{}});
  await b.commit();
 });
 const admin=who('admin'),u1=who('u1'),out=who('outside');
 await assertFails(getDoc(path(u1,'submissions','t1')));
 await assertFails(setDoc(path(admin,'peerAccessReceipts','current'),{kind:'open',generation:1}));
 await assertFails(updateDoc(path(admin,'peerState','current'),{phase:'open',accessVerified:true,openedAt:serverTimestamp()}));
 await env.withSecurityRulesDisabled(async c=>setDoc(path(c.firestore(),'peerAccessReceipts','current'),{kind:'open',generation:1,rosterRevision:0,deadline,verifiedAt:Timestamp.now()}));
 await assertFails(updateDoc(path(admin,'peerState','current'),{phase:'open',accessVerified:true,openedAt:serverTimestamp()}));
 await env.withSecurityRulesDisabled(async c=>updateDoc(path(c.firestore(),'peerAccessReceipts','current'),{deliveryMode:'private-viewer'}));
 await assertSucceeds(updateDoc(path(admin,'peerState','current'),{phase:'open',accessVerified:true,openedAt:serverTimestamp()}));
 await assertSucceeds(getDoc(path(u1,'submissions','t1')));
 await assertFails(getDoc(path(u1,'submissions','t4')));
 await assertFails(getDoc(path(out,'submissions','t1')));
 await assertFails(getDoc(path(u1,'peerAssignments','u2')));
 await assertFails(getDoc(doc(u1,'portalV2Offers','2026.2','fileAcl','pdf')));
 await assertFails(setDoc(doc(admin,'portalV2Offers','2026.2','fileAcl','pdf'),{forged:true}));
 const score=t=>path(u1,'peerScores','u1','items',t),payload=()=>({grade:0,note:'',submittedAt:serverTimestamp()});
 await assertSucceeds(setDoc(score('t1'),payload()));
 await assertFails(setDoc(score('t1'),payload()));
 await assertFails(setDoc(score('t0'),payload()));
 await assertFails(setDoc(score('t4'),payload()));
 await assertFails(getDoc(path(who('u2'),'peerScores','u1','items','t1')));
 await env.withSecurityRulesDisabled(async c=>updateDoc(path(c.firestore()),{peerDeadline:past}));
 await assertFails(getDoc(path(u1,'submissions','t2')));
 await assertFails(setDoc(score('t2'),payload()));
 await assertSucceeds(updateDoc(path(admin,'peerState','current'),{phase:'closed',closedAt:serverTimestamp()}));
 console.log('Peer ACL fixture: opening receipt, 5 participants, cross-class denial, immutable votes, deadline, private journal.');
}finally{await env.cleanup()}
